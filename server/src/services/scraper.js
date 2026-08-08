import { Draw } from '../models/Draw.js';
import { Winner } from '../models/Winner.js';
import { ScrapeLog } from '../models/ScrapeLog.js';
import { fetchDraws } from './irdSource.js';
import { parseSourceDate, adToBsLabel } from '../utils/nepaliDate.js';

// Prize amounts are not published in the API payload; they come from the
// programme rules (NPR 10 lakh bumper / 1 lakh regular). Overridable via env.
const PRIZE_AMOUNTS = {
  bumper: Number(process.env.PRIZE_AMOUNT_BUMPER || 1_000_000),
  regular: Number(process.env.PRIZE_AMOUNT_REGULAR || 100_000),
};

let running = false;
let lastRunAt = null;

export function getLastRunAt() {
  return lastRunAt;
}

export function isRunning() {
  return running;
}

async function persistDraw(mapped, scrapedAt) {
  const periodStartAD = parseSourceDate(mapped.eligibleFrom);
  const periodEndAD = parseSourceDate(mapped.eligibleTo);
  if (!periodStartAD || !periodEndAD) {
    throw new Error(
      `Draw ${mapped.sourceDrawId} has unparseable period: ${mapped.eligibleFrom} -> ${mapped.eligibleTo}`
    );
  }

  const announcedDateAD = parseSourceDate(mapped.publishedAt);
  const claimDeadlineAD = parseSourceDate(mapped.claimDeadline);

  const draw = await Draw.findOneAndUpdate(
    { sourceDrawId: mapped.sourceDrawId },
    {
      $set: {
        periodStartBS: adToBsLabel(periodStartAD),
        periodEndBS: adToBsLabel(periodEndAD),
        periodStartAD,
        periodEndAD,
        announcedDateBS: adToBsLabel(announcedDateAD),
        announcedDateAD,
        titleEn: mapped.titleEn,
        titleNe: mapped.titleNe,
        categoryTitleEn: mapped.categoryTitleEn,
        categoryTitleNe: mapped.categoryTitleNe,
        drawType: mapped.drawType,
        fiscalYearCode: mapped.fiscalYearCode,
        claimDeadlineAD,
        claimDeadlineBS: adToBsLabel(claimDeadlineAD),
        claimOpen: mapped.claimOpen,
        sourceUrl: mapped.sourceUrl,
        scrapedAt,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (mapped.winners.length > 0) {
    await Winner.bulkWrite(
      mapped.winners.map((w) => ({
        updateOne: {
          filter: { draw: draw._id, couponNormalized: w.couponNormalized },
          update: {
            $set: {
              couponDisplay: w.couponDisplay,
              prizeTier: w.prizeTier,
              prizeAmount: PRIZE_AMOUNTS[w.prizeTier] ?? null,
              winnerRank: w.winnerRank,
              fiscalYearCode: w.fiscalYearCode,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );

    // Drop winners that the source no longer lists for this draw (corrections).
    await Winner.deleteMany({
      draw: draw._id,
      couponNormalized: { $nin: mapped.winners.map((w) => w.couponNormalized) },
    });
  }

  return draw;
}

/**
 * Runs a full scrape and persists the results. Always writes a ScrapeLog.
 * @param {{trigger?: string}} options
 */
export async function runScrape({ trigger = 'cron' } = {}) {
  if (running) {
    return { status: 'skipped', reason: 'A scrape is already running.' };
  }
  running = true;

  const startedAt = Date.now();
  const scrapedAt = new Date();
  let strategy = 'json-api';

  try {
    const result = await fetchDraws();
    strategy = result.strategy;

    if (!Array.isArray(result.draws) || result.draws.length === 0) {
      // Loud: an empty result almost always means the source changed shape.
      console.error('[scraper] Source returned zero draws - refusing to treat this as success.');
      const log = await ScrapeLog.create({
        runAt: scrapedAt,
        status: 'no_new_data',
        winnersFound: 0,
        drawsFound: 0,
        strategy,
        trigger,
        durationMs: Date.now() - startedAt,
        errorMessage: 'Source returned zero draws.',
      });
      lastRunAt = scrapedAt;
      return { status: log.status, drawsFound: 0, winnersFound: 0, strategy };
    }

    let winnersFound = 0;
    for (const mapped of result.draws) {
      await persistDraw(mapped, scrapedAt);
      winnersFound += mapped.winners.length;
    }

    const log = await ScrapeLog.create({
      runAt: scrapedAt,
      status: winnersFound > 0 ? 'success' : 'no_new_data',
      winnersFound,
      drawsFound: result.draws.length,
      strategy,
      trigger,
      durationMs: Date.now() - startedAt,
    });

    lastRunAt = scrapedAt;
    console.log(
      `[scraper] ${log.status} via ${strategy}: ${result.draws.length} draws, ${winnersFound} winners (${log.durationMs}ms)`
    );
    return {
      status: log.status,
      drawsFound: result.draws.length,
      winnersFound,
      strategy,
    };
  } catch (err) {
    console.error(`[scraper] FAILURE: ${err.message}`, err.details || '');
    await ScrapeLog.create({
      runAt: scrapedAt,
      status: 'failure',
      winnersFound: 0,
      drawsFound: 0,
      strategy,
      trigger,
      durationMs: Date.now() - startedAt,
      errorMessage: String(err.message).slice(0, 500),
    });
    lastRunAt = scrapedAt;
    throw err;
  } finally {
    running = false;
  }
}

/** Retries with exponential backoff - the source may publish a little late. */
export async function runScrapeWithRetry({ trigger = 'cron', attempts = 3, baseDelayMs = 60_000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await runScrape({ trigger });
    } catch (err) {
      lastError = err;
      if (attempt < attempts) {
        const delay = baseDelayMs * 2 ** (attempt - 1);
        console.warn(`[scraper] attempt ${attempt}/${attempts} failed; retrying in ${delay}ms`);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}
