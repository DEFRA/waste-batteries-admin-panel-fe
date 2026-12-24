import { vi } from 'vitest'

import { createServer } from '#/server/server.js'
import { statusCodes } from '#/server/common/constants/status-codes.js'
import { quarterNumbered } from '#/server/pom-submissions/quarters.js'
import {
  parseFiguresQuery,
  parseMembersQuery
} from './submission-controller.js'

const badGateway = 502
const caseId = '01MAJENTDT6QKHVMKQSQDS1DH4'
const casePath = `/cases/${caseId}`
const schemeOrgId = '000000000000000000000001'
const submitApiOrigin = 'http://localhost:8086'

const auth = {
  strategy: 'session',
  credentials: {
    sessionId: 'sid',
    id: 'entra-object-id',
    displayName: 'Test Admin',
    email: 'test@example.com',
    scope: ['admin'],
    accessToken: 'access-token'
  }
}

const caseItem = (overrides) => ({
  id: caseId,
  caseType: 'BatteriesPomSubmission',
  stateId: 'SUBMITTED',
  isTerminal: false,
  submittedAt: '2026-10-01T09:15:00Z',
  producerType: 'COMPLIANCE_SCHEME',
  orgId: schemeOrgId,
  displayData: {
    organisationName: { value: schemeOrgId, type: 'string' },
    organisationReference: { value: schemeOrgId, type: 'string' },
    relevantYear: { value: '2026', type: 'number' },
    compliancePeriodQuarter: { value: 'Quarter 3', type: 'string' }
  },
  availableActions: [],
  assignedToId: null,
  assignedToName: null,
  ...overrides
})

const entry = (chemistry, tonnes) => ({
  classification: { chemistry },
  tonnes
})

const submission = (overrides) => ({
  memberOrgId: 'member-acorn',
  memberName: 'Acorn Cross Retail Ltd',
  memberBprn: 'BPRN147328',
  version: 1,
  createdAtUtc: '2026-10-05T09:00:00Z',
  tonnageEntries: [
    entry('Lead-acid', '0.190'),
    entry('Nickel-cadmium', '0.130'),
    entry('Other', '0.290')
  ],
  ...overrides
})

const acorn = submission()
const beacon = submission({
  memberOrgId: 'member-beacon',
  memberName: 'Beacon Gate Power Ltd',
  memberBprn: 'BPRN144479',
  tonnageEntries: [entry('Lead-acid', '1.090')]
})
const cedar = submission({
  memberOrgId: 'member-cedar',
  memberName: 'Cedar Park Trading Ltd',
  memberBprn: 'BPRN145515',
  version: 2,
  createdAtUtc: '2026-10-23T09:00:00Z',
  tonnageEntries: [entry('Other', '0.400')]
})

const acornFirst = submission({ id: 'acorn-1', isCurrent: false })
const acornSecond = submission({
  id: 'acorn-2',
  version: 2,
  isCurrent: false,
  supersedesSubmissionId: 'acorn-1',
  createdAtUtc: '2026-10-13T09:00:00Z',
  tonnageEntries: [entry('Lead-acid', '0.200'), entry('Other', '0.300')]
})
const acornThird = submission({
  id: 'acorn-3',
  version: 3,
  supersedesSubmissionId: 'acorn-2',
  createdAtUtc: '2026-10-23T09:00:00Z',
  tonnageEntries: [entry('Lead-acid', '0.290'), entry('Other', '0.300')]
})
const cedarFirst = submission({
  id: 'cedar-1',
  memberOrgId: 'member-cedar',
  memberName: 'Cedar Park Trading Ltd',
  memberBprn: 'BPRN145515',
  isCurrent: false,
  tonnageEntries: [entry('Other', '0.500')]
})
const cedarSecond = {
  ...cedar,
  id: 'cedar-2',
  supersedesSubmissionId: 'cedar-1'
}
const history = [
  acornFirst,
  acornSecond,
  acornThird,
  beacon,
  cedarFirst,
  cedarSecond
]

const manyMembers = Array.from({ length: 65 }, (_, index) =>
  submission({
    memberOrgId: `member-${index}`,
    memberName: `Member ${String(index + 1).padStart(2, '0')} Ltd`,
    memberBprn: `BPRN${1000 + index}`
  })
)

describe('#caseSubmissionPages', () => {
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

  const servicesReturn = ({
    foundCase = caseItem(),
    submissionsFor = () => [acorn, beacon, cedar],
    submissionsResponse
  } = {}) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const requested = new URL(url)
      if (requested.origin !== submitApiOrigin) {
        return Response.json(foundCase)
      }
      return (
        submissionsResponse ??
        Response.json({
          items: submissionsFor(requested.searchParams),
          hasNextPage: false
        })
      )
    })

  const submissionCallsOf = (fetchMock) =>
    fetchMock.mock.calls
      .map(([url]) => new URL(url))
      .filter(({ origin }) => origin === submitApiOrigin)

  const get = (url) => server.inject({ method: 'GET', url, auth })

  const memberNamesIn = (result) =>
    [
      ...result.matchAll(/<td class="govuk-table__cell">([^<]+ Ltd)<\/td>/g)
    ].map(([, name]) => name)

  describe('submission details', () => {
    test('Should show what the scheme submitted for the case quarter', async () => {
      const fetchMock = servicesReturn()

      const { result, statusCode } = await get(casePath)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(
          'BatteryBack July to September 2026 submission |'
        )
      )
      expect(result).toEqual(
        expect.stringContaining(
          '<span class="govuk-caption-l">BatteryBack</span>'
        )
      )
      expect(result).toEqual(
        expect.stringContaining('July to September 2026 submission</h1>')
      )
      expect(result).toMatch(
        new RegExp(`href="${casePath}" aria-current="page">Submission details`)
      )
      expect(result).toEqual(
        expect.stringContaining(`href="${casePath}/members">Members`)
      )
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/resubmissions">Resubmissions`
        )
      )
      expect(result).toEqual(expect.stringContaining('Resubmission</dd>'))
      expect(result).toEqual(expect.stringContaining('5 October 2026'))
      expect(result).toEqual(expect.stringContaining('23 October 2026'))
      expect(result).toEqual(expect.stringContaining('View resubmissions'))
      expect(result).toEqual(expect.stringContaining('2.100 tonnes'))
      expect(result).toEqual(
        expect.stringContaining(`action="${casePath}/assign-to-me"`)
      )

      const [submissionCall] = submissionCallsOf(fetchMock)
      expect(Object.fromEntries(submissionCall.searchParams)).toEqual({
        schemeOrgId,
        compliancePeriodYears: '2026',
        compliancePeriodQuarters: 'Quarter 3',
        returnCurrentOnly: 'false',
        pageNumber: '1'
      })
      expect(
        fetchMock.mock.calls.find(
          ([url]) => new URL(url).origin === submitApiOrigin
        )[1].headers.authorization
      ).toBe('Bearer access-token')
    })

    test('Should call a submission with no amended members a first submission', async () => {
      servicesReturn({ submissionsFor: () => [acorn, beacon] })

      const { result } = await get(casePath)

      expect(result).toEqual(expect.stringContaining('First submission</dd>'))
      expect(result).not.toEqual(expect.stringContaining('View resubmissions'))
    })

    test('Should still show the case and its actions when the submissions service fails', async () => {
      servicesReturn({
        submissionsResponse: new Response('', { status: 500 })
      })

      const { result, statusCode } = await get(casePath)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(
          'Submission details could not be loaded. You can still manage this case.'
        )
      )
      expect(result).toEqual(
        expect.stringContaining(`action="${casePath}/assign-to-me"`)
      )
      expect(result).not.toEqual(
        expect.stringContaining('Placed on the market')
      )
    })

    test('Should say when the scheme has no submission for the quarter', async () => {
      servicesReturn({ submissionsFor: () => [] })

      const { result } = await get(casePath)

      expect(result).toEqual(
        expect.stringContaining(
          'No submission was found for this scheme and quarter.'
        )
      )
    })

    test('Should show a case with no quarter without tabs or a submissions lookup', async () => {
      const fetchMock = servicesReturn({
        foundCase: caseItem({
          orgId: 'unknown-scheme',
          displayData: {
            organisationName: { value: 'Battery Scheme Three', type: 'string' }
          }
        })
      })

      const { result } = await get(casePath)

      expect(result).toEqual(
        expect.stringContaining(
          'Submission details are not available for this case.'
        )
      )
      expect(result).toEqual(expect.stringContaining('POM submission</h1>'))
      expect(result).not.toEqual(expect.stringContaining('app-sub-navigation'))
      expect(submissionCallsOf(fetchMock)).toHaveLength(0)
    })
  })

  describe('members', () => {
    test('Should list members by name with their totals', async () => {
      servicesReturn()

      const { result, statusCode } = await get(`${casePath}/members`)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining(
          'Members, July to September 2026 submission, BatteryBack |'
        )
      )
      expect(result).toEqual(
        expect.stringContaining('Showing 1 to 3 of 3 members.')
      )
      expect(memberNamesIn(result)).toEqual([
        'Acorn Cross Retail Ltd',
        'Beacon Gate Power Ltd',
        'Cedar Park Trading Ltd'
      ])
      expect(result).toEqual(expect.stringContaining('BPRN147328'))
      expect(result).toEqual(expect.stringContaining('>0.610<'))
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members/member-acorn">View figures`
        )
      )
      expect(result).toMatch(/aria-sort="ascending">\s*<a[^>]+>Member</)
      expect(result).not.toEqual(expect.stringContaining('govuk-pagination'))
    })

    test('Should sort by total tonnage, largest first', async () => {
      servicesReturn()

      const { result } = await get(`${casePath}/members?sort=tonnage`)

      expect(memberNamesIn(result)).toEqual([
        'Beacon Gate Power Ltd',
        'Acorn Cross Retail Ltd',
        'Cedar Park Trading Ltd'
      ])
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members?sort=tonnage&amp;dir=asc"`
        )
      )
    })

    test('Should sort by BPRN in the direction asked for', async () => {
      servicesReturn()

      const { result } = await get(`${casePath}/members?sort=bprn&dir=desc`)

      expect(memberNamesIn(result)).toEqual([
        'Acorn Cross Retail Ltd',
        'Cedar Park Trading Ltd',
        'Beacon Gate Power Ltd'
      ])
    })

    test.each([
      ['a name', 'beacon', 'Beacon Gate Power Ltd'],
      ['a BPRN', 'bprn145515', 'Cedar Park Trading Ltd']
    ])('Should search by %s', async (_text, search, expectedName) => {
      servicesReturn()

      const { result } = await get(`${casePath}/members?search=${search}`)

      expect(memberNamesIn(result)).toEqual([expectedName])
      expect(result).toEqual(
        expect.stringContaining('Showing 1 to 1 of 1 member.')
      )
      expect(result).toEqual(expect.stringContaining(`value="${search}"`))
    })

    test('Should say when no member matches the search', async () => {
      servicesReturn()

      const { result } = await get(`${casePath}/members?search=zebra`)

      expect(result).toEqual(
        expect.stringContaining('No members match "zebra".')
      )
      expect(memberNamesIn(result)).toEqual([])
    })

    test('Should say when the submission has no members', async () => {
      servicesReturn({ submissionsFor: () => [] })

      const { result } = await get(`${casePath}/members`)

      expect(result).toEqual(
        expect.stringContaining('There are no members in this submission.')
      )
    })

    test('Should page thirty members at a time and keep the search and sort in the links', async () => {
      servicesReturn({ submissionsFor: () => manyMembers })

      const { result } = await get(
        `${casePath}/members?search=member&sort=bprn&dir=asc&page=2`
      )

      expect(result).toEqual(
        expect.stringContaining('Showing 31 to 60 of 65 members.')
      )
      expect(memberNamesIn(result)).toHaveLength(30)
      expect(memberNamesIn(result)[0]).toBe('Member 31 Ltd')
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members?search=member&amp;sort=bprn&amp;dir=asc"`
        )
      )
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members?search=member&amp;sort=bprn&amp;dir=asc&amp;page=3"`
        )
      )
    })

    test('Should show the last page when the page asked for is past the end', async () => {
      servicesReturn({ submissionsFor: () => manyMembers })

      const { result } = await get(`${casePath}/members?page=99`)

      expect(result).toEqual(
        expect.stringContaining('Showing 61 to 65 of 65 members.')
      )
    })

    test('Should be a bad gateway when the submissions service fails', async () => {
      servicesReturn({
        submissionsResponse: new Response('', { status: 403 })
      })

      const { statusCode } = await get(`${casePath}/members`)

      expect(statusCode).toBe(badGateway)
    })

    test('Should be not found for a case with no quarter', async () => {
      servicesReturn({ foundCase: caseItem({ displayData: {} }) })

      const { statusCode } = await get(`${casePath}/members`)

      expect(statusCode).toBe(statusCodes.notFound)
    })
  })

  describe('resubmissions', () => {
    test('Should list every resubmission with its figures and change', async () => {
      const fetchMock = servicesReturn({ submissionsFor: () => history })

      const { result, statusCode } = await get(`${casePath}/resubmissions`)

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining('3 resubmissions from 2 members.')
      )
      expect(memberNamesIn(result)).toEqual([
        'Acorn Cross Retail Ltd',
        'Cedar Park Trading Ltd',
        'Acorn Cross Retail Ltd'
      ])
      expect(result).toEqual(expect.stringContaining('23 Oct 2026 at 9:00am'))
      expect(result).toEqual(expect.stringContaining('13 Oct 2026 at 9:00am'))
      expect(result).toEqual(expect.stringContaining('Up 0.090 (18%)'))
      expect(result).toEqual(expect.stringContaining('Down 0.100 (20%)'))
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members/member-acorn/versions/2"`
        )
      )
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members/member-acorn/versions/3"`
        )
      )
      expect(
        submissionCallsOf(fetchMock)[0].searchParams.get('returnCurrentOnly')
      ).toBe('false')
    })

    test('Should say when no member has resubmitted', async () => {
      servicesReturn({ submissionsFor: () => [acorn] })

      const { result } = await get(`${casePath}/resubmissions`)

      expect(result).toEqual(
        expect.stringContaining(
          'No members have resubmitted their figures for this quarter.'
        )
      )
    })
  })

  describe('a resubmission', () => {
    const acornVersions = [acornFirst, acornSecond, acornThird]

    test('Should show a replaced version against the one before it', async () => {
      const fetchMock = servicesReturn({ submissionsFor: () => acornVersions })

      const { result, statusCode } = await get(
        `${casePath}/members/member-acorn/versions/2`
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining('Figures for Acorn Cross Retail Ltd</h1>')
      )
      expect(result).toEqual(
        expect.stringContaining(
          'Resubmitted on 13 October 2026 at 9:00am. Version 2 of 3.'
        )
      )
      expect(result).toEqual(
        expect.stringContaining(
          'These figures were replaced by a later resubmission.'
        )
      )
      expect(result).toEqual(
        expect.stringContaining(`href="${casePath}/members/member-acorn"`)
      )
      expect(result).toEqual(
        expect.stringContaining('Version 1 (replaced)</th>')
      )
      expect(result).toEqual(expect.stringContaining('Up 0.010 (5%)'))
      expect(result).toEqual(expect.stringContaining('Down 0.130 (100%)'))
      expect(result).toEqual(expect.stringContaining('Down 0.110 (18%)'))
      expect(result).toEqual(expect.stringContaining('Shown above'))
      expect(result).toEqual(
        expect.stringContaining('Version 1 (first submission)')
      )
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members/member-acorn/versions/3"`
        )
      )
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/resubmissions" class="govuk-back-link"`
        )
      )
      const [lookup] = submissionCallsOf(fetchMock)
      expect(lookup.searchParams.get('memberOrgId')).toBe('member-acorn')
      expect(lookup.searchParams.get('returnCurrentOnly')).toBe('false')
    })

    test('Should show the current version without the replaced warning', async () => {
      servicesReturn({ submissionsFor: () => acornVersions })

      const { result } = await get(
        `${casePath}/members/member-acorn/versions/3`
      )

      expect(result).toEqual(expect.stringContaining('Version 3 of 3.'))
      expect(result).toEqual(
        expect.stringContaining('Version 2 (replaced)</th>')
      )
      expect(result).not.toEqual(
        expect.stringContaining('These figures were replaced')
      )
    })

    test('Should show the first submission with nothing to compare', async () => {
      servicesReturn({ submissionsFor: () => acornVersions })

      const { result } = await get(
        `${casePath}/members/member-acorn/versions/1`
      )

      expect(result).toEqual(
        expect.stringContaining(
          'Submitted on 5 October 2026 at 9:00am. Version 1 of 3.'
        )
      )
      expect(result).toEqual(expect.stringContaining('Version 1, in tonnes'))
      expect(result).not.toEqual(expect.stringContaining('(replaced)</th>'))
      expect(result).not.toEqual(expect.stringContaining('>Change</th>'))
    })

    test.each(['9', 'two', '1.5'])(
      'Should be not found for version %s',
      async (version) => {
        servicesReturn({ submissionsFor: () => acornVersions })

        const { statusCode } = await get(
          `${casePath}/members/member-acorn/versions/${version}`
        )

        expect(statusCode).toBe(statusCodes.notFound)
      }
    )

    test('Should be not found for an overlong member id', async () => {
      servicesReturn()

      const { statusCode } = await get(
        `${casePath}/members/${'m'.repeat(201)}/versions/1`
      )

      expect(statusCode).toBe(statusCodes.notFound)
    })

    test('Should be a bad gateway when the submissions service fails', async () => {
      servicesReturn({
        submissionsResponse: new Response('', { status: 500 })
      })

      const { statusCode } = await get(
        `${casePath}/members/member-acorn/versions/2`
      )

      expect(statusCode).toBe(badGateway)
    })
  })

  describe('member figures', () => {
    const acornLastQuarter = submission({
      tonnageEntries: [
        entry('Lead-acid', '0.180'),
        entry('Nickel-cadmium', '0.130'),
        entry('Other', '0.280')
      ]
    })

    const acornByQuarter = (params) =>
      ({
        'Quarter 3': [acorn],
        'Quarter 2': [acornLastQuarter]
      })[params.get('compliancePeriodQuarters')] ?? []

    test('Should compare the case quarter with the one before it', async () => {
      const fetchMock = servicesReturn({ submissionsFor: acornByQuarter })

      const { result, statusCode } = await get(
        `${casePath}/members/member-acorn`
      )

      expect(statusCode).toBe(statusCodes.ok)
      expect(result).toEqual(
        expect.stringContaining('Figures for Acorn Cross Retail Ltd</h1>')
      )
      expect(result).toEqual(
        expect.stringContaining(
          'BatteryBack, July to September 2026 submission'
        )
      )
      expect(result).toEqual(
        expect.stringContaining(
          'July to September 2026 compared with April to June 2026, in tonnes'
        )
      )
      expect(result).toEqual(expect.stringContaining('Jul to Sep 2026</th>'))
      expect(result).toEqual(expect.stringContaining('Apr to Jun 2026</th>'))
      expect(result).toEqual(expect.stringContaining('Up 0.010 (6%)'))
      expect(result).toEqual(expect.stringContaining('No change'))
      expect(result).toEqual(expect.stringContaining('Up 0.020 (3%)'))
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/members" class="govuk-back-link"`
        )
      )
      expect(result).toMatch(
        /<option value="3" selected>July to September \(Q3\)/
      )
      expect(result).toMatch(/<option value="2" selected>April to June \(Q2\)/)

      const lookups = submissionCallsOf(fetchMock).map(({ searchParams }) => [
        searchParams.get('memberOrgId'),
        searchParams.get('compliancePeriodYears'),
        searchParams.get('compliancePeriodQuarters')
      ])
      expect(lookups).toEqual([
        ['member-acorn', '2026', 'Quarter 3'],
        ['member-acorn', '2026', 'Quarter 2']
      ])
    })

    test('Should compare the periods asked for and go back to resubmissions', async () => {
      servicesReturn({ submissionsFor: acornByQuarter })

      const { result } = await get(
        `${casePath}/members/member-acorn?quarter=2&year=2026&compareQuarter=1&compareYear=2025&from=resubmissions`
      )

      expect(result).toEqual(
        expect.stringContaining(
          'April to June 2026 compared with January to March 2025, in tonnes'
        )
      )
      expect(result).toEqual(expect.stringContaining('Up 0.180'))
      expect(result).toEqual(
        expect.stringContaining(
          `href="${casePath}/resubmissions" class="govuk-back-link"`
        )
      )
      expect(result).toEqual(
        expect.stringContaining('name="from" value="resubmissions"')
      )
    })

    test('Should caption a period compared with itself without a comparison', async () => {
      servicesReturn({ submissionsFor: acornByQuarter })

      const { result } = await get(
        `${casePath}/members/member-acorn?compareQuarter=3&compareYear=2026`
      )

      expect(result).toEqual(
        expect.stringContaining('July to September 2026, in tonnes')
      )
      expect(result).not.toEqual(expect.stringContaining('compared with July'))
    })

    test('Should be not found for a member who is not in the case quarter', async () => {
      servicesReturn({ submissionsFor: () => [] })

      const { statusCode } = await get(`${casePath}/members/member-nobody`)

      expect(statusCode).toBe(statusCodes.notFound)
    })

    test('Should be not found for an overlong member id', async () => {
      servicesReturn()

      const { statusCode } = await get(`${casePath}/members/${'m'.repeat(201)}`)

      expect(statusCode).toBe(statusCodes.notFound)
    })

    test('Should be a bad gateway when the submissions service fails', async () => {
      servicesReturn({
        submissionsResponse: new Response('', { status: 500 })
      })

      const { statusCode } = await get(`${casePath}/members/member-acorn`)

      expect(statusCode).toBe(badGateway)
    })
  })

  describe('parseMembersQuery', () => {
    test('Should default to the first page by member name', () => {
      expect(parseMembersQuery()).toEqual({
        search: '',
        sort: 'member',
        dir: 'asc',
        page: 1
      })
    })

    test('Should ignore values it does not offer', () => {
      expect(
        parseMembersQuery({
          search: ['a', 'b'],
          sort: 'colour',
          dir: 'sideways',
          page: '-2'
        })
      ).toEqual({ search: '', sort: 'member', dir: 'asc', page: 1 })
    })

    test('Should trim and shorten the search', () => {
      expect(parseMembersQuery({ search: ` ${'a'.repeat(150)} ` }).search).toBe(
        'a'.repeat(100)
      )
    })
  })

  describe('parseFiguresQuery', () => {
    const casePeriod = { year: 2026, quarter: quarterNumbered(1) }

    test('Should default to the case period and the quarter before it', () => {
      expect(parseFiguresQuery({}, casePeriod)).toEqual({
        shownPeriod: casePeriod,
        comparedPeriod: { year: 2025, quarter: quarterNumbered(4) },
        offeredYears: [2026, 2025, 2024]
      })
    })

    test('Should ignore a year it does not offer', () => {
      const { shownPeriod, comparedPeriod } = parseFiguresQuery(
        {
          quarter: '2',
          year: '1999',
          compareQuarter: '9',
          compareYear: '2026'
        },
        casePeriod
      )

      expect(shownPeriod).toEqual(casePeriod)
      expect(comparedPeriod).toEqual({
        year: 2025,
        quarter: quarterNumbered(4)
      })
    })
  })
})
