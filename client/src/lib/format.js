export const COUPON_DIGIT_LENGTH = 12;

/** Splits pasted text into candidate coupons (newlines, commas, semicolons, tabs). */
export function splitCoupons(text) {
  return String(text ?? '')
    .split(/[\n\r,;\t]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Client-side convenience normalization. The server re-validates regardless. */
export function normalizeCoupon(raw) {
  return String(raw ?? '').replace(/\D/g, '');
}

export function formatCoupon(raw) {
  const digits = normalizeCoupon(raw);
  if (!digits) return '';
  return digits.replace(/(\d{3})(?=\d)/g, '$1 ').trim();
}

export function formatNpr(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '';
  return `NPR ${amount.toLocaleString('en-IN')}`;
}

export function formatAd(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatTimestamp(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Describes a draw period using the BS labels the government published. */
export function drawPeriodLabel(draw) {
  if (!draw) return '';
  if (draw.periodStartBS && draw.periodEndBS) {
    return `${draw.periodStartBS} – ${draw.periodEndBS} (BS)`;
  }
  return `${formatAd(draw.periodStartAD)} – ${formatAd(draw.periodEndAD)}`;
}

export const tierLabel = (tier) => (tier === 'bumper' ? 'Bumper prize' : 'Regular prize');
