import { createHash } from 'node:crypto'

import { complianceSchemes } from '#/server/routes/obligations/compliance-schemes.js'
import { readFirstSheet } from './read-xlsx.js'

/**
 * Turns Gareth Winter's NPWD "Producers Registered with a Scheme" workbook
 * into POM submission requests for the submit API (EB-382).
 *
 * One row is one member for one quarter. Headers are found by name, not
 * position. Every row is checked and every error is returned; any error means
 * no submissions are returned.
 *
 * No Hapi or request code here, so the live scheme upload can reuse it.
 *
 * README.md maps each spreadsheet column to its field and lists every error.
 */

/**
 * @typedef {'Quarter 1' | 'Quarter 2' | 'Quarter 3' | 'Quarter 4'} Quarter
 * @typedef {'lead acid' | 'nickel cadmium' | 'other'} Chemistry
 * @typedef {'Lead Acid Tonnes' | 'Nickel Cadium Tonnes' | 'Other Tonnes'} TonnesColumn
 *
 * @typedef {object} PomRequest
 * @property {string} schemeOrgId - "Scheme Name" → compliance-schemes.js id
 * @property {string} memberOrgId - "BPRN" hashed to an ObjectId (placeholder, same for every row with that BPRN)
 * @property {string} memberName - "Company Name"
 * @property {string} memberBprn - "BPRN", such as BPRN-EA-2026-000123
 * @property {string} schemeMembershipRef - "Scheme Reference Number"
 * @property {number} compliancePeriodYear - "Reporting Year"
 * @property {Quarter} compliancePeriodQuarter - "Quarter", Q1–Q4
 * @property {'Actual'} dataBasis - not in the spreadsheet: always 'Actual' for NPWD imports
 * @property {Array<{ classification: { chemistry: Chemistry }, tonnes: string }>} tonnageEntries -
 *   one per tonnes column; tonnes has exactly 3 decimal places, blank = '0.000'
 *
 * @typedef {{ code: 'INVALID_FILE', message: string }
 *   | { code: 'FILE_TOO_LARGE', message: string }
 *   | { code: 'MISSING_COLUMN', column: string, message: string }
 *   | { code: 'EMPTY_SPREADSHEET', message: string }} FileError
 *
 * @typedef {{ code: 'MISSING_BPRN', row: number, message: string }
 *   | { code: 'INVALID_BPRN', row: number, value: string, message: string }
 *   | { code: 'BPRN_YEAR_MISMATCH', row: number, value: string, message: string }
 *   | { code: 'MISSING_SCHEME_REF', row: number, message: string }
 *   | { code: 'DUPLICATE_SUBMISSION', row: number, firstRow: number, message: string }
 *   | { code: 'INVALID_TONNES', row: number, column: TonnesColumn, value: string, message: string }
 *   | { code: 'UNKNOWN_SCHEME', row: number, value: string, message: string }
 *   | { code: 'MISSING_COMPANY_NAME', row: number, message: string }
 *   | { code: 'INVALID_YEAR', row: number, value: string, message: string }
 *   | { code: 'INVALID_QUARTER', row: number, value: string, message: string }} RowError
 *
 * @typedef {{ ok: true, submissions: PomRequest[] }
 *   | { ok: false, errors: Array<FileError | RowError> }} ParseResult
 */

const columns = {
  name: 'Company Name',
  scheme: 'Scheme Name',
  schemeRef: 'Scheme Reference Number',
  bprn: 'BPRN',
  year: 'Reporting Year',
  quarter: 'Quarter'
}

/** @type {Array<{ column: TonnesColumn, chemistry: Chemistry }>} */
const tonnesColumns = [
  { column: 'Lead Acid Tonnes', chemistry: 'lead acid' },
  { column: 'Nickel Cadium Tonnes', chemistry: 'nickel cadmium' },
  { column: 'Other Tonnes', chemistry: 'other' }
]

const requiredColumns = [
  ...Object.values(columns),
  ...tonnesColumns.map(({ column }) => column)
]

// The header is row 3 in the template; look a little further in case of extra title rows
const headerSearchRows = 10
const tonnesPattern = /^\d+(\.\d{1,3})?$/
const yearPattern = /^\d{4}$/
// Same rule as the submit API: PomSubmissionPatterns.cs in waste-batteries-submit-backend
const bprnPattern = /^BPRN-(?:EA|NRW|SEPA|NIEA)-(\d{4})-\d{6}$/
const quarterPattern = /^Q([1-4])$/i // NPWD export uses Q1–Q4
const objectIdLength = 24
const tonnesDecimalPlaces = 3

const fileErrors = {
  INVALID_FILE: {
    code: 'INVALID_FILE',
    message: 'The file must be an Excel .xlsx spreadsheet'
  },
  FILE_TOO_LARGE: {
    code: 'FILE_TOO_LARGE',
    message: 'The spreadsheet is too large to read'
  }
}

const normaliseHeader = (text) => text.replace(/\s+/g, ' ')

function findColumns(rows) {
  for (let rowNumber = 1; rowNumber <= headerSearchRows; rowNumber++) {
    const found = new Map()
    for (const [columnNumber, text] of rows.get(rowNumber) ?? []) {
      found.set(normaliseHeader(text), columnNumber)
    }
    if (found.has(columns.bprn)) {
      return { headerRow: rowNumber, found }
    }
  }
  return { headerRow: headerSearchRows, found: new Map() }
}

/** Pads to exactly 3 decimal places by string, never by number */
function toTonnes(text) {
  const [whole, fraction = ''] = text.split('.')
  return `${whole}.${fraction.padEnd(tonnesDecimalPlaces, '0')}`
}

const toMemberOrgId = (bprn) =>
  createHash('sha256').update(bprn).digest('hex').slice(0, objectIdLength)

/** Every field error on the row, in column order */
function fieldErrors(fields, row) {
  const {
    name,
    bprn,
    schemeRef,
    year,
    quarter,
    quarterNumber,
    schemeName,
    scheme
  } = fields
  const bprnYear = bprnPattern.exec(bprn)?.[1]
  const checks = [
    [
      !name,
      { code: 'MISSING_COMPANY_NAME', message: 'Company Name is missing' }
    ],
    [!bprn, { code: 'MISSING_BPRN', message: 'BPRN is missing' }],
    [
      bprn && !bprnYear,
      {
        code: 'INVALID_BPRN',
        value: bprn,
        message:
          'BPRN must be in the format BPRN-EA-2026-000123, with EA, NRW, SEPA or NIEA as the regulator'
      }
    ],
    [
      bprnYear && yearPattern.test(year) && bprnYear !== year,
      {
        code: 'BPRN_YEAR_MISMATCH',
        value: bprn,
        message: `The year in the BPRN must match the Reporting Year, ${year}`
      }
    ],
    [
      !schemeRef,
      {
        code: 'MISSING_SCHEME_REF',
        message: 'Scheme Reference Number is missing'
      }
    ],
    [
      !yearPattern.test(year),
      {
        code: 'INVALID_YEAR',
        value: year,
        message: 'Reporting Year must be a 4 digit year'
      }
    ],
    [
      !quarterNumber,
      {
        code: 'INVALID_QUARTER',
        value: quarter,
        message: 'Quarter must be Q1, Q2, Q3 or Q4'
      }
    ],
    [
      !scheme,
      {
        code: 'UNKNOWN_SCHEME',
        value: schemeName,
        message: `Scheme name "${schemeName}" is not recognised`
      }
    ]
  ]
  return checks
    .filter(([failed]) => failed)
    .map(([, error]) => ({ ...error, row }))
}

function readTonnage(read, row) {
  const tonnageEntries = []
  const errors = []
  for (const { column, chemistry } of tonnesColumns) {
    // A blank cell counts as 0. A row with all three blank is skipped before this
    const value = read(column) || '0'
    if (tonnesPattern.test(value)) {
      tonnageEntries.push({
        classification: { chemistry },
        tonnes: toTonnes(value)
      })
    } else {
      errors.push({
        code: 'INVALID_TONNES',
        row,
        column,
        value,
        message: `${column} must be a number of 0 or more with up to 3 decimal places`
      })
    }
  }
  return { tonnageEntries, errors }
}

function checkRow(read, rowNumber) {
  const fields = {
    name: read(columns.name),
    bprn: read(columns.bprn),
    schemeRef: read(columns.schemeRef),
    year: read(columns.year),
    quarter: read(columns.quarter),
    schemeName: read(columns.scheme)
  }
  fields.quarterNumber = quarterPattern.exec(fields.quarter)?.[1]
  fields.scheme = complianceSchemes.find(
    ({ name }) => name === fields.schemeName
  )

  const tonnage = readTonnage(read, rowNumber)

  return {
    errors: [...fieldErrors(fields, rowNumber), ...tonnage.errors],
    submission: {
      schemeOrgId: fields.scheme?.id,
      memberOrgId: fields.bprn && toMemberOrgId(fields.bprn),
      memberName: fields.name,
      memberBprn: fields.bprn,
      schemeMembershipRef: fields.schemeRef,
      compliancePeriodYear: Number(fields.year),
      compliancePeriodQuarter: `Quarter ${fields.quarterNumber}`,
      dataBasis: 'Actual',
      tonnageEntries: tonnage.tonnageEntries
    }
  }
}

/** Same BPRN, year and quarter as an earlier row. Remembers this row if it is the first */
function duplicateErrors(submission, row, firstRowByKey) {
  const { memberBprn, compliancePeriodYear, compliancePeriodQuarter } =
    submission
  if (!memberBprn) {
    return []
  }
  const key = `${memberBprn}|${compliancePeriodYear}|${compliancePeriodQuarter}`
  const firstRow = firstRowByKey.get(key)
  if (!firstRow) {
    firstRowByKey.set(key, row)
    return []
  }
  return [
    {
      code: 'DUPLICATE_SUBMISSION',
      row,
      firstRow,
      message: `BPRN, year and quarter already used on row ${firstRow}`
    }
  ]
}

/**
 * @param {Buffer} buffer - the uploaded .xlsx file
 * @returns {Promise<ParseResult>}
 */
export async function parseWorkbook(buffer) {
  let rows
  try {
    rows = readFirstSheet(buffer)
  } catch (error) {
    return {
      ok: false,
      errors: [fileErrors[error.code] ?? fileErrors.INVALID_FILE]
    }
  }

  const { headerRow, found } = findColumns(rows)

  const missing = requiredColumns.filter((column) => !found.has(column))
  if (missing.length) {
    return {
      ok: false,
      errors: missing.map((column) => ({
        code: 'MISSING_COLUMN',
        column,
        message: `Column "${column}" is missing`
      }))
    }
  }

  const errors = []
  const submissions = []
  const firstRowByKey = new Map()

  for (const [rowNumber, cells] of rows) {
    const read = (column) => cells.get(found.get(column)) ?? ''

    // Header rows, and quarters with no tonnes at all, are not submissions
    if (
      rowNumber <= headerRow ||
      tonnesColumns.every(({ column }) => !read(column))
    ) {
      continue
    }

    const result = checkRow(read, rowNumber)
    errors.push(
      ...result.errors,
      ...duplicateErrors(result.submission, rowNumber, firstRowByKey)
    )

    submissions.push(result.submission)
  }

  if (errors.length) {
    return { ok: false, errors }
  }
  // Headers only, or every row has blank tonnes
  if (submissions.length === 0) {
    return {
      ok: false,
      errors: [
        {
          code: 'EMPTY_SPREADSHEET',
          message: 'The spreadsheet has no rows with tonnes'
        }
      ]
    }
  }
  return { ok: true, submissions }
}
