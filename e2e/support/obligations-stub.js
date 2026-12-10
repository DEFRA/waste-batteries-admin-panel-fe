/**
 * Fake waste-batteries-obligations-be for the e2e suite: one current
 * calculation for schemeOrgId in 2025, an empty list for anything else.
 * Run by Playwright (playwright.config.js): `node e2e/support/obligations-stub.js`
 */
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

export const obligationsStub = {
  port: 3110,
  url: 'http://localhost:3110',
  schemeOrgId: '674a1b2c3d4e5f6789012345'
}

const calculation = {
  schemeOrgId: obligationsStub.schemeOrgId,
  schemeName: 'BatteryBack',
  compliancePeriodYear: 2025,
  version: 1,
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
    windowYearsInConfig: 3
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer((req, res) => {
    const url = new URL(req.url, obligationsStub.url)
    const match =
      url.searchParams.get('schemeOrgId') === calculation.schemeOrgId &&
      url.searchParams.get('compliancePeriodYear') === '2025'
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify(match ? [calculation] : []))
  }).listen(obligationsStub.port)
}
