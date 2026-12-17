/**
 * Server-only workspace allowance accounting.
 *
 * Two records cooperate:
 *  - UsageRecord is the append-only ledger. One row per model call, written with
 *    outcome "pending" before the provider is called and finalised afterwards.
 *    It is the source of truth and the audit trail, and is never deleted.
 *  - QuotaCounter is one record per workspace and UTC billing period, holding
 *    plan_limit / reserved_count / consumed_count / version. It exists so the
 *    allowance can be claimed with a single conditional write instead of a
 *    check-then-act read.
 *
 * Reservation is a compare-and-set: the update is filtered on the exact
 * (version, reserved_count, consumed_count) that was just read, so of two
 * concurrent requests only one can move the counter. The loser re-reads and
 * re-evaluates against the new value, which is what makes the allowance
 * impossible to exceed between two live requests.
 *
 * Reconciliation re-derives both counters from the ledger. It runs before a
 * reservation (at most every 30s) and after every finalisation, so a crash
 * between the counter write and the ledger write self-heals: the counter is
 * briefly too high (it under-allows, never over-allows) until the next
 * reconcile drops the orphaned slot.
 */

export const RESERVATION_TTL_MS = 10 * 60 * 1000;
const RECONCILE_AFTER_MS = 30 * 1000;

async function rows(entity, query, options = {}) {
  const page = await entity.filter(query, { limit: 500, ...options });
  return Array.isArray(page) ? page : (page.items ?? []);
}

export function periodKey(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function periodStartISO(period) {
  const [year, month] = String(period).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toISOString();
}

async function countersFor(db, workspaceId, period) {
  const found = await rows(
    db.entities.QuotaCounter,
    { workspace_id: workspaceId, billing_period: period },
    { limit: 20 },
  );
  return found.sort(
    (a, b) =>
      String(a.created_date ?? "").localeCompare(String(b.created_date ?? "")) ||
      String(a.id).localeCompare(String(b.id)),
  );
}

export async function canonicalCounter(db, workspaceId, period) {
  const found = await countersFor(db, workspaceId, period);
  return found.find((counter) => !counter.superseded) ?? found[0] ?? null;
}

/**
 * Creates the period counter on first use. Two simultaneous first requests can
 * both create one; the oldest is kept and the others are marked superseded
 * (they are only ever created with zero counts and never reserved against).
 */
async function ensureCounter(db, workspaceId, period, plan) {
  const existing = await canonicalCounter(db, workspaceId, period);
  if (existing) return existing;

  // Seeded from the ledger, never from zero: a workspace that already used part
  // of its allowance this month must not be handed a fresh one.
  const counts = await ledgerCounts(db, workspaceId, period);
  const now = new Date().toISOString();
  await db.entities.QuotaCounter.create({
    workspace_id: workspaceId,
    billing_period: period,
    plan_limit: plan.generations,
    reserved_count: counts.reserved,
    consumed_count: counts.consumed,
    version: 0,
    updated_at: now,
    last_reconciled_at: now,
    superseded: false,
  });

  const found = await countersFor(db, workspaceId, period);
  if (found.length <= 1) return found[0] ?? null;

  const [winner, ...extras] = found;
  await Promise.all(extras.map((extra) => db.entities.QuotaCounter.update(extra.id, { superseded: true }).catch(() => null)));
  return winner;
}

/**
 * Derives the authoritative counts from the ledger, expiring stale reservations.
 * `nowMs` is injectable so reservation expiry can be exercised deterministically
 * in tests without rewriting any stored timestamp.
 */
async function ledgerCounts(db, workspaceId, period, nowMs = Date.now()) {
  const ledger = await rows(
    db.entities.UsageRecord,
    { workspace_id: workspaceId, created_date: { $gte: periodStartISO(period) } },
    { limit: 1000 },
  );
  const now = nowMs;
  const expired = [];
  let consumed = 0;
  let reserved = 0;

  for (const row of ledger) {
    if (row.outcome === "failed") continue;
    if (row.outcome === "pending") {
      const age = now - new Date(row.created_date).getTime();
      if (Number.isFinite(age) && age > RESERVATION_TTL_MS) expired.push(row);
      else reserved += 1;
      continue;
    }
    // "success", and rows written before the outcome field existed: both describe
    // a call that completed and was charged, so neither may be treated as open.
    consumed += 1;
  }

  return { consumed, reserved, expired, total: ledger.length };
}

async function reconcileCounter(db, counter, { force = false, nowMs = Date.now() } = {}) {
  if (!counter) return null;
  const last = counter.last_reconciled_at ? new Date(counter.last_reconciled_at).getTime() : 0;
  if (!force && nowMs - last < RECONCILE_AFTER_MS) return counter;

  const counts = await ledgerCounts(db, counter.workspace_id, counter.billing_period, nowMs);
  if (counts.expired.length) {
    await db.entities.UsageRecord
      .bulkUpdate(counts.expired.map((row) => ({ id: row.id, outcome: "failed", model: "expired", items: 0 })))
      .catch(() => null);
  }

  const version = Number(counter.version) || 0;
  const now = new Date().toISOString();
  const result = await db.entities.QuotaCounter.updateMany(
    { id: counter.id, version },
    {
      $set: {
        reserved_count: counts.reserved,
        consumed_count: counts.consumed,
        last_reconciled_at: now,
        updated_at: now,
        version: version + 1,
      },
    },
  );
  if (result?.updated) {
    return { ...counter, reserved_count: counts.reserved, consumed_count: counts.consumed, version: version + 1, last_reconciled_at: now };
  }
  return db.entities.QuotaCounter.get(counter.id).catch(() => counter);
}

/**
 * Claims one slot. Throws when the allowance is exhausted; the caller must not
 * call the provider before this resolves.
 */
export async function reserveSlot(db, workspaceId, plan, attempts = 6) {
  const period = periodKey();
  let counter = await ensureCounter(db, workspaceId, period, plan);
  if (!counter) throw new Error("Could not read the workspace allowance. Try again in a moment.");
  counter = await reconcileCounter(db, counter);

  if (Number(counter.plan_limit) !== plan.generations) {
    counter = await db.entities.QuotaCounter
      .update(counter.id, { plan_limit: plan.generations })
      .catch(() => counter);
  }

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const reserved = Number(counter.reserved_count) || 0;
    const consumed = Number(counter.consumed_count) || 0;
    const version = Number(counter.version) || 0;
    const limit = plan.generations;

    if (consumed + reserved >= limit) {
      const error = new Error(
        `You have used all ${limit} AI actions included in the ${plan.name} plan this month. The counter resets on the 1st.`,
      );
      error.code = "QUOTA_EXCEEDED";
      error.quota = { used: consumed + reserved, limit, remaining: 0 };
      throw error;
    }

    // Compare-and-set: the filter pins the exact state that was read, so a
    // concurrent reservation makes this write match nothing and we retry.
    const claimed = await db.entities.QuotaCounter.updateMany(
      { id: counter.id, version, reserved_count: reserved, consumed_count: consumed },
      {
        $set: {
          reserved_count: reserved + 1,
          version: version + 1,
          updated_at: new Date().toISOString(),
        },
      },
    );

    if (claimed?.updated) {
      return {
        counterId: counter.id,
        period,
        reserved: reserved + 1,
        consumed,
        limit,
        used: consumed + reserved + 1,
      };
    }

    counter = await db.entities.QuotaCounter.get(counter.id);
  }

  throw new Error("The workspace allowance is busy right now. Please try again in a moment.");
}

/** Re-derives the counter from the ledger. Call after every finalisation. */
export async function settleQuota(db, workspaceId, nowMs = Date.now()) {
  const period = periodKey();
  const counter = await canonicalCounter(db, workspaceId, period);
  if (!counter) return null;
  return reconcileCounter(db, counter, { force: true, nowMs });
}

/** What the UI shows: consumed plus in-flight reservations. */
export async function quotaSnapshot(db, workspaceId, plan) {
  const period = periodKey();
  let counter = await canonicalCounter(db, workspaceId, period);

  if (!counter) {
    // Workspaces that predate the counter: derive from the ledger so existing
    // history is never lost or double counted.
    const counts = await ledgerCounts(db, workspaceId, period);
    return { period, consumed: counts.consumed, reserved: counts.reserved, used: counts.consumed + counts.reserved, limit: plan.generations };
  }

  // Throttled reconciliation, so what the UI shows cannot drift from the ledger.
  counter = (await reconcileCounter(db, counter)) ?? counter;

  const consumed = Number(counter.consumed_count) || 0;
  const reserved = Number(counter.reserved_count) || 0;
  return { period, consumed, reserved, used: consumed + reserved, limit: plan.generations };
}