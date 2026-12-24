const decimalPlaces = 3
const thousandthsPerTonne = 1000n
const percent = 100
const decimalTonnes = /^(\d+)(?:\.(\d+))?$/

export function thousandthsOf(tonnes) {
  const match = decimalTonnes.exec(String(tonnes ?? '').trim())
  if (!match) {
    return 0n
  }
  const [, whole, fraction = ''] = match
  const thousandths = fraction
    .padEnd(decimalPlaces, '0')
    .slice(0, decimalPlaces)
  return BigInt(whole) * thousandthsPerTonne + BigInt(thousandths)
}

export const sumOf = (amounts) =>
  amounts.reduce((total, amount) => total + amount, 0n)

export function formatTonnes(thousandths) {
  const whole = thousandths / thousandthsPerTonne
  const fraction = String(thousandths % thousandthsPerTonne).padStart(
    decimalPlaces,
    '0'
  )
  return `${whole}.${fraction}`
}

export function describeChange(current, earlier) {
  if (current === earlier) {
    return 'No change'
  }
  const isIncrease = current > earlier
  const difference = isIncrease ? current - earlier : earlier - current
  const direction = isIncrease ? 'Up' : 'Down'
  const amount = `${direction} ${formatTonnes(difference)}`
  if (earlier === 0n) {
    return amount
  }
  const percentage = Math.round(
    (Number(difference) * percent) / Number(earlier)
  )
  return `${amount} (${percentage}%)`
}
