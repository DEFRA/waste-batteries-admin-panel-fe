import { getTraceId } from '@defra/hapi-tracing'

import { listObligationCalculations } from '#/server/obligations/list-obligation-calculations.js'

/**
 * Latest indicative obligation for a scheme and compliance year, or null if
 * there is none. The API returns every version; the latest is isCurrent.
 */
export async function getIndicativeObligation({
  accessToken,
  compliancePeriodYear,
  schemeOrgId
}) {
  const calculations = await listObligationCalculations({
    accessToken,
    compliancePeriodYear: String(compliancePeriodYear),
    schemeOrgId,
    traceId: getTraceId()
  })
  return calculations.find((calculation) => calculation.isCurrent) ?? null
}
