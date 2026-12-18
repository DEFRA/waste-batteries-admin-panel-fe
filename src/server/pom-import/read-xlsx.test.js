import { randomBytes } from 'node:crypto'
import { strToU8, zipSync } from 'fflate'

import { readFirstSheet, XlsxError } from './read-xlsx.js'

const workbookXml = `<workbook xmlns:r="r"><sheets>
  <sheet name="First" sheetId="1" r:id="rId7"/>
  <sheet name="Second" sheetId="2" r:id="rId8"/>
</sheets></workbook>`

const relsXml = (target) => `<Relationships>
  <Relationship Id="rId8" Target="worksheets/other.xml"/>
  <Relationship Id="rId7" Target="${target}"/>
</Relationships>`

/** Builds a minimal .xlsx from the parts given */
function xlsx({
  sheet,
  sharedStrings,
  target = 'worksheets/first.xml',
  rels = true
}) {
  const files = {
    'xl/workbook.xml': strToU8(workbookXml),
    'xl/worksheets/first.xml': strToU8(
      `<worksheet><sheetData>${sheet}</sheetData></worksheet>`
    ),
    'xl/worksheets/other.xml': strToU8(
      '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>wrong sheet</t></is></c></row></sheetData></worksheet>'
    )
  }
  if (rels) {
    files['xl/_rels/workbook.xml.rels'] = strToU8(relsXml(target))
  }
  if (sharedStrings) {
    files['xl/sharedStrings.xml'] = strToU8(`<sst>${sharedStrings}</sst>`)
  }
  return Buffer.from(zipSync(files))
}

const rowsOf = (map) =>
  Object.fromEntries(
    [...map].map(([row, cells]) => [row, Object.fromEntries(cells)])
  )

describe('#readFirstSheet', () => {
  test('reads shared strings, joining rich text and skipping phonetic runs', () => {
    const rows = readFirstSheet(
      xlsx({
        sharedStrings:
          '<si><t>Plain</t></si>' +
          '<si><r><t>Rich </t></r><r><t xml:space="preserve">text</t></r><rPh><t>skip</t></rPh></si>' +
          '<si><t>Tom &amp; Jerry &#8217;s &#x41;</t></si>',
        sheet:
          '<row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="s"><v>1</v></c><c r="AA3" t="s"><v>2</v></c></row>'
      })
    )

    expect(rowsOf(rows)).toEqual({
      3: { 1: 'Plain', 2: 'Rich text', 27: 'Tom & Jerry ’s A' }
    })
  })

  test('reads numbers as their shortest text, with no arithmetic', () => {
    const rows = readFirstSheet(
      xlsx({
        sheet:
          '<row r="1"><c r="A1"><v>8.8460000000000001</v></c><c r="B1" t="n"><v>12.5</v></c><c r="C1"><v>0</v></c></row>'
      })
    )

    expect(rowsOf(rows)).toEqual({ 1: { 1: '8.846', 2: '12.5', 3: '0' } })
  })

  test('reads inline, formula, boolean and error cells, and leaves out empty ones', () => {
    const rows = readFirstSheet(
      xlsx({
        sheet:
          '<row r="2" spans="1:5"/>' +
          '<row r="4">' +
          '<c r="A4" t="inlineStr"><is><t> padded </t></is></c>' +
          '<c r="B4" t="str"><f>A4</f><v>a &lt; b</v></c>' +
          '<c r="C4" t="b"><v>1</v></c>' +
          '<c r="D4" t="e"><v>#N/A</v></c>' +
          '<c r="E4" s="8"/>' +
          '<c r="F4"><f>1+1</f></c>' +
          '</row>'
      })
    )

    expect(rowsOf(rows)).toEqual({
      2: {},
      4: { 1: 'padded', 2: 'a < b', 3: '1', 4: '#N/A' }
    })
  })

  test('counts columns along when a cell has no reference', () => {
    const rows = readFirstSheet(
      xlsx({
        sheet:
          '<row r="1"><c t="inlineStr"><is><t>a</t></is></c><c t="inlineStr"><is><t>b</t></is></c></row>'
      })
    )

    expect(rowsOf(rows)).toEqual({ 1: { 1: 'a', 2: 'b' } })
  })

  test('follows an absolute sheet path', () => {
    const rows = readFirstSheet(
      xlsx({
        target: '/xl/worksheets/first.xml',
        sheet: '<row r="1"><c r="A1"><v>1</v></c></row>'
      })
    )

    expect(rowsOf(rows)).toEqual({ 1: { 1: '1' } })
  })

  test('falls back to sheet1.xml when the workbook has no relationships', () => {
    const files = {
      'xl/workbook.xml': strToU8(workbookXml),
      'xl/worksheets/sheet1.xml': strToU8(
        '<worksheet><sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData></worksheet>'
      )
    }

    expect(rowsOf(readFirstSheet(Buffer.from(zipSync(files))))).toEqual({
      1: { 1: '7' }
    })
  })

  test.each([
    ['not a zip', Buffer.from('not a spreadsheet')],
    [
      'a zip with no workbook',
      Buffer.from(zipSync({ 'a.txt': strToU8('hello') }))
    ],
    [
      'a workbook whose sheet is missing',
      xlsx({ target: 'worksheets/missing.xml', sheet: '' })
    ]
  ])('rejects %s as INVALID_FILE', (_name, buffer) => {
    expect(() => readFirstSheet(buffer)).toThrow(
      expect.objectContaining({ code: 'INVALID_FILE' })
    )
  })

  test('rejects a file that unzips to more than 50 MB, before unzipping it', () => {
    // Zipping 51 MB for real is slow enough to time out in CI, so zip a sheet
    // and make the central directory say it unzips to 51 MB. fflate 0.8.4
    // rejects a deflate member before the filter when that declared size is
    // more than 1032 times the compressed size, so the sheet has to be
    // incompressible and large enough to stay under that bound.
    const bomb = Buffer.from(
      zipSync({
        'xl/workbook.xml': strToU8(workbookXml),
        'xl/worksheets/first.xml': randomBytes(80 * 1024)
      })
    )
    // The sheet is the last central directory entry; its size is at byte 24
    const sheetEntry = bomb.lastIndexOf('PK\x01\x02')
    bomb.writeUInt32LE(51 * 1024 * 1024, sheetEntry + 24)

    expect(() => readFirstSheet(bomb)).toThrow(XlsxError)
    expect(() => readFirstSheet(bomb)).toThrow(
      expect.objectContaining({ code: 'FILE_TOO_LARGE' })
    )
  })
})
