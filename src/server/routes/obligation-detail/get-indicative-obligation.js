import { complianceSchemes } from '../obligations/compliance-schemes.js'

/**
 * Latest indicative obligation for a scheme and compliance year, or null if
 * there is none. Shape follows waste-batteries-docs obligation-calculation
 * README (the API shape, without sourceSubmissionIds).
 *
 * Mock until obligations-be has the GET. Replace the body with the real call.
 */
export async function getIndicativeObligation(
  compliancePeriodYear,
  schemeOrgId
) {
  const scheme = complianceSchemes.find(({ id }) => id === schemeOrgId)
  if (!scheme) {
    return null
  }

  return {
    id: '000000000000000000000099',
    schemaVersion: 1,
    schemeOrgId,
    schemeName: scheme.name,
    compliancePeriodYear,
    version: 1,
    isCurrent: true,
    obligationTonnes: '4290.000',
    placedOnMarketByYear: [
      {
        year: compliancePeriodYear - 2,
        tonnes: '9800.000',
        quartersOfData: 4,
        annualisedTonnes: '9800.000'
      },
      {
        year: compliancePeriodYear - 1,
        tonnes: '9500.000',
        quartersOfData: 4,
        annualisedTonnes: '9500.000'
      },
      {
        year: compliancePeriodYear,
        tonnes: '6975.000',
        quartersOfData: 3,
        annualisedTonnes: '9300.000',
        isAnnualisedEstimate: true
      }
    ],
    parameters: {
      target: { type: 'percentage', value: '45.00' },
      windowYears: 3,
      denominatorRule: 'yearsWithData'
    },
    trigger: { type: 'event', eventId: 'evt-mock', correlationId: 'corr-mock' },
    calculatedAtUtc: '2026-11-24T10:00:00.000Z',
    updatedAtUtc: null
  }
}
