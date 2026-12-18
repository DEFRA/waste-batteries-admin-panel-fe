import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3'

import { config } from '#/config/config.js'

const endpoint = config.get('s3.endpoint')

const s3 = new S3Client({
  region: config.get('s3.region'),
  // Only set locally, for the S3 emulator. On CDP the task role is used
  ...(endpoint && {
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: 'test', secretAccessKey: 'test' }
  })
})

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
