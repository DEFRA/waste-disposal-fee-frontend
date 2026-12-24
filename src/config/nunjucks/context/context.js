import path from 'node:path'
import { readFileSync } from 'node:fs'

import { config } from '#/config/config.js'
import { buildAccountNavigation, buildNavigation } from './build-navigation.js'
import { getUserSession } from '#/server/auth/entra-id.js'
import { paths } from '#/server/common/constants/paths.js'
import { createLogger } from '#/server/common/helpers/logging/logger.js'

const logger = createLogger()
const assetPath = config.get('assetPath')
const manifestPath = path.join(
  config.get('root'),
  '.public/.vite/manifest.json'
)

let viteManifest

export function context(request) {
  if (config.get('isProduction') && !viteManifest) {
    try {
      viteManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'))
    } catch (error) {
      logger.error(`Vite ${path.basename(manifestPath)} not found`)
    }
  }

  const userName = getUserSession(request)?.name

  return {
    assetPath: `${assetPath}/assets`,
    serviceName: 'Calculate waste disposal fees',
    serviceUrl: paths.home,
    navigation: buildNavigation(request),
    accountNavigation: buildAccountNavigation(userName),
    getAssetPath(asset) {
      if (!config.get('isProduction')) {
        return `${assetPath}/${asset}`
      }

      const viteAssetPath = viteManifest?.[asset]?.file
      return `${assetPath}/${viteAssetPath ?? asset}`
    }
  }
}
