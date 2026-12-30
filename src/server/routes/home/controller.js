import { getUserSession } from '#/server/auth/entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { relativeYearInputs } from '#/server/common/helpers/relative-year-inputs.js'
import { homePage } from './page.js'

export function homeController({ calculatorApi, clock }) {
  return {
    async handler(request, h) {
      const { viewModel, session } = await homePage({
        accessToken: getUserSession(request).accessToken,
        calculatorApi,
        ...relativeYearInputs(request, clock),
        query: request.query
      })

      request.yar.set(sessionKeys.relativeYear, session.relativeYear)

      return h.view('home/index', viewModel)
    }
  }
}
