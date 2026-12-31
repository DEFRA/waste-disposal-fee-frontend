import { paths } from '#/server/common/constants/paths.js'
import { csvUploadRoutes } from '#/server/common/csv-upload/routes.js'
import { viewDefaultParametersController } from './controller.js'
import { defaultParametersUpload } from './upload.js'

/**
 * Sets up the routes for viewing the year's default parameters and
 * uploading new ones.
 * These routes are registered in src/server/plugins/router.js.
 */
export const defaultParameters = {
  plugin: {
    name: 'default-parameters',
    register(server, { calculatorApi, clock }) {
      server.route([
        {
          method: 'GET',
          path: paths.viewDefaultParameters,
          ...viewDefaultParametersController({ calculatorApi, clock })
        },
        ...csvUploadRoutes({
          upload: defaultParametersUpload,
          calculatorApi,
          clock
        })
      ])
    }
  }
}
