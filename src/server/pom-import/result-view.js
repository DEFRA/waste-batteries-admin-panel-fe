/**
 * View data for partials/pom-import-result.njk: the submissions, or a table
 * row for every error.
 * @param {import('./parse-workbook.js').ParseResult} [result]
 */
export function resultView(result) {
  const errors = result?.ok === false ? result.errors : []

  return {
    submissions: result?.ok ? result.submissions : undefined,
    errorRows: errors.map(({ row, column, message }) => [
      { text: row ?? '' },
      { text: column ?? '' },
      { text: message }
    ])
  }
}
