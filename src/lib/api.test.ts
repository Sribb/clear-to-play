import { describe, expect, test } from 'vitest'
import {
  buildDay,
  forecastDates,
  mainPollutant,
  matchesQualifier,
  nominatimLabel,
  omLabel,
  parseQuery,
  photonLabel,
  type AirResponse,
  type ForecastResponse,
} from './api'

describe('parseQuery', () => {
  test('5 digit and ZIP+4 are ZIP codes', () => {
    expect(parseQuery(' 85004 ')).toEqual({ kind: 'zip', zip: '85004' })
    expect(parseQuery('85004-1234')).toEqual({ kind: 'zip', zip: '85004' })
  })
  test('city with a state splits on the comma', () => {
    expect(parseQuery('Austin,  TX')).toEqual({ kind: 'name', name: 'Austin', qualifier: 'TX', full: 'Austin, TX' })
  })
  test('plain names have no qualifier', () => {
    expect(parseQuery('Lincoln High School')).toMatchObject({ kind: 'name', name: 'Lincoln High School', qualifier: null })
  })
  test('blank input is rejected', () => {
    expect(parseQuery('   ')).toBeNull()
    expect(parseQuery(', TX')).toBeNull()
  })
  test('very long input is cut to 120 characters', () => {
    const p = parseQuery('a'.repeat(500))
    expect(p && p.kind === 'name' && p.full.length).toBe(120)
  })
})

describe('matchesQualifier', () => {
  const austinTx = { name: 'Austin', latitude: 30.27, longitude: -97.74, admin1: 'Texas', country: 'United States', country_code: 'US' }
  const austinMn = { ...austinTx, admin1: 'Minnesota' }
  test('state abbreviations and names', () => {
    expect(matchesQualifier(austinTx, 'TX')).toBe(true)
    expect(matchesQualifier(austinTx, 'texas')).toBe(true)
    expect(matchesQualifier(austinMn, 'TX')).toBe(false)
  })
  test('country names and codes', () => {
    expect(matchesQualifier(austinTx, 'USA')).toBe(true)
    expect(matchesQualifier(austinTx, 'Texas, US')).toBe(true)
  })
  test('short prefixes do not match the wrong state', () => {
    const reno = { ...austinTx, admin1: 'Nevada' }
    expect(matchesQualifier(reno, 'NE')).toBe(false) // NE is Nebraska
  })
})

describe('labels', () => {
  test('U.S. places show the state, others show the country', () => {
    expect(omLabel({ name: 'Phoenix', latitude: 0, longitude: 0, admin1: 'Arizona', country: 'United States', country_code: 'US' })).toBe('Phoenix, Arizona')
    expect(omLabel({ name: 'Darwin', latitude: 0, longitude: 0, admin1: 'Northern Territory', country: 'Australia', country_code: 'AU' })).toBe('Darwin, Northern Territory, Australia')
  })
  test('Nominatim school results', () => {
    expect(
      nominatimLabel({ lat: '45.5', lon: '-122.7', name: 'Lincoln High School', address: { city: 'Portland', state: 'Oregon', country_code: 'us', country: 'United States' } }),
    ).toBe('Lincoln High School, Portland, Oregon')
    expect(nominatimLabel({ lat: '0', lon: '0', display_name: 'Some School, Town, Country', address: { town: 'Town', country_code: 'gb', country: 'United Kingdom' } })).toBe(
      'Some School, Town, United Kingdom',
    )
  })
  test('Photon school results', () => {
    expect(photonLabel({ name: 'Lincoln High School', city: 'Portland', state: 'Oregon', countrycode: 'US', country: 'United States' })).toBe('Lincoln High School, Portland, Oregon')
  })
})

const hours = ['2026-07-15T06:00', '2026-07-15T07:00', '2026-07-15T08:00', '2026-07-16T07:00']
const forecast: ForecastResponse = {
  timezone: 'America/Phoenix',
  hourly: {
    time: hours,
    temperature_2m: [30, 32, 35, 31],
    relative_humidity_2m: [40, 35, 30, 40],
    dew_point_2m: [15, 15, 15, 15],
    surface_pressure: [970, 970, 970, 970],
    wind_speed_10m: [2, 2, 2, 2],
    direct_normal_irradiance_instant: [100, 500, 800, 500],
    diffuse_radiation_instant: [30, 80, 100, 80],
  },
}
const air: AirResponse = {
  timezone: 'America/Phoenix',
  hourly: {
    time: hours,
    us_aqi: [40, 120, null, 60],
    us_aqi_pm2_5: [40, 30, null, 60],
    us_aqi_pm10: [10, 10, null, 10],
    us_aqi_ozone: [20, 120, null, 30],
    us_aqi_nitrogen_dioxide: [5, 5, null, 5],
    us_aqi_carbon_monoxide: [1, 1, null, 1],
    us_aqi_sulphur_dioxide: [0, 0, null, 0],
  },
}

describe('buildDay', () => {
  test('dates come out in order', () => {
    expect(forecastDates(forecast)).toEqual(['2026-07-15', '2026-07-16'])
  })
  test('keeps only the chosen day and hour window', () => {
    const d = buildDay(forecast, air, 0, 7, 18)!
    expect(d.date).toBe('2026-07-15')
    expect(d.hours.map((h) => h.hour)).toEqual([7, 8])
    expect(d.hours[0].aqi).toBe(120)
    expect(d.hours[0].mainPollutant).toBe('ozone')
    expect(d.hours[0].wbgtF).toBeGreaterThan(60)
    expect(d.hours[0].tempF).toBeCloseTo(89.6, 5)
  })
  test('missing air values become null, heat still works', () => {
    const d = buildDay(forecast, air, 0, 8, 9)!
    expect(d.hours[0].aqi).toBeNull()
    expect(d.hours[0].wbgtF).not.toBeNull()
  })
  test('works with no air data at all', () => {
    const d = buildDay(forecast, null, 1, 7, 18)!
    expect(d.date).toBe('2026-07-16')
    expect(d.hours[0].aqi).toBeNull()
  })
  test('a day that is not in the forecast gives null', () => {
    expect(buildDay(forecast, air, 5, 7, 18)).toBeNull()
  })
  test('mainPollutant picks the highest sub-index', () => {
    expect(mainPollutant(air, 3)).toBe('pm2_5')
    expect(mainPollutant(air, 2)).toBeNull()
  })
})
