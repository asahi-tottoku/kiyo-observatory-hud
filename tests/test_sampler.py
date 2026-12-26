"""値を取る係（observatory.sampler・procsnap・前面アプリ）の決まりを確かめる（py -m unittest tests.test_sampler）。"""
import os
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import collectors  # noqa: E402
import observatory as ob  # noqa: E402
import procsnap  # noqa: E402


class SamplerTest(unittest.TestCase):
    def test_rate32_wraps(self):
        """32 ビットの回数が一周しても、0 や巨大な値にならない"""
        self.assertEqual(ob._rate32(50, 2**32 - 50, 0.5), 200)
        self.assertEqual(ob._rate32(150, 50, 0.5), 200)

    @unittest.skipUnless(sys.platform == "win32", "Windows だけ")
    def test_cpu_stats_moves(self):
        a = procsnap.cpu_stats(); time.sleep(0.3); b = procsnap.cpu_stats()
        for k in ("ctx_switches", "interrupts", "syscalls"):
            d = (getattr(b, k) - getattr(a, k)) & 0xFFFFFFFF
            self.assertTrue(0 < d < 2**30, k)

    def test_no_psutil_cpu_stats_on_windows(self):
        """psutil.cpu_stats() は Windows で Python ごと落ちることがあるので呼ばない"""
        with mock.patch.object(sys, "platform", "win32"), mock.patch.object(ob.psutil, "cpu_stats", side_effect=AssertionError):
            ob._cpu_stats()

    def test_sampler_restarts(self):
        """1 回失敗しても止まらず、同じ失敗は記録を 1 行にする"""
        class Stop(BaseException): pass
        logs = []
        with mock.patch.object(ob, "_sample_loop", side_effect=[OSError("x"), OSError("x"), Stop]), \
                mock.patch.object(ob.time, "sleep"), mock.patch.object(ob, "stop_log", logs.append):
            with self.assertRaises(Stop): ob.sampler()
        self.assertEqual(len(logs), 1)

    @unittest.skipUnless(sys.platform == "win32", "Windows だけ")
    def test_foreground_skips_sleep(self):
        """32: スリープで見ていなかった間は、使っていた時間の帯に入れない"""
        now = time.time()
        fg = {"since": now - 900, "cur": "a.exe", "start": now - 800, "totals": {}, "bands": [], "last": now - 600, "seen": now - 600}
        with mock.patch.object(collectors, "_fg", fg), mock.patch.object(collectors.psutil, "Process") as P:
            P.return_value.name.return_value = "a.exe"
            with mock.patch.object(collectors.ctypes.windll.user32, "GetForegroundWindow", return_value=1), \
                    mock.patch.object(collectors.wt, "DWORD", return_value=mock.Mock(value=5)), \
                    mock.patch.object(collectors.ctypes, "byref"), \
                    mock.patch.object(collectors.ctypes.windll.user32, "GetWindowThreadProcessId"):
                collectors.fg_tick()
        self.assertEqual([[round(now - b[0]), round(now - b[1])] for b in fg["bands"]], [[800, 600]])
        self.assertAlmostEqual(fg["start"], now, delta=2)


if __name__ == "__main__":
    unittest.main()
