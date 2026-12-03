import { config } from '#/config/config.js'

export class ObligationsApiError extends Error {
  constructor(message, statusCode, detail) {
    super(message)
    this.name = 'ObligationsApiError'
    this.statusCode = statusCode
    this.detail = detail
  }
}

const graphAudiences = new Set([
  '00000003-0000-0000-c000-000000000000',
  'https://graph.microsoft.com'
])

// user.read makes the access token a Microsoft Graph token. The obligations
// service cannot verify that. The ID token from the same sign-in is for this
// app (audience is the client id) and carries the admin role.
export function bearerTokenForObligations({ accessToken, idToken } = {}) {
  if (idToken && graphAudiences.has(jwtAudience(accessToken))) {
    return idToken
  }
  return accessToken
}

function jwtAudience(token) {
  const payload = token?.split('.')[1]
  if (!payload) {
    return null
  }
  try {
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof json.aud === 'string' ? json.aud : null
  } catch {
    return null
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
  if (statusCode === 401 || statusCode === 403) {
    return 'The obligations service refused this sign-in.'
  }

  if (statusCode === 400) {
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
 * Lists obligation calculations. Pass the token from bearerTokenForObligations.
 * The obligations service accepts that Entra token, or a Defra ID token.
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
