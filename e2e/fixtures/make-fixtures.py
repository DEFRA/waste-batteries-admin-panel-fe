"""Builds the EB-382 test workbooks from Gareth Winter's NPWD template (npwd-template-headers-only.xlsx).

Run: python3 -I make-fixtures.py   (stdlib only; rewrites the .xlsx files next to this script)
Guesses until Solution7's populated sample arrives: Quarter is 1-4, BPRN is legacy 'BPRN' + 5 digits.
"""
import re, sys, zipfile
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).parent
TEMPLATE = HERE / 'npwd-template-headers-only.xlsx'  # Gareth's file, unchanged
COLS = dict(agency='A', name='C', registered='D', scheme='E', type='F', npwd='G', bprn='H',
            year='I', quarter='J', lead='K', nicd='L', other='M', total='N', country='O',
            contact='P', address='Q', town='T', county='U', postcode='V', email='W', phone='X')

def cell(ref, v):
    if v is None or v == '':
        return ''
    if isinstance(v, (int, float)):
        return f'<c r="{ref}"><v>{v}</v></c>'
    return f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(v))}</t></is></c>'

def member(name, scheme, bprn, year, quarter, lead, nicd, other, **over):
    nums = [t for t in (lead, nicd, other) if isinstance(t, (int, float))]
    row = dict(agency='EA', name=name, registered=45658, scheme=scheme, type='Company',
               npwd='NPWD' + bprn[-5:], bprn=bprn, year=year, quarter=quarter,
               lead=lead, nicd=nicd, other=other, total=round(sum(nums), 3) if nums else None,
               country='England', contact='Jo Bloggs', address='1 High Street', town='Bristol',
               county='Avon', postcode='BS1 1AA', email='jo@example.com', phone='0117 000 0000')
    row.update(over)
    return row

def build(out, rows, header_fix=None):
    with zipfile.ZipFile(TEMPLATE) as src:
        files = {n: src.read(n) for n in src.namelist()}
    sheet = files['xl/worksheets/sheet1.xml'].decode()
    if header_fix:
        sheet = sheet.replace(*header_fix)
    xml = ''.join(
        f'<row r="{r}">' + ''.join(cell(f'{COLS[k]}{r}', d.get(k)) for k in COLS) + '</row>'
        for r, d in enumerate(rows, start=4))
    sheet = sheet.replace('</sheetData>', xml + '</sheetData>')
    sheet = re.sub(r'<dimension ref="[^"]+"/>', f'<dimension ref="A1:X{3 + len(rows)}"/>', sheet)
    files['xl/worksheets/sheet1.xml'] = sheet.encode()
    with zipfile.ZipFile(HERE / out, 'w', zipfile.ZIP_DEFLATED) as dst:
        for n, b in files.items():
            dst.writestr(n, b)

BB, ERP, VP = 'BatteryBack', 'ERP UK Ltd', 'Valpak Ltd'

# 7 submissions expected (row 11 has all tonnes blank, so it is omitted)
build('handmade-valid.xlsx', [
    member('Harbour Cells Ltd', BB, 'BPRN00101', 2025, 1, 12.5, 0.25, 3),
    member('Harbour Cells Ltd', BB, 'BPRN00101', 2025, 2, 10.125, None, 4.5),   # NiCd blank -> 2 entries
    member('Harbour Cells Ltd', BB, 'BPRN00101', 2025, 3, 11, 0, 2.75),          # whole number, zero
    member('Harbour Cells Ltd', BB, 'BPRN00101', 2025, 4, 9.999, 0.001, 1.1),
    member('Northgate Power plc', ERP, 'BPRN00202', 2025, 1, None, None, 47.985),
    member('Northgate Power plc', ERP, 'BPRN00202', 2025, 2, None, None, '3.250'),  # number stored as text
    member('Quayside Batteries', VP, 'BPRN00303', 2025, 1, 67.724, None, None),
    member('Empty Quarter Ltd', VP, 'BPRN00404', 2025, 1, None, None, None),       # all blank -> omitted
])

# Every row except 4 has at least one error; row 13 has three (proves all errors are reported)
build('handmade-row-errors.xlsx', [
    member('Good Row Ltd', BB, 'BPRN00101', 2025, 1, 1, 2, 3),                     # row 4: valid
    member('No Bprn Ltd', BB, '', 2025, 1, 1, 2, 3, npwd='NPWD99999'),            # row 5: MISSING_BPRN
    member('Good Row Ltd', BB, 'BPRN00101', 2025, 1, 4, 5, 6),                     # row 6: DUPLICATE_SUBMISSION (of row 4)
    member('Bad Tonnes Ltd', BB, 'BPRN00202', 2025, 1, 'abc', 2, 3),               # row 7: INVALID_TONNES (not a number)
    member('Negative Ltd', BB, 'BPRN00303', 2025, 1, -1.5, 2, 3),                  # row 8: INVALID_TONNES (negative)
    member('Too Precise Ltd', BB, 'BPRN00404', 2025, 1, 1.2345, 2, 3),             # row 9: INVALID_TONNES (4 dp)
    member('Unknown Scheme Ltd', 'Acme Recycling', 'BPRN00505', 2025, 1, 1, 2, 3), # row 10: UNKNOWN_SCHEME
    member('', BB, 'BPRN00606', 2025, 1, 1, 2, 3),                                 # row 11: MISSING_COMPANY_NAME
    member('Bad Period Ltd', BB, 'BPRN00707', 2025, 5, 1, 2, 3),                   # row 12: INVALID_QUARTER
    member('Many Faults Ltd', 'Acme Recycling', '', 'last year', 1, 'x', 2, 3),    # row 13: UNKNOWN_SCHEME, MISSING_BPRN, INVALID_YEAR, INVALID_TONNES
])

# File-level error: the "Other Tonnes" header is blank -> MISSING_COLUMN, no rows parsed
build('handmade-missing-column.xlsx',
      [member('Harbour Cells Ltd', BB, 'BPRN00101', 2025, 1, 1, 2, 3)],
      header_fix=('<c r="M3" s="2" t="s"><v>12</v></c>', '<c r="M3" s="2"/>'))

print('done')
