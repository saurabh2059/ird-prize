# Nepal IRD Taxpayer Incentive Prize Coupon Checker

An **independent, unofficial** MERN app for checking whether coupon numbers from Nepal's
Taxpayer Incentive Gift Programme (करदाता प्रोत्साहन उपहार कार्यक्रम) appear on a published
winners list, and for browsing full winner lists by draw or date range.

Not affiliated with the Inland Revenue Department. Official results: <https://prize.ird.gov.np/>

---

## Source investigation findings

This section documents what was actually found on the source site, since the scraper strategy
depends entirely on it.

### The site is a client-rendered SPA

`GET https://prize.ird.gov.np/` returns only a shell — `<title>`, a viewport meta, `#root`, and a
Vite bundle. There is **no static HTML table**, so `axios` + `cheerio` alone finds nothing.

### A public JSON API exists — no browser required

Rather than driving a headed browser, the shipped bundle (`/assets/index-*.js`) was read directly.
It contains the app's own data layer:

```js
const A0 = "";                 // same-origin
const P0 = `${A0}/api/v1`;     // API base
```

Endpoints referenced by the client:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/public/fiscal-years` | Fiscal-year list |
| `GET` | `/api/v1/public/winners` | **Winner/draw data (what we use)** |
| `POST` | `/api/v1/public/claims` | Prize claim submission (not used) |
| `POST` | `/api/v1/public/enrollments` | Manual cash-bill entry (not used) |

`GET /api/v1/public/winners` is **public and unauthenticated** — no session, cookie, CSRF token or
Turnstile challenge is required. Query params: `limit`, `offset`, `fiscal_year_code`,
`category_id`, `from`, `to`.

Response shape (verified live):

```jsonc
{
  "limit": 50, "offset": 0, "total_draws": 2, "has_more": false,
  "fiscal_years": [ { "fiscal_year_code": "2083-84", "winner_count": 16 } ],
  "categories":   [ { "category_id": "...", "title_en": "Bumper Prize", "title_ne": "बम्पर पुरस्कार" } ],
  "draws": [
    {
      "draw_id": "draw_3dcfe800...",
      "category_title_en": "Bumper Prize",
      "title_en": "Bumper Winner Consumer Selection for the period of Shrawan 1 to 15",
      "draw_type": "GENERAL",
      "eligible_from": "2026-07-17",
      "eligible_to": "2026-07-31",
      "published_at": "2026-08-07T09:27:46+05:45",
      "claim_deadline": "2026-08-22T09:27:46+05:45",
      "claim_open": true,
      "winners": [
        { "winner_rank": 1, "prize_fiscal_year_code": "2083-84", "prize_coupon_number": "007315254493" }
      ]
    }
  ]
}
```

**Because a clean JSON endpoint exists, the scraper calls it directly server-side.** Playwright is
kept only as an opt-in fallback (`ENABLE_PLAYWRIGHT_FALLBACK=true`) that renders the SPA and
captures the same payload from the network, for the day the direct call stops working.

### Real data as of the first draw (FY 2083-84)

- **Bumper Prize** draw → 1 winner (e.g. `007315254493`)
- **Daily Prize** draw → 15 winners
- Both cover `eligible_from: 2026-07-17` → `eligible_to: 2026-07-31`

### Coupon format — verified, not assumed

The API returns **bare 12-digit strings** (`"007315254493"`); the site displays them grouped in
threes (`007 315 254 493`). This matches the hypothesised format. We store digits-only
(`couponNormalized`) for matching plus a grouped `couponDisplay`. A coupon whose length differs
from 12 is still stored, but logs a loud warning rather than being dropped.

### Dates: BS vs AD

The API returns **AD** ISO dates, but the site labels periods in **Bikram Sambat**. Conversion was
verified against the real draw using `nepali-datetime`:

| AD | BS | Site label |
| --- | --- | --- |
| `2026-07-17` | Shrawan 1, 2083 | "…period of Shrawan 1 to 15" |
| `2026-07-31` | Shrawan 15, 2083 | ✔ matches |

Both are stored: AD `Date`s power the user-facing range filter, BS strings are shown as published.
Calendar days are anchored to **UTC midnight** (they are civil dates, not instants) so a stored day
always reads back as the published day regardless of server timezone.

### Failing loudly

`mapDraw()` throws a `SourceStructureError` if `draw_id`, the eligibility window, or the `winners`
array is missing, and a scrape returning zero draws is recorded as `no_new_data` with an error —
never a silent "success" that wipes out stored winners.

---

## Architecture

```
server/   Express API + Mongoose models + scraper + cron
client/   React (Vite) SPA — checker, winners browser, about
```

**Checks are always a database lookup, never a live scrape.** A scheduled job mirrors the official
list into MongoDB; user requests only query that store.

### Data model

- **Draw** — `sourceDrawId` (unique), `periodStartBS`/`periodEndBS`, `periodStartAD`/`periodEndAD`,
  `announcedDateBS`/`announcedDateAD`, `claimDeadlineBS`/`claimDeadlineAD`, `claimOpen`,
  titles (EN/NE), `fiscalYearCode`, `sourceUrl`, `scrapedAt`
- **Winner** — `draw` (ref), `couponNormalized` (indexed; unique with `draw`), `couponDisplay`,
  `prizeTier` (`bumper` | `regular`), `prizeAmount`, `winnerRank`, `fiscalYearCode`
- **ScrapeLog** — `runAt`, `status` (`success` | `failure` | `no_new_data`), `winnersFound`,
  `drawsFound`, `strategy`, `trigger`, `durationMs`, `errorMessage`

> `prizeAmount` is not published in the API payload — it comes from the programme rules
> (NPR 10,00,000 bumper / NPR 1,00,000 regular) and is configurable via
> `PRIZE_AMOUNT_BUMPER` / `PRIZE_AMOUNT_REGULAR`.

### API

| Method | Endpoint | Notes |
| --- | --- | --- |
| `POST` | `/api/check` | `{ coupons: string[], dateFrom?, dateTo? }` — max 100/request, 20 req/min per IP |
| `GET` | `/api/draws` | Draw list with winner counts, for pickers |
| `GET` | `/api/winners?drawId=` or `?from=&to=` | Full winner list for a period |
| `GET` | `/api/status` | Last-scraped timestamp and counts |
| `POST` | `/api/admin/rescrape` | Bearer token + 15-min cooldown |

---

## Setup

Requires Node 20+ and MongoDB.

```bash
# Backend
cd server
npm install
cp .env.example .env          # set MONGODB_URI and ADMIN_TOKEN
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # generate ADMIN_TOKEN
npm run scrape                # populate the database once
npm run dev                   # http://localhost:4000

# Frontend (separate terminal)
cd client
npm install
npm run dev                   # http://localhost:5173 (proxies /api to :4000)
```

No MongoDB installed? `npm run dev:memory` boots the API against a throwaway in-memory MongoDB and
performs one real scrape. Data is lost on exit — development only.

```bash
cd server && npm test         # unit tests: normalization, validation, BS/AD, source mapping
```

### Scheduling

`node-cron` runs on `SCRAPE_CRON` (default: twice daily, `Asia/Kathmandu`) with retry and
exponential backoff, because the government does not publish at a fixed hour. Scrapes are
idempotent — re-running upserts by `sourceDrawId` and `couponNormalized` instead of duplicating,
and winners removed upstream are removed locally. Set `ENABLE_CRON=false` to disable.

---

## Security & privacy

- **Scraping is server-side only** — no anonymous client can trigger it.
- **Strict input validation** — coupons must match a digits-plus-separators whitelist and normalize
  to exactly 12 digits. Non-string input (e.g. `{"$ne": null}`) is rejected before any query, and
  all queries use Mongoose methods with typed values — never string concatenation.
- **Rate limiting** — 20/min on `/api/check`, 120/min on reads, 5 per 15 min on admin, plus a
  server-side rescrape cooldown.
- **Admin auth** — bearer token from `ADMIN_TOKEN`, compared in constant time.
- **No lookup history** — submitted coupons are validated, matched, and discarded. A coupon traces
  back to a specific purchase, so lookups are private by default; only ephemeral in-memory
  rate-limit counters exist.
- **Secure headers** via `helmet`: CSP (`frame-ancestors 'none'`, `object-src 'none'`), HSTS in
  production, `nosniff`, `Referrer-Policy: no-referrer`.
- **HTTPS enforced in production**; a strict CORS allowlist returns 403 for unknown origins.
- **Scraped text is untrusted** — React renders all values as text, never `dangerouslySetInnerHTML`.
- Secrets live in env vars; `.env` is git-ignored and only `.env.example` is committed.

## Disclaimer

Unofficial and not affiliated with, endorsed by, or operated by the Inland Revenue Department or
the Government of Nepal. A match here is not a prize confirmation — the official list at
<https://prize.ird.gov.np/> is authoritative, and prize claims must go through IRD's official
process within their stated deadline.
# ird-prize
