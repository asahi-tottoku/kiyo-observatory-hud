"""サーバーの安全の決まりを確かめる（py -m unittest tests.test_server）。

- 宛先の名前（Host）が 127.0.0.1／localhost でない問い合わせは 403
- 静的配信は web/ の中だけ（外へ出るパス・知らない拡張子は 404）
- /quit は Host・Origin・X-Kiyo-Quit がそろったときだけ止まる
- 待ち受けは 127.0.0.1

収集の係（proc_worker など）は起動せず、Handler だけを空いたポートで動かす。
"""
import http.client
import os
import sys
import threading
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import observatory as ob  # noqa: E402


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.logs = []
        self._stop_log = ob.stop_log
        ob.stop_log = self.logs.append   # 本物の history/stops.log には書かない
        self.srv = ob.Server((ob.HOST, 0), ob.Handler)
        self.srv.daemon_threads = True
        self.port = self.srv.server_address[1]
        self.th = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.th.start()

    def tearDown(self):
        ob.stop_log = self._stop_log
        if self.th.is_alive():
            self.srv.shutdown()
        self.srv.server_close()

    def req(self, method, path, headers=None, host=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        c.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
        c.putheader("Host", host if host is not None else f"127.0.0.1:{self.port}")
        for k, v in (headers or {}).items():
            c.putheader(k, v)
        c.endheaders()
        r = c.getresponse()
        body = r.read()
        c.close()
        return r.status, body

    def quit_headers(self, **over):
        h = {"Origin": f"http://127.0.0.1:{self.port}", "X-Kiyo-Quit": "1", "Content-Length": "0"}
        h.update(over)
        return {k: v for k, v in h.items() if v is not None}

    # --- 待ち受け ---
    def test_listens_on_loopback_only(self):
        self.assertEqual(ob.HOST, "127.0.0.1")
        self.assertEqual(self.srv.server_address[0], "127.0.0.1")

    # --- Host ---
    def test_good_hosts(self):
        for host in (f"127.0.0.1:{self.port}", f"localhost:{self.port}", "127.0.0.1", "LOCALHOST"):
            self.assertEqual(self.req("GET", "/ping", host=host)[0], 200, host)

    def test_bad_hosts_are_403(self):
        for host in ("evil.example", f"evil.example:{self.port}", "127.0.0.1:1", f"192.168.0.2:{self.port}", ""):
            for path in ("/ping", "/", "/agent", "/history?h=1", "/stream", "/index.html"):
                self.assertEqual(self.req("GET", path, host=host)[0], 403, (host, path))

    # --- 静的配信 ---
    def test_index_served(self):
        st, body = self.req("GET", "/")
        self.assertEqual(st, 200)
        self.assertIn(b"<html", body.lower())

    def test_outside_web_is_404(self):
        for path in ("/../observatory.py", "/..%2fobservatory.py", "/../README.md", "/..\\observatory.py",
                     "/core/../../observatory.py", "/C:/Windows/win.ini", "/D:/x.js", "//etc/passwd",
                     "/../thresholds.json", "/core/../../tests/test_server.py"):
            self.assertEqual(self.req("GET", path)[0], 404, path)

    def test_share_and_drive_paths_are_refused_before_touching_disk(self):
        """\\\\相手\\… や C: は、realpath が共有フォルダーを見に行く前に断る（外へ通信しない）"""
        seen, real = [], ob.os.path.realpath
        ob.os.path.realpath = lambda p, **k: (seen.append(p), real(p, **k))[1]
        try:
            for path in ("/\\\\127.0.0.1\\nosuch\\x.js", "/C:/Windows/x.js", "/main.js::$DATA"):
                self.assertEqual(self.req("GET", path)[0], 404, path)
        finally:
            ob.os.path.realpath = real
        self.assertEqual(seen, [])

    def test_unknown_extension_is_404(self):
        self.assertEqual(self.req("GET", "/nothing.py")[0], 404)
        self.assertEqual(self.req("GET", "/missing.js")[0], 404)

    # --- /quit ---
    def test_quit_rejected_without_proper_headers(self):
        bad = [
            self.quit_headers(Origin=None),
            self.quit_headers(Origin="http://evil.example"),
            self.quit_headers(Origin="http://127.0.0.1:1"),
            self.quit_headers(**{"X-Kiyo-Quit": None}),
            self.quit_headers(**{"X-Kiyo-Quit": "0"}),
        ]
        for h in bad:
            self.assertEqual(self.req("POST", "/quit", h)[0], 403, h)
        self.assertEqual(self.req("POST", "/quit", self.quit_headers(), host="evil.example")[0], 403)
        self.assertEqual(self.req("POST", "/other", self.quit_headers())[0], 403)
        self.assertEqual(self.req("GET", "/quit")[0], 404)   # GET では止まらない
        self.assertEqual(self.req("GET", "/ping")[0], 200)   # まだ動いている
        self.assertEqual(self.logs, [])

    def test_quit_stops_server(self):
        st, _ = self.req("POST", "/quit", self.quit_headers(**{"User-Agent": "unittest"}))
        self.assertEqual(st, 200)
        self.th.join(5)
        self.assertFalse(self.th.is_alive())
        self.assertTrue(any("/quit" in m and "道具から" in m for m in self.logs), self.logs)


if __name__ == "__main__":
    unittest.main()
