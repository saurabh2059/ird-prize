import express from 'express';
import { Draw } from '../models/Draw.js';
import { Winner } from '../models/Winner.js';
import { config } from '../config.js';
import { validateCoupon } from '../utils/coupon.js';
import { parseFilterDate } from '../utils/nepaliDate.js';
import { checkLimiter } from '../middleware/security.js';
import { serializeDraw } from './serialize.js';

export const checkRouter = express.Router();

/**
 * POST /api/check
 * Body: { coupons: string[], dateFrom?: 'YYYY-MM-DD', dateTo?: 'YYYY-MM-DD' }
 *
 * Pure database lookup - never touches the government site.
 * We deliberately do not log or persist the submitted coupon numbers.
 */
checkRouter.post('/check', checkLimiter, async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const { coupons, dateFrom, dateTo } = body;

    if (!Array.isArray(coupons)) {
      return res.status(400).json({ error: '"coupons" must be an array of strings.' });
    }
    if (coupons.length === 0) {
      return res.status(400).json({ error: 'Please provide at least one coupon number.' });
    }
    if (coupons.length > config.limits.maxCouponsPerRequest) {
      return res.status(400).json({
        error: `Too many coupons. Maximum ${config.limits.maxCouponsPerRequest} per request.`,
      });
    }
    if (coupons.some((c) => typeof c !== 'string' && typeof c !== 'number')) {
      return res.status(400).json({ error: 'Each coupon must be a string.' });
    }

    const from = parseFilterDate(dateFrom);
    const to = parseFilterDate(dateTo, { endOfDay: true });
    if (dateFrom && !from) {
      return res.status(400).json({ error: 'dateFrom must be a YYYY-MM-DD date.' });
    }
    if (dateTo && !to) {
      return res.status(400).json({ error: 'dateTo must be a YYYY-MM-DD date.' });
    }
    if (from && to && from > to) {
      return res.status(400).json({ error: 'dateFrom must be on or before dateTo.' });
    }

    // Validate + normalize every coupon server-side, preserving input order.
    const results = coupons.map((raw) => validateCoupon(raw));
    const validNormalized = [...new Set(results.filter((r) => r.ok).map((r) => r.normalized))];

    // Optional date scoping: restrict to draws whose eligibility period overlaps.
    let drawScope = null;
    if (from || to) {
      const drawQuery = {};
      if (from) drawQuery.periodEndAD = { $gte: from };
      if (to) drawQuery.periodStartAD = { $lte: to };
      const scopedDraws = await Draw.find(drawQuery).select('_id').lean();
      drawScope = scopedDraws.map((d) => d._id);
      if (drawScope.length === 0) {
        return res.json({
          checkedAt: new Date().toISOString(),
          totalChecked: results.length,
          totalWinners: 0,
          results: results.map((r) => toPayload(r, [])),
        });
      }
    }

    let matchesByCoupon = new Map();
    if (validNormalized.length > 0) {
      const query = { couponNormalized: { $in: validNormalized } };
      if (drawScope) query.draw = { $in: drawScope };

      const winners = await Winner.find(query)
        .populate('draw')
        .lean();

      matchesByCoupon = winners.reduce((acc, w) => {
        const list = acc.get(w.couponNormalized) || [];
        list.push({
          prizeTier: w.prizeTier,
          prizeAmount: w.prizeAmount,
          winnerRank: w.winnerRank,
          draw: serializeDraw(w.draw),
        });
        acc.set(w.couponNormalized, list);
        return acc;
      }, new Map());
    }

    const payload = results.map((r) => toPayload(r, matchesByCoupon.get(r.normalized) || []));

    return res.json({
      checkedAt: new Date().toISOString(),
      totalChecked: payload.length,
      totalWinners: payload.filter((p) => p.status === 'winner').length,
      results: payload,
    });
  } catch (err) {
    return next(err);
  }
});

function toPayload(result, matches) {
  if (!result.ok) {
    return {
      input: result.input,
      status: 'invalid',
      error: result.error,
      matches: [],
    };
  }
  return {
    input: result.input,
    coupon: result.display,
    status: matches.length > 0 ? 'winner' : 'no_match',
    matches,
  };
}
