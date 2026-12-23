import { vi } from 'vitest'

import { config } from '#/config/config.js'
import { CasesApiError, caseTabs, listCases } from './list-cases.js'

const emptyPage = { items: [], totalCount: 0, page: 1, pageSize: 20 }

describe('#listCases', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const apiReturns = (response) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

  test('Should list the tabs in the order the page shows them', () => {
    expect(caseTabs).toEqual(['unassigned', 'mine', 'team', 'completed'])
  })

  test('Should ask for the caller’s page of BatteriesPomSubmission cases', async () => {
    const casePage = {
      items: [{ id: 'case-1' }],
      totalCount: 41,
      page: 2,
      pageSize: 20
    }
    const fetchMock = apiReturns(Response.json(casePage))

    const result = await listCases({
      userId: 'user-1',
      tab: 'unassigned',
      sort: 'name',
      dir: 'asc',
      page: 2,
      pageSize: 20,
      traceId: 'trace-1'
    })

    expect(result).toEqual(casePage)
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      'http://localhost:8075/cases?caseType=BatteriesPomSubmission&assignedTo=nobody&isTerminal=false&sort=name&dir=asc&page=2&pageSize=20'
    )
    expect(options.headers).toEqual({
      accept: 'application/json',
      'x-cdp-client-id': 'frontend',
      'x-cdp-user-id': 'user-1',
      'x-cdp-user-nation': 'ENGLAND',
      'x-cdp-request-id': 'trace-1'
    })
  })

  test.each([
    ['mine', 'assignedTo=self'],
    ['team', 'assignedTo=others'],
    ['completed', 'isTerminal=true']
  ])('Should filter the %s tab with %s', async (tab, filter) => {
    const fetchMock = apiReturns(Response.json(emptyPage))

    await listCases({ userId: 'user-1', tab })

    expect(String(fetchMock.mock.calls[0][0])).toBe(
      `http://localhost:8075/cases?caseType=BatteriesPomSubmission&${filter}&page=1&pageSize=20`
    )
  })

  test('Should send the API key when one is configured', async () => {
    const get = config.get.bind(config)
    vi.spyOn(config, 'get').mockImplementation((key) =>
      key === 'caseManagementApi.apiKey' ? 'an-api-key' : get(key)
    )
    const fetchMock = apiReturns(Response.json(emptyPage))

    await listCases({ userId: 'user-1', tab: 'mine' })

    expect(fetchMock.mock.calls[0][1].headers['x-cdp-auth-key']).toBe(
      'an-api-key'
    )
  })

  test.each([401, 403])(
    'Should say the service refused the request on a %i',
    async (status) => {
      apiReturns(new Response('', { status }))

      await expect(
        listCases({ userId: 'user-1', tab: 'mine' })
      ).rejects.toMatchObject({
        name: 'CasesApiError',
        message: 'The case management service refused this request.',
        statusCode: status
      })
    }
  )

  test('Should say cases could not be returned on any other failure', async () => {
    apiReturns(new Response('', { status: 500 }))

    await expect(
      listCases({ userId: 'user-1', tab: 'mine' })
    ).rejects.toMatchObject({
      message: 'The case management service could not return cases.',
      statusCode: 500
    })
  })

  test('Should say the service could not be reached when the call fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('ECONNREFUSED'))

    const failure = await listCases({ userId: 'user-1', tab: 'mine' }).catch(
      (error) => error
    )

    expect(failure).toBeInstanceOf(CasesApiError)
    expect(failure).toMatchObject({
      message: 'The case management service could not be reached.',
      statusCode: 0
    })
  })

  test.each([
    ['a body with no items', Response.json({ totalCount: 0 })],
    ['a body that is not JSON', new Response('<html></html>')]
  ])('Should refuse %s', async (_description, response) => {
    apiReturns(response)

    await expect(
      listCases({ userId: 'user-1', tab: 'mine' })
    ).rejects.toMatchObject({
      message: 'The case management service could not return cases.',
      statusCode: 200
    })
  })
})
