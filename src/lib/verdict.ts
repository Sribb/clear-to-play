import {
  airBand,
  heatBand,
  needsCoolingStation,
  type AirBand,
  type HeatBand,
  type Pollutant,
  type Verdict,
} from './guidance'
import { formatHour, formatRange } from './time'

export type HourVerdict = Verdict | 'unknown'
export type Cause = 'heat' | 'air'

export interface HourInput {
  /** Local time from the forecast, like "2026-12-21T14:00". */
  time: string
  /** Local hour, 0 to 23. The block runs from this hour to the next. */
  hour: number
  wbgtF: number | null
  tempF: number | null
  rh: number | null
  aqi: number | null
  mainPollutant: Pollutant | null
}

export interface HourResult extends HourInput {
  heat: HeatBand | null
  air: AirBand | null
  verdict: HourVerdict
  /** Which guidance set the verdict. Empty when the verdict is go. */
  causes: Cause[]
  /** GHSA 2.67(h): cooling supplies needed when WBGT is over 86. */
  coolingStation: boolean
}

export interface Segment {
  start: number
  end: number
  verdict: HourVerdict
  causes: Cause[]
}

const RANK: Record<Verdict, number> = { go: 0, modify: 1, indoors: 2 }

export const worse = (a: Verdict, b: Verdict): Verdict => (RANK[b] > RANK[a] ? b : a)

/** One hour: the stricter of the heat and air verdicts wins. */
export function evaluateHour(h: HourInput): HourResult {
  const heat = h.wbgtF == null ? null : heatBand(h.wbgtF)
  const air = h.aqi == null ? null : airBand(h.aqi)
  const known: { cause: Cause; verdict: Verdict }[] = []
  if (heat) known.push({ cause: 'heat', verdict: heat.verdict })
  if (air) known.push({ cause: 'air', verdict: air.verdict })

  let verdict: HourVerdict = 'unknown'
  let causes: Cause[] = []
  if (known.length > 0) {
    const v = known.map((k) => k.verdict).reduce(worse)
    verdict = v
    causes = v === 'go' ? [] : known.filter((k) => k.verdict === v).map((k) => k.cause)
  }
  return {
    ...h,
    heat,
    air,
    verdict,
    causes,
    coolingStation: h.wbgtF != null && needsCoolingStation(h.wbgtF),
  }
}

/** Group back-to-back hours that share a verdict and a cause. */
export function buildSegments(hours: HourResult[]): Segment[] {
  const out: Segment[] = []
  for (const h of hours) {
    const last = out[out.length - 1]
    const same =
      last &&
      last.end === h.hour &&
      last.verdict === h.verdict &&
      last.causes.join() === h.causes.join()
    if (same) last.end = h.hour + 1
    else out.push({ start: h.hour, end: h.hour + 1, verdict: h.verdict, causes: [...h.causes] })
  }
  return out
}

export function causeText(causes: Cause[]): string {
  const heat = causes.includes('heat')
  const air = causes.includes('air')
  if (heat && air) return 'heat and air quality'
  if (heat) return 'heat'
  if (air) return 'air quality'
  return 'conditions'
}

/** The strictest verdict across the hours, for the summary color. */
export function overallVerdict(hours: HourResult[]): HourVerdict {
  const known = hours.map((h) => h.verdict).filter((v): v is Verdict => v !== 'unknown')
  if (known.length === 0) return 'unknown'
  return known.reduce(worse)
}

const MAX_SEGMENTS_IN_SENTENCE = 4

/** One or two plain sentences for the top of the page. */
export function summarize(hours: HourResult[]): string {
  const segs = buildSegments(hours)
  if (segs.length === 0) return ''

  if (segs.length === 1) {
    const s = segs[0]
    const range = formatRange(s.start, s.end)
    switch (s.verdict) {
      case 'go':
        return `Outdoor activity looks fine from ${range}.`
      case 'modify':
        return `Modify outdoor activity from ${range} because of ${causeText(s.causes)}.`
      case 'indoors':
        return `Move activity indoors from ${range} because of ${causeText(s.causes)}.`
      default:
        return `No forecast data for ${range}.`
    }
  }

  if (segs.length > MAX_SEGMENTS_IN_SENTENCE) {
    const count = (v: HourVerdict) => hours.filter((h) => h.verdict === v).length
    const plural = (n: number) => `${n} hour${n === 1 ? '' : 's'}`
    const bits: string[] = []
    if (count('indoors')) bits.push(`move indoors for ${plural(count('indoors'))}`)
    if (count('modify')) bits.push(`modify activity for ${plural(count('modify'))}`)
    const what = bits.length ? bits.join(' and ') : 'check each hour'
    return `Conditions change a lot from hour to hour. Plan to ${what}. See each hour below.`
  }

  return segs
    .map((s, i) => {
      const range = formatRange(s.start, s.end)
      const cause = causeText(s.causes)
      switch (s.verdict) {
        case 'go':
          if (i === 0) return `Outdoor activity is fine until ${formatHour(s.end)}.`
          if (i === segs.length - 1) return `It is fine again from ${formatHour(s.start)}.`
          return `It is fine again ${range}.`
        case 'modify':
          return `Modify activity ${range} because of ${cause}.`
        case 'indoors':
          return `Move indoors ${range} because of ${cause}.`
        default:
          return `No forecast data for ${range}.`
      }
    })
    .join(' ')
}
