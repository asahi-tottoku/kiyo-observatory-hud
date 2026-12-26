"""置き場（paths.py）と専用の窓のブラウザ選び（py -m unittest tests.test_paths）。

- ふだんは読む・書くとも このフォルダー（今までと同じ）
- exe のとき（sys.frozen）は、読むものは同梱のフォルダー、書くものは %LOCALAPPDATA%\\KiyoObservatory。
  thresholds.json の既定は初回だけ写し、書き換えたものは上書きしない
- Chrome を先に、無ければ Edge、どちらも無ければ None
exe の状態は、別の Python を起こして sys.frozen・sys._MEIPASS を立ててから読み込んで確かめる（このテストの中の paths は汚さない）。
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import paths  # noqa: E402


def run_frozen(meipass, localapp, code):
    """exe の中のふりをした Python で code を動かし、最後の print を JSON で返す。"""
    pre = f"import sys; sys.frozen = True; sys._MEIPASS = {meipass!r}; sys.path.insert(0, {ROOT!r})\n"
    env = dict(os.environ, LOCALAPPDATA=localapp)
    out = subprocess.run([sys.executable, "-c", pre + code], env=env, capture_output=True, text=True, timeout=60, cwd=ROOT)
    if out.returncode:
        raise AssertionError(out.stderr)
    return json.loads(out.stdout.strip().splitlines()[-1])


class PathsTest(unittest.TestCase):
    def test_normal_is_this_folder(self):
        self.assertFalse(paths.FROZEN)
        self.assertEqual(paths.RES, ROOT)
        self.assertEqual(paths.DATA, ROOT)
        paths.seed("thresholds.json")   # 同じ場所なので何もしない（ファイルはそのまま）
        self.assertTrue(os.path.isfile(os.path.join(ROOT, "thresholds.json")))

    def test_frozen_splits_and_seeds(self):
        with tempfile.TemporaryDirectory() as res, tempfile.TemporaryDirectory() as la:
            with open(os.path.join(res, "thresholds.json"), "w", encoding="utf-8") as f:
                f.write('{"cpu_pct": {"warn": 11, "crit": 22}}')
            code = ("import json, paths\n"
                    "paths.seed('thresholds.json')\n"
                    "print(json.dumps([paths.FROZEN, paths.res('web'), paths.data('history'), open(paths.data('thresholds.json')).read()]))")
            frozen, web, hist, th = run_frozen(res, la, code)
            self.assertTrue(frozen)
            self.assertEqual(web, os.path.join(res, "web"))
            self.assertEqual(hist, os.path.join(la, "KiyoObservatory", "history"))
            self.assertIn('"warn": 11', th)
            # 書き換えたものは、次の起動で上書きしない
            with open(os.path.join(la, "KiyoObservatory", "thresholds.json"), "w", encoding="utf-8") as f:
                f.write("mine")
            self.assertEqual(run_frozen(res, la, code)[3], "mine")

    def test_frozen_server_uses_split_dirs(self):
        """observatory と ui_lang も、exe のときは分かれた置き場を使う。"""
        with tempfile.TemporaryDirectory() as res, tempfile.TemporaryDirectory() as la:
            code = ("import json, observatory as ob, ui_lang\n"
                    "print(json.dumps([ob.WEB_DIR, ob.HIST_DIR, ob.LOG_DIR, ob.TH_FILE, ui_lang.LANG_FILE]))")
            web, hist, logs, th, lang = run_frozen(res, la, code)
            d = os.path.join(la, "KiyoObservatory")
            self.assertEqual(web, os.path.join(res, "web"))
            self.assertEqual([hist, logs, th, lang], [os.path.join(d, "history"), os.path.join(d, "agent_logs"),
                                                      os.path.join(d, "thresholds.json"), os.path.join(d, "history", "ui_lang.txt")])


class BrowserTest(unittest.TestCase):
    def setUp(self):
        import observatory as ob
        self.ob = ob
        self.tmp = tempfile.TemporaryDirectory()
        self.env = {k: os.environ.get(k) for k in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA")}
        for k in self.env:   # 本物の Program Files を見ないように、空のフォルダーへ向ける
            os.environ[k] = os.path.join(self.tmp.name, k)

    def tearDown(self):
        for k, v in self.env.items():
            if v is None: os.environ.pop(k, None)
            else: os.environ[k] = v
        self.tmp.cleanup()

    def put(self, var, *rel):
        p = os.path.join(os.environ[var], *rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "w").close()
        return p

    def test_none(self):
        self.assertIsNone(self.ob.find_app_browser())

    def test_edge_when_no_chrome(self):
        exe = self.put("ProgramFiles(x86)", "Microsoft", "Edge", "Application", "msedge.exe")
        name, got, prof = self.ob.find_app_browser()
        self.assertEqual((name, got), ("Edge", exe))
        self.assertTrue(prof.endswith("edge-profile"))

    def test_chrome_first(self):
        self.put("ProgramFiles(x86)", "Microsoft", "Edge", "Application", "msedge.exe")
        exe = self.put("LOCALAPPDATA", "Google", "Chrome", "Application", "chrome.exe")
        name, got, prof = self.ob.find_app_browser()
        self.assertEqual((name, got), ("Chrome", exe))
        self.assertTrue(prof.endswith("chrome-profile"))


if __name__ == "__main__":
    unittest.main()
