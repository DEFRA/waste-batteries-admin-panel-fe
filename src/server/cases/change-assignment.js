import {
  callCaseManagement,
  caseManagementUrl,
  CasesApiError
} from './case-management-api.js'

export const maxCasesPerChange = 100

async function changeAssignment({
  path,
  body,
  changedProperty,
  userId,
  traceId,
  failureMessage
}) {
  const { statusCode, json: outcome } = await callCaseManagement({
    url: caseManagementUrl(path),
    userId,
    traceId,
    body,
    failureMessage
  })
  if (
    !Array.isArray(outcome?.[changedProperty]) ||
    !Array.isArray(outcome?.failed)
  ) {
    throw new CasesApiError(failureMessage, statusCode)
  }

  return {
    changedCount: outcome[changedProperty].length,
    failedCount: outcome.failed.length
  }
}

/**
 * Assigns unassigned cases to the signed-in caseworker. A case that someone
 * else was assigned in the meantime is left alone and counted as failed.
 * @param {{ caseIds: string[], userId: string, userName?: string, traceId?: string }} assignment
 * @returns {Promise<{ changedCount: number, failedCount: number }>}
 */
export function assignCasesToCaller({ caseIds, userId, userName, traceId }) {
  return changeAssignment({
    path: '/cases/assign',
    body: {
      caseIds,
      assigneeId: userId,
      assigneeName: userName,
      actorName: userName,
      onlyIfUnassigned: true
    },
    changedProperty: 'assigned',
    userId,
    traceId,
    failureMessage: 'The case management service could not assign the cases.'
  })
}

/**
 * Unassigns cases, as the signed-in caseworker.
 * @param {{ caseIds: string[], userId: string, userName?: string, traceId?: string }} unassignment
 * @returns {Promise<{ changedCount: number, failedCount: number }>}
 */
export function unassignCases({ caseIds, userId, userName, traceId }) {
  return changeAssignment({
    path: '/cases/unassign',
    body: { caseIds, actorName: userName },
    changedProperty: 'unassigned',
    userId,
    traceId,
    failureMessage: 'The case management service could not unassign the cases.'
  })
}
