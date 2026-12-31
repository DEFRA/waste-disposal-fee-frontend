import { getUserSession } from '#/server/auth/entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import { runDetailsPage } from './page.js'

export function runDetailsController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const { viewModel, redirect, forgetChange } = await runDetailsPage({
        runId: request.params.runId,
        accessToken: getUserSession(request).accessToken,
        calculatorApi,
        classificationChanged: request.yar.get(
          sessionKeys.classificationChanged
        )
      })

      if (forgetChange) {
        request.yar.clear(sessionKeys.classificationChanged)
      }

      return redirect
        ? h.redirect(redirect)
        : h.view('calculation-run-details/index', viewModel)
    }
  }
}
