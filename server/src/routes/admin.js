import express from 'express';
import { config } from '../config.js';
import { requireAdmin, adminLimiter } from '../middleware/security.js';
import { runScrape, getLastRunAt, isRunning } from '../services/scraper.js';

export const adminRouter = express.Router();

/** POST /api/admin/rescrape - bearer-token protected, with a cooldown. */
adminRouter.post('/admin/rescrape', adminLimiter, requireAdmin, async (_req, res, next) => {
  try {
    if (isRunning()) {
      return res.status(409).json({ error: 'A scrape is already in progress.' });
    }

    const last = getLastRunAt();
    const cooldownMs = config.scrape.cooldownSeconds * 1000;
    if (last && Date.now() - last.getTime() < cooldownMs) {
      const retryAfter = Math.ceil((cooldownMs - (Date.now() - last.getTime())) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Rescrape is cooling down.',
        retryAfterSeconds: retryAfter,
      });
    }

    const result = await runScrape({ trigger: 'admin' });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});
