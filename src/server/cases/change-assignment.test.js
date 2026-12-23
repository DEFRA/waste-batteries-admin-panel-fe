import { vi } from 'vitest'

import { assignCasesToCaller, unassignCases } from './change-assignment.js'

describe('#changeAssignment', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const apiReturns = (response) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

  const caller = {
    userId: 'user-1',
    userName: 'Test Admin',
    traceId: 'trace-1'
  }

  test('Should assign the cases to the caller, leaving assigned ones alone', async () => {
    const fetchMock = apiReturns(
      Response.json({
        assigned: [{ id: 'case-1' }, { id: 'case-2' }],
        failed: [{ caseId: 'case-3', reason: 'already_assigned' }]
      })
    )

    const counts = await assignCasesToCaller({
      ...caller,
      caseIds: ['case-1', 'case-2', 'case-3']
    })

    expect(counts).toEqual({ changedCount: 2, failedCount: 1 })
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('http://localhost:8075/cases/assign')
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual({
      caseIds: ['case-1', 'case-2', 'case-3'],
      assigneeId: 'user-1',
      assigneeName: 'Test Admin',
      actorName: 'Test Admin',
      onlyIfUnassigned: true
    })
    expect(options.headers).toEqual({
      accept: 'application/json',
      'content-type': 'application/json',
      'x-cdp-client-id': 'frontend',
      'x-cdp-user-id': 'user-1',
      'x-cdp-user-nation': 'ENGLAND',
      'x-cdp-request-id': 'trace-1'
    })
  })

  test('Should unassign the cases as the caller', async () => {
    const fetchMock = apiReturns(
      Response.json({ unassigned: [{ id: 'case-1' }], failed: [] })
    )

    const counts = await unassignCases({ ...caller, caseIds: ['case-1'] })

    expect(counts).toEqual({ changedCount: 1, failedCount: 0 })
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('http://localhost:8075/cases/unassign')
    expect(JSON.parse(options.body)).toEqual({
      caseIds: ['case-1'],
      actorName: 'Test Admin'
    })
  })

  test.each([
    [
      'assign',
      assignCasesToCaller,
      'The case management service could not assign the cases.'
    ],
    [
      'unassign',
      unassignCases,
      'The case management service could not unassign the cases.'
    ]
  ])(
    'Should say it could not %s when the service fails or answers with something else',
    async (_change, change, message) => {
      apiReturns(new Response('', { status: 400 }))
      await expect(
        change({ ...caller, caseIds: ['case-1'] })
      ).rejects.toMatchObject({ message, statusCode: 400 })

      apiReturns(Response.json({ items: [] }))
      await expect(
        change({ ...caller, caseIds: ['case-1'] })
      ).rejects.toMatchObject({ message, statusCode: 200 })
    }
  )

  test('Should say the service refused a caller it does not accept', async () => {
    apiReturns(new Response('', { status: 403 }))

    await expect(
      unassignCases({ ...caller, caseIds: ['case-1'] })
    ).rejects.toMatchObject({
      message: 'The case management service refused this request.',
      statusCode: 403
    })
  })
})
