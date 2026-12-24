import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

const maxPages = 50
const unreadableMessage =
  'The submissions service could not return submissions.'

export class PomSubmissionsApiError extends Error {
  constructor(message, statusCode) {
    super(message)
    this.name = 'PomSubmissionsApiError'
    this.statusCode = statusCode
  }
}

function pomSubmissionsUrl({
  schemeOrgId,
  period,
  memberOrgId,
  includeSuperseded,
  pageNumber
}) {
  const url = new URL('/pom-submissions', config.get('submitApi.url'))
  url.searchParams.set('schemeOrgId', schemeOrgId)
  url.searchParams.set('compliancePeriodYears', period.year)
  url.searchParams.set('compliancePeriodQuarters', period.quarter.text)
  if (memberOrgId) {
    url.searchParams.set('memberOrgId', memberOrgId)
  }
  if (includeSuperseded) {
    url.searchParams.set('returnCurrentOnly', 'false')
  }
  url.searchParams.set('pageNumber', pageNumber)
  return url
}

const failureMessage = (statusCode) =>
  statusCode === statusCodes.unauthorized ||
  statusCode === statusCodes.forbidden
    ? 'The submissions service refused this sign-in.'
    : unreadableMessage

async function fetchPage(url, headers) {
  let response
  try {
    response = await fetch(url, { headers })
  } catch {
    throw new PomSubmissionsApiError(
      'The submissions service could not be reached.',
      0
    )
  }

  if (!response.ok) {
    throw new PomSubmissionsApiError(
      failureMessage(response.status),
      response.status
    )
  }

  const page = await response.json().catch(() => null)
  if (!Array.isArray(page?.items)) {
    throw new PomSubmissionsApiError(unreadableMessage, response.status)
  }
  return page
}

export async function listPomSubmissions({
  accessToken,
  schemeOrgId,
  period,
  memberOrgId,
  includeSuperseded = false,
  traceId
}) {
  const headers = {
    accept: 'application/json',
    authorization: `Bearer ${accessToken}`
  }
  if (traceId) {
    headers[config.get('tracing.header')] = traceId
  }

  const submissions = []
  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber++) {
    const page = await fetchPage(
      pomSubmissionsUrl({
        schemeOrgId,
        period,
        memberOrgId,
        includeSuperseded,
        pageNumber
      }),
      headers
    )
    submissions.push(...page.items)
    if (!page.hasNextPage) {
      return submissions
    }
  }
  throw new PomSubmissionsApiError(unreadableMessage, statusCodes.ok)
}
