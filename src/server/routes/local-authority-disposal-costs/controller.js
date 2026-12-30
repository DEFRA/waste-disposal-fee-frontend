import { config } from '#/config/config.js'
import { getUserSession } from '#/server/auth/entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { viewLocalAuthorityDisposalCostsPage } from './page.js'

export function viewLocalAuthorityDisposalCostsController({
  calculatorApi,
  clock
}) {
  return {
    async handler(request, h) {
      const { viewModel } = await viewLocalAuthorityDisposalCostsPage({
        accessToken: getUserSession(request).accessToken,
        now: clock(),
        calculatorApi,
        relativeYearStartingMonth: config.get('relativeYearStartingMonth'),
        sessionRelativeYear: request.yar.get(sessionKeys.relativeYear)
      })

      return h.view('local-authority-disposal-costs/index', viewModel)
    }
  }
}
