import type { Adapter, CompleteOptions, CompleteResult } from '../types'

export function anthropic(config: {
  apiKey: string
  model?: string
  baseUrl?: string
}): Adapter {
  const model = config.model ?? 'claude-haiku-4-5-20251001'
  const baseUrl = config.baseUrl ?? 'https://api.anthropic.com'

  return {
    name: 'anthropic',
    async complete(options: CompleteOptions, signal: AbortSignal): Promise<CompleteResult> {
      const systemMessages = options.messages.filter(m => m.role === 'system')
      const conversationMessages = options.messages.filter(m => m.role !== 'system')

      const body: Record<string, unknown> = {
        model: options.model ?? model,
        messages: conversationMessages,
        max_tokens: options.maxTokens ?? 1024,
        temperature: options.temperature ?? 0.7,
      }

      if (systemMessages.length > 0) {
        body.system = systemMessages.map(m => m.content).join('\n')
      }

      const response = await fetch(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal,
      })

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        throw new Error(`Anthropic ${response.status}: ${text || response.statusText}`)
      }

      const data = await response.json()
      return {
        content: data.content[0].text,
        provider: 'anthropic',
        model: data.model,
        usage: data.usage
          ? {
              promptTokens: data.usage.input_tokens,
              completionTokens: data.usage.output_tokens,
            }
          : undefined,
      }
    },
  }
}
