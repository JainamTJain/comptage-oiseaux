"""The rebuilt app still writes the official IWC form correctly (Counts sheet, 18 columns, other tabs intact)."""
import asyncio, base64, io, openpyxl
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(); await pg.goto('file:///home/claude/bird/dist/index.html'); await pg.wait_for_timeout(400)
        b64 = await pg.evaluate("""(async()=>{ __app.PREFS.onboarded=true; const v=__app.VISIT(); v.site='Djoudj Grand Lac'; v.date='2027-01-15'; v.code='SN00123';
          __app.addRecord('PHORO', 1240, -2, 'block', null, 1100); __app.addRecord('PHORO', 60, 0, 'tally'); __app.addRecord('PELON', 312, 0, 'photo', null);
          const blob = await __app.buildXlsx(); const buf = await blob.arrayBuffer(); let s=''; new Uint8Array(buf).forEach(c=>s+=String.fromCharCode(c)); return btoa(s); })()""")
        await b.close()
    wb = openpyxl.load_workbook(io.BytesIO(base64.b64decode(b64)))
    print('tabs:', wb.sheetnames)
    for r in wb['Counts'].iter_rows(values_only=True): print(r)
asyncio.run(main())
