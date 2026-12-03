import { vi } from 'vitest'

import {
  bearerTokenForObligations,
  listObligationCalculations,
  ObligationsApiError
} from './list-obligation-calculations.js'

function jwt(payload) {
  return `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`
}

describe('#listObligationCalculations', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('Should send the ID token when the access token is for Microsoft Graph', () => {
    const accessToken = jwt({
      aud: '00000003-0000-0000-c000-000000000000'
    })

    expect(
      bearerTokenForObligations({ accessToken, idToken: 'id-token' })
    ).toBe('id-token')
  })

  test('Should send the access token from the local Entra stub', () => {
    const accessToken = jwt({ aud: 'default' })

    expect(
      bearerTokenForObligations({ accessToken, idToken: 'id-token' })
    ).toBe(accessToken)
  })

  test('Should send the Entra access token to the obligations service', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json([
        {
          schemeName: 'A scheme',
          compliancePeriodYear: 2024,
          obligationTonnes: '1.00',
          version: 1,
          isCurrent: true
        }
      ])
    )

    const calculations = await listObligationCalculations({
      accessToken: 'access-token',
      compliancePeriodYear: '2024',
      schemeOrgId: '674a1b2c3d4e5f6789012481',
      traceId: 'trace-1'
    })

    expect(calculations).toHaveLength(1)
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      'http://localhost:8087/obligation-calculations?compliancePeriodYear=2024&schemeOrgId=674a1b2c3d4e5f6789012481'
    )
    expect(options.headers.authorization).toBe('Bearer access-token')
    expect(options.headers['x-cdp-request-id']).toBe('trace-1')
    expect(options.headers.accept).toBe('application/json')
  })

  test('Should leave the scheme off when it is blank', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(Response.json([]))

    await listObligationCalculations({
      accessToken: 'access-token',
      compliancePeriodYear: '2024'
    })

    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      'http://localhost:8087/obligation-calculations?compliancePeriodYear=2024'
    )
    expect(options.headers['x-cdp-request-id']).toBeUndefined()
  })

  test('Should refuse a token the obligations service rejects', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response('', {
        status: 401,
        headers: {
          'www-authenticate':
            'Bearer error="invalid_token", error_description="The audience is invalid"'
        }
      })
    )

    await expect(
      listObligationCalculations({
        accessToken: 'access-token',
        compliancePeriodYear: '2024'
      })
    ).rejects.toEqual(
      expect.objectContaining({
        name: 'ObligationsApiError',
        message: 'The obligations service refused this sign-in.',
        statusCode: 401,
        detail:
          'Bearer error="invalid_token", error_description="The audience is invalid"'
      })
    )
  })

  test('Should surface a validation problem from the obligations service', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        Response.json(
          {
            errors: {
              compliancePeriodYear: ['Enter a year from 2000 onwards']
            }
          },
          { status: 400 }
        )
      )
    )

    await expect(
      listObligationCalculations({
        accessToken: 'access-token',
        compliancePeriodYear: '1999'
      })
    ).rejects.toBeInstanceOf(ObligationsApiError)
    await expect(
      listObligationCalculations({
        accessToken: 'access-token',
        compliancePeriodYear: '1999'
      })
    ).rejects.toThrow('Enter a year from 2000 onwards')
  })

  test('Should report that the obligations service could not be reached', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new Error('connect refused')
    )

    await expect(
      listObligationCalculations({
        accessToken: 'access-token',
        compliancePeriodYear: '2024'
      })
    ).rejects.toMatchObject({
      message: 'The obligations service could not be reached.',
      statusCode: 0
    })
  })
})
