import { config } from '#/config/config.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

/**
 * Most submissions in one request. CDP refuses a request body over 10 MiB;
 * the submit backend measured 1,526 of its largest possible submissions in
 * that, and rounded down (RoundedBatchSize in PomSubmissionPageBudgetTests).
 */
export const batchSize = 1500

export class SubmitApiError extends Error {
  /**
   * @param {string} message
   * @param {number} statusCode - 0 if the service could not be reached
   * @param {{ index: number, field: string, message: string }[]} [errors] - per
   *   submission, by position in the whole list
   * @param {number} [saved] - submissions saved by earlier requests
   */
  constructor(message, statusCode, errors = [], saved = 0) {
    super(message)
    this.name = 'SubmitApiError'
    this.statusCode = statusCode
    this.errors = errors
    this.saved = saved
  }
}

/** "[3].TonnageEntries[0].Tonnes" in a batch starting at 1500 → index 1503 */
function itemErrors(problem, start) {
  return Object.entries(problem?.errors ?? {}).flatMap(([key, messages]) => {
    const match = /^\[(\d+)\]\.?(.*)$/.exec(key)
    if (!match) {
      return []
    }
    return [messages].flat().map((message) => ({
      index: start + Number(match[1]),
      field: match[2],
      message
    }))
  })
}

function failureMessage(statusCode) {
  if (
    statusCode === statusCodes.unauthorized ||
    statusCode === statusCodes.forbidden
  ) {
    return 'The submissions service refused this sign-in.'
  }
  return 'The submissions service could not save the submissions.'
}

/**
 * Creates or amends submissions through the submit backend, batchSize at a
 * time. Each request saves all of its submissions or none; a failure stops
 * before the next request, so earlier ones stay saved. Sending the same
 * submissions again amends them, so that is safe.
 * Needs scp Submissions.Write on the Entra access token.
 * @param {{ accessToken: string, submissions: object[], traceId?: string }} options
 * @returns {Promise<{ requestIndex: number, id: string, action: 'Created' | 'Amended' }[]>}
 *   one per submission, in the same order, requestIndex across the whole list
 */
export async function upsertPomSubmissions({
  accessToken,
  submissions,
  traceId
}) {
  const url = new URL(
    '/pom-submissions/upsert-batch',
    config.get('submitApi.url')
  )
  const headers = {
    accept: 'application/json',
    'content-type': 'application/json',
    authorization: `Bearer ${accessToken}`
  }
  if (traceId) {
    headers[config.get('tracing.header')] = traceId
  }

  const results = []
  for (let start = 0; start < submissions.length; start += batchSize) {
    const batch = submissions.slice(start, start + batchSize)

    let response
    try {
      response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch)
      })
    } catch {
      throw new SubmitApiError(
        'The submissions service could not be reached.',
        0,
        [],
        start
      )
    }

    if (!response.ok) {
      const problem = await response.json().catch(() => null)
      throw new SubmitApiError(
        failureMessage(response.status),
        response.status,
        itemErrors(problem, start),
        start
      )
    }

    const saved = await response.json()
    results.push(
      ...saved.map((result) => ({
        ...result,
        requestIndex: start + result.requestIndex
      }))
    )
  }
  return results
}
