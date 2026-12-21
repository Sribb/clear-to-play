/** Browser side of the message writer: turn the day's hours into a request. */
import type { Audience, LangCode, NoticeRequest, NoticeWindow } from './notice'
import { formatDate, formatRange } from './time'
import { buildSegments, type HourResult } from './verdict'

export function buildNoticeRequest(
  place: string,
  day: 'today' | 'tomorrow',
  isoDate: string,
  hours: HourResult[],
  lang: LangCode,
  audience: Audience,
): NoticeRequest {
  const windows: NoticeWindow[] = buildSegments(hours).map((s) => {
    const inBlock = hours.filter((h) => h.hour >= s.start && h.hour < s.end)
    const w: NoticeWindow = { range: formatRange(s.start, s.end), verdict: s.verdict, causes: [...s.causes] }
    const wbgt = inBlock.map((h) => h.wbgtF).filter((v): v is number => v != null)
    const aqi = inBlock.map((h) => h.aqi).filter((v): v is number => v != null)
    if (s.causes.includes('heat') && wbgt.length) w.wbgtMax = Math.round(Math.max(...wbgt) * 10) / 10
    if (s.causes.includes('air') && aqi.length) w.aqiMax = Math.round(Math.max(...aqi))
    return w
  })
  return {
    place: place.slice(0, 100),
    day: `${day === 'today' ? 'Today' : 'Tomorrow'}, ${formatDate(isoDate)}`,
    lang,
    audience,
    windows,
  }
}
