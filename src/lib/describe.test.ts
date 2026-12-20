import { describe, expect, test } from 'vitest'
import { hourActions, hourReason } from './describe'
import { evaluateHour, type HourInput } from './verdict'

const h = (wbgtF: number | null, aqi: number | null, mainPollutant: HourInput['mainPollutant'] = null) =>
  evaluateHour({ time: '2026-07-15T14:00', hour: 14, wbgtF, tempF: 95, rh: 40, aqi, mainPollutant })

describe('hourReason', () => {
  test('go hour', () => {
    expect(hourReason(h(75, 30))).toBe('Heat and air quality are both in the normal range.')
  })
  test('heat move indoors names the GHSA band', () => {
    expect(hourReason(h(93.44, 30))).toBe('Move indoors because the estimated WBGT is 93.4°F (GHSA band: Over 92.0).')
  })
  test('air modify names the category and pollutant', () => {
    expect(hourReason(h(70, 160, 'pm2_5'))).toBe(
      'Modify activity because the AQI is 160 (Unhealthy, mostly fine particles (PM2.5)).',
    )
  })
  test('missing data', () => {
    expect(hourReason(h(null, null))).toBe('No forecast data for this hour.')
    expect(hourReason(h(70, null))).toContain('Air quality data is missing')
  })
})

describe('hourActions', () => {
  test('a normal hour still gets the GHSA rest break rule', () => {
    expect(hourActions(h(75, 30))).toEqual(['At least 3 rest breaks each hour, 3 minutes or longer each'])
  })
  test('over 86 F adds cooling supplies', () => {
    expect(hourActions(h(88, 30)).some((a) => a.includes('ice towels'))).toBe(true)
  })
  test('sensitive-groups ozone adds asthma and morning tips', () => {
    const a = hourActions(h(70, 120, 'ozone'))
    expect(a.some((x) => x.includes('asthma'))).toBe(true)
    expect(a.some((x) => x.includes('Ozone is lower in the morning'))).toBe(true)
  })
  test('no duplicate lines', () => {
    const a = hourActions(h(93, 220, 'pm2_5'))
    expect(new Set(a).size).toBe(a.length)
  })
})
