import { getUserSession } from '#/server/auth/entra-id.js'
import { sessionKeys } from '#/server/common/constants/session-keys.js'
import {
  changedPage,
  classifyPage,
  confirmClassification,
  confirmPage,
  submitClassification
} from './page.js'

function apiInputs(request, calculatorApi) {
  return { accessToken: getUserSession(request).accessToken, calculatorApi }
}

function viewOrRedirect(h, view, { viewModel, redirect }) {
  return redirect ? h.redirect(redirect) : h.view(view, viewModel)
}

export function classifyController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const result = await classifyPage({
        runId: request.params.runId,
        ...apiInputs(request, calculatorApi)
      })
      return viewOrRedirect(h, 'set-run-classification/index', result)
    }
  }
}

export function submitClassificationController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const result = await submitClassification({
        form: request.payload,
        ...apiInputs(request, calculatorApi)
      })
      return viewOrRedirect(h, 'set-run-classification/index', result)
    }
  }
}

export function confirmController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const result = await confirmPage({
        runId: request.params.runId,
        classification: request.query.classification,
        ...apiInputs(request, calculatorApi)
      })
      return viewOrRedirect(h, 'set-run-classification/confirm', result)
    }
  }
}

export function confirmSubmitController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const { redirect, classificationChanged } = await confirmClassification({
        runId: request.params.runId,
        form: request.payload,
        ...apiInputs(request, calculatorApi)
      })

      if (classificationChanged) {
        request.yar.set(
          sessionKeys.classificationChanged,
          classificationChanged
        )
      }

      return h.redirect(redirect)
    }
  }
}

export function changedController({ calculatorApi }) {
  return {
    async handler(request, h) {
      const result = await changedPage({
        runId: request.params.runId,
        classificationChanged: request.yar.get(
          sessionKeys.classificationChanged
        ),
        ...apiInputs(request, calculatorApi)
      })
      return viewOrRedirect(h, 'set-run-classification/changed', result)
    }
  }
}
