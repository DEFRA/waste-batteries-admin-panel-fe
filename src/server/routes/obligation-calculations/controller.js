import { getTraceId } from '@defra/hapi-tracing'

import {
  bearerTokenForObligations,
  listObligationCalculations
} from '#/server/obligations/list-obligation-calculations.js'

const pageHeading = 'Obligation calculations'

function filters(query) {
  return {
    compliancePeriodYear:
      typeof query.compliancePeriodYear === 'string'
        ? query.compliancePeriodYear.trim()
        : '',
    schemeOrgId:
      typeof query.schemeOrgId === 'string' ? query.schemeOrgId.trim() : ''
  }
}

function viewModel({ compliancePeriodYear, schemeOrgId, calculations, error }) {
  return {
    pageTitle: error ? `Error: ${pageHeading}` : pageHeading,
    heading: pageHeading,
    compliancePeriodYear,
    schemeOrgId,
    calculations,
    rows: (calculations ?? []).map((calculation) => [
      { text: calculation.schemeName || calculation.schemeOrgId || '' },
      { text: String(calculation.compliancePeriodYear ?? '') },
      { text: calculation.obligationTonnes ?? '' },
      { text: String(calculation.version ?? '') },
      { text: calculation.isCurrent ? 'Current' : 'Historical' }
    ]),
    error
  }
}

export const obligationCalculationsController = {
  async handler(request, h) {
    const { compliancePeriodYear, schemeOrgId } = filters(request.query)
    const submitted = Object.hasOwn(request.query, 'compliancePeriodYear')

    if (!submitted) {
      return h.view(
        'obligation-calculations/index',
        viewModel({ compliancePeriodYear, schemeOrgId, calculations: null })
      )
    }

    if (!/^\d{4}$/.test(compliancePeriodYear)) {
      return h.view(
        'obligation-calculations/index',
        viewModel({
          compliancePeriodYear,
          schemeOrgId,
          calculations: null,
          error: 'Enter a compliance year using four digits, like 2024'
        })
      )
    }

    const accessToken = bearerTokenForObligations(request.auth.credentials)
    if (!accessToken) {
      return h.view(
        'obligation-calculations/index',
        viewModel({
          compliancePeriodYear,
          schemeOrgId,
          calculations: null,
          error: 'The obligations service refused this sign-in.'
        })
      )
    }

    try {
      const calculations = await listObligationCalculations({
        accessToken,
        compliancePeriodYear,
        schemeOrgId,
        traceId: getTraceId()
      })
      return h.view(
        'obligation-calculations/index',
        viewModel({ compliancePeriodYear, schemeOrgId, calculations })
      )
    } catch (error) {
      request.logger.warn(
        { statusCode: error.statusCode, detail: error.detail },
        'Obligation calculations list failed'
      )
      return h.view(
        'obligation-calculations/index',
        viewModel({
          compliancePeriodYear,
          schemeOrgId,
          calculations: null,
          error:
            error.name === 'ObligationsApiError'
              ? error.message
              : 'The obligations service could not be reached.'
        })
      )
    }
  }
}
