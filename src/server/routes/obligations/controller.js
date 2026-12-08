import { complianceSchemes, complianceYears } from './compliance-schemes.js'

const heading = 'View an indicative obligation'

function viewModel({ year, schemeId } = {}, errors = {}) {
  const errorList = Object.entries(errors).map(([field, text]) => ({
    text,
    href: `#${field}`
  }))

  return {
    pageTitle: errorList.length ? `Error: ${heading}` : heading,
    heading,
    errors,
    errorList,
    yearItems: complianceYears.map((value) => ({
      value,
      text: String(value),
      checked: String(value) === year
    })),
    schemeItems: complianceSchemes.map(({ id, name }) => ({
      value: id,
      text: name,
      checked: id === schemeId
    }))
  }
}

export const obligationsController = {
  handler(_request, h) {
    return h.view('obligations/index', viewModel())
  }
}

export const obligationsPostController = {
  handler(request, h) {
    const { year, schemeId } = request.payload ?? {}
    const errors = {}

    if (!complianceYears.some((value) => String(value) === year)) {
      errors.year = 'Select a compliance year'
    }
    if (!complianceSchemes.some(({ id }) => id === schemeId)) {
      errors.schemeId = 'Select a compliance scheme'
    }

    if (Object.keys(errors).length) {
      return h.view('obligations/index', viewModel({ year, schemeId }, errors))
    }

    return h.redirect(`/obligations/${year}/${schemeId}`)
  }
}
