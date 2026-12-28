"""Local test server that, like the live host, can send part of a file. usage: serve.py <port>"""
import http.server, os, re, sys
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def send_head(self):
        m = re.fullmatch(r'bytes=(\d+)-(\d+)', self.headers.get('Range', '')); p = self.translate_path(self.path)
        if not m or not os.path.isfile(p): return super().send_head()
        a, b = int(m[1]), min(int(m[2]), os.path.getsize(p) - 1); f = open(p, 'rb'); f.seek(a); data = f.read(b - a + 1); f.close()
        self.send_response(206); self.send_header('Content-Type', self.guess_type(p)); self.send_header('Content-Range', f'bytes {a}-{b}/{os.path.getsize(p)}'); self.send_header('Content-Length', str(len(data))); self.end_headers(); self.wfile.write(data)
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..'); http.server.ThreadingHTTPServer(('', int(sys.argv[1])), H).serve_forever()
