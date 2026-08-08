// Coupon format verified against live IRD data (GET /api/v1/public/winners):
// the API returns bare 12-digit strings, e.g. "007315254493", which the site
// renders grouped in threes ("007 315 254 493").
export const COUPON_DIGIT_LENGTH = 12;

// Whitelist: digits with optional single space / hyphen / dot separators.
const COUPON_INPUT_RE = /^\d(?:[\s.\-]?\d){0,23}$/;

/** Digits-only form used for storage and matching. */
export function normalizeCoupon(raw) {
  return String(raw ?? '').replace(/\D/g, '');
}

/** Human-friendly display form: groups of 3, matching how IRD prints them. */
export function formatCouponDisplay(raw) {
  const digits = normalizeCoupon(raw);
  if (!digits) return '';
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

/**
 * Validates a single user-submitted coupon.
 * Returns { ok, normalized, display, error }.
 */
export function validateCoupon(raw) {
  const input = String(raw ?? '').trim();

  if (!input) {
    return { ok: false, input, normalized: '', error: 'Coupon is empty.' };
  }
  if (input.length > 40) {
    return { ok: false, input: input.slice(0, 40), normalized: '', error: 'Coupon is too long.' };
  }
  if (!COUPON_INPUT_RE.test(input)) {
    return {
      ok: false,
      input,
      normalized: '',
      error: 'Only digits and spaces, hyphens or dots are allowed.',
    };
  }

  const normalized = normalizeCoupon(input);
  if (normalized.length !== COUPON_DIGIT_LENGTH) {
    return {
      ok: false,
      input,
      normalized: '',
      error: `Coupon must be ${COUPON_DIGIT_LENGTH} digits (got ${normalized.length}).`,
    };
  }

  return { ok: true, input, normalized, display: formatCouponDisplay(normalized), error: null };
}

/** Splits a pasted blob (newlines, commas, semicolons, tabs) into candidate coupons. */
export function splitCouponInput(text) {
  return String(text ?? '')
    .split(/[\n\r,;\t]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
