import { paths } from '#/server/common/constants/paths.js'
import { runDetailsController } from './controller.js'
import { runIdParams } from './run-id.js'

/**
 * A run's details, its state and what can be done with it next.
 */
export const calculationRunDetails = {
  plugin: {
    name: 'calculation-run-details',
    register(server, dependencies) {
      server.route({
        method: 'GET',
        path: paths.calculationRunDetails('{runId}'),
        options: runIdParams,
        ...runDetailsController(dependencies)
      })
    }
  }
}
