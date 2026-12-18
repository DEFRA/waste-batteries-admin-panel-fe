import { getTraceId } from '@defra/hapi-tracing'

import { config } from '#/config/config.js'

/**
 * Client for the CDP uploader, which virus scans uploads and delivers the
 * clean ones to our bucket. The browser posts the file straight to it.
 * https://github.com/DEFRA/cdp-uploader
 */

const xlsxMimeType =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const maxFileSize = 5_000_000 // 5 MB; the upload page's hint says so too
const timeoutMs = 10_000

async function callUploader(path, options = {}) {
  const traceId = getTraceId()
  const response = await fetch(new URL(path, config.get('cdpUploader.url')), {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(traceId && { [config.get('tracing.header')]: traceId })
    },
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!response.ok) {
    throw new Error(`CDP uploader returned ${response.status} for ${path}`)
  }
  return response.json()
}

/**
 * Starts an upload. The returned uploadUrl accepts one form post.
 * @param {string} redirectPath - where the uploader sends the browser after the post
 * @returns {Promise<{ uploadId: string, uploadUrl: string }>}
 */
export function initiateUpload(redirectPath) {
  return callUploader('/initiate', {
    method: 'POST',
    body: JSON.stringify({
      // CDP only accepts a relative redirect. Locally the uploader is on
      // another port, so it needs the full URL to get back here
      redirect: config.get('isProduction')
        ? redirectPath
        : new URL(redirectPath, config.get('auth.oidc.externalBaseUrl')).href,
      s3Bucket: config.get('cdpUploader.bucket'),
      mimeTypes: [xlsxMimeType],
      maxFileSize
    })
  })
}

/** @param {string} uploadId */
export function getUploadStatus(uploadId) {
  return callUploader(`/status/${uploadId}`)
}
