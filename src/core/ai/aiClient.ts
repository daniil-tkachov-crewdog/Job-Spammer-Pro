// Sends prompts to OpenAI (Chat Completions) with the key + model saved in Settings → AI connectors.
// Throws an Error with a readable message on any failure (no key, no model, HTTP error, empty answer).
import { aiSettings } from './aiSettings'

const URL = 'https://api.openai.com/v1/chat/completions'
const TIMEOUT_MS = 120_000

export const aiClient = {
  async ask(prompt: string, signal?: AbortSignal): Promise<{ model: string; output: string }> {
    const key = await aiSettings.getApiKey()
    if (!key) throw new Error('No OpenAI API key saved (Settings → AI connectors)')
    const model = await aiSettings.getModel()
    if (!model) throw new Error('No AI model chosen (Settings → AI connectors)')

    const timeout = AbortSignal.timeout(TIMEOUT_MS)
    const res = await fetch(URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }] }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout
    })

    const body = (await res.json().catch(() => null)) as {
      choices?: { message?: { content?: string } }[]
      error?: { message?: string }
    } | null

    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${body?.error?.message ?? res.statusText}`)
    const output = body?.choices?.[0]?.message?.content?.trim()
    if (!output) throw new Error('OpenAI returned an empty answer')
    return { model, output }
  }
}
