/**
 * @returns a local authority disposal cost as the API client gives it
 */
export function disposalCost(fields) {
  return {
    id: 1,
    relativeYear: 2026,
    createdBy: 'Test User',
    createdAt: new Date(Date.UTC(2026, 10, 26, 16, 20)),
    effectiveFrom: '2026-11-26T16:20:00',
    lapcapDataMasterId: 7,
    lapcapTempUniqueRef: 'ENG-AL',
    country: 'England',
    material: 'Aluminium',
    totalCost: 5000,
    ...fields
  }
}

/**
 * @returns costs for two nations, as the API gives them
 */
export function disposalCostSet() {
  return [
    disposalCost({ lapcapTempUniqueRef: 'ENG-AL', totalCost: 5000 }),
    disposalCost({
      lapcapTempUniqueRef: 'ENG-OT',
      material: 'Other materials',
      totalCost: 3400.5
    }),
    disposalCost({
      lapcapTempUniqueRef: 'WLS-AL',
      country: 'Wales',
      totalCost: -1750
    }),
    disposalCost({
      lapcapTempUniqueRef: 'WLS-GL',
      country: 'Wales',
      material: 'Glass',
      totalCost: 0
    })
  ]
}
