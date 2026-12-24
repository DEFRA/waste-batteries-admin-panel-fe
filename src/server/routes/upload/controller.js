import { randomUUID } from 'node:crypto'

import Boom from '@hapi/boom'
import { getTraceId } from '@defra/hapi-tracing'

import { parseWorkbook } from '#/server/pom-import/parse-workbook.js'
import { resultView } from '#/server/pom-import/result-view.js'
import {
  getUploadStatus,
  initiateUpload
} from '#/server/upload/cdp-uploader.js'
import { getUploadedFile } from '#/server/upload/get-uploaded-file.js'
import { complianceSchemes } from '#/server/routes/obligations/compliance-schemes.js'
import {
  SubmitApiError,
  upsertPomSubmissions
} from '#/server/submissions/upsert-pom-submissions.js'

const heading = 'Upload an NPWD spreadsheet'
const wrongType = 'The file must be an Excel .xlsx spreadsheet' // Same as the parser's

const sessionKey = (ref) => `upload-${ref}`
const filedKey = (ref) => `filed-${ref}`

/** Runs a call to the uploader or S3, turning a failure into a 502 */
async function orBadGateway(request, call) {
  try {
    return await call()
  } catch (error) {
    request.logger.error(error, 'Upload request failed')
    throw Boom.badGateway('The upload service is not available')
  }
}

/**
 * Shows the form with a new upload behind it, as each uploadUrl works once.
 * The redirect is fixed before the uploader gives us an uploadId, so it holds
 * our own ref. Keeping the uploadId in the session also means users can only
 * open their own uploads.
 */
async function uploadForm(request, h, { error, result } = {}) {
  const ref = randomUUID()
  const { uploadId, uploadUrl } = await orBadGateway(request, () =>
    initiateUpload(`/upload/status/${ref}`)
  )
  request.yar.set(sessionKey(ref), uploadId)

  return h.view('upload/index', {
    pageTitle: error ? `Error: ${heading}` : heading,
    heading,
    uploadUrl,
    error,
    ...resultView(result)
  })
}

/** Why the uploader did not accept the file, or undefined if it did */
function rejectionReason(uploadStatus, file) {
  // The uploader redirects with the status unchanged if it fails part way
  if (uploadStatus === 'initiated') {
    return 'The selected file could not be uploaded – try again'
  }
  // Posting the form with no file counts as ready, with nothing rejected
  if (!file) {
    return 'Select a file'
  }
  if (file.errorCode === 'FILE_INVALID_TYPE') {
    return wrongType
  }
  return file.fileStatus === 'complete' ? undefined : file.errorMessage
}

/**
 * The form's error for a workbook that fails validation. A single error is
 * shown in full; more than one are listed in a table below the form.
 */
function validationError(errors) {
  if (errors.length > 1) {
    return `The spreadsheet has ${errors.length} errors. Fix the errors listed on this page, then upload it again`
  }
  const [{ row, message }] = errors
  return row ? `Row ${row}: ${message}` : message
}

/** One link per scheme and year in the file, to its indicative obligation */
function obligationLinks(submissions) {
  const links = new Map()
  for (const { schemeOrgId, compliancePeriodYear } of submissions) {
    const scheme = complianceSchemes.find(({ id }) => id === schemeOrgId)
    links.set(`/obligations/${compliancePeriodYear}/${schemeOrgId}`, {
      href: `/obligations/${compliancePeriodYear}/${schemeOrgId}`,
      text: `${scheme?.name ?? schemeOrgId} ${compliancePeriodYear}`
    })
  }
  return [...links.values()]
}

/** View data for upload/uploaded.njk: what the submit backend did with each row */
function filedView(filename, { submissions, rows }, results) {
  const count = (action) => results.filter((r) => r.action === action).length
  return {
    filename,
    created: count('Created'),
    amended: count('Amended'),
    obligations: obligationLinks(submissions),
    outcomeRows: results.map(({ requestIndex, action }) => {
      const submission = submissions[requestIndex]
      return [
        { text: rows[requestIndex] },
        { text: submission.memberName },
        { text: submission.memberBprn },
        { text: submission.compliancePeriodYear },
        { text: submission.compliancePeriodQuarter },
        { text: action }
      ]
    })
  }
}

/**
 * The form's error when the submit backend refuses the submissions. Every
 * earlier request is saved, and uploading again amends those, so the advice
 * is always to upload again.
 */
function filingError(error, result) {
  const saved = error.saved
    ? ` The first ${error.saved} of ${result.submissions.length} submissions were saved. Uploading the file again amends them.`
    : ' Nothing was saved.'
  if (error.errors.length === 0) {
    return { error: `${error.message}${saved} Upload the file again` }
  }
  const errors = error.errors.map(({ index, field, message }) => ({
    row: result.rows[index],
    column: field,
    message
  }))
  return {
    error: validationError(errors),
    result: errors.length > 1 ? { ok: false, errors } : undefined
  }
}

export const uploadController = {
  handler(request, h) {
    return uploadForm(request, h)
  }
}

export const uploadStatusController = {
  async handler(request, h) {
    const { ref } = request.params
    const uploadId = request.yar.get(sessionKey(ref))
    if (!uploadId) {
      throw Boom.notFound()
    }

    // Filed already: every filing saves a new version, so a reload must not
    // file again
    const filed = request.yar.get(filedKey(ref))
    if (filed) {
      return h.view('upload/uploaded', uploadedView(filed))
    }

    const { uploadStatus, form } = await orBadGateway(request, () =>
      getUploadStatus(uploadId)
    )

    if (uploadStatus === 'pending') {
      const checking = "We're checking your file"
      return h.view('upload/checking', {
        pageTitle: checking,
        heading: checking
      })
    }

    const file = form?.file
    const error = rejectionReason(uploadStatus, file)
    if (error) {
      return uploadForm(request, h, { error })
    }

    const workbook = await orBadGateway(request, () =>
      getUploadedFile(file.s3Key)
    )
    const result = await parseWorkbook(workbook)
    if (!result.ok) {
      return uploadForm(request, h, {
        error: validationError(result.errors),
        result: result.errors.length > 1 ? result : undefined
      })
    }

    let results
    try {
      results = await upsertPomSubmissions({
        accessToken: request.auth.credentials.accessToken,
        submissions: result.submissions,
        traceId: getTraceId()
      })
    } catch (error) {
      if (!(error instanceof SubmitApiError)) {
        throw error
      }
      request.logger.error(error, 'Filing submissions failed')
      return uploadForm(request, h, filingError(error, result))
    }

    const view = filedView(file.filename, result, results)
    request.yar.set(filedKey(ref), view)
    return h.view('upload/uploaded', uploadedView(view))
  }
}

function uploadedView(view) {
  const uploaded = 'File uploaded'
  return { pageTitle: uploaded, heading: uploaded, ...view }
}
