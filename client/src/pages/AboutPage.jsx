const OFFICIAL_URL = 'https://prize.ird.gov.np/';

export default function AboutPage() {
  return (
    <>
      <section className="card">
        <h2>About this tool</h2>
        <p>
          This is a free, independent tool for checking whether a coupon number from the Nepal
          Inland Revenue Department&apos;s Taxpayer Incentive Gift Programme (करदाता प्रोत्साहन
          उपहार कार्यक्रम) appears on a published winners list.
        </p>
        <p>
          It exists because the official results are published as separate lists every fortnight,
          which is tedious to scan by hand — especially if you have several coupons.
        </p>
      </section>

      <section className="card">
        <h2>Disclaimer</h2>
        <ul className="spaced">
          <li>
            <strong>
              This site is unofficial and is not affiliated with, endorsed by, or operated by the
              Inland Revenue Department or the Government of Nepal.
            </strong>
          </li>
          <li>
            The official results are published at{' '}
            <a href={OFFICIAL_URL} target="_blank" rel="noreferrer noopener">
              prize.ird.gov.np
            </a>
            . That site is always the authoritative source.
          </li>
          <li>
            A match here is <em>not</em> a prize confirmation. Prize claims must still go through
            IRD&apos;s official process, within their stated claim deadline.
          </li>
          <li>
            Data here is a periodic copy of the official list and may be out of date or incomplete
            if the source changes. The last update time is shown in the footer.
          </li>
          <li>No warranty is given. Please verify anything important against the official site.</li>
        </ul>
      </section>

      <section className="card">
        <h2>How the programme works</h2>
        <ul className="spaced">
          <li>
            Coupons come from QR-code digital payments at PAN-registered businesses (issued
            automatically), or from manually submitting cash-purchase bill details.
          </li>
          <li>
            Draws are held roughly every 15 days, each covering the previous fortnight of purchases.
          </li>
          <li>
            Each draw publishes one bumper winner and a set of regular winners. Amounts shown here
            reflect the programme&apos;s published prize structure.
          </li>
          <li>
            Periods are announced in Bikram Sambat. We show the BS labels as published, and also
            let you filter by AD dates.
          </li>
        </ul>
      </section>

      <section className="card">
        <h2>Your privacy</h2>
        <ul className="spaced">
          <li>
            Coupon numbers you check are <strong>not stored</strong>. They are validated, matched
            against the winners database, and discarded with the request.
          </li>
          <li>
            We do not build a history of which coupons were looked up, and we do not link lookups to
            you. A coupon traces back to a specific purchase, so lookups are treated as private.
          </li>
          <li>
            Only ephemeral, in-memory request counters are kept per IP to prevent abuse.
          </li>
        </ul>
      </section>

      <section className="card">
        <h2>Where the data comes from</h2>
        <p className="small muted">
          Winner lists are read on a schedule from the public results feed behind{' '}
          <a href={OFFICIAL_URL} target="_blank" rel="noreferrer noopener">
            prize.ird.gov.np
          </a>{' '}
          and stored locally, so your checks are instant and the government&apos;s server is not hit
          on every lookup. Nothing you type is ever sent to IRD.
        </p>
      </section>
    </>
  );
}
