import { useCallback, useEffect, useRef, useState } from 'react'
import { HourList, Timeline, VerdictPill } from './components/Hours'
import { HonestyNote, Method } from './components/Method'
import { NoticeWriter } from './components/Notice'
import { PrintCard } from './components/PrintCard'
import { SearchForm, type SearchValues } from './components/SearchForm'
import { buildDay, fetchAir, fetchForecast, geocode, type Place } from './lib/api'
import { VERDICT_LABEL } from './lib/describe'
import { formatDate, formatRange, localNow } from './lib/time'
import { DEFAULT_FROM, DEFAULT_TO, parseSearch, toSearch, type AppQuery } from './lib/url'
import { evaluateHour, overallVerdict, summarize, type HourResult, type HourVerdict } from './lib/verdict'

interface Ready {
  query: AppQuery & { place: Place }
  others: Place[]
  date: string
  timezone: string
  hours: HourResult[]
  /** For today: the current local hour (24 when the day is over). Null for tomorrow. */
  nowHour: number | null
  airMissing: boolean
}

type Status =
  | { kind: 'idle' }
  | { kind: 'loading'; what: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: Ready }

const EXAMPLES = ['Phoenix, AZ', '30303', 'Lincoln High School, Portland', 'Darwin, Australia', 'Lahore, Pakistan']

const LEGEND: { v: HourVerdict; text: string }[] = [
  { v: 'go', text: 'Normal activity with standard rest breaks' },
  { v: 'modify', text: 'More breaks, shorter or easier activity' },
  { v: 'indoors', text: 'No outdoor activity' },
]

export default function App() {
  const [initialQuery] = useState(() => parseSearch(window.location.search))
  const [status, setStatus] = useState<Status>(
    initialQuery ? { kind: 'loading', what: initialQuery.place?.label ?? initialQuery.q } : { kind: 'idle' },
  )
  const [formKey, setFormKey] = useState(0)
  const [formValues, setFormValues] = useState<SearchValues>({
    q: initialQuery?.q ?? '',
    day: initialQuery?.day ?? 'today',
    from: initialQuery?.from ?? DEFAULT_FROM,
    to: initialQuery?.to ?? DEFAULT_TO,
  })
  const [copied, setCopied] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const load = useCallback(async (query: AppQuery, mode: 'push' | 'replace' | 'none', keepOthers?: Place[]) => {
    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    try {
      let place = query.place
      let others = keepOthers ?? []
      if (!place) {
        const found = await geocode(query.q, ac.signal)
        if (ac.signal.aborted) return
        if (found.length === 0) {
          setStatus({
            kind: 'error',
            message: `We could not find "${query.q}". Try a city name, a city and state like "Austin, TX", or a 5 digit ZIP code.`,
          })
          return
        }
        ;[place, ...others] = found
      }
      const [f, a] = await Promise.allSettled([
        fetchForecast(place.lat, place.lon, ac.signal),
        fetchAir(place.lat, place.lon, ac.signal),
      ])
      if (ac.signal.aborted) return
      if (f.status === 'rejected') throw f.reason
      const air = a.status === 'fulfilled' ? a.value : null
      const day = buildDay(f.value, air, query.day === 'today' ? 0 : 1, query.from, query.to)
      if (!day || day.hours.length === 0) throw new Error('No forecast hours for that window')

      let nowHour: number | null = null
      if (query.day === 'today') {
        const now = localNow(day.timezone)
        if (now.date === day.date) nowHour = now.hour
        else if (now.date > day.date) nowHour = 24
      }
      const full = { ...query, place }
      const search = toSearch(full)
      if (mode === 'push') window.history.pushState(null, '', search)
      if (mode === 'replace') window.history.replaceState(null, '', search)
      document.title = `${place.label}, ${query.day}: Clear to Play`
      setStatus({
        kind: 'ready',
        data: {
          query: full,
          others,
          date: day.date,
          timezone: day.timezone,
          hours: day.hours.map(evaluateHour),
          nowHour,
          airMissing: !air,
        },
      })
    } catch {
      if (ac.signal.aborted) return
      setStatus({ kind: 'error', message: 'Could not load the forecast. Check your connection and try again.' })
    }
  }, [])

  /** Show the loading state, then fetch. Used from event handlers. */
  const start = useCallback(
    (query: AppQuery, mode: 'push' | 'replace' | 'none', keepOthers?: Place[]) => {
      setStatus({ kind: 'loading', what: query.place?.label ?? query.q })
      void load(query, mode, keepOthers)
    },
    [load],
  )

  useEffect(() => {
    // Status already starts as loading when the page opens with a query.
    // load() only sets state after its first await (a network call), so this
    // does not cause a synchronous re-render.
    // eslint-disable-next-line react/set-state-in-effect
    if (initialQuery) void load(initialQuery, 'replace')
    const onPop = () => {
      const q = parseSearch(window.location.search)
      if (!q) {
        setStatus({ kind: 'idle' })
        return
      }
      setFormValues({ q: q.q, day: q.day, from: q.from, to: q.to })
      setFormKey((k) => k + 1)
      start(q, 'none')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [load, start, initialQuery])

  const onSearch = (v: SearchValues) => {
    setFormValues(v)
    // Same search text as what is on screen: keep the place the user picked.
    const same = status.kind === 'ready' && status.data.query.q === v.q ? status.data : null
    start({ ...v, place: same?.query.place ?? null }, 'push', same?.others)
  }

  const runExample = (q: string) => {
    const v = { ...formValues, q }
    setFormValues(v)
    setFormKey((k) => k + 1)
    start({ ...v, place: null }, 'push')
  }

  const pickOther = (data: Ready, p: Place) => {
    const others = [data.query.place, ...data.others.filter((o) => o !== p)]
    start({ ...data.query, place: p }, 'push', others)
  }

  const copyLink = async () => {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  return (
    <>
      <div className="screen">
        <header className="masthead">
          <a className="brand" href="./" aria-label="Clear to Play home">
            <svg className="brand__mark" viewBox="0 0 64 64" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="currentColor" />
              <rect x="12" y="18" width="40" height="7" rx="3.5" fill="var(--go)" />
              <rect x="12" y="29" width="28" height="7" rx="3.5" fill="var(--modify)" />
              <rect x="12" y="40" width="18" height="7" rx="3.5" fill="var(--indoors)" />
            </svg>
            <span className="brand__name">Clear to Play</span>
          </a>
          <p className="tagline">Hour by hour, is it safe to play outside? Heat and air quality, checked against official guidance.</p>
        </header>

        <main>
          <SearchForm key={formKey} initial={formValues} busy={status.kind === 'loading'} onSubmit={onSearch} />

          <div aria-live="polite">
            {status.kind === 'idle' && <Intro onExample={runExample} />}
            {status.kind === 'loading' && <p className="loading">Checking the forecast for {status.what}</p>}
            {status.kind === 'error' && (
              <div className="error" role="alert">
                <p>{status.message}</p>
              </div>
            )}
          </div>

          {status.kind === 'ready' && (
            <Result
              data={status.data}
              copied={copied}
              onCopy={copyLink}
              onPick={(p) => pickOther(status.data, p)}
            />
          )}

          <Method />
        </main>

        <footer className="footer">
          <p>
            Built by Sriyan Bodla with help from Claude (Anthropic) AI coding tools. Started December 20, 2026 for
            Syntax Hacks 2026 and unihacks. The message writer uses Claude Haiku through Vercel AI Gateway; the
            GO, MODIFY, and MOVE INDOORS calls never come from AI.
          </p>
          <p>
            Weather and air data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a>{' '}
            (CC BY 4.0). School search by <a href="https://photon.komoot.io/" target="_blank" rel="noreferrer">Photon</a> and{' '}
            <a href="https://nominatim.org/" target="_blank" rel="noreferrer">Nominatim</a>, with data from{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>.{' '}
            <a href="https://github.com/Sribb/clear-to-play" target="_blank" rel="noreferrer">Source code</a>
          </p>
        </footer>
      </div>

      {status.kind === 'ready' && (
        <PrintCard
          placeLabel={status.data.query.place.label}
          date={status.data.date}
          from={status.data.query.from}
          to={status.data.query.to}
          summary={summaryFor(status.data).text}
          hours={status.data.hours}
          url={window.location.href}
        />
      )}
    </>
  )
}

function upcoming(data: Ready): HourResult[] {
  return data.nowHour === null ? data.hours : data.hours.filter((h) => h.hour >= (data.nowHour as number))
}

function summaryFor(data: Ready): { text: string; verdict: HourVerdict } {
  const left = upcoming(data)
  if (left.length === 0) {
    return {
      text: `Today's ${formatRange(data.query.from, data.query.to)} window is over. Switch to Tomorrow to plan ahead.`,
      verdict: 'unknown',
    }
  }
  return { text: summarize(left), verdict: overallVerdict(left) }
}

function Intro({ onExample }: { onExample: (q: string) => void }) {
  return (
    <section className="intro">
      <p>
        Type a school, city, or ZIP code. For every hour of the school day, Clear to Play checks the forecast for heat
        and air pollution and gives one call: <strong>GO</strong>, <strong>MODIFY</strong>, or{' '}
        <strong>MOVE INDOORS</strong>, with the steps official guidance asks for.
      </p>
      <p className="examples">
        <span>Try:</span>
        {EXAMPLES.map((q) => (
          <button key={q} type="button" className="chip" onClick={() => onExample(q)}>
            {q}
          </button>
        ))}
      </p>
    </section>
  )
}

function Result({
  data,
  copied,
  onCopy,
  onPick,
}: {
  data: Ready
  copied: boolean
  onCopy: () => void
  onPick: (p: Place) => void
}) {
  const { query, date, timezone, hours, nowHour, others, airMissing } = data
  const summary = summaryFor(data)
  const left = upcoming(data)
  const count = (v: HourVerdict) => left.filter((h) => h.verdict === v).length
  const counts = (['go', 'modify', 'indoors', 'unknown'] as const)
    .map((v) => ({ v, n: count(v) }))
    .filter((c) => c.n > 0)

  return (
    <section className="result" aria-labelledby="result-h">
      <div className="result__where">
        <p className="eyebrow">
          {query.day === 'today' ? 'Today' : 'Tomorrow'}, {formatDate(date)}
        </p>
        <h2 id="result-h" className="result__place">{query.place.label}</h2>
        <p className="result__meta">
          {formatRange(query.from, query.to)}, local time ({timezone.replace(/_/g, ' ')})
        </p>
        {others.length > 0 && (
          <p className="others">
            <span>Not the right place?</span>
            {others.map((o) => (
              <button key={`${o.lat},${o.lon},${o.label}`} type="button" className="chip chip--small" onClick={() => onPick(o)}>
                {o.label}
              </button>
            ))}
          </p>
        )}
      </div>

      <div className={`summary summary--${summary.verdict}`}>
        {summary.verdict !== 'unknown' && (
          <p className="summary__kicker">
            Strictest call{nowHour !== null ? ' for the rest of today' : ''}: <VerdictPill verdict={summary.verdict} />
          </p>
        )}
        <p className="summary__text">{summary.text}</p>
        <Timeline hours={hours} nowHour={nowHour} />
        {counts.length > 0 && (
          <p className="summary__counts">
            {counts.map((c) => `${c.n} ${c.n === 1 ? 'hour' : 'hours'} ${VERDICT_LABEL[c.v]}`).join(', ')}
          </p>
        )}
        <ul className="legend">
          {LEGEND.map((l) => (
            <li key={l.v}>
              <VerdictPill verdict={l.v} /> <span>{l.text}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="result__actions">
        <button type="button" className="btn" onClick={onCopy}>{copied ? 'Link copied' : 'Copy link'}</button>
        <button type="button" className="btn" onClick={() => window.print()}>Print daily card</button>
      </div>

      {left.length > 0 && (
        <NoticeWriter
          key={`${query.place.label}|${date}|${query.from}|${query.to}`}
          place={query.place.label}
          day={query.day}
          date={date}
          hours={left}
        />
      )}

      {airMissing && (
        <p className="notice">Air quality data did not load, so these calls only use heat. Try again in a minute.</p>
      )}
      <HonestyNote />

      <h2 className="section-h">Hour by hour</h2>
      <HourList hours={hours} nowHour={nowHour} />
    </section>
  )
}
