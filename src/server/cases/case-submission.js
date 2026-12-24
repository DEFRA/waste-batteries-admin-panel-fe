import { quarterNamed } from '#/server/pom-submissions/quarters.js'
import { complianceSchemes } from '#/server/routes/obligations/compliance-schemes.js'
import { organisationNameOf } from './case-display.js'

export const schemeNameOf = (caseItem) =>
  complianceSchemes.find(({ id }) => id === caseItem.orgId)?.name ??
  organisationNameOf(caseItem)

export function submissionKeyOf(caseItem) {
  const year = Number(caseItem.displayData?.relevantYear?.value)
  const quarter = quarterNamed(
    caseItem.displayData?.compliancePeriodQuarter?.value
  )
  if (!caseItem.orgId || !Number.isInteger(year) || !quarter) {
    return null
  }
  return { schemeOrgId: caseItem.orgId, period: { year, quarter } }
}
