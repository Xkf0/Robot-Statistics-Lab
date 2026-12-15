"""Run with python tests/browser_smoke.py from repository root; needs playwright and Chromium."""
import subprocess, sys, time, urllib.request, os, json, socket, re
sys.path.insert(0,str(__import__("pathlib").Path(__file__).resolve().parents[1]))
from engine import analyze
from pathlib import Path
from playwright.sync_api import sync_playwright
def find_chromium():
    if os.environ.get('CHROMIUM'): return os.environ['CHROMIUM']
    for c in ('/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome',
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
              '/Applications/Chromium.app/Contents/MacOS/Chromium',
              r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe'):
        if Path(c).exists(): return c
    return None  # fall back to Playwright's bundled Chromium
OUT=Path(os.environ.get("SCREENSHOT_DIR","artifacts"));OUT.mkdir(parents=True,exist_ok=True)
KNOWLEDGE_PATH=Path('web/knowledge/data/mathProblems.json')
KNOWLEDGE=json.loads(KNOWLEDGE_PATH.read_text(encoding='utf-8')) if KNOWLEDGE_PATH.exists() else {'records':[]}
p=None
if '--http' in sys.argv:
    with socket.socket() as s:
        s.bind(('127.0.0.1',0));PORT=s.getsockname()[1]
    p=subprocess.Popen([sys.executable,'server.py','--port',str(PORT)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    if p:
        for _ in range(60):
            try: urllib.request.urlopen(f'http://127.0.0.1:{PORT}',timeout=1);break
            except Exception:time.sleep(.2)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=find_chromium(),headless=True,args=['--no-sandbox']);page=browser.new_page(viewport={'width':1440,'height':960});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));
        if p: page.goto(f'http://127.0.0.1:{PORT}')
        else:
            def local_analyze(payload):
                try: return {'ok':True,'data':analyze(int(payload['method']),payload['data'])}
                except Exception as e: return {'ok':False,'data':{'error':str(e)}}
            page.expose_function('localAnalyze',local_analyze)
            page.expose_function('localKnowledge',lambda:KNOWLEDGE)
            html=Path('web/index.html').read_text(encoding='utf-8')
            html=html.replace('<link rel="stylesheet" href="atlas.css">','<style>'+Path('web/atlas.css').read_text(encoding='utf-8')+'</style>')
            html=re.sub(r'<link rel="stylesheet" href="style\.css(?:\?[^"]+)?">',lambda _: '<style>'+Path('web/style.css').read_text(encoding='utf-8')+'</style>',html)
            html=html.replace('<link rel="stylesheet" href="knowledge/renderer/katex/katex.min.css">','<style>'+Path('web/knowledge/renderer/katex/katex.min.css').read_text(encoding='utf-8')+'</style>')
            html=html.replace('<link rel="stylesheet" href="knowledge/renderer/mnemo-renderer.css">','<style>'+Path('web/knowledge/renderer/mnemo-renderer.css').read_text(encoding='utf-8')+'</style>')
            html=html.replace('<link rel="stylesheet" href="knowledge/knowledge.css">','<style>'+Path('web/knowledge/knowledge.css').read_text(encoding='utf-8')+'</style>')
            # External scripts are injected from disk below, including versioned assets.
            html=re.sub(r'<script src="[^"]+"></script>', '', html)
            page.set_content(html)
            page.evaluate("""window.fetch=async (url,options)=>{
              if(url==='/api/analyze'){let r=await window.localAnalyze(JSON.parse(options.body));return {ok:r.ok,json:async()=>r.data}}
              if(url==='knowledge/data/mathProblems.json'){return {ok:true,json:async()=>window.localKnowledge()}}
              return {ok:false,json:async()=>({})}
            }""")
            page.add_script_tag(path='web/vendor/mathjax-tex-svg.js');page.wait_for_function("typeof window.MathJax?.tex2svgPromise === 'function'")
            page.add_script_tag(path='web/knowledge/renderer/katex/katex.min.js');page.add_script_tag(path='web/knowledge/renderer/mnemo-renderer.js')
            page.add_script_tag(path='web/data.js');page.add_script_tag(path='web/app.js')
        page.locator('nav button[data-view=work]').click();page.wait_for_selector('.metric');page.wait_for_selector('#methodFormula mjx-container');page.screenshot(path=str(OUT/'stats-lab-workbench.png'),full_page=True)
        for i in range(10):
            page.locator('.method').filter(has=page.locator('span',has_text=f'M{i+1:02}')).click();page.wait_for_selector('.metric',timeout=20000);assert page.locator('.chart svg').count()>=1;assert not page.locator('.error').count();print('browser M'+str(i+1),'OK');
            if i+1 in (4,10):
                assert page.locator('.metric b').evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)")
                page.screenshot(path=str(OUT/f'stats-lab-M{i+1}.png'),full_page=True)
        page.locator('nav button[data-view=map]').click()
        page.wait_for_selector('#starMap .central-title')
        assert page.locator('.central-title').get_attribute('data-article')=='1796795867703.702'
        assert '机器人实验统计' in page.locator('.central-title').inner_text()
        page.locator('#toggleRefs').click()
        page.locator('#mapOptions').click()
        page.locator('#collapse').click()
        assert not page.locator('[data-id=wilson]').is_visible()
        page.locator('#expand').click()
        page.wait_for_selector('[data-id=wilson]')
        svg=page.locator('#graphSvg')
        width=svg.bounding_box()['width']
        page.locator('#zoomIn').click()
        assert abs(svg.bounding_box()['width']/width-1.2)<.01
        page.locator('#graphSearch').fill('Fisher')
        page.locator('[data-id=fisherinfo]').press('Enter')
        page.wait_for_selector('dialog[open]')
        assert 'Fisher' in page.locator('#detailBody').inner_text()
        page.locator('dialog form button').click()
        page.locator('#graphSearch').fill('')
        page.locator('#fit').click()
        page.locator('#graphRelations').select_option('all')
        assert page.locator('#viewport path[stroke-dasharray]').count()>0
        page.locator('#graphRelations').select_option('tree')
        assert page.locator('#viewport path[stroke-dasharray]').count()==0
        page.screenshot(path=str(OUT/'stats-lab-graph.png'),full_page=True)
        page.locator('#overview').click()
        page.screenshot(path=str(OUT/'atlas-graph-overview.png'))
        page.locator('#fit').click()
        page.locator('nav button[data-view=guide]').click()
        page.get_by_role('button',name='比较两种模型或实验条件',exact=True).click()
        page.get_by_role('button',name='否，独立样本',exact=True).click()
        page.get_by_role('button',name='检验是否存在差异',exact=True).click()
        page.wait_for_selector('.metric')
        assert 'Fisher' in page.locator('#work h1').inner_text()
        # Browse each topic once; the catalogue must cover each source exactly once.
        page.locator('nav button[data-view=library]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item')
        ids=[]
        for topic in page.locator('.chapter-choice').all():
            topic.click()
            ids.extend(page.locator('#knowledgeItems .knowledge-item').evaluate_all('items=>items.map(item=>item.dataset.id)'))
        assert sorted(ids)==sorted(str(record['id']) for record in KNOWLEDGE['records'])
        page.locator('#atlasTheme').click();assert page.locator('html').get_attribute('data-theme')=='dark';page.screenshot(path=str(OUT/'atlas-dark.png'),full_page=True);page.locator('#atlasTheme').click()
        page.locator('#knowledgeSearch').fill('Wilson')
        page.locator('#knowledgeItems .knowledge-item[data-id="1794499750419.817"]').click()
        assert 'Wilson' in page.locator('.mnemo-title').inner_text()
        page.locator('#knowledgeBack').click()
        assert page.locator('#knowledgeSearch').input_value()=='Wilson'
        page.locator('#knowledgeSearch').fill('机器人实验统计')
        page.screenshot(path=str(OUT/'atlas-search.png'))
        page.locator('#atlasTheme').click();page.screenshot(path=str(OUT/'atlas-concept-dark.png'),full_page=True);assert page.locator('.knowledge-item .latex-content:visible').evaluate_all("els=>els.every(e=>getComputedStyle(e).color===getComputedStyle(e.closest('button')).color)");page.locator('#atlasTheme').click()
        page.locator('#knowledgeItems .knowledge-item[data-id="1796795867703.702"]:visible').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record .mnemo-title')
        assert '机器人实验统计' in page.locator('#knowledgeArticle .mnemo-title').inner_text()
        assert 'katex' in page.evaluate(r"window.mnemoRenderInlineTitle('得分 $U(\\theta)$')")
        assert page.locator('#knowledgeArticle .katex').count()>0
        page.locator('nav button[data-view=work]').click()
        page.locator('.method').filter(has=page.locator('span',has_text='M01')).click()
        page.locator('#work [data-knowledge-method]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]',state='attached')
        page.locator('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]:visible').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        page.locator('nav button[data-view=map]').click()
        page.locator('#toggleRefs').click()
        start = page.locator('.central-title').get_attribute('data-article')
        page.locator('#graphSearch').fill('卡方分布的定义与几何意义')
        page.locator('.search-star').click()
        chi = page.locator('.central-title').get_attribute('data-article')
        assert chi != start
        target = page.locator('.satellite .star-title').first.get_attribute('data-article')
        page.locator('.star-pin').first.click()
        page.locator(f'.central-title[data-article="{target}"]').click()
        page.locator('#knowledgeBack').click()
        page.wait_for_selector(f'.central-title[data-article="{target}"]')
        page.locator('#starBack').click()
        page.wait_for_selector(f'.central-title[data-article="{chi}"]')
        page.go_back()
        page.wait_for_selector(f'.central-title[data-article="{start}"]')
        assert not page.locator('#starBack').is_visible()
        page.locator('#graphSearch').fill('Wilson')
        page.locator('.search-star[data-article="1794499750419.817"]').click()
        page.screenshot(path=str(OUT/'atlas-references.png'))
        page.locator('.satellite [data-article="1794501140014.1218"]').click()
        assert not page.locator('dialog[open]').count()
        assert '候选成功概率与得分曲线' in page.locator('#knowledgeArticle .mnemo-title').inner_text()
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        assert page.locator('#knowledgeArticle .mnemo-title').count()==1
        assert page.locator('#knowledgeArticle .mnemo-index').count()==0
        page.screenshot(path=str(OUT/'atlas-article.png'),full_page=True)
        page.locator('#atlasTheme').click();page.screenshot(path=str(OUT/'atlas-article-dark.png'),full_page=True);page.locator('#atlasTheme').click()
        source_title=page.locator('#knowledgeArticle .mnemo-title').inner_text()
        page.locator('#knowledgeArticle a.knowledge-ref').first.click()
        assert page.locator('#knowledgeArticle .mnemo-title').inner_text()!=source_title
        assert page.locator('#knowledgeBack').is_visible()
        page.locator('#knowledgeBack').click()
        page.wait_for_function("title=>document.querySelector('#knowledgeArticle .mnemo-title')?.innerText===title",arg=source_title)
        print('browser catalogue, graph and inline cross-reference navigation OK')
        page.locator('nav button[data-view=work]').click()
        page.wait_for_selector('.metric')
        page.locator('input[name=a]').fill('30')
        page.wait_for_function("document.querySelector('#result')?.innerText.includes('75.00%')")
        page.set_viewport_size({'width':390,'height':844})
        page.locator('nav button[data-view=library]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item')
        page.screenshot(path=str(OUT/'atlas-mobile.png'),full_page=True)
        page.locator('#knowledgeItems .knowledge-item').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-title')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        browser.close();print('browser graph, guide, library, live update OK')
finally:
    if p: p.terminate();p.wait(timeout=10)
