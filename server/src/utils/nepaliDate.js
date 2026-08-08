import NepaliDate from 'nepali-datetime';

/**
 * The IRD API publishes eligibility windows as AD (ISO "YYYY-MM-DD") dates but
 * the site labels them in Bikram Sambat ("Shrawan 1 to 15"). We store both:
 * AD for range filtering, BS for display fidelity.
 *
 * Verified against the real Shrawan 1-15, 2083 draw:
 *   2026-07-17 -> Shrawan 1, 2083
 *   2026-07-31 -> Shrawan 15, 2083
 */

const NEPAL_OFFSET_MINUTES = 5 * 60 + 45;

/** Parses an IRD date-ish value ("YYYY-MM-DD" or ISO datetime) into a Date, or null. */
export function parseSourceDate(value) {
  if (!value) return null;
  const raw = String(value).trim();

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnly) {
    // Calendar days (eligibility windows, filter inputs) are anchored to UTC
    // midnight. They are civil dates, not instants, so keeping them offset-free
    // means the stored day always reads back as the published day.
    const [, y, m, d] = dateOnly;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    // Reject impossible dates like 2026-13-99, which Date.UTC would roll over.
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return null;
    }
    return parsed;
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Converts an AD Date to a BS label like "Shrawan 1, 2083". Returns '' on failure. */
export function adToBsLabel(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  try {
    // Read the calendar day as it is in Nepal, then convert that civil date.
    const nepalMs = date.getTime() + NEPAL_OFFSET_MINUTES * 60_000;
    const shifted = new Date(nepalMs);
    const bs = NepaliDate.fromEnglishDate(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate()
    );
    return bs.format('MMMM D, YYYY');
  } catch {
    return '';
  }
}

/** Parses a user-supplied AD date string for range filters. Returns null if invalid. */
export function parseFilterDate(value, { endOfDay = false } = {}) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const base = parseSourceDate(raw);
  if (!base) return null;
  if (endOfDay) return new Date(base.getTime() + 24 * 60 * 60 * 1000 - 1);
  return base;
}
