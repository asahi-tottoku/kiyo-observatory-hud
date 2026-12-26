"""Python 側の文の言語（ui_lang.py）を確かめる（py -m unittest tests.test_ui_lang）。

- 英語のとき表から引き、{port} などを差し込む。日本語のときはそのまま
- 知らない言語の値は無視し、変わったときだけ history/ui_lang.txt に書く
- observatory.py・start_observatory.pyw で tt( / t( に渡す日本語の文が、すべて英語の表にある（訳し漏れ）
- /stream?lang=en で言語が替わる
"""
import http.client
import os
import re
import sys
import tempfile
import threading
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import ui_lang  # noqa: E402
import observatory as ob  # noqa: E402


class LangTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self._file, self._cur = ui_lang.LANG_FILE, dict(ui_lang._cur)
        ui_lang.LANG_FILE = os.path.join(self.tmp.name, "h", "ui_lang.txt")
        ui_lang._cur["v"] = None

    def tearDown(self):
        ui_lang.LANG_FILE = self._file
        ui_lang._cur.update(self._cur)
        self.tmp.cleanup()

    def test_default_is_japanese(self):
        self.assertEqual(ui_lang.get(), "ja")
        self.assertEqual(ui_lang.t("終了"), "終了")

    def test_set_and_translate(self):
        self.assertTrue(ui_lang.set_lang("en"))
        self.assertFalse(ui_lang.set_lang("en"))   # 同じなら書かない
        self.assertEqual(ui_lang.t("終了"), "Quit")
        self.assertIn("8771", ui_lang.t("ポート {port} はほかのアプリが使っています。  py observatory.py --port 8770  のように別の番号で起動してください。", port=8771))
        self.assertEqual(ui_lang.t("表に無い文"), "表に無い文")
        ui_lang._cur["v"] = None   # 次の起動：ファイルから読む
        self.assertEqual(ui_lang.get(), "en")

    def test_unknown_values_ignored(self):
        for v in ("fr", "", "../x", "en\n"):
            self.assertFalse(ui_lang.set_lang(v))
        self.assertFalse(os.path.exists(ui_lang.LANG_FILE))

    def test_all_python_strings_in_table(self):
        miss = []
        for name, fn in (("observatory.py", "tt"), ("start_observatory.pyw", "t")):
            src = open(os.path.join(ROOT, name), encoding="utf-8").read()
            for m in re.finditer(r'\b' + fn + r'\("((?:[^"\\]|\\.)*)"', src):
                ja = m.group(1).encode().decode("unicode_escape").encode("latin-1").decode("utf-8")
                if ja not in ui_lang.EN: miss.append((name, ja))
        self.assertEqual(miss, [])
        self.assertGreater(len(ui_lang.EN), 10)


class StreamLangTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self._file, self._cur = ui_lang.LANG_FILE, dict(ui_lang._cur)
        ui_lang.LANG_FILE = os.path.join(self.tmp.name, "ui_lang.txt")
        ui_lang._cur["v"] = "ja"
        self.srv = ob.Server((ob.HOST, 0), ob.Handler)
        self.srv.daemon_threads = True
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown(); self.srv.server_close()
        ui_lang.LANG_FILE = self._file
        ui_lang._cur.update(self._cur)
        self.tmp.cleanup()

    def test_stream_sets_lang(self):
        port = self.srv.server_address[1]
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        c.request("GET", "/stream?lang=en", headers={"Host": f"127.0.0.1:{port}"})
        r = c.getresponse()
        self.assertEqual(r.status, 200)
        c.close()
        self.assertEqual(ui_lang.get(), "en")


if __name__ == "__main__":
    unittest.main()
