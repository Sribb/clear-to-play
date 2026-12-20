import { describe, expect, test } from 'vitest'
import { parseSearch, toSearch } from './url'

describe('shareable URL', () => {
  test('round trip keeps the place, day and window', () => {
    const q = { q: 'Phoenix', day: 'tomorrow' as const, from: 8, to: 16, place: { label: 'Phoenix, Arizona', lat: 33.4484, lon: -112.074 } }
    expect(parseSearch(toSearch(q))).toEqual(q)
  })
  test('defaults: today, 7 am to 6 pm', () => {
    expect(parseSearch('?q=85004')).toEqual({ q: '85004', day: 'today', from: 7, to: 18, place: null })
    expect(toSearch({ q: '85004', day: 'today', from: 7, to: 18, place: null })).toBe('?q=85004&d=today')
  })
  test('bad hours fall back to the default window', () => {
    expect(parseSearch('?q=x&from=19&to=8')).toMatchObject({ from: 7, to: 18 })
    expect(parseSearch('?q=x&from=-1&to=99')).toMatchObject({ from: 7, to: 18 })
    expect(parseSearch('?q=x&from=abc')).toMatchObject({ from: 7, to: 18 })
  })
  test('bad coordinates are ignored', () => {
    expect(parseSearch('?q=x&lat=200&lon=5')).toMatchObject({ place: null })
    expect(parseSearch('?q=x&lat=abc&lon=5')).toMatchObject({ place: null })
  })
  test('nothing to search gives null', () => {
    expect(parseSearch('')).toBeNull()
    expect(parseSearch('?d=today')).toBeNull()
  })
})
