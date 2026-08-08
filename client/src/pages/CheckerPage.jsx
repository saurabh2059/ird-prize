import { useMemo, useState } from 'react';
import { checkCoupons } from '../lib/api.js';
import {
  COUPON_DIGIT_LENGTH,
  drawPeriodLabel,
  formatCoupon,
  formatNpr,
  normalizeCoupon,
  splitCoupons,
  tierLabel,
} from '../lib/format.js';

const MAX_COUPONS = 100;

export default function CheckerPage() {
  const [text, setText] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [response, setResponse] = useState(null);

  const entered = useMemo(() => splitCoupons(text), [text]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (entered.length === 0) {
      setError('Please enter at least one coupon number.');
      return;
    }
    if (entered.length > MAX_COUPONS) {
      setError(`Please check at most ${MAX_COUPONS} coupons at a time.`);
      return;
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setError('The "from" date must be on or before the "to" date.');
      return;
    }

    setLoading(true);
    setResponse(null);
    try {
      // Trim/normalize for UX; the server validates and normalizes again.
      const data = await checkCoupons({
        coupons: entered.map((c) => normalizeCoupon(c) || c),
        dateFrom,
        dateTo,
      });
      setResponse(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setText('');
    setDateFrom('');
    setDateTo('');
    setResponse(null);
    setError('');
  }

  return (
    <>
      <section className="card">
        <h2>Check your coupon numbers</h2>
        <form onSubmit={handleSubmit}>
          <label htmlFor="coupons">Coupon numbers</label>
          <textarea
            id="coupons"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'007 315 254 493\n002928817811'}
            inputMode="numeric"
            autoComplete="off"
            spellCheck="false"
          />
          <p className="hint">
            One per line, or separated by commas. {COUPON_DIGIT_LENGTH} digits each; spaces and
            hyphens are fine. Up to {MAX_COUPONS} at once.
            {entered.length > 0 ? ` (${entered.length} entered)` : ''}
          </p>

          <div className="field-row">
            <div>
              <label htmlFor="dateFrom">From (optional)</label>
              <input
                id="dateFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="dateTo">To (optional)</label>
              <input
                id="dateTo"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
              />
            </div>
          </div>
          <p className="hint">
            Leave the dates empty to search every published draw. Dates are AD (English) and match
            the purchase period a draw covers.
          </p>

          <div className="actions">
            <button type="submit" disabled={loading}>
              {loading ? 'Checking…' : 'Check coupons'}
            </button>
            <button type="button" className="secondary" onClick={handleReset} disabled={loading}>
              Clear
            </button>
          </div>
        </form>

        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {response ? <Results response={response} /> : null}
    </>
  );
}

function Results({ response }) {
  const { results, totalChecked, totalWinners } = response;

  return (
    <section className="card" aria-live="polite">
      <h2>Results</h2>
      <p className="summary">
        Checked <strong>{totalChecked}</strong>{' '}
        {totalChecked === 1 ? 'coupon' : 'coupons'} —{' '}
        <strong>{totalWinners}</strong> matched a published winner.
      </p>

      {results.map((result, index) => (
        <ResultCard key={`${result.input}-${index}`} result={result} />
      ))}
    </section>
  );
}

function ResultCard({ result }) {
  const label =
    result.status === 'winner'
      ? 'Winner — this coupon is on the published list'
      : result.status === 'no_match'
        ? 'No prize found for this coupon'
        : 'Could not check this entry';

  return (
    <article className={`result result--${result.status}`}>
      {/* All values are rendered as text by React, never as HTML. */}
      <div className="result__coupon">{result.coupon || formatCoupon(result.input) || result.input}</div>
      <div className="result__status">{label}</div>

      {result.status === 'invalid' ? <p className="hint">{result.error}</p> : null}

      {result.matches.map((match, i) => (
        <div className="result__detail" key={i}>
          <span className={`badge badge--${match.prizeTier}`}>{tierLabel(match.prizeTier)}</span>{' '}
          <strong>{formatNpr(match.prizeAmount)}</strong>
          <div className="muted small">
            Draw period: {drawPeriodLabel(match.draw)}
            {match.draw?.announcedDateBS ? ` · Announced ${match.draw.announcedDateBS}` : ''}
            {match.winnerRank ? ` · Winner #${match.winnerRank}` : ''}
          </div>
          <div className="muted small">
            Verify and claim through IRD&apos;s official process before treating this as final.
          </div>
        </div>
      ))}
    </article>
  );
}
