import { obligationDetailController } from './controller.js'

/**
 * An indicative obligation for a scheme and year, with its calculation.
 * Default auth: signed in with the required role.
 */
export const obligationDetail = {
  plugin: {
    name: 'obligation-detail',
    register(server) {
      server.route({
        method: 'GET',
        path: '/obligations/{year}/{schemeId}',
        ...obligationDetailController
      })
    }
  }
}
