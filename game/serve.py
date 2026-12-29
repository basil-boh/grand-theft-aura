#!/usr/bin/env python3
"""Run: python3 serve.py  (opens the game in your browser)"""
import errno, http.server, os, urllib.request, webbrowser
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Cache-Control', 'no-cache'); super().end_headers()
    def log_message(self, *a): pass

def is_game(url):
    try: return b'Grand Theft Aura' in urllib.request.urlopen(url, timeout=2).read(2000)
    except OSError: return False

def main():
    for port in range(8323, 8343):
        url = f'http://localhost:{port}'
        try: srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), H)
        except OSError as e:
            if e.errno != errno.EADDRINUSE: raise
            if is_game(url):
                print(f'The game is already running at {url}'); webbrowser.open(url); return
            continue
        print(f'Playing at {url}  (Ctrl+C to stop)'); webbrowser.open(url)
        try: srv.serve_forever()
        except KeyboardInterrupt: print('\nStopped.')
        return
    print('No free port between 8323 and 8342.')
main()
