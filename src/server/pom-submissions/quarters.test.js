import {
  isSamePeriod,
  periodLabel,
  previousPeriod,
  quarterNamed,
  quarterNumbered,
  shortPeriodLabel
} from './quarters.js'

describe('#quarters', () => {
  test('Should find a quarter by the text the submissions service stores', () => {
    expect(quarterNamed('Quarter 3')).toEqual({
      number: 3,
      text: 'Quarter 3',
      months: 'July to September',
      shortMonths: 'Jul to Sep'
    })
  })

  test.each(['Q3', '', undefined, 'Quarter 5'])(
    'Should not find a quarter named %s',
    (text) => {
      expect(quarterNamed(text)).toBeNull()
    }
  )

  test('Should find a quarter by number and reject other numbers', () => {
    expect(quarterNumbered(2).text).toBe('Quarter 2')
    expect(quarterNumbered(0)).toBeNull()
    expect(quarterNumbered(Number.NaN)).toBeNull()
  })

  test('Should step back a quarter within a year', () => {
    expect(previousPeriod({ year: 2026, quarter: quarterNumbered(3) })).toEqual(
      { year: 2026, quarter: quarterNumbered(2) }
    )
  })

  test('Should step back from the first quarter to the last of the year before', () => {
    expect(previousPeriod({ year: 2026, quarter: quarterNumbered(1) })).toEqual(
      { year: 2025, quarter: quarterNumbered(4) }
    )
  })

  test('Should label a period by its months and year', () => {
    const period = { year: 2026, quarter: quarterNumbered(3) }

    expect(periodLabel(period)).toBe('July to September 2026')
    expect(shortPeriodLabel(period)).toBe('Jul to Sep 2026')
  })

  test('Should tell whether two periods are the same', () => {
    const period = { year: 2026, quarter: quarterNumbered(3) }

    expect(isSamePeriod(period, { ...period })).toBe(true)
    expect(isSamePeriod(period, { ...period, year: 2025 })).toBe(false)
    expect(
      isSamePeriod(period, { year: 2026, quarter: quarterNumbered(2) })
    ).toBe(false)
  })
})
