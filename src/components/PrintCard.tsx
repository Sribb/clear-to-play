import { hourActions, VERDICT_LABEL } from '../lib/describe'
import { EPA_SCHOOLS_SOURCE, GHSA_SOURCE } from '../lib/guidance'
import { formatDate, formatRange } from '../lib/time'
import type { HourResult } from '../lib/verdict'

interface Props {
  placeLabel: string
  date: string
  from: number
  to: number
  summary: string
  hours: HourResult[]
  url: string
}

/** A one-page card for a clipboard or a gym door. Only shown when printing. */
export function PrintCard({ placeLabel, date, from, to, summary, hours, url }: Props) {
  return (
    <section className="print-card" aria-hidden="true">
      <header className="pc__head">
        <p className="pc__brand">Clear to Play daily card</p>
        <h1 className="pc__place">{placeLabel}</h1>
        <p className="pc__date">
          {formatDate(date)}, {formatRange(from, to)} (local time)
        </p>
      </header>
      <p className="pc__summary">{summary}</p>
      <table className="pc__table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Verdict</th>
            <th>WBGT est.</th>
            <th>AQI</th>
            <th>What to do</th>
          </tr>
        </thead>
        <tbody>
          {hours.map((h) => (
            <tr key={h.time} className={`pc--${h.verdict}`}>
              <td>{formatRange(h.hour, h.hour + 1)}</td>
              <td className="pc__verdict">{VERDICT_LABEL[h.verdict]}</td>
              <td>{h.wbgtF != null ? `${h.wbgtF.toFixed(1)}°F` : 'n/a'}</td>
              <td>{h.aqi != null ? `${Math.round(h.aqi)} ${h.air?.label ?? ''}` : 'n/a'}</td>
              <td>{hourActions(h).join('. ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="pc__foot">
        <p>
          Forecast estimates, not measurements. Use an on-site WBGT meter and follow your school or district policy.
          No lightning or storm checks.
        </p>
        <p>
          Heat: {GHSA_SOURCE.title}, {GHSA_SOURCE.url}. Air: {EPA_SCHOOLS_SOURCE.title}, {EPA_SCHOOLS_SOURCE.url}.
          Weather and air data by Open-Meteo.com.
        </p>
        <p>Live version: {url}</p>
      </footer>
    </section>
  )
}
