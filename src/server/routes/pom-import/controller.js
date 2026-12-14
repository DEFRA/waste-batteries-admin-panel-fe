import { parseWorkbook } from '#/server/pom-import/parse-workbook.js'

const heading = 'Import an NPWD POM spreadsheet'
const view = 'pom-import/index'
const maxUploadBytes = 5_242_880 // 5 MB zipped; read-xlsx.js caps the unzipped size

function viewModel({ fileError, result } = {}) {
  const errors = result?.ok === false ? result.errors : []

  return {
    pageTitle: fileError ? `Error: ${heading}` : heading,
    heading,
    fileError,
    errorList: fileError ? [{ text: fileError, href: '#file' }] : [],
    submissions: result?.ok ? result.submissions : undefined,
    errorRows: errors.map((error) => [
      { text: error.row ?? '' },
      { text: error.column ?? '' },
      { text: error.message }
    ])
  }
}

export const pomImportController = {
  handler(_request, h) {
    return h.view(view, viewModel())
  }
}

export const pomImportPostController = {
  options: {
    payload: {
      output: 'data',
      parse: true,
      multipart: true,
      maxBytes: maxUploadBytes
    }
  },
  async handler(request, h) {
    const file = request.payload?.file

    if (!Buffer.isBuffer(file) || file.length === 0) {
      return h.view(view, viewModel({ fileError: 'Select a spreadsheet' }))
    }

    return h.view(view, viewModel({ result: await parseWorkbook(file) }))
  }
}
