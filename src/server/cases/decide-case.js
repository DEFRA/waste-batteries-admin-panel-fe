import { callCaseManagement, caseManagementUrl } from './case-management-api.js'
import { casePath } from './get-case.js'

export const caseDecisions = {
  accept: {
    actionId: 'accept',
    failureMessage: 'The case management service could not accept the case.'
  },
  reject: {
    actionId: 'reject',
    failureMessage: 'The case management service could not reject the case.'
  }
}

export async function decideCase({
  caseId,
  decision,
  reason,
  userId,
  userName,
  userEmail,
  traceId
}) {
  const { actionId, failureMessage } = decision
  await callCaseManagement({
    url: caseManagementUrl(`${casePath(caseId)}/actions/${actionId}`),
    userId,
    traceId,
    body: {
      ...(reason && { decision: { reason } }),
      actorName: userName,
      actorEmail: userEmail
    },
    failureMessage
  })
}
