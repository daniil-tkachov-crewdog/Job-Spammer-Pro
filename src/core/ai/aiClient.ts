// Sends prompts to OpenAI (Responses API) with the key + model saved in Settings → AI connectors.
// If web search is on, the model gets OpenAI's web search tool so it can look things up online itself.
// A workflow step can pass its own model / web search choice (AskOptions).
// Throws an Error with a readable message on any failure (no key, no model, HTTP error, empty answer).
import { aiSettings } from './aiSettings'

const URL = 'https://api.openai.com/v1/responses'
const TIMEOUT_MS = 180_000

interface ResponsesBody {
  output?: { type: string; content?: { type: string; text?: string }[] }[]
  error?: { message?: string } | null
}

/** Optional strict JSON schema: the answer is then forced to be JSON matching it (root must be an object). */
export interface JsonFormat {
  name: string
  schema: Record<string, unknown>
}

/** Per-call overrides set in a workflow step's settings. Empty model / missing value = the saved AI connector value. */
export interface AskOptions {
  model?: string
  webSearch?: boolean
}

export const aiClient = {
  async ask(
    prompt: string,
    signal?: AbortSignal,
    format?: JsonFormat,
    opts: AskOptions = {}
  ): Promise<{ model: string; output: string; webSearch: boolean }> {
    const key = await aiSettings.getApiKey()
    if (!key) throw new Error('No OpenAI API key saved (Settings → AI connectors)')
    const model = opts.model || (await aiSettings.getModel())
    if (!model) throw new Error('No AI model chosen')
    const webSearch = opts.webSearch ?? (await aiSettings.getWebSearch())

    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    let res: Response
    let body: ResponsesBody | null
    try {
      res = await fetch(URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          input: prompt,
          ...(webSearch ? { tools: [{ type: 'web_search' }] } : {}),
          ...(format ? { text: { format: { type: 'json_schema', name: format.name, schema: format.schema, strict: true } } } : {})
        }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout
      })
      body = (await res.json().catch(() => null)) as ResponsesBody | null
    } catch (err) {
      if (timeout.aborted && !signal?.aborted) throw new Error(`Timed out: no answer from OpenAI after ${TIMEOUT_MS / 1000}s (model ${model})`)
      throw new Error(`Could not reach OpenAI: ${err instanceof Error ? err.message : String(err)}`)
    }
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${body?.error?.message ?? res.statusText}`)

    const output = (body?.output ?? [])
      .filter((o) => o.type === 'message')
      .flatMap((o) => o.content ?? [])
      .filter((c) => c.type === 'output_text')
      .map((c) => c.text ?? '')
      .join('\n')
      .trim()
    if (!output) throw new Error('OpenAI returned an empty answer')
    return { model, output, webSearch }
  }
}
