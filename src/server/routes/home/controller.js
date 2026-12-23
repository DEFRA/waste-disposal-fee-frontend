import { config } from '#/config/config.js'
import { getUserSession } from '#/server/auth/entra-id.js'
import { homePage } from './page.js'

export function homeController({ calculatorApi, clock }) {
  return {
    async handler(request, h) {
      const viewModel = await homePage({
        accessToken: getUserSession(request).accessToken,
        now: clock(),
        calculatorApi,
        relativeYearStartingMonth: config.get('relativeYearStartingMonth')
      })

      return h.view('home/index', viewModel)
    }
  }
}
