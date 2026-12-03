import { obligationCalculationsController } from './controller.js'

/**
 * Lists obligation calculations from waste-batteries-obligations-be.
 * No auth options: the server-wide default requires a signed-in admin.
 */
export const obligationCalculations = {
  plugin: {
    name: 'obligation-calculations',
    register(server) {
      server.route({
        method: 'GET',
        path: '/obligation-calculations',
        ...obligationCalculationsController
      })
    }
  }
}
