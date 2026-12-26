"""読むもの（web/・thresholds.json の既定）と、書くもの（history/・agent_logs/・ブラウザの設定）の置き場。

- ふだん（py observatory.py・start_observatory.pyw）: どちらもこのフォルダー。今までと同じ。
- exe にしたとき（PyInstaller。sys.frozen が立つ）: 読むものは exe に同梱したフォルダー（sys._MEIPASS）、
  書くものは %LOCALAPPDATA%\\KiyoObservatory\\。exe の置き場所は書き込めないことがある（Program Files など）ため。
段階2（exe 化）の下ごしらえ（2026-12-17。検討は 段階2_exe化の検討.md）。psutil を読み込まない（ui_lang.py から使う）。
"""
import os
import shutil
import sys

FROZEN = bool(getattr(sys, "frozen", False))
SRC = os.path.dirname(os.path.abspath(__file__))
RES = getattr(sys, "_MEIPASS", SRC) if FROZEN else SRC
DATA = os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "KiyoObservatory") if FROZEN else SRC


def res(*p):
    """同梱の読むだけのもの。"""
    return os.path.join(RES, *p)


def data(*p):
    """書くもの（その PC の記録・設定）。"""
    return os.path.join(DATA, *p)


def seed(name):
    """exe のとき、書き換えてよい設定ファイル（thresholds.json）の既定を、初回だけ書く置き場へ写す。
    ふだんは同じ場所なので何もしない。写せなくても、呼ぶ側は既定の値で動く。"""
    dst = data(name)
    if RES == DATA or os.path.exists(dst):
        return
    try:
        os.makedirs(DATA, exist_ok=True)
        shutil.copyfile(res(name), dst)
    except OSError:
        pass
