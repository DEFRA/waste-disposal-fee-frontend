import { paths } from '#/server/common/constants/paths.js'
import { csvUploadRoutes } from '#/server/common/csv-upload/routes.js'
import { viewLocalAuthorityDisposalCostsController } from './controller.js'
import { localAuthorityDisposalCostsUpload } from './upload.js'

/**
 * Sets up the routes for viewing the year's local authority disposal costs
 * and uploading new ones.
 * These routes are registered in src/server/plugins/router.js.
 */
export const localAuthorityDisposalCosts = {
  plugin: {
    name: 'local-authority-disposal-costs',
    register(server, { calculatorApi, clock }) {
      server.route([
        {
          method: 'GET',
          path: paths.viewLocalAuthorityDisposalCosts,
          ...viewLocalAuthorityDisposalCostsController({ calculatorApi, clock })
        },
        ...csvUploadRoutes({
          upload: localAuthorityDisposalCostsUpload,
          calculatorApi,
          clock
        })
      ])
    }
  }
}
