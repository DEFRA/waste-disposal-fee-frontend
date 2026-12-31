import { getUserSession } from '#/server/auth/entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { relativeYearInputs } from '#/server/common/helpers/relative-year-inputs.js'
import { changeFinancialYearPage, setFinancialYear } from './page.js'

function pageInputs(request, { calculatorApi, clock }) {
  return {
    accessToken: getUserSession(request).accessToken,
    calculatorApi,
    ...relativeYearInputs(request, clock)
  }
}

export function changeFinancialYearController(dependencies) {
  return {
    async handler(request, h) {
      const { viewModel } = await changeFinancialYearPage(
        pageInputs(request, dependencies)
      )

      return h.view('change-financial-year/index', viewModel)
    }
  }
}

export function setFinancialYearController(dependencies) {
  return {
    async handler(request, h) {
      const { viewModel, session, redirect } = await setFinancialYear({
        form: request.payload,
        ...pageInputs(request, dependencies)
      })

      if (viewModel) {
        return h.view('change-financial-year/index', viewModel)
      }

      request.yar.set(sessionKeys.relativeYear, session.relativeYear)
      return h.redirect(redirect)
    }
  }
}
