import { describe, expect, test } from 'vitest'
import {
  AIR_BANDS,
  airBand,
  AQI_BASICS_SOURCE,
  EPA_SCHOOLS_SOURCE,
  GHSA_COOLING_RULE,
  GHSA_REST_RULE,
  GHSA_SOURCE,
  HEAT_BANDS,
  heatBand,
  needsCoolingStation,
  pollutantTip,
} from './guidance'

describe('GHSA WBGT table (F)', () => {
  test.each([
    [70, 'normal'],
    [81.9, 'normal'],
    [81.94, 'normal'],
    [81.95, 'caution'], // rounds to 82.0
    [82.0, 'caution'],
    [86.9, 'caution'],
    [86.95, 'limit2h'], // rounds to 87.0
    [87.0, 'limit2h'],
    [89.9, 'limit2h'],
    [90.0, 'limit1h'],
    [92.0, 'limit1h'],
    [92.04, 'limit1h'], // rounds to 92.0
    [92.05, 'stop'], // rounds to 92.1
    [92.1, 'stop'],
    [100, 'stop'],
  ])('WBGT %s F is %s', (wbgt, level) => {
    expect(heatBand(wbgt).level).toBe(level)
  })

  test('verdicts: normal is go, three middle bands modify, over 92.0 move indoors', () => {
    expect(HEAT_BANDS.normal.verdict).toBe('go')
    expect(HEAT_BANDS.caution.verdict).toBe('modify')
    expect(HEAT_BANDS.limit2h.verdict).toBe('modify')
    expect(HEAT_BANDS.limit1h.verdict).toBe('modify')
    expect(HEAT_BANDS.stop.verdict).toBe('indoors')
  })

  test('cooling supplies rule applies when WBGT is over 86', () => {
    expect(needsCoolingStation(86.0)).toBe(false)
    expect(needsCoolingStation(86.04)).toBe(false)
    expect(needsCoolingStation(86.1)).toBe(true)
  })
})

describe('AQI categories and EPA school guidance', () => {
  test.each([
    [0, 'good'],
    [50, 'good'],
    [51, 'moderate'],
    [100, 'moderate'],
    [101, 'usg'],
    [150, 'usg'],
    [151, 'unhealthy'],
    [200, 'unhealthy'],
    [201, 'veryUnhealthy'],
    [300, 'veryUnhealthy'],
    [301, 'hazardous'],
    [520, 'hazardous'],
  ])('AQI %s is %s', (aqi, level) => {
    expect(airBand(aqi).level).toBe(level)
  })

  test('verdicts follow the EPA chart', () => {
    expect(AIR_BANDS.good.verdict).toBe('go')
    expect(AIR_BANDS.moderate.verdict).toBe('go')
    expect(AIR_BANDS.usg.verdict).toBe('modify')
    expect(AIR_BANDS.unhealthy.verdict).toBe('modify')
    expect(AIR_BANDS.veryUnhealthy.verdict).toBe('indoors')
    expect(AIR_BANDS.hazardous.verdict).toBe('indoors')
  })

  test('asthma advice appears from Unhealthy for Sensitive Groups up', () => {
    const hasAsthma = (q: string[]) => q.some((l) => l.includes('asthma action plans'))
    expect(hasAsthma(AIR_BANDS.moderate.quote)).toBe(false)
    expect(hasAsthma(AIR_BANDS.usg.quote)).toBe(true)
    expect(hasAsthma(AIR_BANDS.unhealthy.quote)).toBe(true)
  })

  test('pollutant tips: ozone and particles get EPA tips, others none', () => {
    expect(pollutantTip('ozone')).toContain('less ozone in the morning')
    expect(pollutantTip('pm2_5')).toContain('vehicle exhaust')
    expect(pollutantTip('nitrogen_dioxide')).toBeNull()
    expect(pollutantTip(null)).toBeNull()
  })
})

describe('copy rules', () => {
  const allText = [
    ...Object.values(HEAT_BANDS).flatMap((b) => [b.range, b.label, b.quote, b.football ?? '', ...b.actions]),
    ...Object.values(AIR_BANDS).flatMap((b) => [b.range, b.label, b.note ?? '', ...b.quote, ...b.actions]),
    GHSA_REST_RULE,
    GHSA_COOLING_RULE,
  ]
  test('no em dashes or en dashes in any guidance text', () => {
    for (const t of allText) expect(t).not.toMatch(/[\u2013\u2014]/)
  })
  test('sources are https links', () => {
    for (const s of [GHSA_SOURCE, EPA_SCHOOLS_SOURCE, AQI_BASICS_SOURCE]) expect(s.url).toMatch(/^https:\/\//)
  })
})
