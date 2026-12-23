import {
  acceptCaseController,
  acceptCaseFormController,
  assignCaseToMeController,
  caseDetailController,
  rejectCaseController,
  rejectCaseFormController,
  unassignCaseController
} from './controller.js'

export const caseDetail = {
  plugin: {
    name: 'case-detail',
    register(server) {
      server.route([
        { method: 'GET', path: '/cases/{caseId}', ...caseDetailController },
        {
          method: 'POST',
          path: '/cases/{caseId}/assign-to-me',
          ...assignCaseToMeController
        },
        {
          method: 'POST',
          path: '/cases/{caseId}/unassign',
          ...unassignCaseController
        },
        {
          method: 'GET',
          path: '/cases/{caseId}/accept',
          ...acceptCaseFormController
        },
        {
          method: 'POST',
          path: '/cases/{caseId}/accept',
          ...acceptCaseController
        },
        {
          method: 'GET',
          path: '/cases/{caseId}/reject',
          ...rejectCaseFormController
        },
        {
          method: 'POST',
          path: '/cases/{caseId}/reject',
          ...rejectCaseController
        }
      ])
    }
  }
}
