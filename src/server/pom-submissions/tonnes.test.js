import { describeChange, formatTonnes, sumOf, thousandthsOf } from './tonnes.js'

describe('#tonnes', () => {
  test.each([
    ['12.500', 12500n],
    ['0.1', 100n],
    ['7', 7000n],
    [' 1.25 ', 1250n],
    ['0.0019', 1n]
  ])('Should read %s tonnes as %s thousandths', (tonnes, expected) => {
    expect(thousandthsOf(tonnes)).toBe(expected)
  })

  test.each(['', 'abc', '-1.5', null, undefined, '1.2.3'])(
    'Should read %s as no tonnes',
    (tonnes) => {
      expect(thousandthsOf(tonnes)).toBe(0n)
    }
  )

  test('Should add amounts without floating point drift', () => {
    expect(
      formatTonnes(sumOf([thousandthsOf('0.1'), thousandthsOf('0.2')]))
    ).toBe('0.300')
    expect(sumOf([])).toBe(0n)
  })

  test.each([
    [29700n, '29.700'],
    [5n, '0.005'],
    [0n, '0.000'],
    [1234567n, '1234.567']
  ])('Should format %s thousandths as %s', (thousandths, expected) => {
    expect(formatTonnes(thousandths)).toBe(expected)
  })

  test.each([
    [190n, 180n, 'Up 0.010 (6%)'],
    [130n, 130n, 'No change'],
    [590n, 610n, 'Down 0.020 (3%)'],
    [250n, 0n, 'Up 0.250'],
    [0n, 250n, 'Down 0.250 (100%)']
  ])('Should describe %s against %s as %s', (current, earlier, expected) => {
    expect(describeChange(current, earlier)).toBe(expected)
  })
})
