import { getUserSession } from '#/server/auth/entra-id.js'
import { relativeYearInputs } from '#/server/common/helpers/relative-year-inputs.js'
import { runCalculator, runCalculatorPage, runStartedPage } from './page.js'

const views = {
  form: 'run-a-new-calculation/index',
  unable: 'run-a-new-calculation/unable'
}

export function runCalculatorPageController({ clock }) {
  return {
    handler(request, h) {
      const { viewModel } = runCalculatorPage(
        relativeYearInputs(request, clock)
      )
      return h.view(views.form, viewModel)
    }
  }
}

export function runCalculatorController({ calculatorApi, clock }) {
  return {
    async handler(request, h) {
      const user = getUserSession(request)
      const { view, viewModel, redirect } = await runCalculator({
        form: request.payload,
        accessToken: user.accessToken,
        userName: user.name,
        calculatorApi,
        ...relativeYearInputs(request, clock)
      })

      return redirect ? h.redirect(redirect) : h.view(views[view], viewModel)
    }
  }
}

export function runStartedController({ clock }) {
  return {
    handler(request, h) {
      const { viewModel } = runStartedPage({
        calculationName: request.query.calculationName,
        ...relativeYearInputs(request, clock)
      })

      return h.view('run-a-new-calculation/started', viewModel)
    }
  }
}
