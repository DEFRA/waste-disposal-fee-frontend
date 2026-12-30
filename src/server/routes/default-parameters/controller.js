import { getUserSession } from '#/server/auth/entra-id.js'
import { relativeYearInputs } from '#/server/common/helpers/relative-year-inputs.js'
import { viewDefaultParametersPage } from './page.js'

export function viewDefaultParametersController({ calculatorApi, clock }) {
  return {
    async handler(request, h) {
      const { viewModel } = await viewDefaultParametersPage({
        accessToken: getUserSession(request).accessToken,
        calculatorApi,
        ...relativeYearInputs(request, clock)
      })

      return h.view('default-parameters/index', viewModel)
    }
  }
}
