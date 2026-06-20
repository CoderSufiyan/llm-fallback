export type CircuitState = 'closed' | 'open' | 'half-open'

interface CircuitBreakerOptions {
  threshold: number
  resetAfter: number
}

export class CircuitBreaker {
  private state: CircuitState = 'closed'
  private failures = 0
  private lastFailureTime = 0

  constructor(private options: CircuitBreakerOptions) {}

  canAttempt(): boolean {
    if (this.state === 'closed') return true
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime >= this.options.resetAfter) {
        this.state = 'half-open'
        return true
      }
      return false
    }
    return true
  }

  recordSuccess(): void {
    this.failures = 0
    this.state = 'closed'
  }

  recordFailure(): void {
    this.failures++
    this.lastFailureTime = Date.now()
    if (this.failures >= this.options.threshold) {
      this.state = 'open'
    }
  }

  getState(): CircuitState {
    return this.state
  }

  reset(): void {
    this.failures = 0
    this.state = 'closed'
    this.lastFailureTime = 0
  }
}
