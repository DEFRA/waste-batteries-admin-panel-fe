import { callerOf } from '#/server/cases/caller.js'
import {
  schemeNameOf,
  submissionKeyOf
} from '#/server/cases/case-submission.js'
import { casePath } from '#/server/cases/get-case.js'
import { listPomSubmissions } from '#/server/pom-submissions/list-pom-submissions.js'
import { periodLabel } from '#/server/pom-submissions/quarters.js'

export const submissionTabs = {
  details: { text: 'Submission details', path: '' },
  members: { text: 'Members', path: '/members' },
  resubmissions: { text: 'Resubmissions', path: '/resubmissions' }
}

export const membersPath = (caseId) =>
  `${casePath(caseId)}${submissionTabs.members.path}`

export const resubmissionsPath = (caseId) =>
  `${casePath(caseId)}${submissionTabs.resubmissions.path}`

export const memberFiguresPath = (caseId, memberOrgId) =>
  `${membersPath(caseId)}/${encodeURIComponent(memberOrgId)}`

export function submissionHeaderOf(caseItem, activeTab) {
  const submissionKey = submissionKeyOf(caseItem)
  const schemeName = schemeNameOf(caseItem)
  if (!submissionKey) {
    return { schemeName, heading: 'POM submission', tabs: [] }
  }

  return {
    schemeName,
    heading: `${periodLabel(submissionKey.period)} submission`,
    tabs: Object.entries(submissionTabs).map(([tab, { text, path }]) => ({
      text,
      href: `${casePath(caseItem.id)}${path}`,
      current: tab === activeTab
    }))
  }
}

export const memberVersionPath = (caseId, memberOrgId, version) =>
  `${memberFiguresPath(caseId, memberOrgId)}/versions/${version}`

export const loadSubmissions = (
  request,
  { schemeOrgId, period },
  { memberOrgId, includeSuperseded } = {}
) =>
  listPomSubmissions({
    accessToken: request.auth.credentials.accessToken,
    traceId: callerOf(request).traceId,
    schemeOrgId,
    period,
    memberOrgId,
    includeSuperseded
  })
