import { paths } from '#/server/common/constants/paths.js'
import {
  runCalculatorController,
  runCalculatorPageController,
  runStartedController
} from './controller.js'

/**
 * Running the calculator: naming a run, starting it, and saying it has
 * started or why it couldn't.
 */
export const runANewCalculation = {
  plugin: {
    name: 'run-a-new-calculation',
    register(server, dependencies) {
      server.route([
        {
          method: 'GET',
          path: paths.runANewCalculation,
          ...runCalculatorPageController(dependencies)
        },
        {
          method: 'POST',
          path: paths.runCalculator,
          ...runCalculatorController(dependencies)
        },
        {
          method: 'GET',
          path: paths.runCalculatorConfirmation,
          ...runStartedController(dependencies)
        }
      ])
    }
  }
}
