import {
  compareByChemistry,
  memberOf,
  memberTotalOf,
  replacedVersionOf,
  resubmissionsOf,
  summaryOf,
  versionsOf
} from './submission-summary.js'

const entry = (chemistry, tonnes) => ({
  classification: { chemistry },
  tonnes
})

const submission = (overrides) => ({
  memberOrgId: 'member-1',
  memberName: 'Acorn Cross Retail Ltd',
  memberBprn: 'BPRN147328',
  version: 1,
  createdAtUtc: '2026-10-05T09:00:00Z',
  tonnageEntries: [entry('Lead-acid', '0.190'), entry('Other', '0.290')],
  ...overrides
})

describe('#submissionSummary', () => {
  test('Should total a member across its tonnage entries', () => {
    expect(memberTotalOf(submission())).toBe(480n)
    expect(memberTotalOf(submission({ tonnageEntries: undefined }))).toBe(0n)
  })

  test('Should describe a member from its submission', () => {
    expect(memberOf(submission())).toEqual({
      memberOrgId: 'member-1',
      name: 'Acorn Cross Retail Ltd',
      bprn: 'BPRN147328',
      total: 480n,
      submittedAt: '2026-10-05T09:00:00Z'
    })
  })

  test('Should summarise a first submission', () => {
    const summary = summaryOf(
      [
        submission({ createdAtUtc: '2026-10-06T09:00:00Z' }),
        submission({ memberOrgId: 'member-2' })
      ],
      '2026-10-01T00:00:00Z'
    )

    expect(summary).toEqual({
      memberCount: 2,
      total: 960n,
      isResubmission: false,
      resubmissionCount: 0,
      firstSubmittedAt: '2026-10-05T09:00:00Z',
      lastSubmittedAt: '2026-10-06T09:00:00Z'
    })
  })

  test('Should summarise a submission with amended members as a resubmission', () => {
    const summary = summaryOf(
      [
        submission(),
        submission({
          memberOrgId: 'member-2',
          version: 2,
          createdAtUtc: '2026-10-23T09:00:00Z'
        })
      ],
      '2026-10-01T00:00:00Z'
    )

    expect(summary).toMatchObject({
      isResubmission: true,
      resubmissionCount: 1,
      firstSubmittedAt: '2026-10-05T09:00:00Z',
      lastSubmittedAt: '2026-10-23T09:00:00Z'
    })
  })

  test('Should use the case date as first submitted when every member was amended', () => {
    const summary = summaryOf(
      [submission({ version: 3, createdAtUtc: '2026-10-23T09:00:00Z' })],
      '2026-10-01T00:00:00Z'
    )

    expect(summary.firstSubmittedAt).toBe('2026-10-01T00:00:00Z')
  })

  test('Should count the members and tonnes of current versions only', () => {
    const summary = summaryOf(
      [
        submission({ id: 'a1', isCurrent: false }),
        submission({
          id: 'a2',
          version: 2,
          supersedesSubmissionId: 'a1',
          createdAtUtc: '2026-10-13T09:00:00Z',
          tonnageEntries: [entry('Other', '1.000')]
        })
      ],
      '2026-10-01T00:00:00Z'
    )

    expect(summary).toEqual({
      memberCount: 1,
      total: 1000n,
      isResubmission: true,
      resubmissionCount: 1,
      firstSubmittedAt: '2026-10-05T09:00:00Z',
      lastSubmittedAt: '2026-10-13T09:00:00Z'
    })
  })

  test('Should list every resubmission newest first with its change from the version it replaced', () => {
    const resubmissions = resubmissionsOf([
      submission({ id: 'a1', isCurrent: false }),
      submission({
        id: 'a2',
        version: 2,
        isCurrent: false,
        supersedesSubmissionId: 'a1',
        createdAtUtc: '2026-10-13T09:00:00Z',
        tonnageEntries: [entry('Other', '0.500')]
      }),
      submission({
        id: 'a3',
        version: 3,
        supersedesSubmissionId: 'a2',
        createdAtUtc: '2026-10-23T09:00:00Z',
        tonnageEntries: [entry('Other', '0.500')]
      }),
      submission({
        id: 'b1',
        memberOrgId: 'member-2',
        memberName: 'Maple Field Cells Ltd',
        isCurrent: false
      }),
      submission({
        id: 'b2',
        memberOrgId: 'member-2',
        memberName: 'Maple Field Cells Ltd',
        version: 2,
        createdAtUtc: '2026-10-23T09:00:00Z',
        tonnageEntries: [entry('Other', '0.240')]
      }),
      submission({ id: 'c1', memberOrgId: 'member-3' })
    ])

    expect(
      resubmissions.map(({ name, version, total, change, submittedAt }) => ({
        name,
        version,
        total,
        change,
        submittedAt
      }))
    ).toEqual([
      {
        name: 'Acorn Cross Retail Ltd',
        version: 3,
        total: 500n,
        change: 'No change',
        submittedAt: '2026-10-23T09:00:00Z'
      },
      {
        name: 'Maple Field Cells Ltd',
        version: 2,
        total: 240n,
        change: 'Down 0.240 (50%)',
        submittedAt: '2026-10-23T09:00:00Z'
      },
      {
        name: 'Acorn Cross Retail Ltd',
        version: 2,
        total: 500n,
        change: 'Up 0.020 (4%)',
        submittedAt: '2026-10-13T09:00:00Z'
      }
    ])
  })

  test('Should leave the change empty when the replaced version is missing', () => {
    const [resubmission] = resubmissionsOf([
      submission({ id: 'a2', version: 2, supersedesSubmissionId: 'a1' })
    ])

    expect(resubmission.change).toBeNull()
    expect(replacedVersionOf(submission({ version: 1 }), [])).toBeNull()
  })

  test("Should list a member's versions in order", () => {
    expect(
      versionsOf([
        submission({
          version: 2,
          createdAtUtc: '2026-10-13T09:00:00Z',
          tonnageEntries: [entry('Other', '0.500')]
        }),
        submission({ isCurrent: false })
      ])
    ).toEqual([
      {
        version: 1,
        submittedAt: '2026-10-05T09:00:00Z',
        total: 480n,
        isCurrent: false
      },
      {
        version: 2,
        submittedAt: '2026-10-13T09:00:00Z',
        total: 500n,
        isCurrent: true
      }
    ])
  })

  test('Should compare chemistries across two submissions', () => {
    const comparison = compareByChemistry(
      submission({
        tonnageEntries: [
          entry('Lead-acid', '0.190'),
          entry('Nickel-cadmium', '0.130'),
          entry('Other', '0.200'),
          entry('Other', '0.090')
        ]
      }),
      submission({
        tonnageEntries: [
          entry('Lead-acid', '0.180'),
          entry('Nickel-cadmium', '0.130'),
          entry('Other', '0.280')
        ]
      })
    )

    expect(comparison).toEqual({
      rows: [
        {
          chemistry: 'Lead-acid',
          current: 190n,
          earlier: 180n,
          change: 'Up 0.010 (6%)'
        },
        {
          chemistry: 'Nickel-cadmium',
          current: 130n,
          earlier: 130n,
          change: 'No change'
        },
        {
          chemistry: 'Other',
          current: 290n,
          earlier: 280n,
          change: 'Up 0.010 (4%)'
        }
      ],
      total: { current: 610n, earlier: 590n, change: 'Up 0.020 (3%)' }
    })
  })

  test('Should show nothing for a side with no submission or chemistry', () => {
    const comparison = compareByChemistry(
      submission({
        tonnageEntries: [entry('Lithium', '1.000'), { tonnes: '0.500' }]
      }),
      null
    )

    expect(comparison).toEqual({
      rows: [
        {
          chemistry: 'Lithium',
          current: 1000n,
          earlier: 0n,
          change: 'Up 1.000'
        },
        {
          chemistry: 'Not provided',
          current: 500n,
          earlier: 0n,
          change: 'Up 0.500'
        }
      ],
      total: { current: 1500n, earlier: 0n, change: 'Up 1.500' }
    })
  })
})
