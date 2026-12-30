import { getUserSession } from '#/server/auth/entra-id.js'
import { relativeYearInputs } from '#/server/common/helpers/relative-year-inputs.js'
import { viewLocalAuthorityDisposalCostsPage } from './page.js'

export function viewLocalAuthorityDisposalCostsController({
  calculatorApi,
  clock
}) {
  return {
    async handler(request, h) {
      const { viewModel } = await viewLocalAuthorityDisposalCostsPage({
        accessToken: getUserSession(request).accessToken,
        calculatorApi,
        ...relativeYearInputs(request, clock)
      })

      return h.view('local-authority-disposal-costs/index', viewModel)
    }
  }
}
