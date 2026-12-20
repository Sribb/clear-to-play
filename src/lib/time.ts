/** "7 am", "noon", "3 pm", "midnight". Hour is 0 to 24. */
export function formatHour(h: number): string {
  if (h === 0 || h === 24) return 'midnight'
  if (h === 12) return 'noon'
  return h < 12 ? `${h} am` : `${h - 12} pm`
}

const half = (h: number): 'am' | 'pm' => (h < 12 || h === 24 ? 'am' : 'pm')
const isWord = (h: number): boolean => h === 0 || h === 12 || h === 24
const num = (h: number): number => (h > 12 ? h - 12 : h)

/** "2 to 5 pm", "11 am to 2 pm", "noon to 3 pm", "7 am to noon". */
export function formatRange(start: number, end: number): string {
  if (!isWord(start) && !isWord(end) && half(start) === half(end)) {
    return `${num(start)} to ${num(end)} ${half(start)}`
  }
  return `${formatHour(start)} to ${formatHour(end)}`
}

/** Short label for an hour block, used on the timeline: "7a", "12p". */
export function shortHour(h: number): string {
  const n = h % 12 === 0 ? 12 : h % 12
  return `${n}${h < 12 ? 'a' : 'p'}`
}

/** Current date (YYYY-MM-DD) and hour (0 to 23) in a given time zone. */
export function localNow(timeZone: string, now: Date = new Date()): { date: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) % 24 }
}

/** "Monday, December 21" from "2026-12-21". */
export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d, 12))
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt)
}
