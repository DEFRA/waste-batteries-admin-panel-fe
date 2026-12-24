/**
 * Fake waste-batteries-submit-backend for the e2e suite: the same three
 * members for whichever scheme and quarter is asked for, one of them amended,
 * with the version it replaced returned only when history is asked for.
 * Run by Playwright (playwright.config.js): `node e2e/support/submit-stub.js`
 */
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

export const submitStub = {
  port: 3112,
  url: 'http://localhost:3112',
  memberOrgId: 'e2e-member-1',
  resubmittedMemberOrgId: 'e2e-member-3',
  resubmittedVersion: 2
}

const entry = (chemistry, tonnes) => ({
  classification: { chemistry },
  tonnes
})

const supersededSubmission = {
  id: 'e2e-submission-3-v1',
  memberOrgId: 'e2e-member-3',
  memberName: 'Cedar Park Trading Ltd',
  memberBprn: 'BPRN145515',
  version: 1,
  isCurrent: false,
  createdAtUtc: '2026-10-05T09:00:00Z',
  tonnageEntries: [entry('Lead-acid', '0.350')]
}

const currentSubmissions = [
  {
    memberOrgId: submitStub.memberOrgId,
    memberName: 'Acorn Cross Retail Ltd',
    memberBprn: 'BPRN147328',
    version: 1,
    createdAtUtc: '2026-10-05T09:00:00Z',
    tonnageEntries: [entry('Lead-acid', '0.190'), entry('Other', '0.290')]
  },
  {
    memberOrgId: 'e2e-member-2',
    memberName: 'Beacon Gate Power Ltd',
    memberBprn: 'BPRN144479',
    version: 1,
    createdAtUtc: '2026-10-05T09:00:00Z',
    tonnageEntries: [entry('Nickel-cadmium', '1.090')]
  },
  {
    memberOrgId: submitStub.resubmittedMemberOrgId,
    memberName: 'Cedar Park Trading Ltd',
    memberBprn: 'BPRN145515',
    version: submitStub.resubmittedVersion,
    supersedesSubmissionId: supersededSubmission.id,
    createdAtUtc: '2026-10-23T09:00:00Z',
    tonnageEntries: [entry('Lead-acid', '0.400')]
  }
]

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer((req, res) => {
    const { searchParams } = new URL(req.url, submitStub.url)
    const memberOrgId = searchParams.get('memberOrgId')
    const submissions =
      searchParams.get('returnCurrentOnly') === 'false'
        ? [...currentSubmissions, supersededSubmission]
        : currentSubmissions
    const items = submissions.filter(
      (submission) => !memberOrgId || submission.memberOrgId === memberOrgId
    )
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ items, hasNextPage: false }))
  }).listen(submitStub.port)
}
