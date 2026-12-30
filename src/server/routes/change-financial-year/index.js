import { paths } from '#/server/common/constants/paths.js'
import {
  changeFinancialYearController,
  setFinancialYearController
} from './controller.js'

/**
 * The year selector: which financial year the other pages show.
 */
export const changeFinancialYear = {
  plugin: {
    name: 'change-financial-year',
    register(server, dependencies) {
      server.route([
        {
          method: 'GET',
          path: paths.changeFinancialYear,
          ...changeFinancialYearController(dependencies)
        },
        {
          method: 'POST',
          path: paths.changeFinancialYear,
          ...setFinancialYearController(dependencies)
        }
      ])
    }
  }
}
