import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { maxReasonLength, reasonErrorOf } from './controller.js'

const badGateway = 502
const found = 302
const callerId = 'entra-object-id'
const caseId = '01MAJENTDT6QKHVMKQSQDS1DH4'
const casePath = `/cases/${caseId}`

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    id: callerId,
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin'],
    accessToken: 'access-token'
  }
}

const decisionActions = [{ actionId: 'accept' }, { actionId: 'reject' }]

const caseItem = (overrides) => ({
  id: caseId,
  caseType: 'BatteriesPomSubmission',
  stateId: 'SUBMITTED',
  isTerminal: false,
  submittedAt: '2026-12-15T09:15:00Z',
  producerType: 'COMPLIANCE_SCHEME',
  displayData: {
    organisationName: { value: 'Battery Scheme Three', type: 'string' },
    organisationReference: { value: 'BCS-0003', type: 'string' }
  },
  availableActions: [],
  assignedToId: null,
  assignedToName: null,
  ...overrides
})

const caseUnderReviewByCaller = (overrides) =>
  caseItem({
    stateId: 'UNDER_REVIEW',
    availableActions: decisionActions,
    assignedToId: callerId,
    assignedToName: 'Test Admin',
    ...overrides
  })

describe('#caseDetail', () => {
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

  const apiReturns = ({ found: foundCase = caseItem(), changeResponse }) =>
    vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (_url, options) =>
        options.method === 'POST' ? changeResponse : Response.json(foundCase)
      )

  const get = (url) => server.inject({ method: 'GET', url, auth })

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

  async function post(path, payload, formUrl = casePath) {
    const page = await get(formUrl)
    const crumb = page.result.match(/name="crumb" value="([^"]+)"/)[1]
    const cookiesBeforePost = { ...cookiesFrom(page), crumb }

    const response = await server.inject({
      method: 'POST',
      url: path,
      auth,
      headers: { cookie: cookieHeader(cookiesBeforePost) },
      payload: { crumb, ...payload }
    })
    const browserCookies = { ...cookiesBeforePost, ...cookiesFrom(response) }
    return {
      response,
      followRedirect: () =>
        server.inject({
          method: 'GET',
          url: response.headers.location,
          auth,
          headers: { cookie: cookieHeader(browserCookies) }
        })
    }
  }

  const changeCallOf = (fetchMock) => {
    const [url, options] = fetchMock.mock.calls.find(
      ([, { method }]) => method === 'POST'
    )
    return { path: new URL(url).pathname, body: JSON.parse(options.body) }
  }

  const changeCallsOf = (fetchMock) =>
    fetchMock.mock.calls.filter(([, { method }]) => method === 'POST')

  describe('detail page', () => {
    test('Should show an unassigned submission with Assign to me and no decision buttons', async () => {
      const fetchMock = apiReturns({})

      const { result, statusCode } = await get(casePath)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining('Battery Scheme Three POM submission |')
      )
      expect(result).toMatch(/govuk-tag--blue">Submitted</)
      expect(result).toEqual(expect.stringContaining('15 December 2026'))
      expect(result).toEqual(expect.stringContaining('BCS-0003'))
      expect(result).toEqual(expect.stringContaining('Compliance scheme'))
      expect(result).toEqual(expect.stringContaining('Unassigned'))
      expect(result).toEqual(
        expect.stringContaining(
          'Assign this submission to yourself to accept or reject it.'
        )
      )
      expect(result).toEqual(
        expect.stringContaining(`action="${casePath}/assign-to-me"`)
      )
      expect(result).not.toEqual(expect.stringContaining('Accept submission'))
      expect(result).not.toEqual(expect.stringContaining('Reject submission'))
      expect(String(fetchMock.mock.calls[0][0])).toBe(
        `http://localhost:8075${casePath}`
      )
    })

    test('Should offer Accept, Reject and Unassign to the assignee of a submission under review', async () => {
      apiReturns({ found: caseUnderReviewByCaller() })

      const { result } = await get(casePath)

      expect(result).toMatch(/govuk-tag--yellow">Under review</)
      expect(result).toEqual(
        expect.stringContaining(`href="${casePath}/accept"`)
      )
      expect(result).toEqual(
        expect.stringContaining(`href="${casePath}/reject"`)
      )
      expect(result).toEqual(
        expect.stringContaining(`action="${casePath}/unassign"`)
      )
      expect(result).not.toEqual(expect.stringContaining('govuk-inset-text'))
    })

    test('Should say who can decide a submission assigned to someone else', async () => {
      apiReturns({
        found: caseUnderReviewByCaller({
          assignedToId: 'someone-else',
          assignedToName: 'Alex Example'
        })
      })

      const { result } = await get(casePath)

      expect(result).toEqual(
        expect.stringContaining(
          'Only Alex Example can accept or reject this submission.'
        )
      )
      expect(result).not.toEqual(expect.stringContaining('Accept submission'))
      expect(result).not.toEqual(expect.stringContaining('<form'))
    })

    test('Should not name an assignee the service gave no name for', async () => {
      apiReturns({
        found: caseUnderReviewByCaller({
          assignedToId: 'someone-else',
          assignedToName: null
        })
      })

      const { result } = await get(casePath)

      expect(result).toEqual(
        expect.stringContaining(
          'Only the person it is assigned to can accept or reject this submission.'
        )
      )
    })

    test('Should offer the assignee only Unassign when the case offers no decision', async () => {
      apiReturns({
        found: caseUnderReviewByCaller({
          stateId: 'SUBMITTED',
          availableActions: [{ actionId: 'start-review' }]
        })
      })

      const { result } = await get(casePath)

      expect(result).toEqual(
        expect.stringContaining(`action="${casePath}/unassign"`)
      )
      expect(result).not.toEqual(expect.stringContaining('Accept submission'))
      expect(result).not.toEqual(expect.stringContaining('govuk-inset-text'))
    })

    test('Should show the decision on a rejected submission and offer no actions', async () => {
      apiReturns({
        found: caseItem({
          stateId: 'REJECTED',
          isTerminal: true,
          decision: { reason: 'Tonnage does not match' },
          closedByName: 'Alex Example',
          closedAt: '2026-12-20T10:00:00Z'
        })
      })

      const { result } = await get(casePath)

      expect(result).toMatch(/govuk-tag--red">Rejected</)
      expect(result).toEqual(expect.stringContaining('Tonnage does not match'))
      expect(result).toEqual(expect.stringContaining('Alex Example'))
      expect(result).toEqual(expect.stringContaining('20 December 2026'))
      expect(result).not.toEqual(expect.stringContaining('Assigned to'))
      expect(result).not.toEqual(expect.stringContaining('<form'))
      expect(result).not.toEqual(expect.stringContaining('govuk-inset-text'))
    })

    test('Should show an organisation type it has no text for as the service sent it', async () => {
      apiReturns({ found: caseItem({ producerType: 'SMALL_PRODUCER' }) })

      const { result } = await get(casePath)

      expect(result).toEqual(expect.stringContaining('SMALL_PRODUCER'))
    })

    test('Should respond 404 when no such case exists', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        Response.json({}, { status: 404 })
      )

      const { statusCode } = await get(casePath)

      expect(statusCode).toBe(statusCodes.notFound)
    })

    test('Should respond 404 without calling the service for a malformed case id', async () => {
      const fetchMock = apiReturns({})

      const { statusCode } = await get('/cases/not%20an%20id')

      expect(statusCode).toBe(statusCodes.notFound)
      expect(fetchMock).not.toHaveBeenCalled()
    })

    test('Should respond 502 when the service fails', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        Response.json({}, { status: 500 })
      )

      const { statusCode } = await get(casePath)

      expect(statusCode).toBe(badGateway)
    })
  })

  describe('assignment', () => {
    test('Should assign the submission to the caller and say so', async () => {
      const fetchMock = apiReturns({
        changeResponse: Response.json({
          assigned: [{ id: caseId }],
          failed: []
        })
      })

      const { response, followRedirect } = await post(
        `${casePath}/assign-to-me`
      )

      expect(response.statusCode).toBe(found)
      expect(response.headers.location).toBe(casePath)
      expect(changeCallOf(fetchMock)).toEqual({
        path: '/cases/assign',
        body: {
          caseIds: [caseId],
          assigneeId: callerId,
          assigneeName: 'Test Admin',
          actorName: 'Test Admin',
          onlyIfUnassigned: true
        }
      })
      const { result } = await followRedirect()
      expect(result).toEqual(
        expect.stringContaining('Submission assigned to you')
      )
    })

    test('Should say when the submission could not be assigned', async () => {
      apiReturns({
        changeResponse: Response.json({
          assigned: [],
          failed: [{ caseId, reason: 'already_assigned' }]
        })
      })

      const { followRedirect } = await post(`${casePath}/assign-to-me`)

      const { result } = await followRedirect()
      expect(result).toEqual(
        expect.stringContaining(
          'This submission could not be assigned to you. It is already assigned or closed.'
        )
      )
    })

    test('Should unassign the submission and say so', async () => {
      const fetchMock = apiReturns({
        found: caseUnderReviewByCaller(),
        changeResponse: Response.json({
          unassigned: [{ id: caseId }],
          failed: []
        })
      })

      const { followRedirect } = await post(`${casePath}/unassign`)

      expect(changeCallOf(fetchMock)).toEqual({
        path: '/cases/unassign',
        body: { caseIds: [caseId], actorName: 'Test Admin' }
      })
      const { result } = await followRedirect()
      expect(result).toEqual(expect.stringContaining('Submission unassigned'))
    })

    test('Should respond 502 when the service cannot change the assignment', async () => {
      apiReturns({ changeResponse: Response.json({}, { status: 500 }) })

      const { response } = await post(`${casePath}/assign-to-me`)

      expect(response.statusCode).toBe(badGateway)
    })
  })

  describe('accepting', () => {
    test('Should ask the assignee to confirm', async () => {
      apiReturns({ found: caseUnderReviewByCaller() })

      const { result, statusCode } = await get(`${casePath}/accept`)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(
          'Are you sure you want to accept this submission for Battery Scheme Three?'
        )
      )
      expect(result).toEqual(expect.stringContaining('name="confirmAccept"'))
    })

    test('Should send anyone who cannot accept the submission back to it', async () => {
      apiReturns({})

      const { statusCode, headers } = await get(`${casePath}/accept`)

      expect(statusCode).toBe(found)
      expect(headers.location).toBe(casePath)
    })

    test('Should accept the submission when the assignee answers yes', async () => {
      const fetchMock = apiReturns({
        found: caseUnderReviewByCaller(),
        changeResponse: Response.json({ id: caseId })
      })

      const { response, followRedirect } = await post(
        `${casePath}/accept`,
        { confirmAccept: 'yes' },
        `${casePath}/accept`
      )

      expect(response.statusCode).toBe(found)
      expect(response.headers.location).toBe(casePath)
      expect(changeCallOf(fetchMock)).toEqual({
        path: `${casePath}/actions/accept`,
        body: { actorName: 'Test Admin', actorEmail: 'test@example.com' }
      })
      const { result } = await followRedirect()
      expect(result).toEqual(expect.stringContaining('Submission accepted'))
    })

    test('Should go back to the submission without accepting it when the assignee answers no', async () => {
      const fetchMock = apiReturns({ found: caseUnderReviewByCaller() })

      const { response } = await post(
        `${casePath}/accept`,
        { confirmAccept: 'no' },
        `${casePath}/accept`
      )

      expect(response.headers.location).toBe(casePath)
      expect(changeCallsOf(fetchMock)).toEqual([])
    })

    test('Should ask again when the assignee gives no answer', async () => {
      const fetchMock = apiReturns({ found: caseUnderReviewByCaller() })

      const { response } = await post(
        `${casePath}/accept`,
        {},
        `${casePath}/accept`
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.result).toEqual(
        expect.stringContaining('Error: Are you sure you want to accept')
      )
      expect(response.result).toEqual(
        expect.stringContaining(
          'Select yes if you want to accept this submission'
        )
      )
      expect(response.result).toEqual(
        expect.stringContaining('href="#confirmAccept"')
      )
      expect(changeCallsOf(fetchMock)).toEqual([])
    })

    test.each([statusCodes.badRequest, statusCodes.conflict])(
      'Should say the submission could not be accepted when the service refuses with %i',
      async (refusalStatusCode) => {
        apiReturns({
          found: caseUnderReviewByCaller(),
          changeResponse: Response.json({}, { status: refusalStatusCode })
        })

        const { followRedirect } = await post(
          `${casePath}/accept`,
          { confirmAccept: 'yes' },
          `${casePath}/accept`
        )

        const { result } = await followRedirect()
        expect(result).toEqual(
          expect.stringContaining(
            'This submission could not be accepted. It may have been reassigned or already decided.'
          )
        )
      }
    )

    test('Should respond 502 when the service fails to accept the submission', async () => {
      apiReturns({
        found: caseUnderReviewByCaller(),
        changeResponse: Response.json({}, { status: 500 })
      })

      const { response } = await post(
        `${casePath}/accept`,
        { confirmAccept: 'yes' },
        `${casePath}/accept`
      )

      expect(response.statusCode).toBe(badGateway)
    })
  })

  describe('rejecting', () => {
    test('Should ask the assignee for a reason', async () => {
      apiReturns({ found: caseUnderReviewByCaller() })

      const { result, statusCode } = await get(`${casePath}/reject`)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(
          'Why are you rejecting the submission for Battery Scheme Three?'
        )
      )
      expect(result).toEqual(expect.stringContaining('name="reason"'))
    })

    test('Should send anyone who cannot reject the submission back to it', async () => {
      apiReturns({})

      const { statusCode, headers } = await get(`${casePath}/reject`)

      expect(statusCode).toBe(found)
      expect(headers.location).toBe(casePath)
    })

    test('Should not reject a submission the caller can no longer reject', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(Response.json(caseUnderReviewByCaller()))
        .mockResolvedValue(Response.json(caseItem()))

      const { response } = await post(
        `${casePath}/reject`,
        { reason: 'Tonnage does not match' },
        `${casePath}/reject`
      )

      expect(response.headers.location).toBe(casePath)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    test('Should reject the submission with the trimmed reason', async () => {
      const fetchMock = apiReturns({
        found: caseUnderReviewByCaller(),
        changeResponse: Response.json({ id: caseId })
      })

      const { response, followRedirect } = await post(
        `${casePath}/reject`,
        { reason: '  Tonnage does not match  ' },
        `${casePath}/reject`
      )

      expect(response.headers.location).toBe(casePath)
      expect(changeCallOf(fetchMock)).toEqual({
        path: `${casePath}/actions/reject`,
        body: {
          decision: { reason: 'Tonnage does not match' },
          actorName: 'Test Admin',
          actorEmail: 'test@example.com'
        }
      })
      const { result } = await followRedirect()
      expect(result).toEqual(expect.stringContaining('Submission rejected'))
    })

    test('Should ask again when no reason is given', async () => {
      const fetchMock = apiReturns({ found: caseUnderReviewByCaller() })

      const { response } = await post(
        `${casePath}/reject`,
        { reason: '   ' },
        `${casePath}/reject`
      )

      expect(response.statusCode).toBe(statusCodes.ok)
      expect(response.result).toEqual(
        expect.stringContaining('Enter a reason for rejecting this submission')
      )
      expect(response.result).toEqual(expect.stringContaining('href="#reason"'))
      expect(changeCallsOf(fetchMock)).toEqual([])
    })

    test('Should keep a reason that is too long and say so', async () => {
      apiReturns({ found: caseUnderReviewByCaller() })
      const tooLongReason = 'x'.repeat(maxReasonLength + 1)

      const { response } = await post(
        `${casePath}/reject`,
        { reason: tooLongReason },
        `${casePath}/reject`
      )

      expect(response.result).toEqual(
        expect.stringContaining('Reason must be 1,000 characters or fewer')
      )
      expect(response.result).toEqual(expect.stringContaining(tooLongReason))
    })

    test('Should say the submission could not be rejected when the service refuses', async () => {
      apiReturns({
        found: caseUnderReviewByCaller(),
        changeResponse: Response.json({}, { status: statusCodes.conflict })
      })

      const { followRedirect } = await post(
        `${casePath}/reject`,
        { reason: 'Tonnage does not match' },
        `${casePath}/reject`
      )

      const { result } = await followRedirect()
      expect(result).toEqual(
        expect.stringContaining(
          'This submission could not be rejected. It may have been reassigned or already decided.'
        )
      )
    })
  })

  describe('reasonErrorOf', () => {
    test('Should accept a reason of the maximum length', () => {
      expect(reasonErrorOf('x'.repeat(maxReasonLength))).toBeNull()
    })
  })
})
