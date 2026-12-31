import inert from '@hapi/inert'

import { auth } from '../routes/auth/index.js'
import { calculationRunDelete } from '../routes/calculation-run-delete/index.js'
import { calculationRunDetails } from '../routes/calculation-run-details/index.js'
import { changeFinancialYear } from '../routes/change-financial-year/index.js'
import { defaultParameters } from '../routes/default-parameters/index.js'
import { fileDownload } from '../routes/file-download/index.js'
import { localAuthorityDisposalCosts } from '../routes/local-authority-disposal-costs/index.js'
import { health } from '../routes/health/index.js'
import { home } from '../routes/home/index.js'
import { runANewCalculation } from '../routes/run-a-new-calculation/index.js'
import { setRunClassification } from '../routes/set-run-classification/index.js'
import { standardError } from '../routes/standard-error/index.js'
import { serveStaticFiles } from './serve-static-files.js'
import { config } from '#/config/config.js'

export const router = {
  plugin: {
    name: 'router',
    async register(server, { calculatorApi, clock }) {
      await server.register([inert])

      // Health-check route. Used by platform to check if service is running, do not remove!
      await server.register([health])

      // Application specific routes, add your own routes here
      await server.register([
        auth,
        { plugin: home, options: { calculatorApi, clock } },
        { plugin: changeFinancialYear, options: { calculatorApi, clock } },
        { plugin: defaultParameters, options: { calculatorApi, clock } },
        {
          plugin: localAuthorityDisposalCosts,
          options: { calculatorApi, clock }
        },
        { plugin: runANewCalculation, options: { calculatorApi, clock } },
        { plugin: calculationRunDetails, options: { calculatorApi } },
        { plugin: setRunClassification, options: { calculatorApi } },
        { plugin: calculationRunDelete, options: { calculatorApi } },
        { plugin: fileDownload, options: { calculatorApi } },
        standardError
      ])

      // Static assets
      if (!config.get('isProduction') && !config.get('isTest')) {
        const createViteServer = (await import('vite')).createServer
        const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: 'custom'
        })

        await server.register({
          plugin: (await import('@defra/hapi-connect')).default,
          options: {
            path: '/public',
            middleware: [vite.middlewares]
          }
        })
      } else {
        await server.register(serveStaticFiles)
      }
    }
  }
}
