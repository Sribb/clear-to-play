import { describe, expect, test } from 'vitest'
import { cToF, fToC, MPH_PER_MS } from './units'
import {
  estimateWbgtF,
  globeTempC,
  wbgtC,
  wetBulbStullC,
  windAt2m,
  type WbgtInput,
} from './wbgt'

const mphTo10mMs = (mph2m: number) => mph2m / MPH_PER_MS / windAt2m(1)

const base: WbgtInput = {
  tempC: 33,
  dewPointC: 22,
  rh: 52,
  pressureHpa: 1000,
  wind10mMs: 3,
  dni: 800,
  diffuse: 120,
}

describe('Stull (2011) wet bulb', () => {
  test('matches the NCAR NCL worked example: 20 C, 50% gives 13.69934 C', () => {
    expect(wetBulbStullC(20, 50)).toBeCloseTo(13.69934, 4)
  })

  test('stays at or below air temperature in hot weather (within 0.05 C)', () => {
    for (let t = 20; t <= 45; t++) {
      for (let rh = 5; rh <= 99; rh++) {
        expect(wetBulbStullC(t, rh)).toBeLessThanOrEqual(t + 0.05)
      }
    }
  })
})

describe('FAO-56 wind height adjustment', () => {
  test('10 m to 2 m factor is 0.748, as in FAO-56 Annex 2 Table 2.9', () => {
    expect(windAt2m(1, 10)).toBeCloseTo(0.748, 3)
  })
  test('2 m wind is unchanged', () => {
    expect(windAt2m(5, 2)).toBeCloseTo(5, 2)
  })
})

describe('Dimiceli and Piltz globe temperature', () => {
  test('with no sun, the globe is at air temperature', () => {
    const g = globeTempC({ ...base, dni: 0, diffuse: 0 })
    expect(g).toBeCloseTo(base.tempC, 1)
  })

  test('paper test of Sept 10, 2010 (measured globe 103 F) is reproduced within 2.5 F', () => {
    // From the paper: air 93 F, dew point 76 F, 982 mb, solar 754 W/m2,
    // wind about 7 mph at the globe. The paper does not give the sun angle or
    // the direct and diffuse split, so we assume a clear sky: 85% direct,
    // sun 40 degrees from straight up. The wind was measured at the globe,
    // so we feed a 10 m wind that converts back to 7 mph at 2 m.
    const cosZ = Math.cos((40 * Math.PI) / 180)
    const g = globeTempC({
      tempC: fToC(93),
      dewPointC: fToC(76),
      rh: 58,
      pressureHpa: 982,
      wind10mMs: mphTo10mMs(7),
      dni: (754 * 0.85) / cosZ,
      diffuse: 754 * 0.15,
    })
    expect(Math.abs(cToF(g) - 103)).toBeLessThan(2.5)
  })

  test('more sun means a hotter globe', () => {
    expect(globeTempC({ ...base, dni: 900 })).toBeGreaterThan(globeTempC({ ...base, dni: 300 }))
  })

  test('more wind cools the globe in the sun', () => {
    expect(globeTempC({ ...base, wind10mMs: 8 })).toBeLessThan(globeTempC({ ...base, wind10mMs: 2 }))
  })

  test('calm air is treated as 1 mph, the low end the paper studied', () => {
    expect(globeTempC({ ...base, wind10mMs: 0 })).toBeCloseTo(globeTempC({ ...base, wind10mMs: mphTo10mMs(1) }), 6)
  })
})

describe('WBGT', () => {
  test('outdoor formula is 0.7 wet bulb + 0.2 globe + 0.1 air', () => {
    const expected = 0.7 * wetBulbStullC(base.tempC, base.rh) + 0.2 * globeTempC(base) + 0.1 * base.tempC
    expect(wbgtC(base)).toBeCloseTo(expected, 10)
  })

  test('at night WBGT is 0.7 wet bulb + 0.3 air', () => {
    const night = { ...base, dni: 0, diffuse: 0 }
    const expected = 0.7 * wetBulbStullC(night.tempC, night.rh) + 0.3 * night.tempC
    expect(wbgtC(night)).toBeCloseTo(expected, 1)
  })

  test('a hot, humid, sunny afternoon lands in the GHSA caution range or higher', () => {
    const f = estimateWbgtF({ tempC: 32, dewPointC: 26, rh: 70, pressureHpa: 1005, wind10mMs: 2, dni: 800, diffuse: 150 })
    expect(f).not.toBeNull()
    expect(f!).toBeGreaterThan(82)
  })

  test('a mild winter day is far below heat limits', () => {
    const f = estimateWbgtF({ tempC: 12, dewPointC: 2, rh: 50, pressureHpa: 1015, wind10mMs: 4, dni: 600, diffuse: 80 })
    expect(f!).toBeLessThan(65)
  })

  test('returns null when any forecast value is missing', () => {
    expect(estimateWbgtF({ ...base, dni: null })).toBeNull()
    expect(estimateWbgtF({ ...base, tempC: undefined as unknown as number })).toBeNull()
  })

  test('negative radiation from the model is treated as zero', () => {
    expect(estimateWbgtF({ ...base, dni: -3, diffuse: -1 })).toBeCloseTo(estimateWbgtF({ ...base, dni: 0, diffuse: 0 })!, 10)
  })
})
