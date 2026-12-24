import { quarterNumbered } from '#/server/pom-submissions/quarters.js'
import { schemeNameOf, submissionKeyOf } from './case-submission.js'

const caseItem = (overrides) => ({
  orgId: 'scheme-1',
  displayData: {
    organisationName: { value: 'scheme-1', type: 'string' },
    relevantYear: { value: '2026', type: 'number' },
    compliancePeriodQuarter: { value: 'Quarter 3', type: 'string' }
  },
  ...overrides
})

describe('#caseSubmission', () => {
  test('Should name a scheme the panel knows', () => {
    expect(schemeNameOf(caseItem({ orgId: '000000000000000000000001' }))).toBe(
      'BatteryBack'
    )
  })

  test('Should fall back to the name on the case', () => {
    expect(schemeNameOf(caseItem())).toBe('scheme-1')
  })

  test('Should read the scheme, year and quarter of a case', () => {
    expect(submissionKeyOf(caseItem())).toEqual({
      schemeOrgId: 'scheme-1',
      period: { year: 2026, quarter: quarterNumbered(3) }
    })
  })

  test.each([
    ['no scheme', { orgId: undefined }],
    ['no display data', { displayData: undefined }],
    [
      'a year that is not a number',
      {
        displayData: {
          relevantYear: { value: 'soon' },
          compliancePeriodQuarter: { value: 'Quarter 3' }
        }
      }
    ],
    [
      'an unknown quarter',
      {
        displayData: {
          relevantYear: { value: '2026' },
          compliancePeriodQuarter: { value: 'Q3' }
        }
      }
    ]
  ])('Should have no submission key for a case with %s', (_text, overrides) => {
    expect(submissionKeyOf(caseItem(overrides))).toBeNull()
  })
})
