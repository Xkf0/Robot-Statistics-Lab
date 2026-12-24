"""Backend HTTP integration smoke test. Uses a local ephemeral port."""
import sys, threading, json, urllib.request, urllib.parse
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from http.server import ThreadingHTTPServer
from server import Handler
from test_engine import DATA
httpd=ThreadingHTTPServer(('127.0.0.1',0),Handler)
thread=threading.Thread(target=httpd.serve_forever,daemon=True);thread.start()
base=f'http://127.0.0.1:{httpd.server_address[1]}'
try:
    with urllib.request.urlopen(base,timeout=3) as r:assert b'Robot Statistics Lab' in r.read()
    for i,d in enumerate(DATA,1):
        req=urllib.request.Request(base+'/api/analyze',data=json.dumps({'method':i,'data':d}).encode(),headers={'Content-Type':'application/json'},method='POST')
        with urllib.request.urlopen(req,timeout=5) as r:assert r.status==200 and json.load(r)['charts']
    with urllib.request.urlopen(base+'/knowledge/data/mathProblems.json',timeout=5) as r:
        knowledge=json.load(r)
    assert len(knowledge['records'])==knowledge['count']
    first_image=next(x['file'] for x in knowledge['records'][0]['solutionImages'])
    with urllib.request.urlopen(base+'/knowledge/renderer/mnemo-renderer.js',timeout=5) as r:
        assert b'mnemoRenderRecord' in r.read()
    with urllib.request.urlopen(base+'/knowledge/renderer/katex/katex.min.js',timeout=5) as r:
        assert r.status==200 and r.read()
    with urllib.request.urlopen(base+'/knowledge/images/'+urllib.parse.quote(first_image),timeout=5) as r:
        assert r.status==200 and r.read()
    print('HTTP static files, 10 API methods and knowledge articles OK')
finally:httpd.shutdown();httpd.server_close();thread.join(timeout=3)
