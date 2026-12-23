import { vi } from 'vitest'

import { CasesApiError } from './case-management-api.js'
import { getCase } from './get-case.js'

describe('#getCase', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const apiReturns = (response) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

  const lookup = { caseId: 'case-1', userId: 'user-1', traceId: 'trace-1' }

  test('Should return the BatteriesPomSubmission case with that id', async () => {
    const caseItem = { id: 'case-1', caseType: 'BatteriesPomSubmission' }
    const fetchMock = apiReturns(Response.json(caseItem))

    const found = await getCase(lookup)

    expect(found).toEqual(caseItem)
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('http://localhost:8075/cases/case-1')
    expect(options.method).toBe('GET')
    expect(options.headers['x-cdp-user-id']).toBe('user-1')
  })

  test('Should return null when no case has that id', async () => {
    apiReturns(Response.json({}, { status: 404 }))

    expect(await getCase(lookup)).toBeNull()
  })

  test('Should return null for a case of another type', async () => {
    apiReturns(Response.json({ id: 'case-1', caseType: 'CSoC' }))

    expect(await getCase(lookup)).toBeNull()
  })

  test('Should fail when the service returns something other than a case', async () => {
    apiReturns(Response.json({ unexpected: true }))

    await expect(getCase(lookup)).rejects.toThrow(CasesApiError)
  })

  test('Should fail when the service fails', async () => {
    apiReturns(Response.json({}, { status: 500 }))

    await expect(getCase(lookup)).rejects.toMatchObject({
      message: 'The case management service could not return the case.',
      statusCode: 500
    })
  })
})
