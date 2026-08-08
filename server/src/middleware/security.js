import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { config, isProd } from '../config.js';

/** Constant-time bearer-token check for admin-only routes. */
export function requireAdmin(req, res, next) {
  const expected = config.adminToken;
  if (!expected) {
    return res.status(503).json({ error: 'Admin endpoint is not configured.' });
  }

  const header = req.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return res.status(401).json({ error: 'Missing bearer token.' });
  }

  const provided = Buffer.from(match[1]);
  const expectedBuf = Buffer.from(expected);
  const ok =
    provided.length === expectedBuf.length && crypto.timingSafeEqual(provided, expectedBuf);

  if (!ok) return res.status(401).json({ error: 'Invalid token.' });
  return next();
}

// Rate limiters. Counters are in-memory and ephemeral: we never persist which
// coupons an IP looked up, only how many requests it made.
export const checkLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many checks. Please wait a minute and try again.' },
});

export const readLimiter = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
});

export const adminLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many admin requests.' },
});

export const helmetOptions = {
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      // Only force HTTPS upgrades in production; it breaks plain-http local dev.
      upgradeInsecureRequests: isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  referrerPolicy: { policy: 'no-referrer' },
  hsts: isProd ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
};

/** Redirects to HTTPS in production (behind a proxy that sets x-forwarded-proto). */
export function enforceHttps(req, res, next) {
  if (!isProd) return next();
  if (req.secure || req.get('x-forwarded-proto') === 'https') return next();
  return res.redirect(308, `https://${req.get('host')}${req.originalUrl}`);
}
