export const quarters = [
  {
    number: 1,
    text: 'Quarter 1',
    months: 'January to March',
    shortMonths: 'Jan to Mar'
  },
  {
    number: 2,
    text: 'Quarter 2',
    months: 'April to June',
    shortMonths: 'Apr to Jun'
  },
  {
    number: 3,
    text: 'Quarter 3',
    months: 'July to September',
    shortMonths: 'Jul to Sep'
  },
  {
    number: 4,
    text: 'Quarter 4',
    months: 'October to December',
    shortMonths: 'Oct to Dec'
  }
]

const lastQuarterNumber = 4

export const quarterNamed = (text) =>
  quarters.find((quarter) => quarter.text === text) ?? null

export const quarterNumbered = (number) =>
  quarters.find((quarter) => quarter.number === number) ?? null

export const previousPeriod = ({ year, quarter }) =>
  quarter.number === 1
    ? { year: year - 1, quarter: quarterNumbered(lastQuarterNumber) }
    : { year, quarter: quarterNumbered(quarter.number - 1) }

export const periodLabel = ({ year, quarter }) => `${quarter.months} ${year}`

export const shortPeriodLabel = ({ year, quarter }) =>
  `${quarter.shortMonths} ${year}`

export const isSamePeriod = (first, second) =>
  first.year === second.year && first.quarter.number === second.quarter.number
