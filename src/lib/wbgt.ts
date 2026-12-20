/**
 * Estimating Wet Bulb Globe Temperature (WBGT) from forecast weather.
 *
 * Open-Meteo does not forecast WBGT, so we estimate it from published
 * formulas. All math here is in degrees Celsius, as in the sources.
 *
 * 1. WBGT (outdoors, with sun):
 *      WBGT = 0.7 NWB + 0.2 GT + 0.1 DB
 *    Quoted from the OSHA Technical Manual in Dimiceli and Piltz (below).
 *
 * 2. Globe temperature (GT): Dimiceli, V. E. and Piltz, S. F., "Estimation of
 *    Black Globe Temperature for Calculation of the WBGT Index", National
 *    Weather Service, Tulsa, Oklahoma.
 *    https://www.weather.gov/media/tsa/pdf/WBGTpaper2.pdf
 *    (Also published in Proc. WCECS 2011 with S. A. Amburn.)
 *
 * 3. Wet bulb (NWB): Stull, R. (2011), "Wet-Bulb Temperature from Relative
 *    Humidity and Air Temperature", J. Appl. Meteor. Climatol. 50, 2267 to 2269.
 *    https://doi.org/10.1175/JAMC-D-11-0143.1
 *    Constants checked against the NCAR NCL wetbulb_stull docs, which give
 *    13.69934 C for 20 C and 50 percent humidity:
 *    https://www.ncl.ucar.edu/Document/Functions/Contributed/wetbulb_stull.shtml
 *
 * The same pairing (NWS Tulsa globe formula plus Stull wet bulb) was checked
 * against real black globe sensors by the State Climate Office of North
 * Carolina, which found it "routinely within 1 C of WBGT":
 * https://econet.climate.ncsu.edu/wp-content/uploads/2021/05/WBGT.pdf
 *
 * 4. Wind height: forecast wind is for 10 m above ground, but the globe sits
 *    about 2 m up, where wind is slower. We convert with the FAO-56 log wind
 *    profile, equation 47: u2 = uz * 4.87 / ln(67.8 z - 5.42). For z = 10 m
 *    the factor is 0.748 (FAO-56 Annex 2, Table 2.9). Allen et al. (1998),
 *    FAO Irrigation and Drainage Paper 56, chapter 3:
 *    https://www.fao.org/4/x0490e/x0490e07.htm
 *    Slower wind means a hotter globe, so this choice errs on the safe side.
 *
 * Why Stull and not the wet bulb fit printed at the end of the NWS paper:
 * that fit can return a wet bulb above the air temperature in hot, humid
 * air (for example 36.7 C wet bulb at 35 C and 90 percent), which is not
 * physically possible for a psychrometric wet bulb.
 */
import { clamp, cToF, isNum, msToMph, mphToMetersPerHour } from './units'

/** Stefan-Boltzmann constant, as used in the NWS paper. */
export const SIGMA = 5.67e-8

/**
 * The paper studies its linear globe formula for wind between 1 and 40 mph.
 * Below 1 mph the formula blows up (C goes to zero), so we keep wind inside
 * that range. Source: Dimiceli and Piltz, discussion of Figure 2.
 */
export const WIND_MIN_MPH = 1
export const WIND_MAX_MPH = 40

export interface WbgtInput {
  /** Air temperature at 2 m, C. */
  tempC: number
  /** Dew point at 2 m, C. */
  dewPointC: number
  /** Relative humidity at 2 m, percent. */
  rh: number
  /** Surface (station) pressure, hPa. */
  pressureHpa: number
  /** Wind speed at 10 m above ground, m/s (the Open-Meteo default height). */
  wind10mMs: number
  /** Direct normal irradiance, W/m2. */
  dni: number
  /** Diffuse radiation on a horizontal surface, W/m2. */
  diffuse: number
}

/** FAO-56 equation 47: wind at 2 m from wind measured at height z (m). */
export function windAt2m(windMs: number, heightM = 10): number {
  return (windMs * 4.87) / Math.log(67.8 * heightM - 5.42)
}

/** Atmospheric vapor pressure in hPa. Dimiceli and Piltz, equation (6). */
export function vaporPressureHpa(tempC: number, dewPointC: number, pressureHpa: number): number {
  return (
    Math.exp((17.67 * (dewPointC - tempC)) / (dewPointC + 243.5)) *
    (1.0007 + 0.00000346 * pressureHpa) *
    6.112 *
    Math.exp((17.502 * tempC) / (240.97 + tempC))
  )
}

/** Thermal emissivity of the air. Dimiceli and Piltz, equation (5). */
export function thermalEmissivity(vaporHpa: number): number {
  return 0.575 * Math.pow(vaporHpa, 1 / 7)
}

/**
 * Black globe temperature, C. Dimiceli and Piltz, equation (10):
 *   Tg = (B + C Ta + 7680000) / (C + 256000)
 *   B  = S (fdb / (4 sigma cos z) + 1.2 fdif / sigma) + ea Ta^4
 *   C  = h u^0.58 / 5.3865e-8, with h = 0.315 and u in meters per hour
 *
 * S fdb is direct sunlight on a flat surface. Dividing it by cos z gives
 * direct normal irradiance (DNI), which Open-Meteo forecasts directly, so
 * S fdb / cos z = DNI. That avoids dividing by cos z near sunrise and sunset.
 * S fdif is diffuse radiation on a flat surface.
 */
export function globeTempC(input: WbgtInput): number {
  const { tempC, dewPointC, pressureHpa, wind10mMs, dni, diffuse } = input
  const windMph = clamp(msToMph(windAt2m(wind10mMs)), WIND_MIN_MPH, WIND_MAX_MPH)
  const u = mphToMetersPerHour(windMph)
  const epsA = thermalEmissivity(vaporPressureHpa(tempC, dewPointC, pressureHpa))
  const B = dni / (4 * SIGMA) + (1.2 * diffuse) / SIGMA + epsA * tempC ** 4
  const C = (0.315 * u ** 0.58) / 5.3865e-8
  return (B + C * tempC + 7680000) / (C + 256000)
}

/** Wet bulb temperature, C, from Stull (2011). */
export function wetBulbStullC(tempC: number, rh: number): number {
  const T = tempC
  const RH = clamp(rh, 0, 100)
  return (
    T * Math.atan(0.151977 * Math.sqrt(RH + 8.313659)) +
    Math.atan(T + RH) -
    Math.atan(RH - 1.676331) +
    0.00391838 * Math.pow(RH, 1.5) * Math.atan(0.023101 * RH) -
    4.686035
  )
}

/** Outdoor WBGT with a solar load, C. */
export function wbgtC(input: WbgtInput): number {
  const nwb = wetBulbStullC(input.tempC, input.rh)
  const gt = globeTempC(input)
  return 0.7 * nwb + 0.2 * gt + 0.1 * input.tempC
}

/** WBGT in F, or null if any forecast value is missing. */
export function estimateWbgtF(input: Partial<Record<keyof WbgtInput, number | null>>): number | null {
  const keys: (keyof WbgtInput)[] = ['tempC', 'dewPointC', 'rh', 'pressureHpa', 'wind10mMs', 'dni', 'diffuse']
  for (const k of keys) if (!isNum(input[k])) return null
  const full = input as WbgtInput
  // Radiation cannot be negative; guard against tiny negative model values.
  const safe = { ...full, dni: Math.max(0, full.dni), diffuse: Math.max(0, full.diffuse) }
  return cToF(wbgtC(safe))
}
