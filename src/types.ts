export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface CompleteOptions {
  messages: Message[]
  model?: string
  maxTokens?: number
  temperature?: number
}

export interface CompleteResult {
  content: string
  provider: string
  model: string
  usage?: {
    promptTokens: number
    completionTokens: number
  }
}

export interface FallbackOptions {
  timeout?: number
  retries?: number
  circuitBreaker?: {
    threshold?: number
    resetAfter?: number
  }
}

export interface Adapter {
  name: string
  complete(options: CompleteOptions, signal: AbortSignal): Promise<CompleteResult>
}
