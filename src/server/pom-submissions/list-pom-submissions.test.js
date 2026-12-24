import { vi } from 'vitest'

import {
  listPomSubmissions,
  PomSubmissionsApiError
} from './list-pom-submissions.js'
import { quarterNumbered } from './quarters.js'

const period = { year: 2026, quarter: quarterNumbered(3) }
const query = {
  accessToken: 'access-token',
  schemeOrgId: 'scheme-1',
  period
}

const pageOf = (items, hasNextPage = false) =>
  Response.json({ items, hasNextPage })

describe('#listPomSubmissions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Should ask the submissions service for a scheme and quarter with the access token', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(pageOf([{ id: 'a' }]))

    const submissions = await listPomSubmissions({
      ...query,
      traceId: 'trace-1'
    })

    expect(submissions).toEqual([{ id: 'a' }])
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      'http://localhost:8086/pom-submissions?schemeOrgId=scheme-1&compliancePeriodYears=2026&compliancePeriodQuarters=Quarter+3&pageNumber=1'
    )
    expect(options.headers).toEqual({
      accept: 'application/json',
      authorization: 'Bearer access-token',
      'x-cdp-request-id': 'trace-1'
    })
  })

  test('Should narrow to a member and leave the trace header off when there is none', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(pageOf([]))

    await listPomSubmissions({ ...query, memberOrgId: 'member 1' })

    const [url, options] = fetchMock.mock.calls[0]
    expect(new URL(url).searchParams.get('memberOrgId')).toBe('member 1')
    expect(options.headers['x-cdp-request-id']).toBeUndefined()
  })

  test('Should ask for superseded versions too when told to', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(pageOf([]))

    await listPomSubmissions({ ...query, includeSuperseded: true })

    expect(
      new URL(fetchMock.mock.calls[0][0]).searchParams.get('returnCurrentOnly')
    ).toBe('false')
  })

  test('Should read every page', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(pageOf([{ id: 'a' }], true))
      .mockResolvedValueOnce(pageOf([{ id: 'b' }]))

    const submissions = await listPomSubmissions(query)

    expect(submissions).toEqual([{ id: 'a' }, { id: 'b' }])
    expect(
      fetchMock.mock.calls.map(([url]) =>
        new URL(url).searchParams.get('pageNumber')
      )
    ).toEqual(['1', '2'])
  })

  test('Should stop when the service never reaches a last page', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => pageOf([{ id: 'a' }], true))

    await expect(listPomSubmissions(query)).rejects.toThrow(
      'The submissions service could not return submissions.'
    )
    expect(fetchMock).toHaveBeenCalledTimes(50)
  })

  test.each([401, 403])(
    'Should say the sign-in was refused on %s',
    async (status) => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('', { status })
      )

      const failure = await listPomSubmissions(query).catch((error) => error)

      expect(failure).toBeInstanceOf(PomSubmissionsApiError)
      expect(failure.message).toBe(
        'The submissions service refused this sign-in.'
      )
      expect(failure.statusCode).toBe(status)
    }
  )

  test('Should report another failure status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', { status: 500 })
    )

    await expect(listPomSubmissions(query)).rejects.toMatchObject({
      message: 'The submissions service could not return submissions.',
      statusCode: 500
    })
  })

  test('Should report a service that cannot be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('refused'))

    await expect(listPomSubmissions(query)).rejects.toMatchObject({
      message: 'The submissions service could not be reached.',
      statusCode: 0
    })
  })

  test.each([
    ['a body that is not JSON', new Response('nope')],
    ['a body with no items', Response.json({ rows: [] })]
  ])('Should refuse %s', async (_description, response) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

    await expect(listPomSubmissions(query)).rejects.toThrow(
      'The submissions service could not return submissions.'
    )
  })
})
