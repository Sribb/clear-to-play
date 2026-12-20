/** Plain-language text for one hour, built from the guidance tables. */
import { POLLUTANT_NAMES } from './guidance'
import type { HourResult, HourVerdict } from './verdict'

export const VERDICT_LABEL: Record<HourVerdict, string> = {
  go: 'GO',
  modify: 'MODIFY',
  indoors: 'MOVE INDOORS',
  unknown: 'NO DATA',
}

export const fmtF = (f: number): string => `${f.toFixed(1)}°F`

/** Why this hour got its verdict, in one sentence. */
export function hourReason(h: HourResult): string {
  if (h.verdict === 'unknown') return 'No forecast data for this hour.'
  if (h.verdict === 'go') {
    if (h.heat && h.air) return 'Heat and air quality are both in the normal range.'
    if (h.heat) return 'Heat is in the normal range. Air quality data is missing for this hour.'
    return 'Air quality is fine. Heat data is missing for this hour.'
  }
  const parts: string[] = []
  if (h.causes.includes('heat') && h.heat && h.wbgtF != null) {
    parts.push(`the estimated WBGT is ${fmtF(h.wbgtF)} (GHSA band: ${h.heat.range})`)
  }
  if (h.causes.includes('air') && h.air && h.aqi != null) {
    const p = h.mainPollutant ? `, mostly ${POLLUTANT_NAMES[h.mainPollutant]}` : ''
    parts.push(`the AQI is ${Math.round(h.aqi)} (${h.air.label}${p})`)
  }
  const lead = h.verdict === 'indoors' ? 'Move indoors' : 'Modify activity'
  return `${lead} because ${parts.join(' and ')}.`
}

/** Short, concrete steps for the hour. Exact quotes live in the details view. */
export function hourActions(h: HourResult): string[] {
  const out: string[] = []
  if (h.heat) out.push(...h.heat.actions)
  if (h.coolingStation) {
    out.push('Have ice towels, ice water spray bottles, and a cold tub ready in the shaded cool zone')
  }
  if (h.air) {
    if (h.air.verdict !== 'go') {
      out.push(...h.air.actions)
      if (h.mainPollutant === 'ozone') out.push('Ozone is lower in the morning, so plan outdoor time early')
      if (h.mainPollutant === 'pm2_5' || h.mainPollutant === 'pm10') {
        out.push('Keep activity away from idling cars, buses, and busy roads, and limit it if there is smoke')
      }
    } else if (h.air.level === 'moderate') {
      out.push('Students who are unusually sensitive to air pollution could have symptoms')
    }
  }
  return [...new Set(out)]
}
