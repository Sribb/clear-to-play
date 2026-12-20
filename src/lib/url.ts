/**
 * Shareable link state: ?q=Phoenix&d=today&from=7&to=18&lat=..&lon=..&n=..
 * lat, lon and n pin the exact place someone picked, so the link opens the
 * same spot even when a search has several matches.
 */
import { isNum } from './units'
import { MAX_QUERY_LENGTH, type Place } from './api'

export type Day = 'today' | 'tomorrow'

export interface AppQuery {
  q: string
  day: Day
  from: number
  to: number
  place: Place | null
}

export const DEFAULT_FROM = 7
export const DEFAULT_TO = 18

const toInt = (s: string | null): number | null => {
  if (s === null || !/^\d{1,2}$/.test(s)) return null
  return Number(s)
}

export function parseSearch(search: string): AppQuery | null {
  const p = new URLSearchParams(search)
  const q = (p.get('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH)
  const lat = Number(p.get('lat'))
  const lon = Number(p.get('lon'))
  const n = (p.get('n') ?? '').trim().slice(0, MAX_QUERY_LENGTH)
  const hasPlace =
    p.has('lat') && p.has('lon') && isNum(lat) && isNum(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  if (!q && !hasPlace) return null

  let from = toInt(p.get('from')) ?? DEFAULT_FROM
  let to = toInt(p.get('to')) ?? DEFAULT_TO
  if (from > 23 || to > 24 || to <= from) {
    from = DEFAULT_FROM
    to = DEFAULT_TO
  }
  return {
    q: q || n,
    day: p.get('d') === 'tomorrow' ? 'tomorrow' : 'today',
    from,
    to,
    place: hasPlace ? { lat, lon, label: n || q || `${lat.toFixed(3)}, ${lon.toFixed(3)}` } : null,
  }
}

export function toSearch(query: AppQuery): string {
  const p = new URLSearchParams()
  p.set('q', query.q)
  p.set('d', query.day)
  if (query.from !== DEFAULT_FROM || query.to !== DEFAULT_TO) {
    p.set('from', String(query.from))
    p.set('to', String(query.to))
  }
  if (query.place) {
    p.set('lat', query.place.lat.toFixed(4))
    p.set('lon', query.place.lon.toFixed(4))
    p.set('n', query.place.label)
  }
  return `?${p}`
}
