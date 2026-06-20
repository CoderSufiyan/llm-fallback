import { CircuitBreaker } from './circuit-breaker'
import type { Adapter, CompleteOptions, CompleteResult, FallbackOptions } from './types'

export class FallbackError extends Error {
  constructor(
    message: string,
    public readonly errors: Array<{ provider: string; error: Error }>
  ) {
    super(message)
    this.name = 'FallbackError'
  }
}

export class FallbackClient {
  private breakers: Map<string, CircuitBreaker>
  private opts: {
    timeout: number
    retries: number
    circuitBreaker: { threshold: number; resetAfter: number }
  }

  constructor(
    private adapters: Adapter[],
    options: FallbackOptions = {}
  ) {
    this.opts = {
      timeout: options.timeout ?? 10000,
      retries: options.retries ?? 0,
      circuitBreaker: {
        threshold: options.circuitBreaker?.threshold ?? 3,
        resetAfter: options.circuitBreaker?.resetAfter ?? 60000,
      },
    }

    this.breakers = new Map(
      adapters.map(a => [
        a.name,
        new CircuitBreaker(this.opts.circuitBreaker),
      ])
    )
  }

  async complete(options: CompleteOptions): Promise<CompleteResult> {
    const errors: Array<{ provider: string; error: Error }> = []

    for (const adapter of this.adapters) {
      const breaker = this.breakers.get(adapter.name)!

      if (!breaker.canAttempt()) {
        errors.push({
          provider: adapter.name,
          error: new Error('Circuit breaker open'),
        })
        continue
      }

      let lastError: Error | null = null

      for (let attempt = 0; attempt <= this.opts.retries; attempt++) {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), this.opts.timeout)

        try {
          const result = await adapter.complete(options, controller.signal)
          clearTimeout(timer)
          breaker.recordSuccess()
          return result
        } catch (err) {
          clearTimeout(timer)
          lastError = err instanceof Error ? err : new Error(String(err))
        }
      }

      breaker.recordFailure()
      errors.push({ provider: adapter.name, error: lastError! })
    }

    throw new FallbackError(
      `All ${this.adapters.length} provider(s) failed: ${errors.map(e => `${e.provider}(${e.error.message})`).join(', ')}`,
      errors
    )
  }

  getCircuitStates(): Record<string, string> {
    const states: Record<string, string> = {}
    for (const [name, breaker] of this.breakers) {
      states[name] = breaker.getState()
    }
    return states
  }
}

export function createFallback(adapters: Adapter[], options?: FallbackOptions): FallbackClient {
  return new FallbackClient(adapters, options)
}
