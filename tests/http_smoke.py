"""Backend HTTP integration smoke test. Uses a local ephemeral port."""
import sys, threading, json, urllib.request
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
    print('HTTP static files and 10 API methods OK')
finally:httpd.shutdown();httpd.server_close();thread.join(timeout=3)
