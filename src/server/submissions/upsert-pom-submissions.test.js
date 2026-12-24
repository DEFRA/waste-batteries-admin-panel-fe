import { vi } from 'vitest'

import {
  batchSize,
  SubmitApiError,
  upsertPomSubmissions
} from './upsert-pom-submissions.js'

const submissions = (count) =>
  Array.from({ length: count }, (_, index) => ({ memberName: `M${index}` }))

/** The backend's answer: one result per posted submission */
const saved = async (_url, { body }) =>
  Response.json(
    JSON.parse(body).map((_, requestIndex) => ({
      requestIndex,
      id: `id-${requestIndex}`,
      action: 'Created'
    }))
  )

const upsert = (count) =>
  upsertPomSubmissions({
    accessToken: 'access-token',
    submissions: submissions(count),
    traceId: 'trace-1'
  })

describe('#upsertPomSubmissions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Should post the submissions with the Entra access token', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(saved)

    const results = await upsert(2)

    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      'http://localhost:8086/pom-submissions/upsert-batch'
    )
    expect(options.method).toBe('POST')
    expect(options.headers.authorization).toBe('Bearer access-token')
    expect(options.headers['x-cdp-request-id']).toBe('trace-1')
    expect(JSON.parse(options.body)).toEqual(submissions(2))
    expect(results.map(({ requestIndex }) => requestIndex)).toEqual([0, 1])
  })

  test('Should split a large file into requests of batchSize', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(saved)

    const results = await upsert(batchSize + 1)

    const sizes = fetchMock.mock.calls.map(
      ([, { body }]) => JSON.parse(body).length
    )
    expect(sizes).toEqual([batchSize, 1])
    expect(results.at(-1).requestIndex).toBe(batchSize)
  })

  test('Should name each error by its place in the whole list, and say how many were saved', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockImplementationOnce(saved)
      .mockResolvedValueOnce(
        Response.json(
          {
            errors: {
              '[0].MemberName': ['Required'],
              '[0].TonnageEntries[1].Tonnes': ['Tonnes format'],
              Submissions: ['Not an item error']
            }
          },
          { status: 400 }
        )
      )

    const error = await upsert(batchSize + 1).catch((e) => e)

    expect(error).toBeInstanceOf(SubmitApiError)
    expect(error.statusCode).toBe(400)
    expect(error.saved).toBe(batchSize)
    expect(error.errors).toEqual([
      { index: batchSize, field: 'MemberName', message: 'Required' },
      {
        index: batchSize,
        field: 'TonnageEntries[1].Tonnes',
        message: 'Tonnes format'
      }
    ])
  })

  test('Should refuse a token the submissions service rejects', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', { status: 403 })
    )

    await expect(upsert(1)).rejects.toThrow(
      'The submissions service refused this sign-in.'
    )
  })

  test('Should say when the submissions service cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('failed'))

    const error = await upsert(1).catch((e) => e)

    expect(error.message).toBe('The submissions service could not be reached.')
    expect(error.statusCode).toBe(0)
    expect(error.saved).toBe(0)
  })
})
