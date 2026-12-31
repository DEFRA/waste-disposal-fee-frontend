import { paths } from '#/server/common/constants/paths.js'
import { runIdParams } from '#/server/routes/calculation-run-details/run-id.js'
import {
  downloadErrorController,
  downloadResultFileController
} from './controller.js'

/**
 * Downloading a run's results file, and the page for when that fails.
 */
export const fileDownload = {
  plugin: {
    name: 'file-download',
    register(server, dependencies) {
      server.route([
        {
          method: 'GET',
          path: paths.downloadResultFile('{runId}'),
          options: runIdParams,
          ...downloadResultFileController(dependencies)
        },
        {
          method: 'GET',
          path: paths.downloadError,
          ...downloadErrorController
        }
      ])
    }
  }
}
