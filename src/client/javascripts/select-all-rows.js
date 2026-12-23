export const selectAllAttribute = 'data-select-all-rows'
export const rowCheckboxSelector = 'tbody input[type="checkbox"]'

/**
 * Shows each table's "select all" checkbox, which is hidden without
 * JavaScript, and keeps it in step with the row checkboxes.
 */
export function selectAllRows() {
  for (const selectAll of document.querySelectorAll(
    `input[${selectAllAttribute}]`
  )) {
    const table = selectAll.closest('table')
    const rowCheckboxes = [...table.querySelectorAll(rowCheckboxSelector)]
    const showWhetherAllAreSelected = () => {
      const selectedCount = rowCheckboxes.filter(
        ({ checked }) => checked
      ).length
      selectAll.checked = selectedCount === rowCheckboxes.length
      selectAll.indeterminate =
        selectedCount > 0 && selectedCount < rowCheckboxes.length
    }

    selectAll.addEventListener('change', () => {
      for (const rowCheckbox of rowCheckboxes) {
        rowCheckbox.checked = selectAll.checked
      }
      selectAll.indeterminate = false
    })
    for (const rowCheckbox of rowCheckboxes) {
      rowCheckbox.addEventListener('change', showWhetherAllAreSelected)
    }

    showWhetherAllAreSelected()
    selectAll.closest('[hidden]')?.removeAttribute('hidden')
  }
}
