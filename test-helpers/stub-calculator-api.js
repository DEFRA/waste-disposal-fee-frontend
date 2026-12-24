import { vi } from 'vitest'

import { calculatorRunsPage } from './calculator-runs.js'

/**
 * A stand-in for the Calculator API client, for creating the server in tests.
 * By default the year has default parameters and disposal costs, and no runs.
 */
export function stubCalculatorApi() {
  return {
    getCalculatorRuns: vi.fn().mockResolvedValue(calculatorRunsPage()),
    hasDefaultParameters: vi.fn().mockResolvedValue(true),
    hasLocalAuthorityDisposalCosts: vi.fn().mockResolvedValue(true)
  }
}
