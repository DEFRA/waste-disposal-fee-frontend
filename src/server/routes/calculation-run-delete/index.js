import { paths } from '#/server/common/constants/paths.js'
import { runIdParams } from '#/server/routes/calculation-run-details/run-id.js'
import { deletePageController, deleteRunController } from './controller.js'

/**
 * Deleting a run: confirming it, and saying it's deleted.
 */
export const calculationRunDelete = {
  plugin: {
    name: 'calculation-run-delete',
    register(server, dependencies) {
      server.route([
        {
          method: 'GET',
          path: paths.calculationRunDelete('{runId}'),
          options: runIdParams,
          ...deletePageController(dependencies)
        },
        {
          method: 'POST',
          path: paths.calculationRunDeleteSubmit,
          ...deleteRunController(dependencies)
        }
      ])
    }
  }
}
