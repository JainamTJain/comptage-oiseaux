"""Rebuild species.json from the IWC form's 'Codes & Species' sheet (run once per new form version)."""
import openpyxl, json, sys
src = sys.argv[1] if len(sys.argv) > 1 else 'src/iwc_form.xlsx'
ws = openpyxl.load_workbook(src)['Codes & Species']
sp, group = [], ''
for r in ws.iter_rows(min_row=2, values_only=True):
    a, b, c, d = (list(r) + [None] * 4)[:4]
    if not a: continue
    if b == 'Speciesgroup code:': group = a; continue
    sp.append([a, b or '', c or '', d or '', group])
json.dump(sp, open('species.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(sp), 'species written to species.json')
