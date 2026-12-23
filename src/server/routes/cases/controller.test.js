import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import {
  paginationPageNumbers,
  parseListQuery,
  selectedCaseIds
} from './controller.js'

const badGateway = 502

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    id: 'entra-object-id',
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin'],
    accessToken: 'access-token'
  }
}

const caseItem = (overrides) => ({
  id: '01MAJENTDT6QKHVMKQSQDS1DH4',
  caseType: 'BatteriesPomSubmission',
  stateId: 'SUBMITTED',
  submittedAt: '2026-12-15T09:15:00Z',
  displayData: {
    organisationName: { value: 'Battery Scheme Three', type: 'string' },
    organisationReference: { value: 'BCS-0003', type: 'string' }
  },
  ...overrides
})

const tabOf = (url) => {
  const params = new URL(url).searchParams
  if (params.get('assignedTo') === 'self') {
    return 'mine'
  }
  if (params.get('assignedTo') === 'others') {
    return 'team'
  }
  return params.get('isTerminal') === 'true' ? 'completed' : 'unassigned'
}

describe('#cases', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const apiReturns = (casePagesByTab) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      Response.json({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 20,
        ...casePagesByTab[tabOf(url)]
      })
    )

  const get = (url) => server.inject({ method: 'GET', url, auth })

  const requestedUrlFor = (fetchMock, tab) =>
    fetchMock.mock.calls
      .map(([url]) => new URL(url))
      .find((url) => tabOf(url) === tab)

  test('Should list unassigned submissions with a count on every tab', async () => {
    const fetchMock = apiReturns({
      unassigned: {
        items: [
          caseItem(),
          caseItem({
            stateId: 'UNDER_REVIEW',
            displayData: {
              organisationName: { value: 'Battery Scheme Four' },
              organisationReference: { value: 'BCS-0004' }
            }
          })
        ],
        totalCount: 2
      },
      mine: { totalCount: 5 },
      team: { totalCount: 60 },
      completed: { totalCount: 56 }
    })

    const { result, statusCode } = await get('/cases')

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toEqual(
      expect.stringContaining('View POM submissions | waste-batteries-admin')
    )
    expect(result).toEqual(expect.stringContaining('Unassigned (2)'))
    expect(result).toEqual(expect.stringContaining('Assigned to me (5)'))
    expect(result).toEqual(expect.stringContaining('Assigned to others (60)'))
    expect(result).toEqual(expect.stringContaining('Completed (56)'))
    expect(result).toMatch(/<strong>2<\/strong>\s+unassigned submissions/)
    expect(result).toMatch(
      /href="\/cases\/01MAJENTDT6QKHVMKQSQDS1DH4">Battery Scheme Three</
    )
    expect(result).toEqual(expect.stringContaining('BCS-0003'))
    expect(result).toEqual(expect.stringContaining('15 December 2026'))
    expect(result).toMatch(/govuk-tag--blue">Submitted</)
    expect(result).toMatch(/govuk-tag--yellow">Under review</)
    expect(result).not.toEqual(expect.stringContaining('govuk-pagination'))
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  test('Should ask for the active tab’s page and one case from each other tab', async () => {
    const fetchMock = apiReturns({ completed: { totalCount: 45 } })

    await get('/cases?tab=completed&sort=name&dir=desc&page=2')

    const completed = requestedUrlFor(fetchMock, 'completed').searchParams
    expect(Object.fromEntries(completed)).toMatchObject({
      caseType: 'BatteriesPomSubmission',
      sort: 'name',
      dir: 'desc',
      page: '2',
      pageSize: '20'
    })
    const mine = requestedUrlFor(fetchMock, 'mine').searchParams
    expect(Object.fromEntries(mine)).toMatchObject({
      page: '1',
      pageSize: '1'
    })
    expect(mine.has('sort')).toBe(false)
    expect(fetchMock.mock.calls[0][1].headers['x-cdp-user-id']).toBe(
      'entra-object-id'
    )
  })

  test('Should mark the sorted column and offer the opposite direction', async () => {
    apiReturns({ unassigned: { items: [caseItem()], totalCount: 1 } })

    const { result } = await get('/cases?sort=name&dir=asc')

    expect(result).toMatch(
      /aria-sort="ascending">\s*<a[^>]+href="\/cases\?tab=unassigned&amp;sort=name&amp;dir=desc">Organisation name</
    )
    expect(result).toMatch(
      /aria-sort="none">\s*<a[^>]+href="\/cases\?tab=unassigned&amp;sort=date&amp;dir=desc">Date submitted</
    )
    expect(result).toMatch(/<strong>1<\/strong>\s+unassigned submission\s/)
  })

  test('Should page through a tab with more than twenty submissions', async () => {
    apiReturns({ mine: { items: [caseItem()], totalCount: 250 } })

    const { result } = await get('/cases?tab=mine&page=5')

    expect(result).toEqual(expect.stringContaining('govuk-pagination'))
    expect(result).toEqual(
      expect.stringContaining(
        'href="/cases?tab=mine&amp;sort=date&amp;dir=desc&amp;page=6"'
      )
    )
    expect(result).toEqual(
      expect.stringContaining(
        'href="/cases?tab=mine&amp;sort=date&amp;dir=desc&amp;page=13"'
      )
    )
    expect(result).toEqual(
      expect.stringContaining('govuk-pagination__item--ellipsis')
    )
    expect(result).toMatch(/<strong>250<\/strong>\s+submissions assigned to me/)
  })

  test('Should say when a tab has no submissions', async () => {
    apiReturns({})

    const { result } = await get('/cases?tab=team')

    expect(result).toEqual(
      expect.stringContaining('There are no submissions assigned to others.')
    )
    expect(result).not.toEqual(expect.stringContaining('govuk-table'))
  })

  test('Should show a state it does not know and say when display data is missing', async () => {
    apiReturns({
      completed: {
        items: [caseItem({ stateId: 'WITHDRAWN', displayData: null })],
        totalCount: 1
      }
    })

    const { result } = await get('/cases?tab=completed')

    expect(result).toMatch(/govuk-tag--grey">WITHDRAWN</)
    expect(result).toEqual(expect.stringContaining('Not provided'))
    expect(result).toMatch(/<strong>1<\/strong>\s+completed submission\s/)
  })

  test('Should answer 502 when the case management service fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', { status: 500 })
    )

    const { statusCode } = await get('/cases')

    expect(statusCode).toBe(badGateway)
  })

  test('Should send a signed-out user to sign in', async () => {
    const { statusCode } = await server.inject({ method: 'GET', url: '/cases' })

    expect(statusCode).not.toBe(statusCodes.ok)
  })
})

describe('#cases assignment', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 0 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const listPage = (items) =>
    Response.json({ items, totalCount: items.length, page: 1, pageSize: 20 })

  const apiReturns = ({ listed = [caseItem()], changeResponse }) =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (_url, options) =>
        options.method === 'POST' ? changeResponse : listPage(listed)
      )

  const cookiesFrom = (response) =>
    Object.fromEntries(
      [response.headers['set-cookie']]
        .flat()
        .filter(Boolean)
        .map((cookie) => cookie.split(';')[0].split(/=(.*)/s).slice(0, 2))
    )

  const cookieHeader = (cookies) =>
    Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')

  async function post(path, payload, listUrl = '/cases') {
    const page = await server.inject({ method: 'GET', url: listUrl, auth })
    const crumb = page.result.match(/name="crumb" value="([^"]+)"/)[1]
    const cookiesBeforePost = { ...cookiesFrom(page), crumb }

    const response = await server.inject({
      method: 'POST',
      url: path,
      auth,
      headers: { cookie: cookieHeader(cookiesBeforePost) },
      payload: { crumb, ...payload }
    })
    let browserCookies = { ...cookiesBeforePost, ...cookiesFrom(response) }
    return {
      response,
      async followRedirect() {
        const redirected = await server.inject({
          method: 'GET',
          url: response.headers.location,
          auth,
          headers: { cookie: cookieHeader(browserCookies) }
        })
        browserCookies = { ...browserCookies, ...cookiesFrom(redirected) }
        return redirected
      }
    }
  }

  const changeCallOf = (fetchMock) => {
    const [url, options] = fetchMock.mock.calls.find(
      ([, { method }]) => method === 'POST'
    )
    return { path: new URL(url).pathname, body: JSON.parse(options.body) }
  }

  test('Should offer a checkbox for every unassigned submission and an Assign to me button', async () => {
    apiReturns({})

    const { result } = await server.inject({
      method: 'GET',
      url: '/cases',
      auth
    })

    expect(result).toEqual(
      expect.stringContaining('action="/cases/assign-to-me"')
    )
    expect(result).toMatch(
      /name="caseIds" id="select-case-1" value="01MAJENTDT6QKHVMKQSQDS1DH4"/
    )
    expect(result).toEqual(
      expect.stringContaining('Select Battery Scheme Three')
    )
    expect(result).toEqual(expect.stringContaining('data-select-all-rows'))
    expect(result).toMatch(/Assign to me<span class="govuk-visually-hidden">/)
  })

  test('Should offer Unassign on the assigned to me tab', async () => {
    apiReturns({})

    const { result } = await server.inject({
      method: 'GET',
      url: '/cases?tab=mine',
      auth
    })

    expect(result).toEqual(expect.stringContaining('action="/cases/unassign"'))
    expect(result).toEqual(
      expect.stringContaining('aria-label="Submissions assigned to me"')
    )
    expect(result).toMatch(/Unassign<span class="govuk-visually-hidden">/)
  })

  test.each(['team', 'completed'])(
    'Should offer no selection on the %s tab',
    async (tab) => {
      apiReturns({})

      const { result } = await server.inject({
        method: 'GET',
        url: `/cases?tab=${tab}`,
        auth
      })

      expect(result).not.toEqual(expect.stringContaining('name="caseIds"'))
      expect(result).not.toEqual(expect.stringContaining('<form'))
    }
  )

  test('Should assign the selected submissions to the signed-in user', async () => {
    const fetchMock = apiReturns({
      changeResponse: Response.json({
        assigned: [{ id: 'case-1' }, { id: 'case-2' }],
        failed: []
      })
    })

    const { response, followRedirect } = await post('/cases/assign-to-me', {
      caseIds: ['case-1', 'case-2'],
      tab: 'unassigned',
      sort: 'name',
      dir: 'asc',
      page: '1'
    })

    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe(
      '/cases?tab=unassigned&sort=name&dir=asc'
    )
    expect(changeCallOf(fetchMock)).toEqual({
      path: '/cases/assign',
      body: {
        caseIds: ['case-1', 'case-2'],
        assigneeId: 'entra-object-id',
        assigneeName: 'Test Admin',
        actorName: 'Test Admin',
        onlyIfUnassigned: true
      }
    })
    const { result } = await followRedirect()
    expect(result).toEqual(
      expect.stringContaining('2 submissions assigned to you')
    )
    expect(result).toEqual(
      expect.stringContaining('govuk-notification-banner--success')
    )
  })

  test('Should say when some submissions could not be assigned', async () => {
    apiReturns({
      changeResponse: Response.json({
        assigned: [{ id: 'case-1' }],
        failed: [{ caseId: 'case-2', reason: 'already_assigned' }]
      })
    })

    const { followRedirect } = await post('/cases/assign-to-me', {
      caseIds: ['case-1', 'case-2']
    })

    const { result } = await followRedirect()
    expect(result).toEqual(
      expect.stringContaining('1 submission assigned to you')
    )
    expect(result).toEqual(
      expect.stringContaining(
        '1 submission could not be assigned to you. It is already assigned or closed.'
      )
    )
  })

  test('Should unassign a single selected submission', async () => {
    const fetchMock = apiReturns({
      changeResponse: Response.json({
        unassigned: [{ id: 'case-1' }],
        failed: [{ caseId: 'case-2' }, { caseId: 'case-3' }]
      })
    })

    const { response, followRedirect } = await post(
      '/cases/unassign',
      { caseIds: 'case-1', tab: 'mine' },
      '/cases?tab=mine'
    )

    expect(response.headers.location).toBe('/cases?tab=mine&sort=date&dir=desc')
    expect(changeCallOf(fetchMock)).toEqual({
      path: '/cases/unassign',
      body: { caseIds: ['case-1'], actorName: 'Test Admin' }
    })
    const { result } = await followRedirect()
    expect(result).toEqual(expect.stringContaining('1 submission unassigned'))
    expect(result).toEqual(
      expect.stringContaining(
        '2 submissions could not be unassigned. They are closed or no longer available.'
      )
    )
  })

  test('Should ask for a selection when nothing is selected', async () => {
    const fetchMock = apiReturns({})

    const { response, followRedirect } = await post('/cases/assign-to-me', {
      tab: 'unassigned'
    })

    expect(response.statusCode).toBe(302)
    expect(
      fetchMock.mock.calls.some(([, { method }]) => method === 'POST')
    ).toBe(false)
    const { result } = await followRedirect()
    expect(result).toEqual(
      expect.stringContaining('Error: View POM submissions |')
    )
    expect(result).toMatch(
      /href="#select-case-1">Select at least one submission</
    )
  })

  test('Should show an outcome once only', async () => {
    apiReturns({
      changeResponse: Response.json({
        unassigned: [{ id: 'case-1' }],
        failed: []
      })
    })
    const { followRedirect } = await post('/cases/unassign', {
      caseIds: 'case-1'
    })

    await followRedirect()
    const { result } = await followRedirect()

    expect(result).not.toEqual(expect.stringContaining('unassigned</'))
    expect(result).not.toEqual(
      expect.stringContaining('govuk-notification-banner')
    )
  })

  test('Should answer 502 when the case management service cannot assign', async () => {
    apiReturns({ changeResponse: new Response('', { status: 500 }) })

    const { response } = await post('/cases/assign-to-me', {
      caseIds: 'case-1'
    })

    expect(response.statusCode).toBe(badGateway)
  })

  test('Should refuse a post without the CSRF token', async () => {
    const { statusCode } = await server.inject({
      method: 'POST',
      url: '/cases/assign-to-me',
      auth,
      payload: { caseIds: 'case-1' }
    })

    expect(statusCode).toBe(statusCodes.forbidden)
  })

  test('Should go to the last page when the requested page has emptied', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ items: [], totalCount: 40, page: 3, pageSize: 20 })
    )

    const { statusCode, headers } = await server.inject({
      method: 'GET',
      url: '/cases?page=3',
      auth
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(
      '/cases?tab=unassigned&sort=date&dir=desc&page=2'
    )
  })
})

describe('#selectedCaseIds', () => {
  test('Should accept one id or several, without duplicates or blanks', () => {
    expect(selectedCaseIds({ caseIds: 'case-1' })).toEqual(['case-1'])
    expect(
      selectedCaseIds({ caseIds: ['case-1', '', 'case-2', 'case-1', 7] })
    ).toEqual(['case-1', 'case-2'])
  })

  test('Should be empty when nothing is selected', () => {
    expect(selectedCaseIds({})).toEqual([])
    expect(selectedCaseIds(null)).toEqual([])
  })

  test('Should take no more than the case management service accepts at once', () => {
    const caseIds = Array.from({ length: 150 }, (_, index) => `case-${index}`)

    expect(selectedCaseIds({ caseIds })).toHaveLength(100)
  })
})

describe('#parseListQuery', () => {
  test('Should default to the newest unassigned submissions', () => {
    expect(parseListQuery()).toEqual({
      tab: 'unassigned',
      sort: 'date',
      dir: 'desc',
      page: 1
    })
  })

  test('Should ignore values the page does not offer', () => {
    expect(
      parseListQuery({
        tab: 'everyone',
        sort: 'assignee',
        dir: 'up',
        page: '-2'
      })
    ).toEqual({ tab: 'unassigned', sort: 'date', dir: 'desc', page: 1 })
  })

  test('Should sort a column in its usual direction unless told otherwise', () => {
    expect(parseListQuery({ sort: 'status' }).dir).toBe('asc')
    expect(parseListQuery({ sort: 'status', dir: 'desc' }).dir).toBe('desc')
  })
})

describe('#paginationPageNumbers', () => {
  test.each([
    [1, 13, [1, 2, 13]],
    [5, 13, [1, 4, 5, 6, 13]],
    [13, 13, [1, 12, 13]],
    [2, 2, [1, 2]]
  ])('Should show the pages around page %i of %i', (page, pageCount, shown) => {
    expect(paginationPageNumbers(page, pageCount)).toEqual(shown)
  })
})
