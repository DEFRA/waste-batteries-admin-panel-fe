# Fixtures

NPWD POM import workbooks (EB-382), used by the unit tests in
[src/server/pom-import/](../../src/server/pom-import) and
[src/server/routes/pom-import/](../../src/server/routes/pom-import), and by the
`@pom-import` and `@a11y` journeys.

| File                              | Source                                                                                                                                              | Expected result                                                                                                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npwd-template-headers-only.xlsx` | Gareth Winter's NPWD template, "26_11_25 (REVISED Producers Registered with a Scheme Report Request for S7) GW.xlsx", attached to EB-382. Unchanged | `EMPTY_SPREADSHEET`                                                                                                               |
| `handmade-valid.xlsx`             | Hand-made from the template by `make-fixtures.py`                                                                                                   | 7 submissions. It includes a blank chemistry, zero, whole numbers, a number stored as text, and an all-blank row that is left out |
| `handmade-row-errors.xlsx`        | Hand-made from the template by `make-fixtures.py`                                                                                                   | 12 errors. Rows 5–12 have one each, and row 13 has four                                                                           |
| `handmade-missing-column.xlsx`    | Hand-made from the template by `make-fixtures.py`, with the "Other Tonnes" header removed                                                           | `MISSING_COLUMN`                                                                                                                  |

The hand-made workbooks make two guesses until a populated sample arrives from
Solution7: `Quarter` holds `1`–`4`, and legacy BPRNs look like `BPRN00101`.

To rebuild the hand-made workbooks after the template changes, run this from
this folder:

```bash
python3 -I make-fixtures.py
```
