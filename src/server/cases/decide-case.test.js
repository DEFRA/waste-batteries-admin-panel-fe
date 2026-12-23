import { vi } from 'vitest'

import { caseDecisions, decideCase } from './decide-case.js'

describe('#decideCase', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const apiReturns = (response) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

  const caller = {
    caseId: 'case-1',
    userId: 'user-1',
    userName: 'Test Admin',
    userEmail: 'test@example.com',
    traceId: 'trace-1'
  }

  const callOf = (fetchMock) => {
    const [url, options] = fetchMock.mock.calls[0]
    return {
      url: String(url),
      method: options.method,
      body: JSON.parse(options.body)
    }
  }

  test('Should accept the case as the caller', async () => {
    const fetchMock = apiReturns(Response.json({ id: 'case-1' }))

    await decideCase({ ...caller, decision: caseDecisions.accept })

    expect(callOf(fetchMock)).toEqual({
      url: 'http://localhost:8075/cases/case-1/actions/accept',
      method: 'POST',
      body: { actorName: 'Test Admin', actorEmail: 'test@example.com' }
    })
  })

  test('Should reject the case with the reason', async () => {
    const fetchMock = apiReturns(Response.json({ id: 'case-1' }))

    await decideCase({
      ...caller,
      decision: caseDecisions.reject,
      reason: 'Tonnage does not match'
    })

    expect(callOf(fetchMock)).toEqual({
      url: 'http://localhost:8075/cases/case-1/actions/reject',
      method: 'POST',
      body: {
        decision: { reason: 'Tonnage does not match' },
        actorName: 'Test Admin',
        actorEmail: 'test@example.com'
      }
    })
  })

  test('Should fail with the status the service refused the decision with', async () => {
    apiReturns(Response.json({}, { status: 409 }))

    await expect(
      decideCase({ ...caller, decision: caseDecisions.accept })
    ).rejects.toMatchObject({
      message: 'The case management service could not accept the case.',
      statusCode: 409
    })
  })
})
