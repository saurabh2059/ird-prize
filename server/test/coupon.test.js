import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeCoupon,
  formatCouponDisplay,
  validateCoupon,
  splitCouponInput,
} from '../src/utils/coupon.js';
import { parseSourceDate, adToBsLabel, parseFilterDate } from '../src/utils/nepaliDate.js';
import { classifyTier, mapDraw, SourceStructureError } from '../src/services/irdSource.js';

test('normalizeCoupon strips every separator', () => {
  assert.equal(normalizeCoupon('007 315 254 493'), '007315254493');
  assert.equal(normalizeCoupon('007-315-254-493'), '007315254493');
  assert.equal(normalizeCoupon('  007.315.254.493 '), '007315254493');
});

test('formatCouponDisplay groups digits in threes like the IRD site', () => {
  assert.equal(formatCouponDisplay('007315254493'), '007 315 254 493');
});

test('validateCoupon accepts real coupon formats', () => {
  for (const input of ['007315254493', '007 315 254 493', '007-315-254-493']) {
    const r = validateCoupon(input);
    assert.equal(r.ok, true, `expected ${input} to be valid`);
    assert.equal(r.normalized, '007315254493');
  }
});

test('validateCoupon rejects junk, wrong length and injection attempts', () => {
  const bad = ['', 'abc', '123', '0073152544931234567', '007315254493; drop', '{"$ne":null}'];
  for (const input of bad) {
    assert.equal(validateCoupon(input).ok, false, `expected ${input} to be rejected`);
  }
});

test('splitCouponInput handles newlines and commas', () => {
  assert.deepEqual(splitCouponInput('111111111111\n222222222222, 333333333333'), [
    '111111111111',
    '222222222222',
    '333333333333',
  ]);
});

test('BS conversion matches the real Shrawan 1-15, 2083 draw', () => {
  assert.equal(adToBsLabel(parseSourceDate('2026-07-17')), 'Shrawan 1, 2083');
  assert.equal(adToBsLabel(parseSourceDate('2026-07-31')), 'Shrawan 15, 2083');
});

test('parseSourceDate keeps calendar days stable in UTC', () => {
  assert.equal(parseSourceDate('2026-07-17').toISOString(), '2026-07-17T00:00:00.000Z');
  assert.equal(parseSourceDate(''), null);
});

test('parseFilterDate rejects non ISO input and supports end-of-day', () => {
  assert.equal(parseFilterDate('17/07/2026'), null);
  assert.equal(parseFilterDate('2026-07-17').toISOString(), '2026-07-17T00:00:00.000Z');
  assert.equal(parseFilterDate('2026-07-17', { endOfDay: true }).toISOString(), '2026-07-17T23:59:59.999Z');
});

test('classifyTier separates bumper from regular', () => {
  assert.equal(classifyTier({ category_title_en: 'Bumper Prize' }), 'bumper');
  assert.equal(classifyTier({ category_title_en: 'Daily Prize' }), 'regular');
});

test('mapDraw normalizes a real API payload', () => {
  const mapped = mapDraw(
    {
      draw_id: 'draw_abc',
      category_title_en: 'Bumper Prize',
      title_en: 'Bumper Winner Consumer Selection for the period of Shrawan 1 to 15',
      eligible_from: '2026-07-17',
      eligible_to: '2026-07-31',
      published_at: '2026-08-07T09:27:46.293223+05:45',
      claim_open: true,
      winners: [{ winner_rank: 1, prize_fiscal_year_code: '2083-84', prize_coupon_number: '007315254493' }],
    },
    { sourceUrl: 'https://prize.ird.gov.np/api/v1/public/winners' }
  );

  assert.equal(mapped.sourceDrawId, 'draw_abc');
  assert.equal(mapped.tier, 'bumper');
  assert.equal(mapped.winners.length, 1);
  assert.equal(mapped.winners[0].couponNormalized, '007315254493');
  assert.equal(mapped.winners[0].couponDisplay, '007 315 254 493');
});

test('mapDraw throws loudly when the source structure changes', () => {
  assert.throws(() => mapDraw({ winners: [] }, { sourceUrl: 'x' }), SourceStructureError);
  assert.throws(
    () => mapDraw({ draw_id: 'd', eligible_from: '2026-07-17', eligible_to: '2026-07-31' }, { sourceUrl: 'x' }),
    SourceStructureError
  );
});

test('parseFilterDate rejects impossible calendar dates', () => {
  assert.equal(parseFilterDate('2026-13-99'), null);
  assert.equal(parseFilterDate('2026-02-30'), null);
  assert.equal(parseFilterDate('2026-00-10'), null);
  assert.notEqual(parseFilterDate('2024-02-29'), null); // real leap day
});
