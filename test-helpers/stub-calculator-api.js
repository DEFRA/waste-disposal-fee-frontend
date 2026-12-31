import { vi } from 'vitest'

import { calculatorRunsPage } from './calculator-runs.js'

/**
 * A stand-in for the Calculator API client, for creating the server in tests.
 * By default the home page finds default parameters and disposal costs for
 * the year and no runs, the default parameters and disposal costs pages find
 * none to list, the API has no relative years, and saving works. A run's
 * name is free and starting it works.
 */
export function stubCalculatorApi() {
  return {
    calculatorRunNameExists: vi.fn().mockResolvedValue(false),
    startCalculatorRun: vi.fn().mockResolvedValue({ started: true }),
    getCalculatorRun: vi.fn().mockResolvedValue(null),
    getRunClassifications: vi.fn().mockResolvedValue(null),
    setRunClassification: vi.fn().mockResolvedValue(true),
    deleteCalculatorRun: vi.fn().mockResolvedValue(undefined),
    downloadResultFile: vi.fn().mockRejectedValue(new Error('No file')),
    getBillingDecisions: vi
      .fn()
      .mockResolvedValue({ accepted: 0, rejected: 0, noAction: 0, pending: 0 }),
    getCalculatorRuns: vi.fn().mockResolvedValue(calculatorRunsPage()),
    getDefaultParameters: vi.fn().mockResolvedValue(null),
    getLocalAuthorityDisposalCosts: vi.fn().mockResolvedValue(null),
    getRelativeYears: vi.fn().mockResolvedValue([]),
    hasDefaultParameters: vi.fn().mockResolvedValue(true),
    hasLocalAuthorityDisposalCosts: vi.fn().mockResolvedValue(true),
    saveDefaultParameters: vi.fn().mockResolvedValue({ saved: true }),
    saveLocalAuthorityDisposalCosts: vi.fn().mockResolvedValue({ saved: true })
  }
}
