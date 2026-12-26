"""Python 側の文（トレイ・知らせの窓・黒い窓）の言語（2026-12-09 作者「Python 側も英語に」）。

画面の言語の設定はブラウザ（localStorage）にあるので、画面は /stream?lang=en のように言語を伝え、
ここで覚えて history/ui_lang.txt に書く。次の起動では、画面が開く前の文（起動・ポート使用中など）もその言語で出す。
日本語の文そのものを鍵にして EN から引く（web/core/i18n.js と同じ決まり。表に無ければ日本語のまま）。
psutil を読み込まない（start_observatory.pyw が psutil の有無を知らせる前に使う）。
"""
import os

import paths

LANG_FILE = paths.data("history", "ui_lang.txt")   # exe のときは %LOCALAPPDATA%\KiyoObservatory

EN = {
    "OBSERVATORY を開く": "Open OBSERVATORY",
    "終了": "Quit",
    "KIYO // OBSERVATORY（右クリックで開く・終了）": "KIYO // OBSERVATORY (right-click to open or quit)",
    "停止します": "Stopping",
    "停止しました": "Stopped",
    "KIYO // OBSERVATORY v4  起動  {url}": "KIYO // OBSERVATORY v4  started  {url}",
    "止めるときは画面のメニューの「終了」か、この窓で Ctrl+C": "To stop: Quit in the on-screen menu, or Ctrl+C in this window",
    "{name} を開けなかったので、既定のブラウザで開きます:": "Could not open {name}, using the default browser:",
    "トレイのアイコンを作れませんでした:": "Could not create the tray icon:",
    "ポート {port} はほかのアプリが使っています。  {cmd} --port 8770  のように別の番号で起動してください。":
        "Port {port} is used by another app. Start with another number, e.g.  {cmd} --port 8770",
    "--port のあとに番号を書いてください（例: --port 8770）": "Put a number after --port (e.g. --port 8770)",
    "psutil が入っていません。  py -m pip install psutil  を実行してください。":
        "psutil is not installed. Run  py -m pip install psutil",
    "psutil が入っていません。\nstart_observatory.bat を一度ダブルクリックすると自動で入ります。":
        "psutil is not installed.\nDouble-click start_observatory.bat once to install it automatically.",
    "起動できませんでした:\n{err}\n\nstart_observatory.bat で起動すると詳しい様子が見えます。":
        "Could not start:\n{err}\n\nStart with start_observatory.bat to see the details.",
    "起動できませんでした:\n{err}": "Could not start:\n{err}",
    "待ち受けの番号（既定 8766）": "port to listen on (default 8766)",
    "窓を自動で開かない": "do not open the window automatically",
    "Chrome の専用の窓でなく、いつものブラウザで開く": "open in the usual browser instead of a dedicated Chrome window",
    "トレイのアイコンを出さない": "do not show the tray icon",
}

_cur = {"v": None}


def get():
    """今の言語（'ja' か 'en'）。初めて呼ばれたときだけファイルを読む。"""
    if _cur["v"] is None:
        try:
            with open(LANG_FILE, encoding="utf-8") as f: v = f.read().strip()
        except OSError:
            v = "ja"
        _cur["v"] = v if v in ("ja", "en") else "ja"
    return _cur["v"]


def set_lang(v):
    """画面から伝えられた言語を覚える。変わったときだけファイルに書き、True を返す。知らない値は無視する。"""
    if v not in ("ja", "en") or v == get():
        return False
    _cur["v"] = v
    try:
        os.makedirs(os.path.dirname(LANG_FILE), exist_ok=True)
        with open(LANG_FILE, "w", encoding="utf-8") as f: f.write(v)
    except OSError:
        pass   # 書けなくても、この起動の間は覚えている
    return True


def t(ja, **kw):
    s = EN.get(ja, ja) if get() == "en" else ja
    for k, v in kw.items(): s = s.replace("{" + k + "}", str(v))
    return s
