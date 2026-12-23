import { homePage } from './page.js'

describe('#homePage', () => {
  const stubApi = (relativeYears) => ({
    getRelativeYears: vi.fn().mockResolvedValue(relativeYears)
  })

  test.each([
    {
      when: 'it is after the start of the year',
      now: '2026-10-01T12:00:00Z',
      relativeYears: [2024, 2025],
      financialYears: ['2026-27', '2025-26', '2024-25']
    },
    {
      when: 'it is before the start of the year',
      now: '2026-03-31T12:00:00Z',
      relativeYears: [2024, 2025, 2026],
      financialYears: ['2025-26', '2024-25']
    },
    {
      when: 'there are no runs yet',
      now: '2026-10-01T12:00:00Z',
      relativeYears: [],
      financialYears: ['2026-27']
    }
  ])(
    'Should list the financial years, current first, when $when',
    async ({ now, relativeYears, financialYears }) => {
      const result = await homePage({
        accessToken: 'user-token',
        now: new Date(now),
        calculatorApi: stubApi(relativeYears),
        relativeYearStartingMonth: 4
      })

      expect(result).toEqual({
        pageTitle: 'Home',
        heading: 'Home',
        financialYears
      })
    }
  )

  test("Should call the API with the user's access token", async () => {
    const calculatorApi = stubApi([])

    await homePage({
      accessToken: 'user-token',
      now: new Date('2026-10-01T12:00:00Z'),
      calculatorApi,
      relativeYearStartingMonth: 4
    })

    expect(calculatorApi.getRelativeYears).toHaveBeenCalledWith('user-token')
  })
})
