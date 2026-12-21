import { useState } from 'react'
import { LANGUAGES, type Audience, type LangCode } from '../lib/notice'
import { buildNoticeRequest } from '../lib/noticeRequest'
import type { HourResult } from '../lib/verdict'

type State =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'done'; text: string; problems: string[] }
  | { kind: 'error'; message: string }

interface Props {
  place: string
  day: 'today' | 'tomorrow'
  date: string
  /** The hours the summary covers (the rest of today, or all of tomorrow). */
  hours: HourResult[]
}

/** AI message writer. The plan comes from the guidance tables; the AI only words it. */
export function NoticeWriter({ place, day, date, hours }: Props) {
  const [lang, setLang] = useState<LangCode>('en')
  const [audience, setAudience] = useState<Audience>('families')
  const [state, setState] = useState<State>({ kind: 'idle' })
  const [copied, setCopied] = useState(false)
  const [edited, setEdited] = useState('')

  const write = async () => {
    setState({ kind: 'busy' })
    setCopied(false)
    try {
      const res = await fetch('/api/notice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildNoticeRequest(place, day, date, hours, lang, audience)),
        signal: AbortSignal.timeout(30_000),
      })
      const body = (await res.json().catch(() => null)) as { text?: string; problems?: string[]; error?: string } | null
      if (!res.ok || !body?.text) {
        setState({ kind: 'error', message: body?.error ?? 'The message writer is not available right now.' })
        return
      }
      setState({ kind: 'done', text: body.text, problems: body.problems ?? [] })
      setEdited(body.text)
    } catch {
      setState({ kind: 'error', message: 'The message writer did not answer. Check your connection and try again.' })
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this message:', text)
    }
  }

  return (
    <details className="writer">
      <summary>Write a message to families or the team (AI, 11 languages)</summary>
      <p className="writer__lead">
        Claude turns the plan above into a short message you can paste into a text, email, or team app. It only
        rewords the plan. The calls still come from the guidance tables, and we check that the message keeps every
        time block and adds no new numbers.
      </p>
      <div className="writer__controls">
        <label>
          Language
          <select value={lang} onChange={(e) => setLang(e.target.value as LangCode)}>
            {(Object.keys(LANGUAGES) as LangCode[]).map((code) => (
              <option key={code} value={code}>{LANGUAGES[code]}</option>
            ))}
          </select>
        </label>
        <label>
          Send to
          <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
            <option value="families">Families</option>
            <option value="team">The team</option>
          </select>
        </label>
        <button type="button" className="btn" onClick={write} disabled={state.kind === 'busy'}>
          {state.kind === 'busy' ? 'Writing' : state.kind === 'done' ? 'Write again' : 'Write message'}
        </button>
      </div>

      <div aria-live="polite">
        {state.kind === 'error' && <p className="notice">{state.message}</p>}
        {state.kind === 'done' && (
          <>
            <p className="writer__label">
              AI draft. Read it and compare it with the plan before you send it.
            </p>
            {state.problems.length > 0 && (
              <div className="notice" role="alert">
                <p><strong>Our check found a problem with this draft:</strong></p>
                <ul>{state.problems.map((p) => <li key={p}>{p}</li>)}</ul>
                <p>Fix it by hand or write it again.</p>
              </div>
            )}
            <textarea
              className="writer__text"
              value={edited}
              rows={8}
              dir="auto"
              aria-label="Message draft"
              onChange={(e) => setEdited(e.target.value)}
            />
            <button type="button" className="btn" onClick={() => copy(edited)}>
              {copied ? 'Message copied' : 'Copy message'}
            </button>
          </>
        )}
      </div>
    </details>
  )
}
