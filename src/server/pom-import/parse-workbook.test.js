import { readFileSync } from 'node:fs'

import { parseWorkbook } from './parse-workbook.js'

// Fixtures: built from Gareth Winter's NPWD template by e2e/fixtures/make-fixtures.py
const fixture = (name) =>
  readFileSync(new URL(`../../../e2e/fixtures/${name}`, import.meta.url))

describe('#parseWorkbook', () => {
  describe('handmade-valid.xlsx', () => {
    let result

    beforeAll(async () => {
      result = await parseWorkbook(fixture('handmade-valid.xlsx'))
    })

    test('returns one submission per row, leaving out the row with no tonnes', () => {
      expect(result.ok).toBe(true)
      expect(result.submissions).toHaveLength(7)
      expect(result.submissions.map((s) => s.memberName)).not.toContain(
        'Empty Quarter Ltd'
      )
    })

    test('maps the row into the submit API request shape', () => {
      expect(result.submissions[0]).toEqual({
        schemeOrgId: '000000000000000000000001',
        memberOrgId: expect.stringMatching(/^[0-9a-f]{24}$/),
        memberName: 'Harbour Cells Ltd',
        memberBprn: 'BPRN-EA-2025-000101',
        schemeMembershipRef: '356046z',
        compliancePeriodYear: 2025,
        compliancePeriodQuarter: 'Quarter 1',
        dataBasis: 'Actual',
        tonnageEntries: [
          { classification: { chemistry: 'lead acid' }, tonnes: '12.500' },
          { classification: { chemistry: 'nickel cadmium' }, tonnes: '0.250' },
          { classification: { chemistry: 'other' }, tonnes: '3.000' }
        ]
      })
    })

    test('treats a blank chemistry as 0', () => {
      expect(result.submissions[1].tonnageEntries).toEqual([
        { classification: { chemistry: 'lead acid' }, tonnes: '10.125' },
        { classification: { chemistry: 'nickel cadmium' }, tonnes: '0.000' },
        { classification: { chemistry: 'other' }, tonnes: '4.500' }
      ])
    })

    test('keeps zero, whole numbers and numbers stored as text to 3 decimal places', () => {
      expect(result.submissions[2].tonnageEntries.map((e) => e.tonnes)).toEqual(
        ['11.000', '0.000', '2.750']
      )
      expect(result.submissions[5].tonnageEntries[2].tonnes).toBe('3.250')
    })

    test('gives the same member the same memberOrgId', () => {
      const harbour = result.submissions.filter(
        (s) => s.memberBprn === 'BPRN-EA-2025-000101'
      )
      expect(harbour).toHaveLength(4)
      expect(new Set(harbour.map((s) => s.memberOrgId)).size).toBe(1)
    })

    test('looks up each scheme id by name', () => {
      expect(result.submissions.map((s) => s.schemeOrgId)).toEqual([
        '000000000000000000000001',
        '000000000000000000000001',
        '000000000000000000000001',
        '000000000000000000000001',
        '000000000000000000000002',
        '000000000000000000000002',
        '000000000000000000000004'
      ])
    })
  })

  test('parsing the same file twice gives identical results', async () => {
    const first = await parseWorkbook(fixture('handmade-valid.xlsx'))
    const second = await parseWorkbook(fixture('handmade-valid.xlsx'))

    expect(second).toEqual(first)
  })

  describe('handmade-row-errors.xlsx', () => {
    let result

    beforeAll(async () => {
      result = await parseWorkbook(fixture('handmade-row-errors.xlsx'))
    })

    const codesOnRow = (row) =>
      result.errors.filter((e) => e.row === row).map((e) => e.code)

    test('returns errors and no submissions', () => {
      expect(result.ok).toBe(false)
      expect(result.submissions).toBeUndefined()
      expect(codesOnRow(4)).toEqual([])
    })

    test.each([
      [5, 'MISSING_BPRN'],
      [6, 'DUPLICATE_SUBMISSION'],
      [7, 'INVALID_TONNES'],
      [8, 'INVALID_TONNES'],
      [9, 'INVALID_TONNES'],
      [10, 'UNKNOWN_SCHEME'],
      [11, 'MISSING_COMPANY_NAME'],
      [12, 'INVALID_QUARTER'],
      [14, 'MISSING_SCHEME_REF'],
      [15, 'INVALID_BPRN'],
      [16, 'BPRN_YEAR_MISMATCH']
    ])('row %i has %s', (row, code) => {
      expect(codesOnRow(row)).toEqual([code])
    })

    test('reports every error on a row, not just the first', () => {
      expect(codesOnRow(13)).toEqual([
        'MISSING_BPRN',
        'INVALID_YEAR',
        'UNKNOWN_SCHEME',
        'INVALID_TONNES'
      ])
    })

    test('says which row a duplicate first appeared on', () => {
      expect(result.errors.find((e) => e.row === 6)).toEqual({
        code: 'DUPLICATE_SUBMISSION',
        row: 6,
        firstRow: 4,
        message: 'BPRN, year and quarter already used on row 4'
      })
    })

    test('says what a valid BPRN looks like, and which year it must be for', () => {
      expect(result.errors.find((e) => e.row === 15)).toEqual({
        code: 'INVALID_BPRN',
        row: 15,
        value: 'BPRN01193',
        message:
          'BPRN must be in the format BPRN-EA-2026-000123, with EA, NRW, SEPA or NIEA as the regulator'
      })
      expect(result.errors.find((e) => e.row === 16)).toEqual({
        code: 'BPRN_YEAR_MISMATCH',
        row: 16,
        value: 'BPRN-EA-2024-000909',
        message: 'The year in the BPRN must match the Reporting Year, 2025'
      })
    })

    test('names the column and value of bad tonnes', () => {
      expect(result.errors.find((e) => e.row === 7)).toEqual({
        code: 'INVALID_TONNES',
        row: 7,
        column: 'Lead Acid Tonnes',
        value: 'abc',
        message:
          'Lead Acid Tonnes must be a number of 0 or more with up to 3 decimal places'
      })
      expect(result.errors.find((e) => e.row === 8).value).toBe('-1.5')
      expect(result.errors.find((e) => e.row === 9).value).toBe('1.2345')
    })
  })

  test('handmade-missing-column.xlsx reports the missing column', async () => {
    expect(
      await parseWorkbook(fixture('handmade-missing-column.xlsx'))
    ).toEqual({
      ok: false,
      errors: [
        {
          code: 'MISSING_COLUMN',
          column: 'Other Tonnes',
          message: 'Column "Other Tonnes" is missing'
        }
      ]
    })
  })

  test('npwd-template-headers-only.xlsx is rejected for having no Scheme Reference Number column', async () => {
    expect(
      await parseWorkbook(fixture('npwd-template-headers-only.xlsx'))
    ).toEqual({
      ok: false,
      errors: [
        {
          code: 'MISSING_COLUMN',
          column: 'Scheme Reference Number',
          message: 'Column "Scheme Reference Number" is missing'
        }
      ]
    })
  })

  test('handmade-headers-only.xlsx is rejected as empty', async () => {
    expect(await parseWorkbook(fixture('handmade-headers-only.xlsx'))).toEqual({
      ok: false,
      errors: [
        {
          code: 'EMPTY_SPREADSHEET',
          message: 'The spreadsheet has no rows with tonnes'
        }
      ]
    })
  })

  test('a file that is not a spreadsheet is rejected', async () => {
    expect(await parseWorkbook(Buffer.from('not a spreadsheet'))).toEqual({
      ok: false,
      errors: [
        {
          code: 'INVALID_FILE',
          message: 'The file must be an Excel .xlsx spreadsheet'
        }
      ]
    })
  })
})
