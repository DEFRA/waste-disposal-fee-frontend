import { getUserSession } from '#/server/auth/entra-id.js'
import { deletePage, deleteRun } from './page.js'

export function deletePageController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const { viewModel, redirect } = await deletePage({
        runId: request.params.runId,
        accessToken: getUserSession(request).accessToken,
        calculatorApi
      })

      return redirect
        ? h.redirect(redirect)
        : h.view('calculation-run-delete/index', viewModel)
    }
  }
}

export function deleteRunController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const { viewModel, redirect, failure } = await deleteRun({
        form: request.payload,
        accessToken: getUserSession(request).accessToken,
        calculatorApi
      })

      if (failure) {
        request.logger.error(
          failure.error,
          `Could not delete run ${failure.runId}: ${failure.error.message}`
        )
      }

      return redirect
        ? h.redirect(redirect)
        : h.view('calculation-run-delete/deleted', viewModel)
    }
  }
}
