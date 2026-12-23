import { vi } from 'vitest'

import { selectAllRows } from './select-all-rows.js'

function checkbox(checked = false) {
  const listeners = []
  return {
    checked,
    indeterminate: false,
    addEventListener: (_event, listener) => listeners.push(listener),
    change(nowChecked) {
      this.checked = nowChecked
      listeners.forEach((listener) => listener())
    }
  }
}

function tableWith(rowCheckboxes) {
  const hiddenWrapper = { removeAttribute: vi.fn() }
  const selectAll = {
    ...checkbox(),
    closest: (selector) =>
      selector === 'table'
        ? { querySelectorAll: () => rowCheckboxes }
        : hiddenWrapper
  }
  vi.stubGlobal('document', { querySelectorAll: () => [selectAll] })
  return { selectAll, hiddenWrapper }
}

describe('#selectAllRows', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('Should show the select all checkbox once it works', () => {
    const { hiddenWrapper } = tableWith([checkbox(), checkbox()])

    selectAllRows()

    expect(hiddenWrapper.removeAttribute).toHaveBeenCalledWith('hidden')
  })

  test('Should select and clear every row with the select all checkbox', () => {
    const rows = [checkbox(), checkbox(true)]
    const { selectAll } = tableWith(rows)
    selectAllRows()

    selectAll.change(true)
    expect(rows.map(({ checked }) => checked)).toEqual([true, true])

    selectAll.change(false)
    expect(rows.map(({ checked }) => checked)).toEqual([false, false])
    expect(selectAll.indeterminate).toBe(false)
  })

  test('Should show when some or all rows are selected', () => {
    const rows = [checkbox(), checkbox()]
    const { selectAll } = tableWith(rows)
    selectAllRows()

    rows[0].change(true)
    expect(selectAll).toMatchObject({ checked: false, indeterminate: true })

    rows[1].change(true)
    expect(selectAll).toMatchObject({ checked: true, indeterminate: false })
  })

  test('Should start in step with rows the browser restored as selected', () => {
    const { selectAll } = tableWith([checkbox(true), checkbox(true)])

    selectAllRows()

    expect(selectAll.checked).toBe(true)
  })

  test('Should do nothing on a page with no select all checkbox', () => {
    vi.stubGlobal('document', { querySelectorAll: () => [] })

    expect(() => selectAllRows()).not.toThrow()
  })
})
