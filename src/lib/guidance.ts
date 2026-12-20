/**
 * Official activity guidance, copied word for word from the sources.
 * Thresholds live here and nowhere else. Each one sits next to its source.
 */

export type Verdict = 'go' | 'modify' | 'indoors'

export interface Source {
  title: string
  url: string
}

/* ------------------------------------------------------------------ */
/* HEAT: Georgia High School Association (GHSA) WBGT table              */
/* ------------------------------------------------------------------ */

export const GHSA_SOURCE: Source = {
  title: 'Georgia High School Association, By-Law 2.67, Practice Policy for Heat and Humidity (2023)',
  url: 'https://www.ghsa.net/sites/default/files/documents/sports-medicine/HeatHumidityPolicy_2023.pdf',
}

export type HeatLevel = 'normal' | 'caution' | 'limit2h' | 'limit1h' | 'stop'

export interface HeatBand {
  level: HeatLevel
  /** WBGT range in F (the GHSA table prints "82.0 - 86.9" style ranges). */
  range: string
  /** Short plain label for the UI. */
  label: string
  verdict: Verdict
  /** Plain-language steps, written by us from the quote below. */
  actions: string[]
  /** The GHSA text for all sports, word for word. */
  quote: string
  /** The GHSA text for football only, word for word. */
  football?: string
}

// Source for every band below: GHSA_SOURCE, table "WBGT / ACTIVITY GUIDELINES
// AND REST BREAK GUIDELINES". Readings are in F with one decimal.
export const HEAT_BANDS: Record<HeatLevel, HeatBand> = {
  normal: {
    level: 'normal',
    range: 'Under 82.0',
    label: 'Normal activity',
    verdict: 'go',
    actions: ['At least 3 rest breaks each hour, 3 minutes or longer each'],
    quote:
      'Normal Activities - Provide at least three separate rest breaks each hour with a minimum duration of 3 minutes each during the workout.',
  },
  caution: {
    level: 'caution',
    range: '82.0 to 86.9',
    label: 'Use caution',
    verdict: 'modify',
    actions: [
      'At least 3 rest breaks each hour, 4 minutes or longer each',
      'Use discretion with intense or long exercise',
      'Watch at-risk players carefully',
    ],
    quote:
      'Use discretion for intense or prolonged exercise; watch at-risk players carefully. Provide at least three separate rest breaks each hour with a minimum duration of 4 minutes each.',
  },
  limit2h: {
    level: 'limit2h',
    range: '87.0 to 89.9',
    label: '2 hour limit',
    verdict: 'modify',
    actions: [
      'Practice for 2 hours at most',
      'At least 4 rest breaks each hour, 4 minutes or longer each',
    ],
    quote:
      'Maximum practice time is 2 hours. For All Sports: Provide at least four separate rest breaks each hour with a minimum duration of 4 minutes each.',
    football:
      'For Football: players are restricted to helmet, shoulder pads, and shorts during practice, and all protective equipment must be removed during conditioning activities. If the WBGT rises to this level during practice, players may continue to work out wearing football pants without changing to shorts.',
  },
  limit1h: {
    level: 'limit1h',
    range: '90.0 to 92.0',
    label: '1 hour limit',
    verdict: 'modify',
    actions: [
      'Practice for 1 hour at most',
      '20 minutes of rest breaks spread through the hour',
    ],
    quote:
      'Maximum practice time is 1 hour. For All Sports: There must be 20 minutes of rest breaks distributed throughout the hour of practice.',
    football:
      'For Football: no protective equipment may be worn during practice, and there may be no conditioning activities.',
  },
  stop: {
    level: 'stop',
    range: 'Over 92.0',
    label: 'No outdoor workouts',
    verdict: 'indoors',
    actions: ['No outdoor workouts', 'Wait for a cooler reading or move indoors'],
    quote: 'No outdoor workouts. Delay practice until a cooler WBGT level is reached.',
  },
}

/** GHSA rule 2.67(g), word for word. Applies at every level. */
export const GHSA_REST_RULE =
  'Rest breaks may not be combined with any other type of activity and players must be given unlimited access to hydration. These breaks must be held in a “cool zone” where players are out of direct sunlight.'

/** GHSA rule 2.67(h): applies "When the WBGT reading is over 86". */
export const GHSA_COOLING_THRESHOLD_F = 86
export const GHSA_COOLING_RULE =
  'When the WBGT reading is over 86, ice towels and spray bottles filled with ice water should be available at the "cool zone" to aid the cooling process AND cold immersion tubs must be available for the benefit of any player showing early signs of heat illness.'

/** Round to one decimal, the precision of the GHSA table. */
export const roundWbgt = (f: number): number => Math.round(f * 10) / 10

/**
 * GHSA band for a WBGT reading in F.
 * Under 82.0, 82.0 to 86.9, 87.0 to 89.9, 90.0 to 92.0, Over 92.0
 */
export function heatBand(wbgtF: number): HeatBand {
  const w = roundWbgt(wbgtF)
  if (w < 82.0) return HEAT_BANDS.normal
  if (w < 87.0) return HEAT_BANDS.caution
  if (w < 90.0) return HEAT_BANDS.limit2h
  if (w <= 92.0) return HEAT_BANDS.limit1h
  return HEAT_BANDS.stop
}

export const needsCoolingStation = (wbgtF: number): boolean =>
  roundWbgt(wbgtF) > GHSA_COOLING_THRESHOLD_F

/* ------------------------------------------------------------------ */
/* AIR: EPA Air Quality and Outdoor Activity Guidance for Schools       */
/* ------------------------------------------------------------------ */

export const EPA_SCHOOLS_SOURCE: Source = {
  title: 'U.S. EPA, Air Quality and Outdoor Activity Guidance for Schools (EPA-456/F-14-003, August 2014)',
  url: 'https://document.airnow.gov/air-quality-and-outdoor-guidance-for-schools.pdf',
}

export const AQI_BASICS_SOURCE: Source = {
  title: 'AirNow, Air Quality Index (AQI) Basics',
  url: 'https://www.airnow.gov/aqi/aqi-basics/',
}

export type AirLevel = 'good' | 'moderate' | 'usg' | 'unhealthy' | 'veryUnhealthy' | 'hazardous'

export interface AirBand {
  level: AirLevel
  /** AQI range from AirNow AQI Basics. */
  range: string
  /** Category name from AirNow AQI Basics. */
  label: string
  verdict: Verdict
  /** Plain-language steps, written by us from the quote below. */
  actions: string[]
  /** EPA schools chart text for this category, word for word. */
  quote: string[]
  note?: string
}

const ASTHMA_LINE =
  'Students with asthma should follow their asthma action plans and keep their quick-relief medicine handy.'
const SYMPTOMS_LINE = 'Watch for symptoms and take action as needed.'

// Ranges: AQI_BASICS_SOURCE ("Good 0 to 50", "Moderate 51 to 100",
// "Unhealthy for Sensitive Groups 101 to 150", "Unhealthy 151 to 200",
// "Very Unhealthy 201 to 300", "Hazardous 301 and higher").
// Guidance text: EPA_SCHOOLS_SOURCE, "Outdoor Activity Guidance" column.
export const AIR_BANDS: Record<AirLevel, AirBand> = {
  good: {
    level: 'good',
    range: '0 to 50',
    label: 'Good',
    verdict: 'go',
    actions: ['Great day to be active outside'],
    quote: ['Great day to be active outside!'],
  },
  moderate: {
    level: 'moderate',
    range: '51 to 100',
    label: 'Moderate',
    verdict: 'go',
    actions: ['Good day to be active outside', 'Students who are unusually sensitive to air pollution could have symptoms'],
    quote: [
      'Good day to be active outside!',
      'Students who are unusually sensitive to air pollution could have symptoms.',
    ],
  },
  usg: {
    level: 'usg',
    range: '101 to 150',
    label: 'Unhealthy for Sensitive Groups',
    verdict: 'modify',
    actions: [
      'Short activities like recess and PE are OK',
      'For longer activities like practice, take more breaks and go less intense',
      'Students with asthma: follow the asthma action plan, keep quick-relief medicine handy',
    ],
    quote: [
      'It’s OK to be active outside, especially for short activities such as recess and physical education (PE).',
      'For longer activities such as athletic practice, take more breaks and do less intense activities.',
      SYMPTOMS_LINE,
      ASTHMA_LINE,
    ],
  },
  unhealthy: {
    level: 'unhealthy',
    range: '151 to 200',
    label: 'Unhealthy',
    verdict: 'modify',
    actions: [
      'More breaks and less intense activity for everything outside',
      'Consider moving longer or harder activities indoors, or to another day',
      'Students with asthma: follow the asthma action plan, keep quick-relief medicine handy',
    ],
    quote: [
      'For all outdoor activities, take more breaks and do less intense activities.',
      'Consider moving longer or more intense activities indoors or rescheduling them to another day or time.',
      SYMPTOMS_LINE,
      ASTHMA_LINE,
    ],
  },
  veryUnhealthy: {
    level: 'veryUnhealthy',
    range: '201 to 300',
    label: 'Very Unhealthy',
    verdict: 'indoors',
    actions: ['Move all activities indoors, or reschedule to another day'],
    quote: ['Move all activities indoors or reschedule them to another day.'],
  },
  hazardous: {
    level: 'hazardous',
    range: '301 and higher',
    label: 'Hazardous',
    verdict: 'indoors',
    actions: ['Move all activities indoors, or reschedule to another day'],
    quote: ['Move all activities indoors or reschedule them to another day.'],
    note: 'The EPA school chart stops at Very Unhealthy. Hazardous air is worse, so we use the same advice.',
  },
}

/** AirNow category for a U.S. AQI value. AQI is reported as a whole number. */
export function airBand(aqi: number): AirBand {
  const a = Math.round(aqi)
  if (a <= 50) return AIR_BANDS.good
  if (a <= 100) return AIR_BANDS.moderate
  if (a <= 150) return AIR_BANDS.usg
  if (a <= 200) return AIR_BANDS.unhealthy
  if (a <= 300) return AIR_BANDS.veryUnhealthy
  return AIR_BANDS.hazardous
}

/** EPA schools guidance, "Watch for Symptoms" box, word for word. */
export const EPA_SYMPTOMS =
  'Air pollution can make asthma symptoms worse and trigger attacks. Symptoms of asthma include coughing, wheezing, difficulty breathing, and chest tightness. Even students who do not have asthma could experience these symptoms.'

/** EPA schools guidance tips by pollutant, word for word. */
export const EPA_OZONE_TIP =
  'There is less ozone in the morning. On days when ozone is expected to be at unhealthy levels, plan outdoor activities in the morning.'
export const EPA_PARTICLE_TIP =
  'Since vehicle exhaust contains particle pollution, limit activity near idling cars and buses and near busy roads, especially during rush hours. Also, limit outdoor activity when there is smoke in the air.'

export type Pollutant = 'pm2_5' | 'pm10' | 'ozone' | 'nitrogen_dioxide' | 'carbon_monoxide' | 'sulphur_dioxide'

export const POLLUTANT_NAMES: Record<Pollutant, string> = {
  pm2_5: 'fine particles (PM2.5)',
  pm10: 'coarse particles (PM10)',
  ozone: 'ozone',
  nitrogen_dioxide: 'nitrogen dioxide',
  carbon_monoxide: 'carbon monoxide',
  sulphur_dioxide: 'sulfur dioxide',
}

export function pollutantTip(p: Pollutant | null): string | null {
  if (p === 'ozone') return EPA_OZONE_TIP
  if (p === 'pm2_5' || p === 'pm10') return EPA_PARTICLE_TIP
  return null
}
