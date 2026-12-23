import {
  assignToMeController,
  casesController,
  unassignController
} from './controller.js'

/**
 * Lists BatteriesPomSubmission cases from waste-regulator-case-management,
 * and assigns the selected ones to the signed-in user or unassigns them.
 * Default auth: signed in with the required role.
 */
export const cases = {
  plugin: {
    name: 'cases',
    register(server) {
      server.route([
        { method: 'GET', path: '/cases', ...casesController },
        {
          method: 'POST',
          path: '/cases/assign-to-me',
          ...assignToMeController
        },
        { method: 'POST', path: '/cases/unassign', ...unassignController }
      ])
    }
  }
}
