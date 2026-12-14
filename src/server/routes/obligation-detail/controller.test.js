import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { placedOnMarketRows } from './controller.js'

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin'],
    accessToken: 'access-token'
  }
}

const schemeOrgId = '674a1b2c3d4e5f6789012481'

const calculation = (overrides) => ({
  schemeOrgId,
  schemeName: 'BatteryBack',
  compliancePeriodYear: 2025,
  version: 2,
  isCurrent: true,
  obligationTonnes: '4290.000',
  placedOnMarketByYear: [
    {
      year: 2023,
      tonnes: '9800.000',
      quartersOfData: 4,
      annualisedTonnes: '9800.000'
    },
    {
      year: 2024,
      tonnes: '9500.000',
      quartersOfData: 4,
      annualisedTonnes: '9500.000'
    },
    {
      year: 2025,
      tonnes: '6975.000',
      quartersOfData: 3,
      annualisedTonnes: '9300.000',
      isAnnualisedEstimate: true
    }
  ],
  parameters: {
    target: { type: 'percentage', value: '45.00' },
    windowYearsInConfig: 3,
    denominatorRule: 'yearsWithData'
  },
  ...overrides
})

describe('#obligationDetail', () => {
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

  const apiReturns = (response) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response)

  const get = (url) => server.inject({ method: 'GET', url, auth })

  test('Should show the current obligation and how it was calculated', async () => {
    const fetchMock = apiReturns(
      Response.json([
        calculation({
          version: 1,
          isCurrent: false,
          obligationTonnes: '1.000'
        }),
        calculation()
      ])
    )

    const { statusCode, result } = await get(`/obligations/2025/${schemeOrgId}`)

    expect(statusCode).toBe(statusCodes.ok)
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toBe(
      `http://localhost:8087/obligation-calculations?compliancePeriodYear=2025&schemeOrgId=${schemeOrgId}`
    )
    expect(options.headers.authorization).toBe('Bearer access-token')
    expect(result).toContain('BatteryBack')
    expect(result).toContain('2025 indicative obligation')
    expect(result).toContain('4,290.000 tonnes')
    expect(result).toContain('2025 (3 quarters reported)')
    expect(result).toContain('2025 (estimated)')
    expect(result).toMatch(
      />\s*2023\s*<[\s\S]*>\s*2024\s*<[\s\S]*2025 \(3 quarters/
    )
    expect(result).toContain(
      '(9,800.000 + 9,500.000 + 9,300.000) ÷ 3 = 9,533.333 tonnes'
    )
    expect(result).toContain('9,533.333 × 45% = 4,290.000 tonnes')
  })

  test('Should say there are no calculations when there is none', async () => {
    apiReturns(Response.json([]))

    const { statusCode, result } = await get(`/obligations/2027/${schemeOrgId}`)

    expect(statusCode).toBe(statusCodes.ok)
    expect(result).toContain('No 2027 indicative obligation')
    expect(result).toContain(
      'There are no calculations for this compliance scheme in 2027.'
    )
  })

  test('Should return not found for a year not offered', async () => {
    const fetchMock = apiReturns(Response.json([]))

    const { statusCode } = await get(`/obligations/1999/${schemeOrgId}`)

    expect(statusCode).toBe(statusCodes.notFound)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  test('Should return bad gateway when the obligations service refuses', async () => {
    apiReturns(new Response(null, { status: 401 }))

    const { statusCode } = await get(`/obligations/2025/${schemeOrgId}`)

    expect(statusCode).toBe(502)
  })
})

describe('#placedOnMarketRows', () => {
  const year = (quartersOfData, isAnnualisedEstimate = false) => ({
    year: 2025,
    tonnes: '1000',
    quartersOfData,
    annualisedTonnes: isAnnualisedEstimate
      ? String((1000 * 4) / quartersOfData)
      : '1000',
    isAnnualisedEstimate
  })

  test.each([
    [3, '2025 (3 quarters reported)'],
    [2, '2025 (2 quarters reported)'],
    [1, '2025 (1 quarter reported)']
  ])('Should label a part year of %i quarters', (quarters, label) => {
    const [[reported], [estimated]] = placedOnMarketRows([year(quarters, true)])

    expect(reported).toBe(label)
    expect(estimated).toBe('2025 (estimated)')
  })

  test('Should show a full year without a reported label', () => {
    expect(placedOnMarketRows([year(4)])).toEqual([['2025', '1,000.000']])
  })

  test('Should show a year with no data', () => {
    expect(placedOnMarketRows([year(0)])).toEqual([['2025', 'No data']])
  })
})
