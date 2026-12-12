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
        page.locator('nav button[data-view=library]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item',state='attached')
        for r in selected:
            page.evaluate("id=>selectKnowledge(id)",str(r['id']))
            expected=r['latexSolutionText'].count('\x60\x60\x60mnemo-viz')
            assert page.locator('#knowledgeArticle .mnemo-title').count()==1,r['indexTitle']
            assert page.locator('#knowledgeArticle .mnemo-index').count()==0,r['indexTitle']
            assert page.locator('#knowledgeArticle .katex').count()>0,r['indexTitle']
            assert page.locator('#knowledgeArticle .katex-error').count()==0,r['indexTitle']
            assert page.locator('#knowledgeArticle .mnemo-viz').count()==expected,r['indexTitle']
            page.wait_for_function("Array.from(document.querySelectorAll('#knowledgeArticle .mnemo-viz')).every(e=>e.querySelector('svg'))")
            assert not page.locator('#knowledgeArticle').inner_text().count('\ufffd'),r['indexTitle']
            page.locator('#knowledgeArticle img').evaluate_all("imgs=>imgs.forEach(e=>{e.loading='eager'})")
            page.wait_for_function("Array.from(document.querySelectorAll('#knowledgeArticle img')).every(e=>e.complete)")
            assert page.evaluate("Array.from(document.querySelectorAll('#knowledgeArticle img')).every(e=>e.naturalWidth>0)"),r['indexTitle']
            # Loaded dimensions alone do not guarantee that async-decoded images have painted.
            page.locator('#knowledgeArticle img').evaluate_all("imgs=>Promise.all(imgs.map(e=>e.decode()))")
            page.evaluate("document.querySelectorAll('header').forEach(e=>e.style.position='static'); window.scrollTo(0,0)")
            page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
            page.locator('#knowledgeArticle').screenshot(path=str(out/(str(r['id'])+'.png')))
            for widget in page.locator('#knowledgeArticle .mnemo-viz').all():
                assert not widget.locator('svg').get_attribute('viewBox') is None
                inputs=widget.locator('input[type=range]')
                if inputs.count():
                    before=widget.locator('.mv-stage').inner_html()
                    inputs.first.evaluate("(e)=>{e.value=e.value===e.max?e.min:e.max;e.dispatchEvent(new Event('input',{bubbles:true}))}")
                    assert widget.locator('.mv-stage').inner_html()!=before,r['indexTitle']
                if widget.locator('button[aria-label],button.mv-tab').count() and widget.locator('button.mv-tab').count()==2 and widget.locator('button.mv-tab').first.inner_text()=='正面次数 X':
                    widget.locator('button.mv-tab').nth(1).click()
                    assert '概率 75%' in widget.locator('svg').text_content()
                    assert widget.locator('button.mv-tab').nth(1).get_attribute('aria-pressed')=='true'
                assert not any(x in widget.locator('svg').inner_html() for x in ('NaN','Infinity')),r['indexTitle']
            page.locator('#knowledgeArticle').screenshot(path=str(out/(str(r['id'])+'-interacted.png')))
            print('Knowledge rendering OK:',r['indexTitle'],expected)
        assert not errors,errors
        browser.close()
finally:
    server.shutdown()
