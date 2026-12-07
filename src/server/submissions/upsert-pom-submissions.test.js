import { vi } from 'vitest'

import { upsertPomSubmissions } from './upsert-pom-submissions.js'

describe('#upsertPomSubmissions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Should send the Entra access token to the submissions service', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('[]', { status: 200 }))

    const result = await upsertPomSubmissions({
      accessToken: 'access-token',
      body: '[]',
      traceId: 'trace-1'
    })

    expect(result).toEqual({ statusCode: 200, bodyText: '[]' })
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      'http://localhost:8086/pom-submissions/upsert-batch'
    )
    expect(options.method).toBe('POST')
    expect(options.body).toBe('[]')
    expect(options.headers.authorization).toBe('Bearer access-token')
    expect(options.headers['content-type']).toBe('application/json')
    expect(options.headers['x-cdp-request-id']).toBe('trace-1')
  })

  test('Should return a refusal from the submissions service', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('forbidden', { status: 403 })
    )

    await expect(
      upsertPomSubmissions({ accessToken: 'access-token', body: '[]' })
    ).resolves.toEqual({ statusCode: 403, bodyText: 'forbidden' })
  })

  test('Should report that the submissions service could not be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))

    await expect(
      upsertPomSubmissions({ accessToken: 'access-token', body: '[]' })
    ).rejects.toEqual(
      expect.objectContaining({
        name: 'SubmitApiError',
        message: 'The submissions service could not be reached.',
        statusCode: 0
      })
    )
  })
})
