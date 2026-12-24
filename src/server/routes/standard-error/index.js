import { paths } from '#/server/common/constants/paths.js'

/**
 * The page an unexpected error sends the user to.
 */
export const standardError = {
  plugin: {
    name: 'standard-error',
    register(server) {
      server.route({
        method: 'GET',
        path: paths.standardError,
        handler: (_request, h) => h.view('standard-error/index')
      })
    }
  }
}
