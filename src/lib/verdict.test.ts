import { describe, expect, test } from 'vitest'
import { buildSegments, evaluateHour, overallVerdict, summarize, type HourInput } from './verdict'

const hour = (h: number, wbgtF: number | null, aqi: number | null): HourInput => ({
  time: `2026-07-15T${String(h).padStart(2, '0')}:00`,
  hour: h,
  wbgtF,
  tempF: 90,
  rh: 50,
  aqi,
  mainPollutant: aqi == null ? null : 'ozone',
})

const day = (spec: [number, number | null, number | null][]) => spec.map(([h, w, a]) => evaluateHour(hour(h, w, a)))

describe('evaluateHour', () => {
  test('cool and clean air is go with no cause', () => {
    const r = evaluateHour(hour(9, 75, 40))
    expect(r.verdict).toBe('go')
    expect(r.causes).toEqual([])
  })
  test('the stricter guidance wins: heat over 92 F beats sensitive-groups air', () => {
    const r = evaluateHour(hour(15, 93, 120))
    expect(r.verdict).toBe('indoors')
    expect(r.causes).toEqual(['heat'])
  })
  test('both causes are named when they tie', () => {
    const r = evaluateHour(hour(15, 84, 160))
    expect(r.verdict).toBe('modify')
    expect(r.causes).toEqual(['heat', 'air'])
  })
  test('air alone can move activity indoors', () => {
    const r = evaluateHour(hour(10, null, 220))
    expect(r.verdict).toBe('indoors')
    expect(r.causes).toEqual(['air'])
  })
  test('no data means unknown', () => {
    expect(evaluateHour(hour(10, null, null)).verdict).toBe('unknown')
  })
  test('cooling station flag follows GHSA over-86 rule', () => {
    expect(evaluateHour(hour(14, 86.5, 30)).coolingStation).toBe(true)
    expect(evaluateHour(hour(14, 85, 30)).coolingStation).toBe(false)
  })
})

describe('segments and summary', () => {
  test('back-to-back hours with the same verdict merge', () => {
    const segs = buildSegments(day([[7, 75, 30], [8, 76, 30], [9, 85, 30], [10, 85, 30]]))
    expect(segs).toEqual([
      { start: 7, end: 9, verdict: 'go', causes: [] },
      { start: 9, end: 11, verdict: 'modify', causes: ['heat'] },
    ])
  })

  test('the example sentence from the product brief', () => {
    const hours = day([
      [7, 76, 30], [8, 77, 30], [9, 78, 30], [10, 79, 30], [11, 80, 30], [12, 81, 30], [13, 81.5, 30],
      [14, 93, 30], [15, 94, 30], [16, 93, 30],
    ])
    expect(summarize(hours)).toBe('Outdoor activity is fine until 2 pm. Move indoors 2 to 5 pm because of heat.')
  })

  test('a day that cools off ends with fine again', () => {
    const hours = day([[13, 80, 30], [14, 88, 30], [15, 88, 30], [16, 80, 30], [17, 79, 30]])
    expect(summarize(hours)).toBe(
      'Outdoor activity is fine until 2 pm. Modify activity 2 to 4 pm because of heat. It is fine again from 4 pm.',
    )
  })

  test('an all-clear day', () => {
    const hours = day(Array.from({ length: 11 }, (_, i) => [7 + i, 60, 20] as [number, number, number]))
    expect(summarize(hours)).toBe('Outdoor activity looks fine from 7 am to 6 pm.')
    expect(overallVerdict(hours)).toBe('go')
  })

  test('a smoky morning that crosses noon', () => {
    const hours = day([[10, 70, 210], [11, 70, 210], [12, 70, 160], [13, 70, 90]])
    expect(summarize(hours)).toBe(
      'Move indoors 10 am to noon because of air quality. Modify activity noon to 1 pm because of air quality. It is fine again from 1 pm.',
    )
    expect(overallVerdict(hours)).toBe('indoors')
  })

  test('a whole day of one problem', () => {
    const hours = day([[7, 84, 30], [8, 85, 30], [9, 86, 30]])
    expect(summarize(hours)).toBe('Modify outdoor activity from 7 to 10 am because of heat.')
  })

  test('a choppy day gets a short count instead of a long sentence', () => {
    const hours = day([[7, 75, 30], [8, 85, 30], [9, 75, 30], [10, 93, 30], [11, 75, 30], [12, 85, 30]])
    expect(summarize(hours)).toBe(
      'Conditions change a lot from hour to hour. Plan to move indoors for 1 hour and modify activity for 2 hours. See each hour below.',
    )
  })

  test('summaries never use em dashes or en dashes', () => {
    const hours = day([[7, 75, 30], [8, 93, 160], [9, 88, 30]])
    expect(summarize(hours)).not.toMatch(/[\u2013\u2014]/)
  })

  test('empty input gives an empty summary', () => {
    expect(summarize([])).toBe('')
  })
})
