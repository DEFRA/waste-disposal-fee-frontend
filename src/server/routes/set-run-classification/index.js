import { paths } from '#/server/common/constants/paths.js'
import { runIdParams } from '#/server/routes/calculation-run-details/run-id.js'
import {
  changedController,
  classifyController,
  confirmController,
  confirmSubmitController,
  submitClassificationController
} from './controller.js'

const runPath = paths.setRunClassification('{runId}')

/**
 * Classifying a run, or changing its classification: choosing one,
 * confirming the change, and saying it's done.
 */
export const setRunClassification = {
  plugin: {
    name: 'set-run-classification',
    register(server, dependencies) {
      server.route([
        {
          method: 'GET',
          path: runPath,
          options: runIdParams,
          ...classifyController(dependencies)
        },
        {
          method: 'POST',
          path: paths.setRunClassificationSubmit,
          ...submitClassificationController(dependencies)
        },
        {
          method: 'GET',
          path: `${runPath}/Confirm`,
          options: runIdParams,
          ...confirmController(dependencies)
        },
        {
          method: 'POST',
          path: `${runPath}/Confirm`,
          options: runIdParams,
          ...confirmSubmitController(dependencies)
        },
        {
          method: 'GET',
          path: `${runPath}/Changed`,
          options: runIdParams,
          ...changedController(dependencies)
        }
      ])
    }
  }
}
