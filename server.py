from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json, os, argparse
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
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--port',type=int,default=8765);p.add_argument('--host',default='127.0.0.1');a=p.parse_args();print(f'http://{a.host}:{a.port}',flush=True);ThreadingHTTPServer((a.host,a.port),Handler).serve_forever()
