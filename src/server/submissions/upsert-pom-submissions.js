import { config } from '#/config/config.js'

export class SubmitApiError extends Error {
  constructor(message, statusCode, detail) {
    super(message)
    this.name = 'SubmitApiError'
    this.statusCode = statusCode
    this.detail = detail
  }
}

/**
 * Creates or amends a batch of POM submissions.
 * The submissions service requires scp Submissions.Write on an Entra token.
 * @param {{ accessToken: string, body: string, traceId?: string }} command
 * @returns {Promise<{ statusCode: number, bodyText: string }>}
 */
export async function upsertPomSubmissions({ accessToken, body, traceId }) {
  const headers = {
    accept: 'application/json',
    'content-type': 'application/json',
    authorization: `Bearer ${accessToken}`
  }
  if (traceId) {
    headers[config.get('tracing.header')] = traceId
  }

  const url = new URL(
    '/pom-submissions/upsert-batch',
    config.get('submitApi.url')
  )

  let response
  try {
    response = await fetch(url, { method: 'POST', headers, body })
  } catch {
    throw new SubmitApiError('The submissions service could not be reached.', 0)
  }

  return {
    statusCode: response.status,
    bodyText: await response.text()
  }
}
