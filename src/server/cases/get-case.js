import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  callCaseManagement,
  caseManagementUrl,
  CasesApiError
} from './case-management-api.js'
import { batteriesPomSubmissionCaseType } from './list-cases.js'

const failureMessage = 'The case management service could not return the case.'

export const casePath = (caseId) => `/cases/${encodeURIComponent(caseId)}`

export async function getCase({ caseId, userId, traceId }) {
  let found
  try {
    found = await callCaseManagement({
      url: caseManagementUrl(casePath(caseId)),
      userId,
      traceId,
      failureMessage
    })
  } catch (error) {
    if (error.statusCode === statusCodes.notFound) {
      return null
    }
    throw error
  }

  const caseItem = found.json
  if (typeof caseItem?.id !== 'string') {
    throw new CasesApiError(failureMessage, found.statusCode)
  }
  return caseItem.caseType === batteriesPomSubmissionCaseType ? caseItem : null
}
