import { useEffect, useState } from 'react';
import { fetchDraws, fetchWinners } from '../lib/api.js';
import { drawPeriodLabel, formatAd, formatNpr, tierLabel } from '../lib/format.js';

export default function WinnersPage() {
  const [draws, setDraws] = useState([]);
  const [drawId, setDrawId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await fetchDraws();
        if (!active) return;
        setDraws(list);
        const initial = await fetchWinners({});
        if (active) setData(initial);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function load(params) {
    setLoading(true);
    setError('');
    try {
      setData(await fetchWinners(params));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!drawId && from && to && from > to) {
      setError('The "from" date must be on or before the "to" date.');
      return;
    }
    load(drawId ? { drawId } : { from, to });
  }

  function handleReset() {
    setDrawId('');
    setFrom('');
    setTo('');
    load({});
  }

  return (
    <>
      <section className="card">
        <h2>Browse published winners</h2>
        <form onSubmit={handleSubmit}>
          <label htmlFor="draw">Draw</label>
          <select id="draw" value={drawId} onChange={(e) => setDrawId(e.target.value)}>
            <option value="">All draws (or use a date range)</option>
            {draws.map((d) => (
              <option key={d.id} value={d.id}>
                {d.categoryTitleEn || 'Draw'} — {drawPeriodLabel(d)} ({d.winnerCount})
              </option>
            ))}
          </select>

          <div className="field-row">
            <div>
              <label htmlFor="from">From</label>
              <input
                id="from"
                type="date"
                value={from}
                disabled={Boolean(drawId)}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="to">To</label>
              <input
                id="to"
                type="date"
                value={to}
                disabled={Boolean(drawId)}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          </div>
          <p className="hint">Pick a specific draw, or filter by the AD purchase-period dates.</p>

          <div className="actions">
            <button type="submit" disabled={loading}>
              {loading ? 'Loading…' : 'Show winners'}
            </button>
            <button type="button" className="secondary" onClick={handleReset} disabled={loading}>
              Reset
            </button>
          </div>
        </form>

        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <section className="card" aria-live="polite">
        {loading && !data ? <p className="muted">Loading winners…</p> : null}

        {data && data.draws.length === 0 ? (
          <p className="muted">No draws published for that selection yet.</p>
        ) : null}

        {data?.draws.map((draw) => (
          <div className="draw-block" key={draw.id}>
            <div className="draw-block__head">
              <h3 className="draw-block__title">
                {draw.categoryTitleEn || 'Draw'} — {drawPeriodLabel(draw)}
              </h3>
              <p className="draw-block__meta">
                {draw.titleNe ? `${draw.titleNe} · ` : ''}
                Purchases {formatAd(draw.periodStartAD)} to {formatAd(draw.periodEndAD)}
                {draw.announcedDateBS ? ` · Announced ${draw.announcedDateBS}` : ''}
                {draw.claimDeadlineBS ? ` · Claim by ${draw.claimDeadlineBS}` : ''}
              </p>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">#</th>
                    <th scope="col">Coupon number</th>
                    <th scope="col">Prize</th>
                    <th scope="col">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {draw.winners.map((w) => (
                    <tr key={w.id}>
                      <td>{w.winnerRank ?? '—'}</td>
                      <td className="coupon">{w.coupon}</td>
                      <td>
                        <span className={`badge badge--${w.prizeTier}`}>{tierLabel(w.prizeTier)}</span>
                      </td>
                      <td>{formatNpr(w.prizeAmount) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {data && data.totalWinners > 0 ? (
          <p className="muted small">
            {data.totalWinners} winners shown. Mirrored from the official IRD list — verify there
            before claiming.
          </p>
        ) : null}
      </section>
    </>
  );
}
