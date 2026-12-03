import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'

describe('#obligationCalculations', () => {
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

  const asAdmin = (url) => ({
    method: 'GET',
    url,
    auth: {
      strategy: 'session',
      credentials: {
        sessionId: 'sid',
        displayName: 'Test Admin',
        email: 'test@example.com',
        scope: ['admin'],
        accessToken: 'access-token',
        idToken: 'id-token'
      }
    }
  })

  test('Should send a signed-out user to sign in', async () => {
    const { statusCode, headers } = await server.inject(
      '/obligation-calculations'
    )

    expect(statusCode).toBe(302)
    expect(headers.location).toBe(
      '/auth/sign-in?redirect=%2Fobligation-calculations'
    )
  })

  test('Should show the form before a year is chosen', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const { statusCode, result } = await server.inject(
      asAdmin('/obligation-calculations')
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Compliance year')
    expect(result).not.toContain('No calculations for this year')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should ask for a four digit year before calling the service', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const { statusCode, result } = await server.inject(
      asAdmin('/obligation-calculations?compliancePeriodYear=24')
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Enter a compliance year using four digits')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should show the calculations the obligations service returns', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json([
        {
          schemeName: 'Battery scheme',
          schemeOrgId: '674a1b2c3d4e5f6789012481',
          compliancePeriodYear: 2024,
          obligationTonnes: '12.50',
          version: 2,
          isCurrent: true
        }
      ])
    )

    const { statusCode, result } = await server.inject(
      asAdmin(
        '/obligation-calculations?compliancePeriodYear=2024&schemeOrgId=674a1b2c3d4e5f6789012481'
      )
    )

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('Battery scheme')
    expect(result).toContain('12.50')
    expect(result).toContain('Current')
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe(
      'Bearer access-token'
    )
  })

  test('Should send the ID token when sign-in returned a Graph access token', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json([]))
    const accessToken = `header.${Buffer.from(
      JSON.stringify({ aud: '00000003-0000-0000-c000-000000000000' })
    ).toString('base64url')}.sig`

    await server.inject({
      ...asAdmin('/obligation-calculations?compliancePeriodYear=2024'),
      auth: {
        strategy: 'session',
        credentials: {
          sessionId: 'sid',
          displayName: 'Test Admin',
          email: 'test@example.com',
          scope: ['admin'],
          accessToken,
          idToken: 'id-token'
        }
      }
    })

    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe(
      'Bearer id-token'
    )
  })

  test('Should show an empty year as no calculations', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([]))

    const { result } = await server.inject(
      asAdmin('/obligation-calculations?compliancePeriodYear=2024')
    )

    expect(result).toContain('No calculations for this year.')
  })

  test('Should refuse a user without the required role', async () => {
    const { statusCode } = await server.inject({
      method: 'GET',
      url: '/obligation-calculations',
      auth: {
        strategy: 'session',
        credentials: {
          sessionId: 'sid',
          displayName: 'Test Admin',
          email: 'test@example.com',
          scope: []
        }
      }
    })

    expect(statusCode).toBe(statusCodes.forbidden)
  })
})
