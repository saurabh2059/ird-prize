import axios from 'axios';
import { config } from '../config.js';
import { normalizeCoupon, formatCouponDisplay, COUPON_DIGIT_LENGTH } from '../utils/coupon.js';

/**
 * SOURCE INVESTIGATION NOTES (recorded 2026-08-08)
 * ------------------------------------------------
 * https://prize.ird.gov.np/ is a Vite/React SPA. The initial HTML contains only
 * <title> and #root, so axios+cheerio alone cannot see any winner data.
 *
 * Reading the built bundle (/assets/index-*.js) revealed the client's own data
 * layer rather than requiring a headed browser:
 *
 *   const A0 = "";                       // same-origin
 *   const P0 = `${A0}/api/v1`;           // API base
 *   GET  /api/v1/public/fiscal-years
 *   GET  /api/v1/public/winners?limit&offset&fiscal_year_code&category_id&from&to
 *   POST /api/v1/public/claims           (claim submission - not used here)
 *   POST /api/v1/public/enrollments      (manual bill entry - not used here)
 *
 * GET /api/v1/public/winners is public, unauthenticated JSON. Confirmed live:
 *   { limit, offset, total_draws, has_more, fiscal_years[], categories[], draws[] }
 *   draws[]  : draw_id, category_title_en/ne, draw_type, title_en/ne,
 *              eligible_from, eligible_to, published_at, claim_deadline,
 *              claim_open, winners[]
 *   winners[]: winner_rank, prize_fiscal_year_code, prize_coupon_number
 *
 * Real data as of the first draw (FY 2083-84):
 *   "Bumper Prize" draw -> 1 winner  (e.g. 007315254493)
 *   "Daily Prize"  draw -> 15 winners
 *   eligible_from 2026-07-17 / eligible_to 2026-07-31 == Shrawan 1-15, 2083 (BS)
 *
 * Coupon numbers arrive as bare 12-digit strings; the UI groups them in threes
 * ("007 315 254 493"). We store digits-only + a grouped display form.
 *
 * `from`/`to` query params filter by AD date and work (verified: an out-of-range
 * window returns total_draws: 0), but we always fetch everything and filter
 * locally so a param rename upstream cannot silently hide draws.
 */

export const API_PATHS = {
  fiscalYears: '/api/v1/public/fiscal-years',
  winners: '/api/v1/public/winners',
};

const PAGE_SIZE = 50;
const MAX_PAGES = 40;

export class SourceStructureError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'SourceStructureError';
    this.details = details;
  }
}

function client() {
  return axios.create({
    baseURL: config.ird.baseUrl,
    timeout: 20_000,
    headers: {
      Accept: 'application/json',
      'User-Agent': config.ird.userAgent,
    },
    // Never follow a redirect into an HTML page and try to parse it as JSON.
    maxRedirects: 2,
    validateStatus: (s) => s >= 200 && s < 300,
  });
}

/** Bumper vs regular, inferred from the category the source assigns. */
export function classifyTier(draw) {
  const haystack = `${draw?.category_title_en || ''} ${draw?.title_en || ''}`.toLowerCase();
  if (haystack.includes('bumper')) return 'bumper';
  return 'regular';
}

/**
 * Normalizes one raw API draw into our shape.
 * Throws SourceStructureError when required fields are missing so the scrape
 * fails loudly instead of storing an empty period.
 */
export function mapDraw(raw, { sourceUrl }) {
  if (!raw || typeof raw !== 'object') {
    throw new SourceStructureError('Draw entry is not an object', { raw });
  }

  const drawId = raw.draw_id;
  if (!drawId || typeof drawId !== 'string') {
    throw new SourceStructureError('Draw is missing draw_id', { keys: Object.keys(raw) });
  }
  if (!raw.eligible_from || !raw.eligible_to) {
    throw new SourceStructureError('Draw is missing eligible_from/eligible_to', {
      drawId,
      keys: Object.keys(raw),
    });
  }
  if (!Array.isArray(raw.winners)) {
    throw new SourceStructureError('Draw is missing a winners array', { drawId });
  }

  const tier = classifyTier(raw);

  const winners = [];
  const seen = new Set();
  for (const w of raw.winners) {
    const couponRaw = w?.prize_coupon_number;
    const normalized = normalizeCoupon(couponRaw);

    if (!normalized) {
      throw new SourceStructureError('Winner has no usable coupon number', {
        drawId,
        winner: w,
      });
    }
    if (normalized.length !== COUPON_DIGIT_LENGTH) {
      // Loud warning, but keep the record: length could legitimately change.
      console.warn(
        `[scraper] Unexpected coupon length ${normalized.length} (expected ${COUPON_DIGIT_LENGTH}) in draw ${drawId}`
      );
    }
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    winners.push({
      couponNormalized: normalized,
      couponDisplay: formatCouponDisplay(couponRaw),
      prizeTier: tier,
      winnerRank: Number.isFinite(Number(w?.winner_rank)) ? Number(w.winner_rank) : null,
      fiscalYearCode: typeof w?.prize_fiscal_year_code === 'string' ? w.prize_fiscal_year_code : '',
    });
  }

  return {
    sourceDrawId: drawId,
    titleEn: String(raw.title_en || ''),
    titleNe: String(raw.title_ne || ''),
    categoryTitleEn: String(raw.category_title_en || ''),
    categoryTitleNe: String(raw.category_title_ne || ''),
    drawType: String(raw.draw_type || ''),
    eligibleFrom: raw.eligible_from,
    eligibleTo: raw.eligible_to,
    publishedAt: raw.published_at || null,
    claimDeadline: raw.claim_deadline || null,
    claimOpen: raw.claim_open === true,
    fiscalYearCode: winners[0]?.fiscalYearCode || '',
    tier,
    winners,
    sourceUrl,
  };
}

/** Fetches every draw from the public JSON API, paging until exhausted. */
export async function fetchDrawsFromApi() {
  const http = client();
  const sourceUrl = `${config.ird.baseUrl}${API_PATHS.winners}`;
  const draws = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data } = await http.get(API_PATHS.winners, {
      params: { limit: PAGE_SIZE, offset },
    });

    if (!data || typeof data !== 'object') {
      throw new SourceStructureError('Winners endpoint did not return a JSON object');
    }
    if (!Array.isArray(data.draws)) {
      throw new SourceStructureError('Winners response has no "draws" array', {
        keys: Object.keys(data),
      });
    }

    for (const raw of data.draws) {
      draws.push(mapDraw(raw, { sourceUrl }));
    }

    if (data.has_more !== true || data.draws.length === 0) break;
    offset += PAGE_SIZE;
  }

  return { draws, strategy: 'json-api', sourceUrl };
}

/**
 * Fallback: render the SPA headlessly and read the JSON the page itself fetched.
 * Only used if the direct API call fails and the operator opts in, since it is
 * far slower and heavier on the government server.
 */
export async function fetchDrawsWithPlaywright() {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    throw new Error('Playwright fallback requested but the package is not installed.');
  }

  const sourceUrl = `${config.ird.baseUrl}/`;
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ userAgent: config.ird.userAgent });
    const page = await context.newPage();

    const payloads = [];
    page.on('response', async (res) => {
      if (!res.url().includes(API_PATHS.winners)) return;
      try {
        payloads.push(await res.json());
      } catch {
        /* ignore non-JSON */
      }
    });

    await page.goto(sourceUrl, { waitUntil: 'networkidle', timeout: 45_000 });
    await page.waitForTimeout(2_000);

    const rawDraws = payloads.flatMap((p) => (Array.isArray(p?.draws) ? p.draws : []));
    if (rawDraws.length === 0) {
      throw new SourceStructureError(
        'Playwright fallback saw no winner payloads - the site structure likely changed.'
      );
    }

    const byId = new Map();
    for (const raw of rawDraws) {
      const mapped = mapDraw(raw, { sourceUrl });
      byId.set(mapped.sourceDrawId, mapped);
    }
    return { draws: [...byId.values()], strategy: 'playwright', sourceUrl };
  } finally {
    await browser.close();
  }
}

/** Primary entry point: JSON API first, optional Playwright fallback. */
export async function fetchDraws() {
  try {
    return await fetchDrawsFromApi();
  } catch (err) {
    console.error(`[scraper] JSON API strategy failed: ${err.message}`);
    if (!config.scrape.enablePlaywrightFallback) throw err;
    console.warn('[scraper] Falling back to Playwright rendering...');
    return await fetchDrawsWithPlaywright();
  }
}
