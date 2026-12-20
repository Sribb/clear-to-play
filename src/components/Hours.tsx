import { hourActions, hourReason, VERDICT_LABEL } from '../lib/describe'
import {
  GHSA_COOLING_RULE,
  GHSA_REST_RULE,
  GHSA_SOURCE,
  EPA_SCHOOLS_SOURCE,
  pollutantTip,
} from '../lib/guidance'
import { formatRange, shortHour } from '../lib/time'
import type { HourResult, HourVerdict } from '../lib/verdict'

export function VerdictPill({ verdict, big = false }: { verdict: HourVerdict; big?: boolean }) {
  return (
    <span className={`pill pill--${verdict} ${big ? 'pill--big' : ''}`}>
      <i className="shape" aria-hidden="true" />
      {VERDICT_LABEL[verdict]}
    </span>
  )
}

interface ListProps {
  hours: HourResult[]
  nowHour: number | null
}

export function Timeline({ hours, nowHour }: ListProps) {
  return (
    <ol className="timeline" style={{ gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))` }}>
      {hours.map((h) => {
        const past = nowHour !== null && h.hour < nowHour
        return (
          <li key={h.time} className={`tl tl--${h.verdict} ${past ? 'is-past' : ''}`}>
            <a href={`#h-${h.hour}`} aria-label={`${formatRange(h.hour, h.hour + 1)}: ${VERDICT_LABEL[h.verdict]}${past ? ', earlier today' : ''}`}>
              <span className="tl__bar">
                <i className="shape" aria-hidden="true" />
              </span>
              <span className="tl__label" aria-hidden="true">{shortHour(h.hour)}</span>
            </a>
          </li>
        )
      })}
    </ol>
  )
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="metric">
      <span className="metric__label">{label}</span>
      <span className="metric__value">{value}</span>
      {sub && <span className="metric__sub">{sub}</span>}
    </div>
  )
}

function HourCard({ h, past }: { h: HourResult; past: boolean }) {
  const tip = h.air && h.air.verdict !== 'go' ? pollutantTip(h.mainPollutant) : null
  return (
    <li id={`h-${h.hour}`} className={`hour hour--${h.verdict} ${past ? 'is-past' : ''}`}>
      <div className="hour__head">
        <h3 className="hour__time">
          {formatRange(h.hour, h.hour + 1)}
          {past && <span className="hour__past"> (earlier)</span>}
        </h3>
        <VerdictPill verdict={h.verdict} />
      </div>

      <div className="hour__metrics">
        <Metric
          label="Heat (WBGT est.)"
          value={h.wbgtF != null ? `${h.wbgtF.toFixed(1)}°F` : 'n/a'}
          sub={h.heat?.label}
        />
        <Metric
          label="Air quality (AQI)"
          value={h.aqi != null ? String(Math.round(h.aqi)) : 'n/a'}
          sub={h.air?.label}
        />
        <Metric
          label="Air temp"
          value={h.tempF != null ? `${Math.round(h.tempF)}°F` : 'n/a'}
          sub={h.rh != null ? `${Math.round(h.rh)}% humidity` : undefined}
        />
      </div>

      <p className="hour__reason">{hourReason(h)}</p>

      {h.verdict !== 'unknown' && (
        <ul className="hour__actions">
          {hourActions(h).map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      {(h.heat || h.air) && (
        <details className="hour__quote">
          <summary>What the official guidance says</summary>
          {h.heat && (
            <div className="quote">
              <p className="quote__src">
                Heat, WBGT {h.heat.range}°F.{' '}
                <a href={GHSA_SOURCE.url} target="_blank" rel="noreferrer">GHSA By-Law 2.67</a>
              </p>
              <blockquote>
                <p>{h.heat.quote}</p>
                {h.heat.football && <p>{h.heat.football}</p>}
                <p>{GHSA_REST_RULE}</p>
                {h.coolingStation && <p>{GHSA_COOLING_RULE}</p>}
              </blockquote>
            </div>
          )}
          {h.air && (
            <div className="quote">
              <p className="quote__src">
                Air, AQI {h.air.range} ({h.air.label}).{' '}
                <a href={EPA_SCHOOLS_SOURCE.url} target="_blank" rel="noreferrer">EPA guidance for schools</a>
              </p>
              <blockquote>
                {h.air.quote.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {tip && <p>{tip}</p>}
              </blockquote>
              {h.air.note && <p className="quote__note">{h.air.note}</p>}
            </div>
          )}
        </details>
      )}
    </li>
  )
}

export function HourList({ hours, nowHour }: ListProps) {
  return (
    <ol className="hours">
      {hours.map((h) => (
        <HourCard key={h.time} h={h} past={nowHour !== null && h.hour < nowHour} />
      ))}
    </ol>
  )
}
