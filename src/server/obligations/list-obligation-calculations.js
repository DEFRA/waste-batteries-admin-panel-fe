import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

export class ObligationsApiError extends Error {
  constructor(message, statusCode, detail) {
    super(message)
    this.name = 'ObligationsApiError'
    this.statusCode = statusCode
    this.detail = detail
  }
}

function obligationsUrl({ compliancePeriodYear, schemeOrgId }) {
  const url = new URL(
    '/obligation-calculations',
    config.get('obligationsApi.url')
  )
  url.searchParams.set('compliancePeriodYear', compliancePeriodYear)
  if (schemeOrgId) {
    url.searchParams.set('schemeOrgId', schemeOrgId)
  }
  return url
}

function failureMessage(statusCode, problem) {
  if (
    statusCode === statusCodes.unauthorized ||
    statusCode === statusCodes.forbidden
  ) {
    return 'The obligations service refused this sign-in.'
  }

  if (statusCode === statusCodes.badRequest) {
    const messages = problem?.errors
      ? Object.values(problem.errors)
          .flat()
          .filter((message) => typeof message === 'string' && message)
      : []
    if (messages.length > 0) {
      return messages.join(' ')
    }
  }

  return 'The obligations service could not return calculations.'
}

/**
 * Lists obligation calculations. Pass the signed-in user's access token.
 * The obligations service requires scp Obligations.Read on an Entra token.
 * @param {{ accessToken: string, compliancePeriodYear: string, schemeOrgId?: string, traceId?: string }} query
 */
export async function listObligationCalculations({
  accessToken,
  compliancePeriodYear,
  schemeOrgId,
  traceId
}) {
  const headers = {
    accept: 'application/json',
    authorization: `Bearer ${accessToken}`
  }
  if (traceId) {
    headers[config.get('tracing.header')] = traceId
  }

  let response
  try {
    response = await fetch(
      obligationsUrl({ compliancePeriodYear, schemeOrgId }),
      { headers }
    )
  } catch {
    throw new ObligationsApiError(
      'The obligations service could not be reached.',
      0
    )
  }

  if (!response.ok) {
    const detail = response.headers.get('www-authenticate')
    const problem = await response.json().catch(() => null)
    throw new ObligationsApiError(
      failureMessage(response.status, problem),
      response.status,
      detail
    )
  }

  const calculations = await response.json()
  if (!Array.isArray(calculations)) {
    throw new ObligationsApiError(
      'The obligations service could not return calculations.',
      response.status
    )
  }

  return calculations
}
