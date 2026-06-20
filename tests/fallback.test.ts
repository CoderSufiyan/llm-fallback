import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createFallback, FallbackClient, FallbackError } from '../src/fallback'
import type { Adapter, CompleteOptions, CompleteResult } from '../src/types'

const mockResult = (provider: string): CompleteResult => ({
  content: `Hello from ${provider}`,
  provider,
  model: `${provider}-model`,
  usage: { promptTokens: 10, completionTokens: 5 },
})

function makeAdapter(name: string, impl: (opts: CompleteOptions) => Promise<CompleteResult>): Adapter {
  return { name, complete: vi.fn().mockImplementation(impl) }
}

function successAdapter(name: string): Adapter {
  return makeAdapter(name, async () => mockResult(name))
}

function failAdapter(name: string, message = 'provider error'): Adapter {
  return makeAdapter(name, async () => { throw new Error(message) })
}

describe('createFallback', () => {
  it('returns a FallbackClient', () => {
    const client = createFallback([successAdapter('openai')])
    expect(client).toBeInstanceOf(FallbackClient)
  })
})

describe('FallbackClient.complete', () => {
  it('returns result from first successful provider', async () => {
    const client = createFallback([successAdapter('openai'), successAdapter('anthropic')])
    const result = await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    expect(result.provider).toBe('openai')
    expect(result.content).toBe('Hello from openai')
  })

  it('falls back to second provider when first fails', async () => {
    const client = createFallback([failAdapter('openai'), successAdapter('anthropic')])
    const result = await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    expect(result.provider).toBe('anthropic')
  })

  it('falls back through all providers', async () => {
    const client = createFallback([
      failAdapter('openai'),
      failAdapter('anthropic'),
      successAdapter('gemini'),
    ])
    const result = await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    expect(result.provider).toBe('gemini')
  })

  it('throws FallbackError when all providers fail', async () => {
    const client = createFallback([failAdapter('openai', 'bad key'), failAdapter('anthropic', 'rate limit')])
    await expect(
      client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    ).rejects.toThrow(FallbackError)
  })

  it('FallbackError contains errors from all providers', async () => {
    const client = createFallback([failAdapter('openai', 'bad key'), failAdapter('anthropic', 'rate limit')])
    try {
      await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    } catch (err) {
      expect(err).toBeInstanceOf(FallbackError)
      const fe = err as FallbackError
      expect(fe.errors).toHaveLength(2)
      expect(fe.errors[0].provider).toBe('openai')
      expect(fe.errors[1].provider).toBe('anthropic')
    }
  })

  it('retries a provider before moving on', async () => {
    let calls = 0
    const flaky = makeAdapter('flaky', async () => {
      calls++
      if (calls < 3) throw new Error('flaky')
      return mockResult('flaky')
    })
    const client = createFallback([flaky], { retries: 2 })
    const result = await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    expect(result.provider).toBe('flaky')
    expect(calls).toBe(3)
  })

  it('skips provider when circuit breaker is open', async () => {
    const failing = failAdapter('openai')
    const backup = successAdapter('anthropic')
    const client = createFallback([failing, backup], {
      circuitBreaker: { threshold: 2, resetAfter: 60000 },
    })

    // Trip the circuit breaker
    await client.complete({ messages: [{ role: 'user', content: 'hi' }] }).catch(() => {})
    await client.complete({ messages: [{ role: 'user', content: 'hi' }] }).catch(() => {})

    // Now openai circuit should be open — anthropic takes over
    const result = await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    expect(result.provider).toBe('anthropic')
  })

  it('passes usage data through', async () => {
    const client = createFallback([successAdapter('openai')])
    const result = await client.complete({ messages: [{ role: 'user', content: 'hi' }] })
    expect(result.usage).toEqual({ promptTokens: 10, completionTokens: 5 })
  })
})

describe('FallbackClient.getCircuitStates', () => {
  it('returns closed for all adapters initially', () => {
    const client = createFallback([successAdapter('openai'), successAdapter('anthropic')])
    const states = client.getCircuitStates()
    expect(states).toEqual({ openai: 'closed', anthropic: 'closed' })
  })

  it('reflects open state after threshold failures', async () => {
    const client = createFallback([failAdapter('openai')], {
      circuitBreaker: { threshold: 1, resetAfter: 60000 },
    })
    await client.complete({ messages: [{ role: 'user', content: 'hi' }] }).catch(() => {})
    expect(client.getCircuitStates().openai).toBe('open')
  })
})
