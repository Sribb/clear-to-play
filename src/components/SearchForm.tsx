import { useState, type FormEvent } from 'react'
import { MAX_QUERY_LENGTH } from '../lib/api'
import { formatHour } from '../lib/time'
import type { Day } from '../lib/url'

export interface SearchValues {
  q: string
  day: Day
  from: number
  to: number
}

interface Props {
  initial: SearchValues
  busy: boolean
  onSubmit: (v: SearchValues) => void
}

const FROM_OPTIONS = Array.from({ length: 24 }, (_, i) => i) // midnight to 11 pm
const TO_OPTIONS = Array.from({ length: 24 }, (_, i) => i + 1) // 1 am to midnight

export function SearchForm({ initial, busy, onSubmit }: Props) {
  const [q, setQ] = useState(initial.q)
  const [day, setDay] = useState<Day>(initial.day)
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = q.trim()
    if (!trimmed) return
    onSubmit({ q: trimmed, day, from, to: to > from ? to : from + 1 })
  }

  return (
    <form className="search" onSubmit={submit} role="search">
      <label className="search__label" htmlFor="place">
        School, city, or ZIP code
      </label>
      <div className="search__row">
        <input
          id="place"
          className="search__input"
          type="text"
          inputMode="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Lincoln High School, Portland"
          maxLength={MAX_QUERY_LENGTH}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          required
        />
        <button className="search__go" type="submit" disabled={busy || !q.trim()}>
          {busy ? 'Checking' : 'Check'}
        </button>
      </div>

      <div className="search__options">
        <fieldset className="seg">
          <legend className="sr-only">Day</legend>
          {(['today', 'tomorrow'] as const).map((d) => (
            <label key={d} className={`seg__opt ${day === d ? 'is-on' : ''}`}>
              <input type="radio" name="day" value={d} checked={day === d} onChange={() => setDay(d)} />
              {d === 'today' ? 'Today' : 'Tomorrow'}
            </label>
          ))}
        </fieldset>

        <div className="hours-pick">
          <span className="hours-pick__label">Hours</span>
          <label className="sr-only" htmlFor="from">Start</label>
          <select
            id="from"
            value={from}
            onChange={(e) => {
              const v = Number(e.target.value)
              setFrom(v)
              if (to <= v) setTo(v + 1)
            }}
          >
            {FROM_OPTIONS.map((h) => (
              <option key={h} value={h}>{formatHour(h)}</option>
            ))}
          </select>
          <span aria-hidden="true">to</span>
          <label className="sr-only" htmlFor="to">End</label>
          <select id="to" value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {TO_OPTIONS.filter((h) => h > from).map((h) => (
              <option key={h} value={h}>{formatHour(h)}</option>
            ))}
          </select>
        </div>
      </div>
    </form>
  )
}
