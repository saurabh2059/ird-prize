import express from 'express';
import mongoose from 'mongoose';
import { Draw } from '../models/Draw.js';
import { Winner } from '../models/Winner.js';
import { ScrapeLog } from '../models/ScrapeLog.js';
import { parseFilterDate } from '../utils/nepaliDate.js';
import { readLimiter } from '../middleware/security.js';
import { serializeDraw, serializeWinner } from './serialize.js';

export const drawsRouter = express.Router();

/** GET /api/draws - list past draws for the picker. */
drawsRouter.get('/draws', readLimiter, async (_req, res, next) => {
  try {
    const draws = await Draw.find({}).sort({ periodStartAD: -1, categoryTitleEn: 1 }).lean();

    const counts = await Winner.aggregate([
      { $group: { _id: '$draw', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));

    res.json({
      draws: draws.map((d) => ({
        ...serializeDraw(d),
        winnerCount: countMap.get(String(d._id)) || 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

/** GET /api/winners?drawId= | ?from=&to= - full winner list for a period. */
drawsRouter.get('/winners', readLimiter, async (req, res, next) => {
  try {
    const { drawId, from, to } = req.query;
    const drawQuery = {};

    if (drawId !== undefined) {
      if (typeof drawId !== 'string' || !mongoose.isValidObjectId(drawId)) {
        return res.status(400).json({ error: 'drawId must be a valid id.' });
      }
      drawQuery._id = new mongoose.Types.ObjectId(drawId);
    } else {
      const fromDate = parseFilterDate(from);
      const toDate = parseFilterDate(to, { endOfDay: true });
      if (from && !fromDate) return res.status(400).json({ error: 'from must be YYYY-MM-DD.' });
      if (to && !toDate) return res.status(400).json({ error: 'to must be YYYY-MM-DD.' });
      if (fromDate && toDate && fromDate > toDate) {
        return res.status(400).json({ error: 'from must be on or before to.' });
      }
      if (fromDate) drawQuery.periodEndAD = { $gte: fromDate };
      if (toDate) drawQuery.periodStartAD = { $lte: toDate };
    }

    const draws = await Draw.find(drawQuery).sort({ periodStartAD: -1 }).lean();
    if (draws.length === 0) {
      return res.json({ draws: [], totalWinners: 0 });
    }

    const winners = await Winner.find({ draw: { $in: draws.map((d) => d._id) } })
      .sort({ prizeTier: 1, winnerRank: 1 })
      .lean();

    const byDraw = new Map(draws.map((d) => [String(d._id), []]));
    for (const w of winners) {
      byDraw.get(String(w.draw))?.push(serializeWinner(w));
    }

    return res.json({
      totalWinners: winners.length,
      draws: draws.map((d) => ({
        ...serializeDraw(d),
        winners: byDraw.get(String(d._id)) || [],
      })),
    });
  } catch (err) {
    return next(err);
  }
});

/** GET /api/status - last successful scrape, for the "last updated" badge. */
drawsRouter.get('/status', readLimiter, async (_req, res, next) => {
  try {
    const lastSuccess = await ScrapeLog.findOne({ status: 'success' })
      .sort({ runAt: -1 })
      .lean();
    const lastRun = await ScrapeLog.findOne({}).sort({ runAt: -1 }).lean();
    const [drawCount, winnerCount] = await Promise.all([
      Draw.estimatedDocumentCount(),
      Winner.estimatedDocumentCount(),
    ]);

    res.json({
      lastScrapedAt: lastSuccess?.runAt || null,
      lastRunAt: lastRun?.runAt || null,
      lastRunStatus: lastRun?.status || null,
      drawCount,
      winnerCount,
      officialSource: 'https://prize.ird.gov.np/',
    });
  } catch (err) {
    next(err);
  }
});
