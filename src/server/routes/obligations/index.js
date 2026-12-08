import {
  obligationsController,
  obligationsPostController
} from './controller.js'

/**
 * Choose a compliance year and scheme to view an indicative obligation.
 * Default auth: signed in with the required role.
 */
export const obligations = {
  plugin: {
    name: 'obligations',
    register(server) {
      server.route([
        { method: 'GET', path: '/obligations', ...obligationsController },
        { method: 'POST', path: '/obligations', ...obligationsPostController }
      ])
    }
  }
}
