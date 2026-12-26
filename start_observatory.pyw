"""KIYO // OBSERVATORY を、黒い窓を出さずに起動する（ダブルクリックで pythonw が動く）。

止めるときは、画面の左端のメニュー（M キー）の一番下「OBSERVATORY を終了する」。
すでに動いているときは、窓だけ開き直す。
psutil が入っていないときは知らせの窓を出す（そのときは start_observatory.bat を一度使うと入る）。
困ったとき（中で何が起きているか見たいとき）は、今までどおり start_observatory.bat で起動する。
"""
import os
import sys

FROZEN = getattr(sys, "frozen", False)   # exe（tools/build_exe.py）でも、この同じファイルから始まる
if FROZEN:   # 裏の PowerShell とブラウザが作業フォルダーを引き継ぐので、exe の場所から離れる（終了の直後でも exe のフォルダーを消せるように）
    try: os.chdir(os.path.expanduser("~"))
    except OSError: pass
else:
    HERE = os.path.dirname(os.path.abspath(__file__))
    os.chdir(HERE)
    sys.path.insert(0, HERE)
from ui_lang import t  # noqa: E402  （画面で選んだ言語。前の起動で覚えたもの）


def notify(msg):
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, msg, "KIYO // OBSERVATORY", 0x30)
    except Exception:
        pass


try:
    import psutil  # noqa: F401  （無ければ下で知らせる）
except ImportError:
    notify(t("psutil が入っていません。\nstart_observatory.bat を一度ダブルクリックすると自動で入ります。"))
    sys.exit(1)

try:
    import observatory
    observatory.main()
except SystemExit:
    raise
except Exception as e:   # 黒い窓が無いので、思わぬ失敗も知らせの窓で見せる
    err = f"{type(e).__name__}: {e}"
    notify(t("起動できませんでした:\n{err}", err=err) if FROZEN else t("起動できませんでした:\n{err}\n\nstart_observatory.bat で起動すると詳しい様子が見えます。", err=err))
    sys.exit(1)
