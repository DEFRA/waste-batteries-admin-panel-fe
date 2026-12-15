# NPWD POM import

Turns Gareth Winter's NPWD "Producers Registered with a Scheme" workbook into
POM submission requests for the submit API (EB-382).

- [parse-workbook.js](parse-workbook.js): `parseWorkbook(buffer)` → `ParseResult`. The JSDoc types live here.
- [read-xlsx.js](read-xlsx.js): reads the first sheet's cell text, built on `fflate`.
- Test workbooks: [e2e/fixtures/](../../../e2e/fixtures).

## Spreadsheet to request

One row is one member for one quarter, and becomes one `PomRequest`. Headers
are found by name, so column order doesn't matter.

| `PomRequest` field        | Spreadsheet column                                   | Notes                                                                                                                                                                                                                    |
| ------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `schemeOrgId`             | Scheme Name                                          | Looked up by name in [compliance-schemes.js](../routes/obligations/compliance-schemes.js). Placeholder ids until registration exists                                                                                     |
| `memberOrgId`             | BPRN                                                 | First 24 hex characters of sha256 of the BPRN: a placeholder ObjectId, the same for every row with that BPRN. BPRNs include the year, so it differs between years. To be replaced by the waste org id after registration |
| `memberName`              | Company Name                                         |                                                                                                                                                                                                                          |
| `memberBprn`              | BPRN                                                 | Such as `BPRN-EA-2026-000123`. Legacy BPRNs such as `BPRN01193` are rejected, as the submit API would                                                                                                                    |
| `schemeMembershipRef`     | Scheme Reference Number                              | Such as `426243z`                                                                                                                                                                                                        |
| `compliancePeriodYear`    | Reporting Year                                       | 4 digits                                                                                                                                                                                                                 |
| `compliancePeriodQuarter` | Quarter                                              | `Q1`–`Q4` becomes `Quarter 1`–`Quarter 4`                                                                                                                                                                                |
| `dataBasis`               | none                                                 | Always `Actual`, as agreed on EB-382                                                                                                                                                                                     |
| `tonnageEntries`          | Lead Acid Tonnes, Nickel Cadium Tonnes, Other Tonnes | One entry per column, so always 3 (see below)                                                                                                                                                                            |

Each tonnage entry is `{ classification: { chemistry }, tonnes }`:

| Column               | `chemistry`      |
| -------------------- | ---------------- |
| Lead Acid Tonnes     | `lead acid`      |
| Nickel Cadium Tonnes | `nickel cadmium` |
| Other Tonnes         | `other`          |

- `tonnes` is a string with exactly 3 decimal places (`12.5` becomes `12.500`). It is padded as text and never goes through a float.
- A blank tonnes cell counts as `0.000`. A row with all three tonnes blank is skipped: it isn't a submission.
- Chemistry is lower case with no hyphens for now. The spelling is still being agreed.

Columns the parser ignores: Agency, Date Registered, Company Type, NPWD Code,
Total Tonnes placed on market, Producer Country, Contact Name, Address, Town,
County, Post Code, Correspondence Email, Correspondence Phone.

### What the submit API adds

The submit API fills in the rest of the stored POM submission: `id`, `status`
(`Submitted`), `isCurrent`, `version`, `schemaVersion`,
`supersedesSubmissionId`, timestamps, and on each tonnage entry `id`,
`activity` (`Placed`) and `classification.batteryCategory` (`Portable`). The
full model is in the docs repo:
`technology/data-architecture/compliance-scheme-pom-submission/README.md`.

## Errors

All-or-nothing: `{ ok: true, submissions }`, or `{ ok: false, errors }` with
no submissions. Every error on every row is returned, not just the first.

**File errors** stop the parse before any row is checked.

| Code                | Message                                                              |
| ------------------- | -------------------------------------------------------------------- |
| `INVALID_FILE`      | The file must be an Excel .xlsx spreadsheet                          |
| `FILE_TOO_LARGE`    | The spreadsheet is too large to read (it unpacks to more than 50 MB) |
| `MISSING_COLUMN`    | Column "X" is missing (one error per missing column)                 |
| `EMPTY_SPREADSHEET` | The spreadsheet has no rows with tonnes                              |

**Row errors** carry `row`, the Excel row number the user sees.

| Code                   | Extra fields      | Message                                                                                     |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------------------- |
| `MISSING_COMPANY_NAME` |                   | Company Name is missing                                                                     |
| `MISSING_BPRN`         |                   | BPRN is missing                                                                             |
| `INVALID_BPRN`         | `value`           | BPRN must be in the format BPRN-EA-2026-000123, with EA, NRW, SEPA or NIEA as the regulator |
| `BPRN_YEAR_MISMATCH`   | `value`           | The year in the BPRN must match the Reporting Year, YYYY                                    |
| `MISSING_SCHEME_REF`   |                   | Scheme Reference Number is missing                                                          |
| `INVALID_YEAR`         | `value`           | Reporting Year must be a 4 digit year                                                       |
| `INVALID_QUARTER`      | `value`           | Quarter must be Q1, Q2, Q3 or Q4                                                            |
| `UNKNOWN_SCHEME`       | `value`           | Scheme name "X" is not recognised                                                           |
| `INVALID_TONNES`       | `column`, `value` | X Tonnes must be a number of 0 or more with up to 3 decimal places                          |
| `DUPLICATE_SUBMISSION` | `firstRow`        | BPRN, year and quarter already used on row N                                                |

## As TypeScript types

The same shapes as the JSDoc in [parse-workbook.js](parse-workbook.js), for reference.

```ts
type Quarter = 'Quarter 1' | 'Quarter 2' | 'Quarter 3' | 'Quarter 4'
type Chemistry = 'lead acid' | 'nickel cadmium' | 'other'
type TonnesColumn = 'Lead Acid Tonnes' | 'Nickel Cadium Tonnes' | 'Other Tonnes'

type PomRequest = {
  schemeOrgId: string // "Scheme Name" → compliance-schemes.js id
  memberOrgId: string // "BPRN" hashed to an ObjectId (placeholder)
  memberName: string // "Company Name"
  memberBprn: string // "BPRN", such as BPRN-EA-2026-000123
  schemeMembershipRef: string // "Scheme Reference Number"
  compliancePeriodYear: number // "Reporting Year"
  compliancePeriodQuarter: Quarter // "Quarter", Q1–Q4
  dataBasis: 'Actual' // not in the spreadsheet
  tonnageEntries: Array<{
    // one per tonnes column, so always 3
    classification: { chemistry: Chemistry } // from the column, see the table above
    tonnes: string // exactly 3 decimal places; blank = '0.000'
  }>
}

// Stop the parse before any row is checked
type FileError =
  | {
      code: 'INVALID_FILE'
      message: 'The file must be an Excel .xlsx spreadsheet'
    }
  | { code: 'FILE_TOO_LARGE'; message: 'The spreadsheet is too large to read' }
  | {
      code: 'MISSING_COLUMN'
      column: string
      message: `Column "${string}" is missing`
    }
  | {
      code: 'EMPTY_SPREADSHEET'
      message: 'The spreadsheet has no rows with tonnes'
    }

// `row` is the Excel row number the user sees
type RowError =
  | {
      code: 'MISSING_COMPANY_NAME'
      row: number
      message: 'Company Name is missing'
    }
  | { code: 'MISSING_BPRN'; row: number; message: 'BPRN is missing' }
  | {
      code: 'INVALID_BPRN'
      row: number
      value: string
      message: 'BPRN must be in the format BPRN-EA-2026-000123, with EA, NRW, SEPA or NIEA as the regulator'
    }
  | {
      code: 'BPRN_YEAR_MISMATCH'
      row: number
      value: string
      message: `The year in the BPRN must match the Reporting Year, ${string}`
    }
  | {
      code: 'MISSING_SCHEME_REF'
      row: number
      message: 'Scheme Reference Number is missing'
    }
  | {
      code: 'INVALID_YEAR'
      row: number
      value: string
      message: 'Reporting Year must be a 4 digit year'
    }
  | {
      code: 'INVALID_QUARTER'
      row: number
      value: string
      message: 'Quarter must be Q1, Q2, Q3 or Q4'
    }
  | {
      code: 'UNKNOWN_SCHEME'
      row: number
      value: string
      message: `Scheme name "${string}" is not recognised`
    }
  | {
      code: 'INVALID_TONNES'
      row: number
      column: TonnesColumn
      value: string
      message: `${TonnesColumn} must be a number of 0 or more with up to 3 decimal places`
    }
  | {
      code: 'DUPLICATE_SUBMISSION'
      row: number
      firstRow: number
      message: `BPRN, year and quarter already used on row ${number}`
    }

// All-or-nothing: any error means no submissions
type ParseResult =
  | { ok: true; submissions: PomRequest[] }
  | { ok: false; errors: Array<FileError | RowError> }
```
