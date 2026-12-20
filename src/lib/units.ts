export const cToF = (c: number): number => (c * 9) / 5 + 32
export const fToC = (f: number): number => ((f - 32) * 5) / 9

/** 1 meter per second in miles per hour (1 mile = 1609.344 m). */
export const MPH_PER_MS = 3600 / 1609.344
export const msToMph = (ms: number): number => ms * MPH_PER_MS
export const mphToMetersPerHour = (mph: number): number => mph * 1609.344

export const clamp = (x: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, x))

export const isNum = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x)
