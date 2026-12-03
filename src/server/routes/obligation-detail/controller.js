import Boom from '@hapi/boom'

import { complianceYears } from '../obligations/compliance-schemes.js'
import { getIndicativeObligation } from './get-indicative-obligation.js'

const formatTonnes = (tonnes) =>
  Math.round(Number(tonnes)).toLocaleString('en-GB')

function quartersLabel(quartersOfData) {
  return Array.from({ length: quartersOfData }, (_, i) => `Q${i + 1}`).join(
    ', '
  )
}

function placedOnMarketRows(placedOnMarketByYear) {
  return placedOnMarketByYear.flatMap((y) => {
    if (y.quartersOfData === 0) {
      return [[String(y.year), 'No data']]
    }
    if (y.isAnnualisedEstimate) {
      return [
        [
          `${y.year} (${quartersLabel(y.quartersOfData)} reported)`,
          formatTonnes(y.tonnes)
        ],
        [`${y.year} (estimated)`, formatTonnes(y.annualisedTonnes)]
      ]
    }
    return [[String(y.year), formatTonnes(y.tonnes)]]
  })
}

export const obligationDetailController = {
  async handler(request, h) {
    const year = Number(request.params.year)
    if (!complianceYears.includes(year)) {
      throw Boom.notFound()
    }

    const calculation = await getIndicativeObligation(
      year,
      request.params.schemeId
    )
    if (!calculation) {
      throw Boom.notFound()
    }

    const { placedOnMarketByYear, parameters, obligationTonnes } = calculation
    const withData = placedOnMarketByYear.filter((y) => y.quartersOfData > 0)
    // Display only: the API returns the obligation, not the average
    const average =
      withData.reduce((sum, y) => sum + Number(y.annualisedTonnes), 0) /
      withData.length
    const percentage = Number(parameters.target.value)
    const heading = `${year} indicative obligation`

    return h.view('obligation-detail/index', {
      pageTitle: heading,
      heading,
      year,
      schemeName: calculation.schemeName,
      obligation: formatTonnes(obligationTonnes),
      percentage,
      previousYears: parameters.windowYears - 1,
      hasEstimate: placedOnMarketByYear.some((y) => y.isAnnualisedEstimate),
      rows: placedOnMarketRows(placedOnMarketByYear).map(([label, tonnes]) => [
        { text: label, classes: 'govuk-!-font-weight-bold' },
        { text: tonnes, format: 'numeric' }
      ]),
      averageCalculation: `(${withData.map((y) => formatTonnes(y.annualisedTonnes)).join(' + ')}) ÷ ${withData.length} = ${formatTonnes(average)} tonnes`,
      obligationCalculation: `${formatTonnes(average)} × ${percentage}% = ${formatTonnes(obligationTonnes)} tonnes`
    })
  }
}
