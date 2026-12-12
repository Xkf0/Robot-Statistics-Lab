from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, os, argparse, sys, threading, webbrowser
from engine import analyze, InputError
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw):super().__init__(*a,directory=str(Path(__file__).parent/'web'),**kw)
    def do_POST(self):
        if self.path!='/api/analyze': self.send_error(404);return
        try:
            length=int(self.headers.get('Content-Length','0'))
            if length>150000:raise InputError('请求过大')
            d=json.loads(self.rfile.read(length));r=analyze(int(d['method']),d['data']);status=200
        except (ValueError,KeyError,TypeError,ArithmeticError) as e:r={'error':str(e)};status=400
        except Exception as e:r={'error':'计算失败：'+str(e)};status=422
        raw=json.dumps(r,ensure_ascii=False,allow_nan=False).encode();self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
class LabServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR lets a second process bind a port that is already
    # listening, hiding "port in use". Disable it so the error is reported.
    allow_reuse_address=os.name!='nt'
if __name__=='__main__':
    p=argparse.ArgumentParser(description='Robot Statistics Lab local server')
    p.add_argument('--port',type=int,default=8765)
    p.add_argument('--host',default='127.0.0.1')
    p.add_argument('--open',action='store_true',help='open the workbench in the default browser after the port is bound')
    a=p.parse_args()
    url=f'http://{"127.0.0.1" if a.host in ("0.0.0.0","::") else a.host}:{a.port}'
    try:
        srv=LabServer((a.host,a.port),Handler)
    except OSError as e:
        print(f'无法监听 {a.host}:{a.port}：{e}',file=sys.stderr)
        print('端口可能已被占用；请关闭占用该端口的程序，或用 --port 8766 指定其他端口。',file=sys.stderr)
        sys.exit(1)
    print(url,flush=True)
    if a.open: threading.Timer(0.5,webbrowser.open,[url]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
