"""終わるときに、常駐の PowerShell を残さないことを確かめる（py -m unittest tests.test_stop）。"""
import os
import sys
import threading
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import collectors as co  # noqa: E402


@unittest.skipUnless(sys.platform == "win32", "Windows だけ")
class StopTest(unittest.TestCase):
    def setUp(self):
        co._ps_run.update(proc=None, stop=False)

    def tearDown(self):
        co.stop()
        co._ps_run.update(proc=None, stop=False)

    def test_stop_kills_powershell(self):
        threading.Thread(target=co.ps_watch, daemon=True).start()
        end = time.time() + 10
        while co._ps_run["proc"] is None and time.time() < end:
            time.sleep(0.05)
        proc = co._ps_run["proc"]
        self.assertIsNotNone(proc)
        self.assertIsNone(proc.poll())   # 動いている
        co.stop()
        self.assertIsNotNone(proc.poll())   # 止まった

    def test_no_start_after_stop(self):
        co.stop()
        co.ps_watch()   # すぐ戻る（起動しない）
        self.assertIsNone(co._ps_run["proc"])

    def test_stop_twice_is_safe(self):
        co.stop()
        co.stop()


if __name__ == "__main__":
    unittest.main()
