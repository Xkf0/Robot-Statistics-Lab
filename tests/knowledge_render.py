"""Browser rendering regression for all deeply edited knowledge articles."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread

root=Path('web').resolve()
records=json.loads((root/'knowledge/data/mathProblems.json').read_text(encoding='utf-8'))['records']
selected=[r for r in records if r.get('editorialStatus')=='deep-edited-pending-render-review']
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
out=Path('artifacts/knowledge');out.mkdir(parents=True,exist_ok=True)
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':1000})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function("typeof window.mnemoRenderRecord==='function'")
        for r in selected:
            page.evaluate("""r=>{document.body.innerHTML='<main id="qa" style="max-width:1000px;margin:auto"></main>';document.querySelector('#qa').innerHTML=window.mnemoRenderRecord(r)}""",r)
            expected=r['latexSolutionText'].count('\x60\x60\x60mnemo-viz')
            assert page.locator('#qa .mnemo-title').count()==1,r['indexTitle']
            assert page.locator('#qa .mnemo-index').count()==0,r['indexTitle']
            assert page.locator('#qa .katex').count()>0,r['indexTitle']
            assert page.locator('#qa .katex-error').count()==0,r['indexTitle']
            assert page.locator('#qa .mnemo-viz').count()==expected,r['indexTitle']
            page.wait_for_function("Array.from(document.querySelectorAll('#qa .mnemo-viz')).every(e=>e.querySelector('svg'))")
            assert not page.locator('#qa').inner_text().count('\ufffd'),r['indexTitle']
            page.wait_for_function("Array.from(document.querySelectorAll('#qa img')).every(e=>e.complete)")
            assert page.evaluate("Array.from(document.querySelectorAll('#qa img')).every(e=>e.naturalWidth>0)"),r['indexTitle']
            for widget in page.locator('#qa .mnemo-viz').all():
                assert not widget.locator('svg').get_attribute('viewBox') is None
                inputs=widget.locator('input[type=range]')
                if inputs.count():
                    before=widget.locator('.mv-stage').inner_html()
                    inputs.first.evaluate("(e)=>{e.value=e.value===e.max?e.min:e.max;e.dispatchEvent(new Event('input',{bubbles:true}))}")
                    assert widget.locator('.mv-stage').inner_html()!=before,r['indexTitle']
                assert not any(x in widget.locator('svg').inner_html() for x in ('NaN','Infinity')),r['indexTitle']
            page.screenshot(path=str(out/(str(r['id'])+'.png')),full_page=True)
            print('Knowledge rendering OK:',r['indexTitle'],expected)
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
