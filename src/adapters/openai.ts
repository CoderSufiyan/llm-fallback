import type { Adapter, CompleteOptions, CompleteResult } from '../types'

export function openai(config: {
  apiKey: string
  model?: string
  baseUrl?: string
}): Adapter {
  const model = config.model ?? 'gpt-4o-mini'
  const baseUrl = config.baseUrl ?? 'https://api.openai.com'

  return {
    name: 'openai',
    async complete(options: CompleteOptions, signal: AbortSignal): Promise<CompleteResult> {
      const response = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: options.model ?? model,
          messages: options.messages,
          max_tokens: options.maxTokens ?? 1024,
          temperature: options.temperature ?? 0.7,
        }),
        signal,
      })

      if (!response.ok) {
        const body = await response.text().catch(() => '')
        throw new Error(`OpenAI ${response.status}: ${body || response.statusText}`)
      }

      const data = await response.json()
      return {
        content: data.choices[0].message.content,
        provider: 'openai',
        model: data.model,
        usage: data.usage
          ? {
              promptTokens: data.usage.prompt_tokens,
              completionTokens: data.usage.completion_tokens,
            }
          : undefined,
      }
    },
  }
}
