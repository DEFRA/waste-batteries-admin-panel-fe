/**
 * Fake waste-regulator-case-management for the e2e suite: two unassigned
 * BatteriesPomSubmission cases, the first of them for a scheme and quarter,
 * no cases under any other filter, and one case under review that is assigned
 * to the e2e admin.
 * Run by Playwright (playwright.config.js): `node e2e/support/case-management-stub.js`
 */
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

export const caseManagementStub = {
  port: 3111,
  url: 'http://localhost:3111',
  unassignedOrganisationName: 'BatteryBack',
  unassignedCaseId: '01MAJENTDT6QKHVMKQSQDS1DH4',
  caseUnderReviewByAdminId: '01MAJENTDT6QKHVMKQSQDS1DH6',
  adminUserId: 'e2e00000-0000-0000-0000-000000000001'
}

const unassignedCases = [
  {
    id: caseManagementStub.unassignedCaseId,
    caseType: 'BatteriesPomSubmission',
    stateId: 'SUBMITTED',
    isTerminal: false,
    submittedAt: '2026-12-15T09:15:00Z',
    producerType: 'COMPLIANCE_SCHEME',
    availableActions: [],
    assignedToId: null,
    assignedToName: null,
    orgId: 'e2e-scheme-1',
    displayData: {
      organisationName: {
        value: caseManagementStub.unassignedOrganisationName,
        type: 'string'
      },
      organisationReference: { value: 'BCS-0001', type: 'string' },
      relevantYear: { value: '2026', type: 'number' },
      compliancePeriodQuarter: { value: 'Quarter 3', type: 'string' }
    }
  },
  {
    id: '01MAJENTDT6QKHVMKQSQDS1DH5',
    caseType: 'BatteriesPomSubmission',
    stateId: 'UNDER_REVIEW',
    submittedAt: '2026-12-14T16:40:00Z',
    displayData: {
      organisationName: { value: 'Ecosurety', type: 'string' },
      organisationReference: { value: 'BCS-0002', type: 'string' }
    }
  }
]

const caseUnderReviewByAdmin = {
  id: caseManagementStub.caseUnderReviewByAdminId,
  caseType: 'BatteriesPomSubmission',
  stateId: 'UNDER_REVIEW',
  isTerminal: false,
  submittedAt: '2026-12-13T11:05:00Z',
  producerType: 'COMPLIANCE_SCHEME',
  displayData: {
    organisationName: { value: 'Valpak', type: 'string' },
    organisationReference: { value: 'BCS-0003', type: 'string' }
  },
  availableActions: [{ actionId: 'accept' }, { actionId: 'reject' }],
  assignedToId: caseManagementStub.adminUserId,
  assignedToName: 'E2E Admin'
}

const casesById = Object.fromEntries(
  [...unassignedCases, caseUnderReviewByAdmin].map((caseItem) => [
    caseItem.id,
    caseItem
  ])
)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  createServer((req, res) => {
    const url = new URL(req.url, caseManagementStub.url)
    res.setHeader('content-type', 'application/json')
    const caseId = url.pathname.match(/^\/cases\/([^/]+)$/)?.[1]
    if (caseId) {
      const caseItem = casesById[caseId]
      res.statusCode = caseItem ? 200 : 404
      res.end(JSON.stringify(caseItem ?? {}))
      return
    }
    const isUnassigned = url.searchParams.get('assignedTo') === 'nobody'
    const items = isUnassigned ? unassignedCases : []
    res.end(
      JSON.stringify({
        items,
        totalCount: items.length,
        page: 1,
        pageSize: Number(url.searchParams.get('pageSize'))
      })
    )
  }).listen(caseManagementStub.port)
}
