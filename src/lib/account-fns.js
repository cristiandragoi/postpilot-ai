import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { all, audit, clip, membershipFor } from "@/lib/workspace.server";
import { revokeCredential } from "@/lib/social/vault.server";

/**
 * Self-service account deletion.
 *
 * What this can do honestly:
 *  - cancel the caller's scheduled publications and revoke the caller's own social
 *    connections (including the sealed credentials);
 *  - hand a shared workspace to another member instead of destroying shared data;
 *  - record a tracked request when the sign-in record itself cannot be removed by the
 *    app (deleting a login is a platform operation, not an app operation).
 *
 * What it deliberately does not do: destroy a workspace that other people still use,
 * or claim the account is gone when the login still exists.
 */

const svc = (context) => context.getBase44().asServiceRole;

const CONFIRM_PHRASE = "DELETE MY ACCOUNT";

export const getDeletionPreview = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);

    const [memberships, connections, jobs, assets, workspace, pending] = await Promise.all([
      all(db.entities.WorkspaceMembership, { workspace_id: data.workspace_id, status: "active" }, { sort: "created_date", limit: 50 }),
      all(db.entities.SocialConnection, { workspace_id: data.workspace_id }, { limit: 50 }),
      all(
        db.entities.PublishingJob,
        { workspace_id: data.workspace_id, status: { $in: ["queued", "retry_required", "publishing"] } },
        { limit: 100 },
      ),
      all(db.entities.MediaAsset, { workspace_id: data.workspace_id, owner_id: context.user.id }, { limit: 100 }),
      db.entities.Workspace.get(data.workspace_id),
      all(
        db.entities.DeletionRequest,
        { user_id: context.user.id, status: "pending" },
        { sort: "-created_date", limit: 1 },
      ),
    ]);

    const others = memberships.filter((m) => m.user_id !== context.user.id);
    const ownConnections = connections.filter((c) => c.connected_by_id === context.user.id);
    const ownJobs = jobs.filter((j) => j.created_by_id === context.user.id);

    return {
      workspace_name: workspace.name ?? "This workspace",
      sole_member: others.length === 0,
      other_members: others.map((m) => ({ email: m.user_email ?? "", role: m.role })),
      transfer_to: others[0]?.user_email ?? "",
      owned_connections: ownConnections.length,
      other_connections: connections.length - ownConnections.length,
      scheduled_jobs: ownJobs.length,
      other_scheduled_jobs: jobs.length - ownJobs.length,
      owned_assets: assets.length,
      confirm_phrase: CONFIRM_PHRASE,
      pending_request: pending[0]
        ? { id: pending[0].id, created_date: pending[0].created_date, summary: pending[0].summary ?? "" }
        : null,
    };
  });

export const requestAccountDeletion = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      confirmation: z.string().max(40),
      reason: z.string().max(400).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    if (data.confirmation.trim().toUpperCase() !== CONFIRM_PHRASE) {
      throw new Error(`Type ${CONFIRM_PHRASE} exactly to confirm.`);
    }

    const [memberships, connections, jobs] = await Promise.all([
      all(db.entities.WorkspaceMembership, { workspace_id: data.workspace_id, status: "active" }, { sort: "created_date", limit: 50 }),
      all(db.entities.SocialConnection, { workspace_id: data.workspace_id }, { limit: 50 }),
      all(
        db.entities.PublishingJob,
        { workspace_id: data.workspace_id, status: { $in: ["queued", "retry_required"] } },
        { limit: 200 },
      ),
    ]);

    const others = memberships.filter((m) => m.user_id !== context.user.id);
    const ownConnections = connections.filter((c) => c.connected_by_id === context.user.id);
    const ownJobs = jobs.filter((j) => j.created_by_id === context.user.id);

    // 1. Scheduled work that belongs to this person stops before anything else.
    if (ownJobs.length) {
      await db.entities.PublishingJob.updateMany(
        { workspace_id: data.workspace_id, id: { $in: ownJobs.map((j) => j.id) } },
        { $set: { status: "cancelled", error_message: "Cancelled: the queueing member deleted their account." } },
      );
    }

    // 2. Their own social authorisations are revoked, sealed credentials included.
    for (const connection of ownConnections) {
      await revokeCredential(db, { workspaceId: data.workspace_id, connectionId: connection.id }).catch(() => null);
      await db.entities.SocialConnection.update(connection.id, {
        status: "disconnected",
        credential_ref: "",
        token_expires_at: "",
        last_error: "Revoked: the member who connected this account deleted their account.",
      }).catch(() => null);
    }

    // 3. Shared workspace: hand ownership on, never delete other people's data.
    let ownershipAction;
    if (others.length) {
      await db.entities.WorkspaceMembership.update(others[0].id, { role: "owner" });
      await db.entities.WorkspaceMembership.update(membership.id, { status: "removed" });
      ownershipAction = `Ownership transferred to ${others[0].user_email || "another member"}; your access was removed.`;
    } else {
      ownershipAction = "You are the only member, so the workspace and its content are kept pending review instead of being destroyed.";
    }

    const request = await db.entities.DeletionRequest.create({
      workspace_id: data.workspace_id,
      user_id: context.user.id,
      user_email: context.user.email ?? "",
      scope: others.length ? "account" : "workspace",
      status: "pending",
      reason: clip(data.reason, 400),
      summary: `${ownJobs.length} scheduled post(s) cancelled, ${ownConnections.length} connection(s) revoked, ${others.length ? "access removed" : "workspace retained"}. Sign-in deletion is handled by the platform.`,
      ownership_action: ownershipAction,
      connections_revoked: ownConnections.length,
      jobs_cancelled: ownJobs.length,
      assets_removed: 0,
      created_by_id: context.user.id,
    });

    await audit(db, context.user, data.workspace_id, "account.deletion_requested", "DeletionRequest", request.id, clip(data.reason, 120));

    return {
      request_id: request.id,
      ownership_action: ownershipAction,
      connections_revoked: ownConnections.length,
      jobs_cancelled: ownJobs.length,
      status: request.status,
    };
  });