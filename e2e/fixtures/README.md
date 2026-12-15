# Fixtures

NPWD POM import workbooks (EB-382), used by the unit tests in
[src/server/pom-import/](../../src/server/pom-import), the temporary
[/pom-import](../../src/server/routes/pom-import) page's tests and the
[pom-import](../journeys/pom-import) e2e journey.

| File                              | Source                                                                                                                                                                                        | Expected result                                                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `npwd-template-headers-only.xlsx` | Gareth Winter's NPWD template, "26_11_25 (REVISED Producers Registered with a Scheme Report Request for S7) GW.xlsx", attached to EB-382. Unchanged, and the base for the hand-made workbooks | `MISSING_COLUMN` for "Scheme Reference Number", which the template lacks                                                                      |
| `handmade-headers-only.xlsx`      | Hand-made by `make-fixtures.py`, with the real export's headers and no rows                                                                                                                   | `EMPTY_SPREADSHEET`                                                                                                                           |
| `handmade-valid.xlsx`             | Hand-made by `make-fixtures.py`                                                                                                                                                               | 7 submissions. It includes a blank chemistry (read as 0), zero, whole numbers, a number stored as text, and an all-blank row that is left out |
| `handmade-row-errors.xlsx`        | Hand-made by `make-fixtures.py`                                                                                                                                                               | 15 errors. Rows 5–12 and 14–16 have one each, and row 13 has four                                                                             |
| `handmade-missing-column.xlsx`    | Hand-made by `make-fixtures.py`, with the "Other Tonnes" header removed                                                                                                                       | `MISSING_COLUMN`                                                                                                                              |

The hand-made workbooks follow a real NPWD row: a "Scheme Reference Number" column between
"NPWD Code" and "BPRN" (`426243z`), and `Quarter` holds `Q1`–`Q4`.
BPRNs use the format the submit API accepts, such as `BPRN-EA-2025-000101`. The
real row had a legacy BPRN (`BPRN01193`), which is now rejected.

To rebuild the hand-made workbooks after the template changes, run this from
this folder:

```bash
python3 -I make-fixtures.py
```
