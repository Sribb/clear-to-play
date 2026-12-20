import { describe, expect, test } from 'vitest'
import { formatDate, formatHour, formatRange, localNow, shortHour } from './time'

describe('time labels', () => {
  test.each([
    [0, 'midnight'],
    [7, '7 am'],
    [12, 'noon'],
    [14, '2 pm'],
    [24, 'midnight'],
  ])('hour %s is %s', (h, label) => expect(formatHour(h)).toBe(label))

  test.each([
    [14, 17, '2 to 5 pm'],
    [7, 10, '7 to 10 am'],
    [11, 14, '11 am to 2 pm'],
    [12, 15, 'noon to 3 pm'],
    [7, 12, '7 am to noon'],
    [7, 18, '7 am to 6 pm'],
  ])('range %s to %s is "%s"', (a, b, label) => expect(formatRange(a, b)).toBe(label))

  test('short hour labels', () => {
    expect(shortHour(7)).toBe('7a')
    expect(shortHour(12)).toBe('12p')
    expect(shortHour(17)).toBe('5p')
  })

  test('formatDate', () => {
    expect(formatDate('2026-12-21')).toBe('Monday, December 21')
  })
})

describe('localNow', () => {
  const at = new Date('2026-12-20T21:30:00Z')
  test('Phoenix is UTC-7 in winter', () => {
    expect(localNow('America/Phoenix', at)).toEqual({ date: '2026-12-20', hour: 14 })
  })
  test('New York is UTC-5 in winter', () => {
    expect(localNow('America/New_York', at)).toEqual({ date: '2026-12-20', hour: 16 })
  })
  test('Tokyo is already tomorrow', () => {
    expect(localNow('Asia/Tokyo', at)).toEqual({ date: '2026-12-21', hour: 6 })
  })
})
