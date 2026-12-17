/**
 * Maps internal audit actions to a user-facing activity event.
 * Kept client-safe: no secrets, no prompt text, no internal ids.
 */
const MAP = {
  "account.login": { type: "account", description: "Signed in" },
  "ai.key_saved": { type: "ai", description: "API key saved" },
  "ai.provider_added": { type: "ai", description: "Custom AI provider added" },
  "google.auth_saved": { type: "workspace", description: "Google sign-in details saved" },
  "workspace.created": { type: "workspace", description: "Workspace created" },
  "workspace.updated": { type: "workspace", description: "Workspace settings updated" },
  "brand.created": { type: "brand", description: "Brand profile created" },
  "brand.updated": { type: "brand", description: "Brand profile updated" },
  "brand.deleted": { type: "brand", description: "Brand profile deleted" },
  "campaign.created": { type: "campaign", description: "Campaign created" },
  "campaign.updated": { type: "campaign", description: "Campaign updated" },
  "content.generated": { type: "ai", description: "AI content generated" },
  "template.saved": { type: "content", description: "Template saved" },
  "template.deleted": { type: "content", description: "Template deleted" },
  "content.updated": { type: "content", description: "Content edited" },
  "content.regenerated": { type: "ai", description: "A content section was regenerated" },
  "content.deleted": { type: "content", description: "Content deleted" },
  "content.scheduled": { type: "calendar", description: "Content scheduled" },
  "content.approved": { type: "content", description: "Content approved" },
  "content.approval_invalidated": { type: "content", description: "Approval invalidated by an edit" },
  "research.completed": { type: "research", description: "Research completed" },
  "idea.generated": { type: "idea", description: "Content ideas generated" },
  "idea.converted": { type: "idea", description: "Idea converted to a draft" },
  "command.sent": { type: "command", description: "Command Center request" },
  "command.executed": { type: "command", description: "Command Center plan executed" },
  "command.recovered": { type: "command", description: "Command Center plan recovered" },
  "social.connected": { type: "social", description: "Social account connected (simulation)" },
  "social.validated": { type: "social", description: "Social connection validated" },
  "social.reconnected": { type: "social", description: "Social account reconnected" },
  "social.disconnected": { type: "social", description: "Social account disconnected" },
  "social.authorization_blocked": { type: "social", description: "Real provider authorization requested (blocked)" },
  "publishing.queued": { type: "publishing", description: "Post queued for publishing" },
  "publishing.published": { type: "publishing", description: "Publication confirmed (simulation)" },
  "publishing.rejected": { type: "publishing", description: "Publishing rejected by content validation" },
  "publishing.retried": { type: "publishing", description: "Publishing job retried" },
  "publishing.cancelled": { type: "publishing", description: "Publishing job cancelled" },
  "publishing.reconciled": { type: "publishing", description: "Uncertain delivery reconciled" },
  "publishing.rescheduled": { type: "publishing", description: "Expired or blocked job rescheduled" },
  "publishing.expired": { type: "publishing", description: "Publishing window passed — held for review" },
  "publishing.review_required": { type: "publishing", description: "Publishing held for review" },
};

export function describeAudit(action, detail) {
  const base = MAP[action];
  const statusAction = action?.startsWith("content.status.");
  const type = base?.type ?? (statusAction ? "status" : "workspace");
  const label = statusAction ? `Status changed to ${action.replace("content.status.", "").replace(/_/g, " ")}` : base?.description ?? "Workspace change";
  return { type, description: detail ? `${label}: ${detail}` : label };
}

export const ACTIVITY_TYPES = [
  { id: "ai", label: "AI generation" },
  { id: "command", label: "Command Center" },
  { id: "content", label: "Content" },
  { id: "calendar", label: "Calendar" },
  { id: "campaign", label: "Campaign" },
  { id: "brand", label: "Brand" },
  { id: "research", label: "Research" },
  { id: "idea", label: "Ideas" },
  { id: "social", label: "Social accounts" },
  { id: "publishing", label: "Publishing" },
  { id: "status", label: "Status change" },
  { id: "usage", label: "Usage warning" },
  { id: "workspace", label: "Workspace" },
  { id: "account", label: "Sign-in" },
];

export const ACTIVITY_TONE = {
  success: "bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] border-[hsl(150_45%_82%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)] dark:border-[hsl(155_35%_28%)]",
  failed: "bg-[hsl(0_80%_96%)] text-[hsl(0_65%_40%)] border-[hsl(0_70%_88%)] dark:bg-[hsl(0_40%_18%)] dark:text-[hsl(0_80%_80%)] dark:border-[hsl(0_40%_30%)]",
  warning: "bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] border-[hsl(43_85%_82%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)] dark:border-[hsl(35_45%_30%)]",
};