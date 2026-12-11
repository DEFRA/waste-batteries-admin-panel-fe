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
 */

/**
 * @typedef {'Quarter 1' | 'Quarter 2' | 'Quarter 3' | 'Quarter 4'} Quarter
 * @typedef {'lead acid' | 'nickel cadmium' | 'other'} Chemistry
 * @typedef {'Lead Acid Tonnes' | 'Nickel Cadium Tonnes' | 'Other Tonnes'} TonnesColumn
 *
 * @typedef {object} PomRequest
 * @property {string} schemeOrgId - "Scheme Name" → compliance-schemes.js id
 * @property {string} memberOrgId - "BPRN" hashed to an ObjectId (placeholder)
 * @property {string} memberName - "Company Name"
 * @property {string} memberBprn - "BPRN"
 * @property {string} schemeMembershipRef - "Scheme Reference Number"
 * @property {number} compliancePeriodYear - "Reporting Year"
 * @property {Quarter} compliancePeriodQuarter - "Quarter"
 * @property {'Actual'} dataBasis - always 'Actual' for NPWD imports (Phil)
 * @property {Array<{ classification: { chemistry: Chemistry }, tonnes: string }>} tonnageEntries
 *
 * @typedef {{ code: 'INVALID_FILE', message: string }
 *   | { code: 'FILE_TOO_LARGE', message: string }
 *   | { code: 'MISSING_COLUMN', column: string, message: string }
 *   | { code: 'EMPTY_SPREADSHEET', message: string }} FileError
 *
 * @typedef {{ code: 'MISSING_BPRN', row: number, message: string }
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
const quarterPattern = /^Q([1-4])$/i // NPWD export uses Q1–Q4
const objectIdLength = 24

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
  return `${whole}.${fraction.padEnd(3, '0')}`
}

const toMemberOrgId = (bprn) =>
  createHash('sha256').update(bprn).digest('hex').slice(0, objectIdLength)

function checkRow(read, rowNumber) {
  const errors = []
  const name = read(columns.name)
  const bprn = read(columns.bprn)
  const schemeRef = read(columns.schemeRef)
  const year = read(columns.year)
  const quarter = read(columns.quarter)
  const quarterNumber = quarterPattern.exec(quarter)?.[1]
  const schemeName = read(columns.scheme)
  const scheme = complianceSchemes.find(({ name: n }) => n === schemeName)

  if (!name) {
    errors.push({
      code: 'MISSING_COMPANY_NAME',
      row: rowNumber,
      message: 'Company Name is missing'
    })
  }
  if (!bprn) {
    errors.push({
      code: 'MISSING_BPRN',
      row: rowNumber,
      message: 'BPRN is missing'
    })
  }
  if (!schemeRef) {
    errors.push({
      code: 'MISSING_SCHEME_REF',
      row: rowNumber,
      message: 'Scheme Reference Number is missing'
    })
  }
  if (!yearPattern.test(year)) {
    errors.push({
      code: 'INVALID_YEAR',
      row: rowNumber,
      value: year,
      message: 'Reporting Year must be a 4 digit year'
    })
  }
  if (!quarterNumber) {
    errors.push({
      code: 'INVALID_QUARTER',
      row: rowNumber,
      value: quarter,
      message: 'Quarter must be Q1, Q2, Q3 or Q4'
    })
  }
  if (!scheme) {
    errors.push({
      code: 'UNKNOWN_SCHEME',
      row: rowNumber,
      value: schemeName,
      message: `Scheme name "${schemeName}" is not recognised`
    })
  }

  const tonnageEntries = []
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
        row: rowNumber,
        column,
        value,
        message: `${column} must be a number of 0 or more with up to 3 decimal places`
      })
    }
  }

  return {
    errors,
    submission: {
      schemeOrgId: scheme?.id,
      memberOrgId: bprn && toMemberOrgId(bprn),
      memberName: name,
      memberBprn: bprn,
      schemeMembershipRef: schemeRef,
      compliancePeriodYear: Number(year),
      compliancePeriodQuarter: `Quarter ${quarterNumber}`,
      dataBasis: 'Actual',
      tonnageEntries
    }
  }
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
    if (rowNumber <= headerRow) {
      continue
    }
    const read = (column) => cells.get(found.get(column)) ?? ''

    // A quarter with no tonnes at all is not a submission
    if (tonnesColumns.every(({ column }) => !read(column))) {
      continue
    }

    const result = checkRow(read, rowNumber)
    errors.push(...result.errors)

    const { memberBprn, compliancePeriodYear, compliancePeriodQuarter } =
      result.submission
    if (memberBprn) {
      const key = `${memberBprn}|${compliancePeriodYear}|${compliancePeriodQuarter}`
      const firstRow = firstRowByKey.get(key)
      if (firstRow) {
        errors.push({
          code: 'DUPLICATE_SUBMISSION',
          row: rowNumber,
          firstRow,
          message: `BPRN, year and quarter already used on row ${firstRow}`
        })
      } else {
        firstRowByKey.set(key, rowNumber)
      }
    }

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
