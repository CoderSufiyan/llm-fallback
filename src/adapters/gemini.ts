import type { Adapter, CompleteOptions, CompleteResult } from '../types'

export function gemini(config: {
  apiKey: string
  model?: string
  baseUrl?: string
}): Adapter {
  const model = config.model ?? 'gemini-1.5-flash'
  const baseUrl = config.baseUrl ?? 'https://generativelanguage.googleapis.com'

  return {
    name: 'gemini',
    async complete(options: CompleteOptions, signal: AbortSignal): Promise<CompleteResult> {
      const activeModel = options.model ?? model

      const systemParts = options.messages
        .filter(m => m.role === 'system')
        .map(m => m.content)
        .join('\n')

      const contents = options.messages
        .filter(m => m.role !== 'system')
        .map(m => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        }))

      const body: Record<string, unknown> = {
        contents,
        generationConfig: {
          maxOutputTokens: options.maxTokens ?? 1024,
          temperature: options.temperature ?? 0.7,
        },
      }

      if (systemParts) {
        body.systemInstruction = { parts: [{ text: systemParts }] }
      }

      const response = await fetch(
        `${baseUrl}/v1beta/models/${activeModel}:generateContent?key=${config.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal,
        }
      )

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        throw new Error(`Gemini ${response.status}: ${text || response.statusText}`)
      }

      const data = await response.json()
      return {
        content: data.candidates[0].content.parts[0].text,
        provider: 'gemini',
        model: activeModel,
        usage: data.usageMetadata
          ? {
              promptTokens: data.usageMetadata.promptTokenCount,
              completionTokens: data.usageMetadata.candidatesTokenCount,
            }
          : undefined,
      }
    },
  }
}
