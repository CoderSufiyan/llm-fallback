import { describe, it, expect, beforeEach, vi } from 'vitest'
import { CircuitBreaker } from '../src/circuit-breaker'

describe('CircuitBreaker', () => {
  let breaker: CircuitBreaker

  beforeEach(() => {
    breaker = new CircuitBreaker({ threshold: 3, resetAfter: 60000 })
  })

  it('starts closed', () => {
    expect(breaker.getState()).toBe('closed')
    expect(breaker.canAttempt()).toBe(true)
  })

  it('stays closed under threshold', () => {
    breaker.recordFailure()
    breaker.recordFailure()
    expect(breaker.getState()).toBe('closed')
    expect(breaker.canAttempt()).toBe(true)
  })

  it('opens at threshold', () => {
    breaker.recordFailure()
    breaker.recordFailure()
    breaker.recordFailure()
    expect(breaker.getState()).toBe('open')
    expect(breaker.canAttempt()).toBe(false)
  })

  it('resets to closed on success', () => {
    breaker.recordFailure()
    breaker.recordFailure()
    breaker.recordSuccess()
    expect(breaker.getState()).toBe('closed')
    expect(breaker.canAttempt()).toBe(true)
  })

  it('transitions to half-open after resetAfter', () => {
    vi.useFakeTimers()
    breaker.recordFailure()
    breaker.recordFailure()
    breaker.recordFailure()
    expect(breaker.canAttempt()).toBe(false)

    vi.advanceTimersByTime(60001)
    expect(breaker.canAttempt()).toBe(true)
    expect(breaker.getState()).toBe('half-open')
    vi.useRealTimers()
  })

  it('closes from half-open on success', () => {
    vi.useFakeTimers()
    breaker.recordFailure()
    breaker.recordFailure()
    breaker.recordFailure()
    vi.advanceTimersByTime(60001)
    breaker.canAttempt() // triggers half-open
    breaker.recordSuccess()
    expect(breaker.getState()).toBe('closed')
    vi.useRealTimers()
  })

  it('reset() clears all state', () => {
    breaker.recordFailure()
    breaker.recordFailure()
    breaker.recordFailure()
    breaker.reset()
    expect(breaker.getState()).toBe('closed')
    expect(breaker.canAttempt()).toBe(true)
  })
})
