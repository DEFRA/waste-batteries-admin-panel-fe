import { S3Client } from '@aws-sdk/client-s3'
import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { getUploadedFile, s3Options } from './get-uploaded-file.js'

describe('#getUploadedFile', () => {
  test('Should read the file from the uploads bucket', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2]) }
    })

    expect(await getUploadedFile('upload-1/file-1')).toEqual(
      Buffer.from([1, 2])
    )
    expect(send.mock.calls[0][0].input).toEqual({
      Bucket: 'waste-batteries-admin-panel-uploads',
      Key: 'upload-1/file-1'
    })
  })

  test('Should use the task role, not the emulator login, on CDP', () => {
    config.set('isProduction', true)
    config.set('s3.endpoint', 'https://s3.eu-west-2.amazonaws.com')

    expect(s3Options()).toEqual({
      region: 'eu-west-2',
      endpoint: 'https://s3.eu-west-2.amazonaws.com'
    })

    config.set('isProduction', false)
    config.set('s3.endpoint', 'http://localhost:4567')
  })
})
