/**
 * A run as the Calculator API client returns it, with createdAt as a Date.
 */
export function calculatorRun(fields) {
  return {
    runId: 101,
    runClassification: 'Initial',
    runName: 'April run',
    createdAt: new Date('2026-07-01T09:05:00Z'),
    createdBy: 'Test User',
    runStatus: 'Completed',
    ...fields
  }
}

/**
 * A page of runs as the Calculator API client returns it.
 */
export function calculatorRunsPage(
  records = [],
  { totalRecords = records.length, pageNumber = 1, pageSize = 10 } = {}
) {
  return { records, totalRecords, pageNumber, pageSize }
}
