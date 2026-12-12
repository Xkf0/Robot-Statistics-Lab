"""Run with python tests/browser_smoke.py from repository root; needs playwright and Chromium."""
import subprocess, sys, time, urllib.request, os, json, socket
sys.path.insert(0,str(__import__("pathlib").Path(__file__).resolve().parents[1]))
from engine import analyze
from pathlib import Path
from playwright.sync_api import sync_playwright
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
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox']);page=browser.new_page(viewport={'width':1440,'height':960});errors=[];page.on('pageerror',lambda e:errors.append(str(e)));
        if p: page.goto(f'http://127.0.0.1:{PORT}')
        else:
            def local_analyze(payload):
                try: return {'ok':True,'data':analyze(int(payload['method']),payload['data'])}
                except Exception as e: return {'ok':False,'data':{'error':str(e)}}
            page.expose_function('localAnalyze',local_analyze)
            page.expose_function('localKnowledge',lambda:KNOWLEDGE)
            html=Path('web/index.html').read_text(encoding='utf-8')
            html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+Path('web/style.css').read_text(encoding='utf-8')+'</style>')
            html=html.replace('<link rel="stylesheet" href="knowledge/renderer/katex/katex.min.css">','<style>'+Path('web/knowledge/renderer/katex/katex.min.css').read_text(encoding='utf-8')+'</style>')
            html=html.replace('<link rel="stylesheet" href="knowledge/renderer/mnemo-renderer.css">','<style>'+Path('web/knowledge/renderer/mnemo-renderer.css').read_text(encoding='utf-8')+'</style>')
            html=html.replace('<link rel="stylesheet" href="knowledge/knowledge.css">','<style>'+Path('web/knowledge/knowledge.css').read_text(encoding='utf-8')+'</style>')
            for tag in ('<script src="vendor/mathjax-tex-svg.js"></script>','<script src="knowledge/renderer/katex/katex.min.js"></script>','<script src="knowledge/renderer/mnemo-renderer.js"></script>','<script src="data.js"></script>','<script src="app.js"></script>'):
                html=html.replace(tag,'')
            page.set_content(html)
            page.evaluate("""window.fetch=async (url,options)=>{
              if(url==='/api/analyze'){let r=await window.localAnalyze(JSON.parse(options.body));return {ok:r.ok,json:async()=>r.data}}
              if(url==='knowledge/data/mathProblems.json'){return {ok:true,json:async()=>window.localKnowledge()}}
              return {ok:false,json:async()=>({})}
            }""")
            page.add_script_tag(path='web/vendor/mathjax-tex-svg.js');page.wait_for_function("typeof window.MathJax?.tex2svgPromise === 'function'")
            page.add_script_tag(path='web/knowledge/renderer/katex/katex.min.js');page.add_script_tag(path='web/knowledge/renderer/mnemo-renderer.js')
            page.add_script_tag(path='web/data.js');page.add_script_tag(path='web/app.js')
        page.wait_for_selector('.metric');page.wait_for_selector('#methodFormula mjx-container');page.screenshot(path=str(OUT/'stats-lab-workbench.png'),full_page=True)
        for i in range(10):
            page.locator('.method').filter(has=page.locator('span',has_text=f'M{i+1:02}')).click();page.wait_for_selector('.metric',timeout=20000);assert page.locator('.chart svg').count()>=1;assert not page.locator('.error').count();print('browser M'+str(i+1),'OK');
            if i+1 in (4,10):page.screenshot(path=str(OUT/f'stats-lab-M{i+1}.png'),full_page=True)
        page.locator('nav button[data-view=map]').click();page.wait_for_selector('#viewport .node');count=page.locator('#viewport .node').count();assert count>60;page.locator('#collapse').click();assert page.locator('#viewport .node').count()<count;page.locator('#expand').click();assert page.locator('#viewport .node').count()==count;page.locator('#zoomIn').click();assert 'scale(1.2)' in page.locator('#viewport').get_attribute('transform');page.locator('#graphSearch').fill('Fisher');page.locator('[data-id=fisherinfo]').focus();page.keyboard.press('Enter');page.wait_for_selector('dialog[open]');assert 'Fisher' in page.locator('#detailBody').inner_text();page.locator('dialog form button').click();page.locator('#graphSearch').fill('');page.locator('#fit').click();page.screenshot(path=str(OUT/'stats-lab-graph.png'),full_page=True);page.locator('nav button[data-view=guide]').click();assert page.locator('.guide-item').count()==10;page.get_by_role('button',name='比较两种模型或实验条件',exact=True).click();page.get_by_role('button',name='否，独立样本',exact=True).click();page.get_by_role('button',name='检验是否存在差异',exact=True).click();page.wait_for_selector('.metric');assert 'Fisher' in page.locator('#work h1').inner_text();
        # Tree-first library, exact ID navigation and preserved renderer.
        page.locator('nav button[data-view=library]').click()
        page.wait_for_selector('#knowledgeItems details')
        assert page.locator('#knowledgeSearch').count()==0
        page.locator('#knowledgeExpand').click()
        assert page.locator('#knowledgeItems .knowledge-item').count()>=74
        page.locator('#knowledgeItems .knowledge-item[data-id="1796795867703.702"]').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record .mnemo-title')
        assert '机器人实验统计' in page.locator('#knowledgeArticle .mnemo-title').inner_text()
        assert page.evaluate(r"window.mnemoRenderInlineTitle('得分 $U(\\theta)
        assert page.locator('#knowledgeArticle .katex').count()>0
        page.locator('nav button[data-view=work]').click()
        page.locator('.method').filter(has=page.locator('span',has_text='M01')).click()
        page.locator('#work [data-knowledge-method]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]',state='attached')
        page.locator('#knowledgeExpand').click()
        assert page.locator('#knowledgeItems h3').inner_text().startswith('M1')
        page.locator('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        page.locator('nav button[data-view=map]').click()
        page.locator('[data-id=wilson]').focus();page.keyboard.press('Enter')
        page.get_by_role('button',name='在全局图谱展开 / 收起原文叶节点').click()
        page.wait_for_selector('[data-id="doc:1794501140014.1218"]',state='attached')
        page.locator('[data-id="doc:1794501140014.1218"]').focus();page.keyboard.press('Enter')
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        source_title=page.locator('#knowledgeArticle .mnemo-title').inner_text()
        page.locator('#knowledgeArticle a.knowledge-ref').first.click()
        assert page.locator('#knowledgeArticle .mnemo-title').inner_text()!=source_title
        assert page.locator('#knowledgeBack').is_visible()
        page.locator('#knowledgeBack').click()
        assert page.locator('#knowledgeArticle .mnemo-title').inner_text()==source_title
        print('browser tree, graph and inline cross-reference navigation OK')
        page.locator('nav button[data-view=work]').click();page.wait_for_selector('.metric');page.locator('input[name=a]').fill('30');page.wait_for_function("document.querySelector('#result')?.innerText.includes('75.00%')");assert not errors,errors;browser.close();print('browser graph, guide, library, live update OK')
finally:
    if p: p.terminate();p.wait(timeout=10)
).includes('class=\"katex\"')")
        assert page.evaluate(r"window.mnemoRenderRecord({id: 'title-test', title: '得分 $U(\\theta)
        assert page.locator('#knowledgeArticle .katex').count()>0
        page.locator('nav button[data-view=work]').click()
        page.locator('.method').filter(has=page.locator('span',has_text='M01')).click()
        page.locator('#work [data-knowledge-method]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]',state='attached')
        page.locator('#knowledgeExpand').click()
        assert page.locator('#knowledgeItems h3').inner_text().startswith('M1')
        page.locator('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        page.locator('nav button[data-view=map]').click()
        page.locator('[data-id=wilson]').focus();page.keyboard.press('Enter')
        page.get_by_role('button',name='在全局图谱展开 / 收起原文叶节点').click()
        page.wait_for_selector('[data-id="doc:1794501140014.1218"]',state='attached')
        page.locator('[data-id="doc:1794501140014.1218"]').focus();page.keyboard.press('Enter')
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        print('browser tree and graph ID navigation OK')
        page.locator('nav button[data-view=work]').click();page.wait_for_selector('.metric');page.locator('input[name=a]').fill('30');page.wait_for_function("document.querySelector('#result')?.innerText.includes('75.00%')");assert not errors,errors;browser.close();print('browser graph, guide, library, live update OK')
finally:
    if p: p.terminate();p.wait(timeout=10)
, latexTitle: '得分 $U(\\theta)
        assert page.locator('#knowledgeArticle .katex').count()>0
        page.locator('nav button[data-view=work]').click()
        page.locator('.method').filter(has=page.locator('span',has_text='M01')).click()
        page.locator('#work [data-knowledge-method]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]',state='attached')
        page.locator('#knowledgeExpand').click()
        assert page.locator('#knowledgeItems h3').inner_text().startswith('M1')
        page.locator('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        page.locator('nav button[data-view=map]').click()
        page.locator('[data-id=wilson]').focus();page.keyboard.press('Enter')
        page.get_by_role('button',name='在全局图谱展开 / 收起原文叶节点').click()
        page.wait_for_selector('[data-id="doc:1794501140014.1218"]',state='attached')
        page.locator('[data-id="doc:1794501140014.1218"]').focus();page.keyboard.press('Enter')
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        print('browser tree and graph ID navigation OK')
        page.locator('nav button[data-view=work]').click();page.wait_for_selector('.metric');page.locator('input[name=a]').fill('30');page.wait_for_function("document.querySelector('#result')?.innerText.includes('75.00%')");assert not errors,errors;browser.close();print('browser graph, guide, library, live update OK')
finally:
    if p: p.terminate();p.wait(timeout=10)
, renderMode: 'latex', titleRenderMode: 'latex', answerRenderMode: 'latex'}).includes('class=\"katex\"')")
        assert page.locator('#knowledgeArticle .katex').count()>0
        page.locator('nav button[data-view=work]').click()
        page.locator('.method').filter(has=page.locator('span',has_text='M01')).click()
        page.locator('#work [data-knowledge-method]').click()
        page.wait_for_selector('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]',state='attached')
        page.locator('#knowledgeExpand').click()
        assert page.locator('#knowledgeItems h3').inner_text().startswith('M1')
        page.locator('#knowledgeItems .knowledge-item[data-id="1794501140014.1218"]').first.click()
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        page.locator('nav button[data-view=map]').click()
        page.locator('[data-id=wilson]').focus();page.keyboard.press('Enter')
        page.get_by_role('button',name='在全局图谱展开 / 收起原文叶节点').click()
        page.wait_for_selector('[data-id="doc:1794501140014.1218"]',state='attached')
        page.locator('[data-id="doc:1794501140014.1218"]').focus();page.keyboard.press('Enter')
        page.wait_for_selector('#knowledgeArticle .mnemo-record')
        print('browser tree and graph ID navigation OK')
        page.locator('nav button[data-view=work]').click();page.wait_for_selector('.metric');page.locator('input[name=a]').fill('30');page.wait_for_function("document.querySelector('#result')?.innerText.includes('75.00%')");assert not errors,errors;browser.close();print('browser graph, guide, library, live update OK')
finally:
    if p: p.terminate();p.wait(timeout=10)
