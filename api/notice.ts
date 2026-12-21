/**
 * POST /api/notice: write a short message to families or the team from the
 * day's plan, in the chosen language.
 *
 * The plan (GO / MODIFY / MOVE INDOORS for each block) is decided in the
 * browser by the guidance tables. This function only asks the model to word
 * it, then checks the draft: every number must come from the plan and every
 * time block must still be there. One retry with the problems listed; if the
 * second draft still fails, the problems go back to the user next to it.
 *
 * Runs on Vercel. Auth to AI Gateway is the deployment's OIDC token, so there
 * is no API key in the code or the repo.
 */
import { generateText } from 'ai'
import { buildPrompt, checkDraft, NOTICE_INSTRUCTIONS, parseNoticeRequest, tidyDraft } from '../src/lib/notice.js'

const MODEL = process.env.AI_GATEWAY_MODEL ?? 'anthropic/claude-haiku-5.5'
const MAX_BODY_BYTES = 8_000

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

async function draft(prompt: string): Promise<string> {
  const { text } = await generateText({
    model: MODEL,
    instructions: NOTICE_INSTRUCTIONS,
    prompt,
    maxOutputTokens: 600,
    temperature: 0.2,
  })
  return tidyDraft(text)
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405)

    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'Request is too large.' }, 413)
    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return json({ error: 'Send JSON.' }, 400)
    }
    const req = parseNoticeRequest(body)
    if (typeof req === 'string') return json({ error: req }, 400)

    const prompt = buildPrompt(req)
    try {
      let text = await draft(prompt)
      let problems = checkDraft(text, req)
      let attempts = 1
      if (problems.length > 0) {
        const fix = `${prompt}\n\nYour last draft had these problems:\n- ${problems.join('\n- ')}\nWrite it again and fix them.`
        const second = await draft(fix)
        const secondProblems = checkDraft(second, req)
        attempts = 2
        if (secondProblems.length <= problems.length) {
          text = second
          problems = secondProblems
        }
      }
      return json({ text, problems, model: MODEL, attempts })
    } catch (err) {
      console.error('notice: model call failed', err instanceof Error ? err.message : err)
      return json({ error: 'The message writer is not available right now. The plan on the page is still correct.' }, 502)
    }
  },
}
