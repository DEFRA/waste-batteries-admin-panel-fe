import { strFromU8, unzipSync } from 'fflate'

/**
 * Reads the cell text of the first worksheet in an .xlsx file. Only what the
 * NPWD import needs: values, not styles, dates or formulas.
 *
 * Replaces exceljs, whose unzipper dependency has an unfixed high advisory.
 */

// Unzipped size of the parts we read. fflate unpacks each part into a buffer
// of its declared size, so a part that lies about its size cannot grow past it
const maxUnzippedBytes = 52_428_800 // 50 MB

export class XlsxError extends Error {
  /** @param {'INVALID_FILE' | 'FILE_TOO_LARGE'} code */
  constructor(code) {
    super(code)
    this.code = code
  }
}

const isNeeded = (name) =>
  name === 'xl/workbook.xml' ||
  name === 'xl/_rels/workbook.xml.rels' ||
  name === 'xl/sharedStrings.xml' ||
  (name.startsWith('xl/worksheets/') && name.endsWith('.xml'))

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decode(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    if (e[0] !== '#') {
      return entities[e.toLowerCase()]
    }
    return String.fromCodePoint(
      e[1].toLowerCase() === 'x'
        ? Number.parseInt(e.slice(2), 16)
        : Number(e.slice(1))
    )
  })
}

const attribute = (attributes, name) =>
  new RegExp(String.raw`\b${name}="([^"]*)"`).exec(attributes)?.[1]

/** Joins every <t> in a shared string or inline string, skipping phonetic runs */
const joinText = (xml) =>
  [
    ...xml
      .replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
      .matchAll(/<t\b[^>]*>([^<]*)<\/t>/g)
  ]
    .map(([, text]) => decode(text))
    .join('')

function unzip(buffer) {
  let total = 0
  try {
    return unzipSync(new Uint8Array(buffer), {
      filter(file) {
        if (!isNeeded(file.name)) {
          return false
        }
        total += file.originalSize
        if (total > maxUnzippedBytes) {
          throw new XlsxError('FILE_TOO_LARGE')
        }
        return true
      }
    })
  } catch (error) {
    throw error instanceof XlsxError ? error : new XlsxError('INVALID_FILE')
  }
}

function firstSheetPath(files) {
  const workbook = strFromU8(files['xl/workbook.xml'])
  const id = attribute(/<sheet\b[^>]*>/.exec(workbook)?.[0] ?? '', 'r:id')
  const rels = strFromU8(
    files['xl/_rels/workbook.xml.rels'] ?? new Uint8Array()
  )
  const target = [...rels.matchAll(/<Relationship\b[^>]*>/g)]
    .map(([tag]) => tag)
    .find((tag) => attribute(tag, 'Id') === id)
  const path = target && attribute(target, 'Target')
  if (!path) {
    return 'xl/worksheets/sheet1.xml'
  }
  return path.startsWith('/') ? path.slice(1) : `xl/${path}`
}

const lettersInAlphabet = 26
const codePointBeforeA = 'A'.codePointAt(0) - 1

/** "A1" → 1, "AA3" → 27 */
const columnNumber = (ref) =>
  [...(/^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? '')].reduce(
    (total, letter) =>
      total * lettersInAlphabet + letter.codePointAt(0) - codePointBeforeA,
    0
  )

function cellValue(attributes, body, sharedStrings) {
  const type = attribute(attributes, 't')
  if (type === 'inlineStr') {
    return joinText(body)
  }
  const value = /<v>([^<]*)<\/v>/.exec(body)?.[1]
  if (value === undefined) {
    return ''
  }
  if (type === 's') {
    return sharedStrings[Number(value)] ?? ''
  }
  if (type === 'str' || type === 'e' || type === 'b') {
    return decode(value)
  }
  // Excel may store 8.846 as 8.8460000000000001. String(Number()) gives the
  // shortest text that reads back as the same number: no arithmetic is done
  const number = Number(value)
  return Number.isNaN(number) ? value : String(number)
}

/**
 * @param {Buffer} buffer
 * @returns {Map<number, Map<number, string>>} row number → column number → trimmed text
 * @throws {XlsxError}
 */
export function readFirstSheet(buffer) {
  const files = unzip(buffer)
  if (!files['xl/workbook.xml']) {
    throw new XlsxError('INVALID_FILE')
  }

  const sheet = files[firstSheetPath(files)]
  if (!sheet) {
    throw new XlsxError('INVALID_FILE')
  }

  const sharedStrings = [
    ...strFromU8(files['xl/sharedStrings.xml'] ?? new Uint8Array()).matchAll(
      /<si\b[^>]*>([\s\S]*?)<\/si>/g
    )
  ].map(([, xml]) => joinText(xml))

  const rows = new Map()
  const rowPattern = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g
  const cellPattern = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g

  for (const [, rowAttributes, rowBody = ''] of strFromU8(sheet).matchAll(
    rowPattern
  )) {
    const cells = new Map()
    let column = 0
    for (const [, attributes, body = ''] of rowBody.matchAll(cellPattern)) {
      const ref = attribute(attributes, 'r')
      column = ref ? columnNumber(ref) : column + 1
      const text = cellValue(attributes, body, sharedStrings).trim()
      if (text) {
        cells.set(column, text)
      }
    }
    rows.set(Number(attribute(rowAttributes, 'r') ?? rows.size + 1), cells)
  }

  return rows
}
