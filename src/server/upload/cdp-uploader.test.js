import { getTraceId } from '@defra/hapi-tracing'
import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { getUploadStatus, initiateUpload } from './cdp-uploader.js'

vi.mock('@defra/hapi-tracing', () => ({ getTraceId: vi.fn() }))

describe('#cdpUploader', () => {
  let fetchMock

  beforeEach(() => {
    fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({}))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    config.set('isProduction', false)
  })

  const sent = () => fetchMock.mock.calls[0][1]

  test('Should send a relative redirect on CDP', async () => {
    config.set('isProduction', true)

    await initiateUpload('/upload/status/ref-1')

    expect(JSON.parse(sent().body).redirect).toBe('/upload/status/ref-1')
  })

  test('Should pass the trace id on to the uploader', async () => {
    getTraceId.mockReturnValue('trace-1')

    await getUploadStatus('upload-1')

    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:7337/status/upload-1'
    )
    expect(sent().headers[config.get('tracing.header')]).toBe('trace-1')
  })
})
