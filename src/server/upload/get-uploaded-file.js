import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'

import { config } from '#/config/config.js'

/**
 * CDP sets S3_ENDPOINT to real S3 in every environment, so only NODE_ENV
 * tells the local emulator apart. On CDP the task role's credentials are used.
 */
export function s3Options() {
  const endpoint = config.get('s3.endpoint')
  return {
    region: config.get('s3.region'),
    ...(endpoint && { endpoint }),
    ...(!config.get('isProduction') && {
      forcePathStyle: true,
      credentials: { accessKeyId: 'test', secretAccessKey: 'test' }
    })
  }
}

const s3 = new S3Client(s3Options())

/**
 * Reads a scanned file from the panel's bucket.
 * @param {string} key - s3Key from the uploader's status
 * @returns {Promise<Buffer>}
 */
export async function getUploadedFile(key) {
  const { Body } = await s3.send(
    new GetObjectCommand({ Bucket: config.get('cdpUploader.bucket'), Key: key })
  )
  return Buffer.from(await Body.transformToByteArray())
}
