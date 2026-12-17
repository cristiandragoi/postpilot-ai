/**
 * Server-only, database-backed rate limiting.
 *
 * One counter row per (key, time bucket). The count is moved with a single
 * conditional write filtered on the exact version and count that were just
 * read, so of two concurrent requests only one can take the next slot — the
 * same compare-and-set that guards the workspace allowance.
 *
 * Nothing is kept in memory: server modules are recycled at any time and two
 * requests are not guaranteed to share an instance, so an in-process counter
 * would neither survive nor be shared.
 *
 * Two first requests in a fresh bucket can both create a row. The oldest is
 * kept and the others are deleted, so every later request counts against one
 * row; the only effect of that race is a bounded over-count of at most the
 * number of requests that arrived in the same instant.
 */

export const RATE_LIMIT_BUSY = "RATE_LIMIT_BUSY";

const ATTEMPTS = 6;

const byAge = (a, b) =>
  String(a.created_date ?? "").localeCompare(String(b.created_date ?? "")) || String(a.id).localeCompare(String(b.id));

async function rowsFor(db, key, windowStart) {
  const page = await db.entities.RateLimitCounter.filter({ key, window_start: windowStart }, { limit: 20 });
  const rows = Array.isArray(page) ? page : (page.items ?? []);
  return rows.sort(byAge);
}

// `allowed` is always decided by the caller, because `count` means different
// things on the two paths: a stored count describes requests that already
// happened (so reaching the limit denies the new one), while an incremented
// count includes the new one.
const verdict = (allowed, count, limit, windowStart, windowMs) => ({
  allowed,
  count,
  limit,
  remaining: Math.max(0, limit - count),
  resetAt: new Date(new Date(windowStart).getTime() + windowMs).toISOString(),
});

/**
 * Counts one attempt against `key` and reports whether it is allowed.
 * Throws an error with code RATE_LIMIT_BUSY when no decision could be reached;
 * callers choose whether that fails open or closed.
 */
export async function consumeRateLimit(db, { key, limit, windowMs, nowMs = Date.now() }) {
  const windowStart = new Date(Math.floor(nowMs / windowMs) * windowMs).toISOString();

  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const rows = await rowsFor(db, key, windowStart);

    if (rows.length > 1) {
      const extra = rows.slice(1).map((row) => row.id);
      await db.entities.RateLimitCounter.deleteMany({ id: { $in: extra } }).catch(() => null);
      continue;
    }

    if (!rows.length) {
      await db.entities.RateLimitCounter
        .create({ key, window_start: windowStart, count: 1, version: 0 })
        .catch(() => null);
      // Finished buckets for this key are never read again.
      await db.entities.RateLimitCounter.deleteMany({ key, window_start: { $ne: windowStart } }).catch(() => null);
      const after = await rowsFor(db, key, windowStart);
      if (after.length === 1) {
        const stored = Number(after[0].count) || 1;
        return verdict(stored <= limit, stored, limit, windowStart, windowMs);
      }
      continue;
    }

    const row = rows[0];
    const count = Number(row.count) || 0;
    const version = Number(row.version) || 0;
    // The stored count is already at the limit, so this request is the one over it.
    if (count >= limit) return verdict(false, count, limit, windowStart, windowMs);

    const claimed = await db.entities.RateLimitCounter.updateMany(
      { id: row.id, version, count },
      { $set: { count: count + 1, version: version + 1 } },
    );
    if (claimed?.updated) {
      const next = count + 1;
      return verdict(next <= limit, next, limit, windowStart, windowMs);
    }
  }

  const busy = new Error("The rate limiter could not settle a slot.");
  busy.code = RATE_LIMIT_BUSY;
  throw busy;
}