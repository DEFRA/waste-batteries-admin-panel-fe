import Boom from '@hapi/boom'

import {
  complianceSchemes,
  complianceYears
} from '../obligations/compliance-schemes.js'
import { getIndicativeObligation } from './get-indicative-obligation.js'

const formatTonnes = (tonnes) =>
  Number(tonnes).toLocaleString('en-GB', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  })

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

    let calculation
    try {
      calculation = await getIndicativeObligation({
        accessToken: request.auth.credentials.accessToken,
        compliancePeriodYear: year,
        schemeOrgId: request.params.schemeId
      })
    } catch (error) {
      request.logger.warn(
        { statusCode: error.statusCode, detail: error.detail },
        'Indicative obligation lookup failed'
      )
      throw Boom.badGateway(error.message)
    }
    if (!calculation) {
      const noCalculationHeading = `No ${year} indicative obligation`
      return h.view('obligation-detail/no-calculation', {
        pageTitle: noCalculationHeading,
        heading: noCalculationHeading,
        year,
        schemeName: complianceSchemes.find(
          ({ id }) => id === request.params.schemeId
        )?.name
      })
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
      // Local data has an empty schemeName; fall back to the hardcoded list
      schemeName:
        calculation.schemeName ||
        complianceSchemes.find(({ id }) => id === calculation.schemeOrgId)
          ?.name,
      obligation: formatTonnes(obligationTonnes),
      percentage,
      previousYears: parameters.windowYearsInConfig - 1,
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
