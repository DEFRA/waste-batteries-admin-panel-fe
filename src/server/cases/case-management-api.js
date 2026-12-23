import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

export class CasesApiError extends Error {
  constructor(message, statusCode) {
    super(message)
    this.name = 'CasesApiError'
    this.statusCode = statusCode
  }
}

export function caseManagementUrl(path) {
  return new URL(path, config.get('caseManagementApi.url'))
}

function requestHeaders({ userId, traceId, hasBody }) {
  const headers = {
    accept: 'application/json',
    'x-cdp-client-id': config.get('caseManagementApi.clientId'),
    'x-cdp-user-id': userId,
    'x-cdp-user-nation': config.get('caseManagementApi.nation')
  }
  if (hasBody) {
    headers['content-type'] = 'application/json'
  }
  const apiKey = config.get('caseManagementApi.apiKey')
  if (apiKey) {
    headers['x-cdp-auth-key'] = apiKey
  }
  if (traceId) {
    headers[config.get('tracing.header')] = traceId
  }
  return headers
}

/**
 * Calls waste-regulator-case-management as the signed-in caseworker and
 * returns the parsed JSON body, or null when the body is not JSON.
 * @param {{ url: URL, userId: string, traceId?: string, body?: object, failureMessage: string }} call
 */
export async function callCaseManagement({
  url,
  userId,
  traceId,
  body,
  failureMessage
}) {
  const hasBody = body !== undefined
  let response
  try {
    response = await fetch(url, {
      method: hasBody ? 'POST' : 'GET',
      headers: requestHeaders({ userId, traceId, hasBody }),
      ...(hasBody && { body: JSON.stringify(body) })
    })
  } catch {
    throw new CasesApiError(
      'The case management service could not be reached.',
      0
    )
  }

  if (
    response.status === statusCodes.unauthorized ||
    response.status === statusCodes.forbidden
  ) {
    throw new CasesApiError(
      'The case management service refused this request.',
      response.status
    )
  }
  if (!response.ok) {
    throw new CasesApiError(failureMessage, response.status)
  }

  return {
    statusCode: response.status,
    json: await response.json().catch(() => null)
  }
}
