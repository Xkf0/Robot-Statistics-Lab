"""Browser rendering regression for all deeply edited knowledge articles."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import subprocess
import argparse
import traceback
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread

from base64 import b64decode
root=Path('web').resolve()
records=json.loads((root/'knowledge/data/mathProblems.json').read_text(encoding='utf-8'))['records']
selected=[r for r in records if r.get('editorialStatus')=='deep-edited-pending-render-review']
parser=argparse.ArgumentParser()
parser.add_argument('--theme', choices=['light','dark'], default='light', help='Article screenshot theme')
parser.add_argument('--chromium', help='Chromium executable path; defaults to CHROMIUM or Playwright browser')
parser.add_argument('--ids', nargs='+', help='Explicit article IDs')
parser.add_argument('--base', help='Compare article rendering inputs with this Git revision')
parser.add_argument('--all', action='store_true', help='Render all deep-edited records')
args=parser.parse_args()
if args.ids:
    wanted=set(args.ids)
    selected=[r for r in selected if str(r['id']) in wanted]
    if {str(r['id']) for r in selected} != wanted:
        parser.error('Unknown or not deep-edited article IDs')
elif args.base and not args.all:
    try:
        changed=subprocess.check_output(['git','diff','--name-only',args.base,'HEAD'],text=True).splitlines()
        # Shared renderer, assets, styles, tests or workflow changes require full regression.
        data_path='web/knowledge/data/mathProblems.json'
        if not any(p != data_path and (p.startswith('web/') or p.startswith('tests/') or p.startswith('.github/workflows/')) and p != 'web/knowledge/data/editorial-progress.json' for p in changed):
            old=json.loads(subprocess.check_output(['git','show',args.base+':'+data_path],text=True))['records']
            keys=('id','indexTitle','latexTitle','latexTitleText','latexSolutionText','latexTitleImage','latexSolutionImages','latexSummary','latexOutline','editorialStatus')
            def signature(r):
                return tuple(r.get(k) for k in keys)
            previous={str(r['id']):signature(r) for r in old}
            selected=[r for r in selected if previous.get(str(r['id'])) != signature(r)]
    except (subprocess.CalledProcessError, ValueError, KeyError):
        print('Base unavailable; using full regression',flush=True)
print('Selected articles:',len(selected),flush=True)
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
out=Path(os.environ.get('SCREENSHOT_DIR','artifacts/knowledge'))
if args.theme=='dark':
    out=out/'dark'
out.mkdir(parents=True,exist_ok=True)

def capture_article(page, cdp, destination):
    article=page.locator('#knowledgeArticle')
    bounds=article.evaluate('''e=>{const r=e.getBoundingClientRect();return {
        x:Math.floor(r.left+scrollX),y:Math.floor(r.top+scrollY),
        width:Math.ceil(r.width)+1,height:Math.ceil(r.height)+1};}''')
    if bounds['height'] <= 15000:
        article.screenshot(path=str(destination))
        return
    # Chromium can repeat pixels in a single capture taller than 16384px.
    for part,top in enumerate(range(0,bounds['height'],11880),1):
        clip={**bounds,'y':bounds['y']+top,'height':min(12000,bounds['height']-top),'scale':1}
        data=cdp.send('Page.captureScreenshot',{'format':'png','clip':clip,'captureBeyondViewport':True})
        destination.with_name(f'{destination.stem}-{part:02}.png').write_bytes(b64decode(data['data']))

results=[]
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium or os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':1440,'height':1000})
        cdp=page.context.new_cdp_session(page)
        page.set_default_timeout(10000)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function("typeof window.mnemoRenderRecord==='function'")
        page.locator('nav button[data-view=library]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item',state='attached')
        if args.theme=='dark':
            page.locator('#atlasTheme').click()
            assert page.locator('html').get_attribute('data-theme')=='dark'
        for r in selected:
            errors.clear()
            try:
                page.evaluate("id=>selectKnowledge(id)",str(r['id']))
                assert page.locator('html').get_attribute('data-theme')==args.theme
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                expected=r['latexSolutionText'].count('\x60\x60\x60mnemo-viz')
                assert page.locator('#knowledgeArticle .mnemo-title').count()==1,r['indexTitle']
                assert page.locator('#knowledgeArticle .mnemo-index').count()==0,r['indexTitle']
                assert page.locator('#knowledgeArticle .katex').count()>0,r['indexTitle']
                assert page.locator('#knowledgeArticle .katex-error').count()==0, page.locator('#knowledgeArticle .katex-error').evaluate_all("els=>els.map(e=>({text:e.textContent,error:e.title}))")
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
                page.evaluate('document.fonts.ready')
                capture_article(page,cdp,out/(str(r['id'])+'.png'))
                controls=page.locator('#knowledgeArticle').evaluate(r'''article => {
                    const ranges = [...article.querySelectorAll('input[type=range]')];
                    const readings = [];
                    for (const input of ranges) {
                        const start = input.value;
                        const widget = input.closest('.mnemo-viz,.chi-widget,.chi-distribution,.mnemo-stat,.fisher-widget,.fisher-geodesic,.fisher-compare,.bernoulli-kl') || input.parentElement;
                        const values = [Number(input.min), (Number(input.min)+Number(input.max))/2, Number(input.max), start];
                        for (const value of values) {
                            input.value=value;
                            input.dispatchEvent(new Event('input',{bubbles:true}));
                            const kpis = [...widget.querySelectorAll('.mv-kpis strong,.fisher-value,.fg-arc,.fc-detour,.bk-pq,.chi-result,.chi-dist-prob annotation,.mnemo-perm-results strong,.mnemo-stat-results strong')].map(e=>e.textContent);
                            if (/NaN|Infinity/.test(widget.innerHTML)) throw Error('Invalid plot at '+value);
                            readings.push([widget.dataset.type || widget.classList[0],input.value,kpis]);
                        }
                        if (!widget.matches('.mnemo-viz')) {
                            input.value = start===input.max ? input.min : input.max;
                            input.dispatchEvent(new Event('input',{bubbles:true}));
                        }
                    }
                    return readings;
                }''')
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
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                capture_article(page,cdp,out/(str(r['id'])+'-interacted.png'))
                page.set_viewport_size({'width':390,'height':844})
                try:
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),r['indexTitle']
                    assert page.locator('#knowledgeArticle input[type=range]').evaluate_all('els=>els.every(e=>e.clientWidth>0 && e.getBoundingClientRect().right<=innerWidth)')
                finally:
                    page.set_viewport_size({'width':1440,'height':1000})
                assert page.locator('html').get_attribute('data-theme')==args.theme
                assert not errors,errors
                print('Knowledge rendering OK:',r['indexTitle'],expected,flush=True)
                results.append({'id':str(r['id']),'title':r['indexTitle'],'status':'passed','theme':args.theme,'readings':controls})
            except Exception as exc:
                results.append({'id':str(r['id']),'title':r['indexTitle'],'status':'failed','error':str(exc),'pageErrors':list(errors)})
                traceback.print_exc()
                try:
                    page.locator('#knowledgeArticle').screenshot(path=str(out/(str(r['id'])+'-failed.png')),timeout=5000)
                except Exception:
                    traceback.print_exc()
                continue
        browser.close()
finally:
    server.shutdown()
    (out/'report.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf-8')
if any(r['status']=='failed' for r in results):
    raise SystemExit(1)
