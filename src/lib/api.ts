/**
 * All network calls. Every service here is free and needs no API key.
 *
 * Open-Meteo geocoding: https://open-meteo.com/en/docs/geocoding-api
 * Open-Meteo forecast:  https://open-meteo.com/en/docs
 * Open-Meteo air:       https://open-meteo.com/en/docs/air-quality-api
 * Photon (komoot), used only when Open-Meteo finds nothing, such as a
 * school name: https://photon.komoot.io (OpenStreetMap data)
 * Nominatim, a second fallback if Photon is down or finds nothing. One search
 * per button press, well inside its usage policy:
 * https://operations.osmfoundation.org/policies/nominatim/
 */
import { cToF, isNum } from './units'
import { estimateWbgtF } from './wbgt'
import type { Pollutant } from './guidance'
import type { HourInput } from './verdict'

export interface Place {
  label: string
  lat: number
  lon: number
}

const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search'
const PHOTON_URL = 'https://photon.komoot.io/api/'
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality'

/** Hourly forecast variables. Temperatures in C, wind in m/s, radiation in W/m2. */
export const FORECAST_VARS = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'surface_pressure',
  'wind_speed_10m',
  'direct_normal_irradiance_instant',
  'diffuse_radiation_instant',
] as const

/** U.S. AQI per pollutant. us_aqi is the highest of them. */
export const AIR_VARS = [
  'us_aqi',
  'us_aqi_pm2_5',
  'us_aqi_pm10',
  'us_aqi_ozone',
  'us_aqi_nitrogen_dioxide',
  'us_aqi_carbon_monoxide',
  'us_aqi_sulphur_dioxide',
] as const

type Series = (number | null)[]
export interface HourlyResponse<K extends string> {
  timezone: string
  hourly: { time: string[] } & Record<K, Series>
}
export type ForecastResponse = HourlyResponse<(typeof FORECAST_VARS)[number]>
export type AirResponse = HourlyResponse<(typeof AIR_VARS)[number]>

const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky',
  LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota',
  OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island',
  SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands',
}

export const MAX_QUERY_LENGTH = 120

export type ParsedQuery =
  | { kind: 'zip'; zip: string }
  | { kind: 'name'; name: string; qualifier: string | null; full: string }

/** "75001" or "75001-1234" is a U.S. ZIP. "Austin, TX" splits into name and qualifier. */
export function parseQuery(raw: string): ParsedQuery | null {
  const q = raw.trim().replace(/\s+/g, ' ').slice(0, MAX_QUERY_LENGTH)
  if (!q) return null
  const zip = q.match(/^(\d{5})(-\d{4})?$/)
  if (zip) return { kind: 'zip', zip: zip[1] }
  const [name, ...rest] = q.split(',').map((s) => s.trim())
  const qualifier = rest.filter(Boolean).join(', ') || null
  if (!name) return null
  return { kind: 'name', name, qualifier, full: q }
}

interface OmGeoResult {
  name: string
  latitude: number
  longitude: number
  admin1?: string
  country?: string
  country_code?: string
}

/** Does "TX", "Texas" or "United States" match this result? */
export function matchesQualifier(r: OmGeoResult, qualifier: string): boolean {
  const norm = (s: string | undefined) => (s ?? '').toLowerCase().replace(/[^a-z]/g, '')
  const fields = [r.admin1, r.country, r.country_code].map(norm).filter(Boolean)
  const aliases: Record<string, string> = { USA: 'United States', UK: 'United Kingdom' }
  return qualifier
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .every((part) => {
      const upper = part.toUpperCase()
      const expanded = US_STATES[upper] ?? aliases[upper]
      const candidates = [norm(part), norm(expanded)].filter(Boolean)
      // Exact match, or a prefix of 3+ letters ("Calif" for California).
      return candidates.some((c) => fields.some((f) => f === c || (c.length >= 3 && f.startsWith(c))))
    })
}

export function omLabel(r: OmGeoResult): string {
  const parts = [r.name]
  if (r.admin1 && r.admin1 !== r.name) parts.push(r.admin1)
  if (r.country_code !== 'US' && r.country) parts.push(r.country)
  return parts.join(', ')
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: { name?: string; city?: string; state?: string; country?: string; countrycode?: string }
}

export function photonLabel(p: PhotonFeature['properties']): string {
  const parts = [p.name, p.city !== p.name ? p.city : undefined, p.state]
  if (p.countrycode && p.countrycode.toUpperCase() !== 'US') parts.push(p.country)
  return parts.filter(Boolean).join(', ')
}

interface NominatimResult {
  lat: string
  lon: string
  name?: string
  display_name?: string
  address?: { city?: string; town?: string; village?: string; state?: string; country?: string; country_code?: string }
}

export function nominatimLabel(r: NominatimResult): string {
  const a = r.address ?? {}
  const name = r.name || (r.display_name ?? '').split(',')[0].trim()
  const city = a.city ?? a.town ?? a.village
  const parts = [name, city !== name ? city : undefined, a.state]
  if (a.country_code && a.country_code.toLowerCase() !== 'us') parts.push(a.country)
  return parts.filter(Boolean).join(', ')
}

/** GET JSON with a time limit, so a slow service cannot hang the page. */
async function getJson<T>(url: string, signal?: AbortSignal, timeoutMs = 15000): Promise<T> {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), timeoutMs)
  const onAbort = () => ac.abort()
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const res = await fetch(url, { signal: ac.signal })
    if (!res.ok) throw new Error(`Request failed (${res.status})`)
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

const FALLBACK_TIMEOUT_MS = 6000

const validCoord = (lat: unknown, lon: unknown) =>
  isNum(lat) && isNum(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180

/** Up to 5 places for a search. Open-Meteo first, Photon as a fallback. */
export async function geocode(raw: string, signal?: AbortSignal): Promise<Place[]> {
  const parsed = parseQuery(raw)
  if (!parsed) return []

  const params = new URLSearchParams({ count: '10', language: 'en', format: 'json' })
  if (parsed.kind === 'zip') {
    params.set('name', parsed.zip)
    params.set('countryCode', 'US')
  } else {
    params.set('name', parsed.name)
  }
  const om = await getJson<{ results?: OmGeoResult[] }>(`${GEO_URL}?${params}`, signal).catch(() => ({ results: [] }))
  let results = (om.results ?? []).filter((r) => validCoord(r.latitude, r.longitude))
  if (parsed.kind === 'name' && parsed.qualifier) {
    results = results.filter((r) => matchesQualifier(r, parsed.qualifier as string))
  }
  if (results.length > 0) {
    return results.slice(0, 5).map((r) => ({ label: omLabel(r), lat: r.latitude, lon: r.longitude }))
  }

  // Fallbacks for school names and other places Open-Meteo does not index.
  const text = parsed.kind === 'zip' ? parsed.zip : parsed.full
  const seen = new Set<string>()
  const out: Place[] = []
  const add = (label: string, lat: number, lon: number) => {
    if (!label || seen.has(label) || !validCoord(lat, lon) || out.length >= 5) return
    seen.add(label)
    out.push({ label, lat, lon })
  }

  const ph = await getJson<{ features?: PhotonFeature[] }>(
    `${PHOTON_URL}?${new URLSearchParams({ q: text, limit: '5', lang: 'en' })}`,
    signal,
    FALLBACK_TIMEOUT_MS,
  ).catch(() => ({ features: [] }))
  for (const f of ph.features ?? []) {
    const [lon, lat] = f.geometry?.coordinates ?? []
    add(photonLabel(f.properties ?? {}), lat, lon)
  }
  if (out.length > 0 || signal?.aborted) return out

  const nm = await getJson<NominatimResult[]>(
    `${NOMINATIM_URL}?${new URLSearchParams({ q: text, format: 'jsonv2', limit: '5', addressdetails: '1' })}`,
    signal,
    FALLBACK_TIMEOUT_MS,
  ).catch(() => [] as NominatimResult[])
  for (const r of Array.isArray(nm) ? nm : []) add(nominatimLabel(r), Number(r.lat), Number(r.lon))
  return out
}

export function forecastUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: FORECAST_VARS.join(','),
    wind_speed_unit: 'ms',
    timezone: 'auto',
    forecast_days: '2',
  })
  return `${FORECAST_URL}?${params}`
}

export function airUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: AIR_VARS.join(','),
    timezone: 'auto',
    forecast_days: '2',
  })
  return `${AIR_URL}?${params}`
}

export const fetchForecast = (lat: number, lon: number, signal?: AbortSignal) =>
  getJson<ForecastResponse>(forecastUrl(lat, lon), signal)

export const fetchAir = (lat: number, lon: number, signal?: AbortSignal) =>
  getJson<AirResponse>(airUrl(lat, lon), signal)

const POLLUTANT_KEYS: [Pollutant, (typeof AIR_VARS)[number]][] = [
  ['pm2_5', 'us_aqi_pm2_5'],
  ['pm10', 'us_aqi_pm10'],
  ['ozone', 'us_aqi_ozone'],
  ['nitrogen_dioxide', 'us_aqi_nitrogen_dioxide'],
  ['carbon_monoxide', 'us_aqi_carbon_monoxide'],
  ['sulphur_dioxide', 'us_aqi_sulphur_dioxide'],
]

/** The pollutant with the highest AQI at row i. */
export function mainPollutant(air: AirResponse, i: number): Pollutant | null {
  let best: Pollutant | null = null
  let bestVal = -1
  for (const [p, key] of POLLUTANT_KEYS) {
    const v = air.hourly[key]?.[i]
    if (isNum(v) && v > bestVal) {
      best = p
      bestVal = v
    }
  }
  return best
}

export interface DayData {
  date: string
  timezone: string
  hours: HourInput[]
}

/** Dates (YYYY-MM-DD) present in a forecast, in order. Index 0 is local today. */
export const forecastDates = (f: ForecastResponse): string[] => [...new Set(f.hourly.time.map((t) => t.slice(0, 10)))]

/**
 * Join forecast and air quality for one local day, hours [fromHour, toHour).
 * Air may be null if that request failed; heat still works.
 */
export function buildDay(
  forecast: ForecastResponse,
  air: AirResponse | null,
  dayIndex: number,
  fromHour: number,
  toHour: number,
): DayData | null {
  const date = forecastDates(forecast)[dayIndex]
  if (!date) return null
  const airIndex = new Map<string, number>()
  air?.hourly.time.forEach((t, j) => airIndex.set(t, j))
  const h = forecast.hourly
  const hours: HourInput[] = []
  h.time.forEach((time, i) => {
    if (!time.startsWith(date)) return
    const hour = Number(time.slice(11, 13))
    if (hour < fromHour || hour >= toHour) return
    const j = airIndex.get(time)
    const aqi = j === undefined || !air ? null : air.hourly.us_aqi[j]
    const tempC = h.temperature_2m[i]
    hours.push({
      time,
      hour,
      wbgtF: estimateWbgtF({
        tempC,
        dewPointC: h.dew_point_2m[i],
        rh: h.relative_humidity_2m[i],
        pressureHpa: h.surface_pressure[i],
        wind10mMs: h.wind_speed_10m[i],
        dni: h.direct_normal_irradiance_instant[i],
        diffuse: h.diffuse_radiation_instant[i],
      }),
      tempF: isNum(tempC) ? cToF(tempC) : null,
      rh: h.relative_humidity_2m[i] ?? null,
      aqi: isNum(aqi) ? aqi : null,
      mainPollutant: j === undefined || !air ? null : mainPollutant(air, j),
    })
  })
  return { date, timezone: forecast.timezone, hours }
}
