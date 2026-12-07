import { getTraceId } from '@defra/hapi-tracing'

import { upsertPomSubmissions } from '#/server/submissions/upsert-pom-submissions.js'

const pageHeading = 'Submission upsert'

const sampleBatch = `[
  {
    "schemeOrgId": "674a1b2c3d4e5f6789012345",
    "memberOrgId": "16f4cf0b8b8849ffb9350279",
    "memberName": "Harbour Cells Ltd 4200",
    "memberBprn": "BPRN-EA-2026-000123",
    "schemeMembershipRef": "SCH-00417",
    "compliancePeriodYear": 2026,
    "compliancePeriodQuarter": "Quarter 2",
    "dataBasis": "Actual",
    "tonnageEntries": [
      {
        "classification": {
          "chemistry": "Lithium"
        },
        "tonnes": "60.149"
      },
      {
        "classification": {
          "chemistry": "Alkaline"
        },
        "tonnes": "88.428"
      }
    ]
  },
  {
    "schemeOrgId": "674a1b2c3d4e5f6789012345",
    "memberOrgId": "1b7b2678db5c6333b4617e45",
    "memberName": "Harbour Cells Ltd 9947",
    "memberBprn": "BPRN-EA-2026-000123",
    "schemeMembershipRef": "SCH-00417",
    "compliancePeriodYear": 2026,
    "compliancePeriodQuarter": "Quarter 2",
    "dataBasis": "Actual",
    "tonnageEntries": [
      {
        "classification": {
          "chemistry": "Lead acid"
        },
        "tonnes": "92.952"
      },
      {
        "classification": {
          "chemistry": "Lithium"
        },
        "tonnes": "52.020"
      }
    ]
  }
]`

function viewModel({ body, error, responseStatus, responseBody }) {
  return {
    pageTitle: error ? `Error: ${pageHeading}` : pageHeading,
    heading: pageHeading,
    body,
    error,
    responseStatus,
    responseBody
  }
}

export const pomSubmissionUpsertController = {
  async handler(request, h) {
    const submitted = request.method === 'post'
    const body =
      submitted && typeof request.payload?.body === 'string'
        ? request.payload.body
        : ''

    if (!submitted) {
      return h.view(
        'pom-submission-upsert/index',
        viewModel({ body: sampleBatch })
      )
    }

    const trimmed = body.trim()
    let parsed
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      parsed = null
    }

    if (!Array.isArray(parsed)) {
      return h.view(
        'pom-submission-upsert/index',
        viewModel({
          body,
          error: 'Enter a JSON array of submissions'
        })
      )
    }

    const accessToken = request.auth.credentials.accessToken
    if (!accessToken) {
      return h.view(
        'pom-submission-upsert/index',
        viewModel({
          body,
          error: 'The submissions service refused this sign-in.'
        })
      )
    }

    try {
      const result = await upsertPomSubmissions({
        accessToken,
        body: trimmed,
        traceId: getTraceId()
      })
      return h.view(
        'pom-submission-upsert/index',
        viewModel({
          body,
          responseStatus: result.statusCode,
          responseBody: result.bodyText
        })
      )
    } catch (error) {
      request.logger.warn(
        { statusCode: error.statusCode },
        'POM submission upsert failed'
      )
      return h.view(
        'pom-submission-upsert/index',
        viewModel({
          body,
          error:
            error.name === 'SubmitApiError'
              ? error.message
              : 'The submissions service could not be reached.'
        })
      )
    }
  }
}
