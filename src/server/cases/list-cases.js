import {
  callCaseManagement,
  caseManagementUrl,
  CasesApiError
} from './case-management-api.js'

export { CasesApiError }

export const batteriesPomSubmissionCaseType = 'BatteriesPomSubmission'

const failureMessage = 'The case management service could not return cases.'

const tabFilters = {
  unassigned: [
    ['assignedTo', 'nobody'],
    ['isTerminal', 'false']
  ],
  mine: [['assignedTo', 'self']],
  team: [['assignedTo', 'others']],
  completed: [['isTerminal', 'true']]
}

export const caseTabs = Object.keys(tabFilters)

function casesUrl({ tab, sort, dir, page, pageSize }) {
  const url = caseManagementUrl('/cases')
  url.searchParams.set('caseType', batteriesPomSubmissionCaseType)
  for (const [name, value] of tabFilters[tab]) {
    url.searchParams.append(name, value)
  }
  if (sort) {
    url.searchParams.set('sort', sort)
  }
  if (dir) {
    url.searchParams.set('dir', dir)
  }
  url.searchParams.set('page', page)
  url.searchParams.set('pageSize', pageSize)
  return url
}

/**
 * Lists one page of BatteriesPomSubmission cases for a tab of the cases page.
 * @param {{ userId: string, tab: 'unassigned' | 'mine' | 'team' | 'completed', sort?: string, dir?: string, page?: number, pageSize?: number, traceId?: string }} query
 * @returns {Promise<{ items: object[], totalCount: number, page: number, pageSize: number }>}
 */
export async function listCases({
  userId,
  tab,
  sort,
  dir,
  page = 1,
  pageSize = 20,
  traceId
}) {
  const { statusCode, json: casePage } = await callCaseManagement({
    url: casesUrl({ tab, sort, dir, page, pageSize }),
    userId,
    traceId,
    failureMessage
  })
  if (!Array.isArray(casePage?.items)) {
    throw new CasesApiError(failureMessage, statusCode)
  }

  return casePage
}
