/**
 * Creates a lightweight in-memory rate-limiting middleware per IP/user key.
 */
function createRateLimiter({ windowMs, maxRequests, message }) {
  const buckets = new Map();

  return function rateLimiter(req, res, next) {
    const now = Date.now();

    // Prevent unbounded growth by pruning expired entries occasionally
    if (buckets.size > 1000) {
      for (const [key, entry] of buckets.entries()) {
        if (entry.resetAt <= now) {
          buckets.delete(key);
        }
      }
    }

    const key = req.user?.userId ? `user:${req.user.userId}` : `ip:${req.ip || "unknown"}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > maxRequests) {
      const retryAfterSec = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        success: false,
        error: message || "Too many requests. Please try again shortly.",
      });
    }

    return next();
  };
}

module.exports = { createRateLimiter };
