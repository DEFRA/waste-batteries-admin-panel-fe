"""Builds the EB-382 test workbooks from Gareth Winter's NPWD template (npwd-template-headers-only.xlsx).

Run: python3 -I make-fixtures.py   (stdlib only; rewrites the .xlsx files next to this script)
Quarter is Q1-Q4, as in a real NPWD row. BPRN is the format the submit API accepts (BPRN-EA-2025-000101), not
the legacy one in the real row we were shown (Caterpillar (NI) Ltd, BPRN01193, Q1), which is rejected.
The real export has a "Scheme Reference Number" column between "NPWD Code" and "BPRN" that Gareth's template lacks,
so the header row is rewritten here in the real column order.
"""
import re, sys, zipfile, zlib
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).parent
TEMPLATE = HERE / 'npwd-template-headers-only.xlsx'  # Gareth's file, unchanged
# key: (column, header text, template header style)
COLS = dict(
    agency=('A', 'Agency', 3), name=('C', 'Company Name', 1), registered=('D', 'Date Registered', 1),
    scheme=('E', 'Scheme Name', 1), type=('F', 'Company Type', 1), npwd=('G', 'NPWD Code', 1),
    ref=('H', 'Scheme Reference Number', 1), bprn=('I', 'BPRN', 1), year=('J', 'Reporting Year', 1),
    quarter=('K', 'Quarter', 1), lead=('L', 'Lead Acid Tonnes', 2), nicd=('M', 'Nickel Cadium Tonnes', 2),
    other=('N', 'Other Tonnes', 2), total=('O', 'Total Tonnes placed on market', 2),
    country=('P', 'Producer Country', 1), contact=('Q', 'Contact Name', 1), address=('R', 'Address', 6),
    town=('U', 'Town', 1), county=('V', 'County', 1), postcode=('W', 'Post Code', 1),
    email=('X', 'Correspondence Email', 1), phone=('Y', 'Correspondence Phone', 1))

def header_row(drop):
    cells = ''.join(f'<c r="{col}3" s="{style}" t="inlineStr"><is><t>{escape(text)}</t></is></c>'
                    for col, text, style in COLS.values() if text != drop)
    return f'<row r="3" spans="1:25" ht="57">{cells}</row>'

def cell(ref, v):
    if v is None or v == '':
        return ''
    if isinstance(v, (int, float)):
        return f'<c r="{ref}"><v>{v}</v></c>'
    return f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(v))}</t></is></c>'

def member(name, scheme, bprn, year, quarter, lead, nicd, other, **over):
    nums = [t for t in (lead, nicd, other) if isinstance(t, (int, float))]
    row = dict(agency='EA', name=name, registered=45658, scheme=scheme, type='Company',
               npwd='NPWD' + bprn[-5:], ref=f'{zlib.crc32(name.encode()) % 1000000}z', bprn=bprn, year=year, quarter=f'Q{quarter}',
               lead=lead, nicd=nicd, other=other, total=round(sum(nums), 3) if nums else None,
               country='England', contact='Jo Bloggs', address='1 High Street', town='Bristol',
               county='Avon', postcode='BS1 1AA', email='jo@example.com', phone='0117 000 0000')
    row.update(over)
    return row

def build(out, rows, drop=None):
    with zipfile.ZipFile(TEMPLATE) as src:
        files = {n: src.read(n) for n in src.namelist()}
    sheet = files['xl/worksheets/sheet1.xml'].decode()
    sheet = re.sub(r'<row r="3".*?</row>', header_row(drop), sheet, flags=re.S)
    sheet = sheet.replace('<mergeCell ref="Q3:S3"/>', '<mergeCell ref="R3:T3"/>')  # Address moves right
    sheet = sheet.replace('<col min="16" max="16" width="0" hidden="1"', '<col min="17" max="17" width="0" hidden="1"')  # Contact Name stays hidden
    xml = ''.join(
        f'<row r="{r}">' + ''.join(cell(f'{COLS[k][0]}{r}', d.get(k)) for k in COLS) + '</row>'
        for r, d in enumerate(rows, start=4))
    sheet = sheet.replace('</sheetData>', xml + '</sheetData>')
    sheet = re.sub(r'<dimension ref="[^"]+"/>', f'<dimension ref="A1:Y{3 + len(rows)}"/>', sheet)
    files['xl/worksheets/sheet1.xml'] = sheet.encode()
    with zipfile.ZipFile(HERE / out, 'w', zipfile.ZIP_DEFLATED) as dst:
        for n, b in files.items():
            dst.writestr(n, b)

BB, ERP, VP = 'BatteryBack', 'ERP UK Ltd', 'Valpak Ltd'

# 7 submissions expected (row 11 has all tonnes blank, so it is omitted)
build('handmade-valid.xlsx', [
    member('Harbour Cells Ltd', BB, 'BPRN-EA-2025-000101', 2025, 1, 12.5, 0.25, 3),
    member('Harbour Cells Ltd', BB, 'BPRN-EA-2025-000101', 2025, 2, 10.125, None, 4.5),   # NiCd blank -> 0.000
    member('Harbour Cells Ltd', BB, 'BPRN-EA-2025-000101', 2025, 3, 11, 0, 2.75),          # whole number, zero
    member('Harbour Cells Ltd', BB, 'BPRN-EA-2025-000101', 2025, 4, 9.999, 0.001, 1.1),
    member('Northgate Power plc', ERP, 'BPRN-EA-2025-000202', 2025, 1, None, None, 47.985),
    member('Northgate Power plc', ERP, 'BPRN-EA-2025-000202', 2025, 2, None, None, '3.250'),  # number stored as text
    member('Quayside Batteries', VP, 'BPRN-EA-2025-000303', 2025, 1, 67.724, None, None),
    member('Empty Quarter Ltd', VP, 'BPRN-EA-2025-000404', 2025, 1, None, None, None),       # all blank -> omitted
])

# Every row except 4 has at least one error; row 13 has four (proves all errors are reported)
build('handmade-row-errors.xlsx', [
    member('Good Row Ltd', BB, 'BPRN-EA-2025-000101', 2025, 1, 1, 2, 3),                     # row 4: valid
    member('No Bprn Ltd', BB, '', 2025, 1, 1, 2, 3, npwd='NPWD99999'),            # row 5: MISSING_BPRN
    member('Good Row Ltd', BB, 'BPRN-EA-2025-000101', 2025, 1, 4, 5, 6),                     # row 6: DUPLICATE_SUBMISSION (of row 4)
    member('Bad Tonnes Ltd', BB, 'BPRN-EA-2025-000202', 2025, 1, 'abc', 2, 3),               # row 7: INVALID_TONNES (not a number)
    member('Negative Ltd', BB, 'BPRN-EA-2025-000303', 2025, 1, -1.5, 2, 3),                  # row 8: INVALID_TONNES (negative)
    member('Too Precise Ltd', BB, 'BPRN-EA-2025-000404', 2025, 1, 1.2345, 2, 3),             # row 9: INVALID_TONNES (4 dp)
    member('Unknown Scheme Ltd', 'Acme Recycling', 'BPRN-EA-2025-000505', 2025, 1, 1, 2, 3), # row 10: UNKNOWN_SCHEME
    member('', BB, 'BPRN-EA-2025-000606', 2025, 1, 1, 2, 3),                                 # row 11: MISSING_COMPANY_NAME
    member('Bad Period Ltd', BB, 'BPRN-EA-2025-000707', 2025, 5, 1, 2, 3),                   # row 12: INVALID_QUARTER
    member('Many Faults Ltd', 'Acme Recycling', '', 'last year', 1, 'x', 2, 3),    # row 13: UNKNOWN_SCHEME, MISSING_BPRN, INVALID_YEAR, INVALID_TONNES
    member('No Ref Ltd', BB, 'BPRN-EA-2025-000808', 2025, 1, 1, 2, 3, ref=''),              # row 14: MISSING_SCHEME_REF
    member('Legacy Bprn Ltd', BB, 'BPRN01193', 2025, 1, 1, 2, 3),                 # row 15: INVALID_BPRN (legacy format)
    member('Wrong Year Ltd', BB, 'BPRN-EA-2024-000909', 2025, 1, 1, 2, 3),        # row 16: BPRN_YEAR_MISMATCH
])

# File-level error: the "Other Tonnes" header is blank -> MISSING_COLUMN, no rows parsed
build('handmade-missing-column.xlsx',
      [member('Harbour Cells Ltd', BB, 'BPRN-EA-2025-000101', 2025, 1, 1, 2, 3)],
      drop='Other Tonnes')

# Real headers, no data rows -> EMPTY_SPREADSHEET
# (Gareth's npwd-template-headers-only.xlsx has no "Scheme Reference Number" -> MISSING_COLUMN)
build('handmade-headers-only.xlsx', [])

print('done')
