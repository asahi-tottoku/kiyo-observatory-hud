"""KIYO // OBSERVATORY  ― 追加の実測データ（v4.1）。どれもこの PC の中だけで取り、外へは送らない。

28/29 Claude Code の実際の使用量 … ~/.claude/projects の会話記録（*.jsonl）から、数（トークン・モデル・時刻）だけを読む。
                                    会話の中身は読み捨てて、どこにも渡さない。
30/31 自分のアプリの稼働・待ち受けポート … アプリ一覧.md のフォルダと、プロセスのコマンドライン／作業フォルダを照らし合わせる
32    前面のアプリ … いま前面にあるウィンドウのプロセス名（ウィンドウのタイトルは私的な内容が出るので取らない）
33/34/37 ディスクの応答時間・確定済みメモリ・GPU … Windows の性能カウンター（PDH）
35/36 スリープ・復帰・起動とUSB … イベントログと、いまつながっている USB 機器（PowerShell を1つ常駐させる）
38    温度・ファン … LibreHardwareMonitor のローカル Web サーバー（http://127.0.0.1:8085/data.json）。動いていなければ「未取得」
"""
import atexit, ctypes, ctypes.wintypes as wt, json, os, re, subprocess, sys, threading, time, urllib.request
from datetime import datetime

import psutil

import claude_activity as act
import procsnap

IS_WIN = sys.platform == "win32"
HOME = os.path.expanduser("~")
APP_LIST = os.path.join(HOME, "claude-tools", "アプリ一覧.md")
PROJ_DIR = os.path.join(HOME, ".claude", "projects")
LHM_URL = "http://127.0.0.1:8085/data.json"

extra = {}            # 画面へ送るまとめ（キーごとにスレッドが差し替える）
_lock = threading.Lock()


def put(key, value):
    with _lock: extra[key] = value


def snapshot():
    with _lock: return dict(extra)


def _loop(fn, every, name):
    def run():
        while True:
            try: fn()
            except Exception as e: put(name + "_err", f"{type(e).__name__}: {e}"[:200])
            time.sleep(every)
    threading.Thread(target=run, daemon=True, name=name).start()


# ---------------------------------------------------------------- PDH（性能カウンター）
class _VAL(ctypes.Structure): _fields_ = [("CStatus", wt.DWORD), ("value", ctypes.c_double)]   # PDH_FMT_COUNTERVALUE
class _ITEM(ctypes.Structure): _fields_ = [("name", ctypes.c_wchar_p), ("v", _VAL)]             # PDH_FMT_COUNTERVALUE_ITEM_W


class _PdhQuery:
    """ワイルドカード（*）付きのカウンターも配列で読める、最小の PDH ラッパー。"""
    FMT = 0x00000200 | 0x00008000   # PDH_FMT_DOUBLE | PDH_FMT_NOCAP100
    ITEM = _ITEM

    def __init__(self, paths):
        self.pdh = ctypes.WinDLL("pdh")
        self.q = wt.HANDLE(); self.pdh.PdhOpenQueryW(None, None, ctypes.byref(self.q))
        self.h = {}
        for key, p in paths.items():
            h = wt.HANDLE()
            if self.pdh.PdhAddEnglishCounterW(self.q, p, None, ctypes.byref(h)) == 0: self.h[key] = h
        self.pdh.PdhCollectQueryData(self.q)

    def read(self):
        self.pdh.PdhCollectQueryData(self.q)
        out = {}
        for key, h in self.h.items():
            size, count = wt.DWORD(0), wt.DWORD(0)
            self.pdh.PdhGetFormattedCounterArrayW(h, self.FMT, ctypes.byref(size), ctypes.byref(count), None)
            if not size.value: out[key] = []; continue
            buf = (ctypes.c_byte * size.value)()
            if self.pdh.PdhGetFormattedCounterArrayW(h, self.FMT, ctypes.byref(size), ctypes.byref(count), buf) != 0: out[key] = []; continue
            arr = ctypes.cast(buf, ctypes.POINTER(self.ITEM))
            out[key] = [(arr[i].name, arr[i].v.value) for i in range(count.value) if arr[i].v.CStatus in (0, 1)]
        return out


_pdh = None
_priv_top = []


def set_private_top(items):
    global _priv_top
    _priv_top = items


_PIDRE = re.compile(r"pid_(\d+)_.*engtype_(\w+)", re.I)


def pdh_tick():
    """33 ディスク応答・待ち行列 / 34 確定済みメモリ・ページフォールト / 37 GPU（1秒ごと）"""
    global _pdh
    if _pdh is None:
        _pdh = _PdhQuery({
            "lat": r"\PhysicalDisk(_Total)\Avg. Disk sec/Transfer", "rlat": r"\PhysicalDisk(_Total)\Avg. Disk sec/Read",
            "wlat": r"\PhysicalDisk(_Total)\Avg. Disk sec/Write", "queue": r"\PhysicalDisk(_Total)\Current Disk Queue Length",
            "busy": r"\PhysicalDisk(_Total)\% Idle Time",
            "commit": r"\Memory\Committed Bytes", "limit": r"\Memory\Commit Limit", "pf": r"\Memory\Page Faults/sec",
            "hard": r"\Memory\Pages/sec", "swap": r"\Paging File(_Total)\% Usage", "threads": r"\System\Threads",
            "gpu": r"\GPU Engine(*)\Utilization Percentage", "gshared": r"\GPU Adapter Memory(*)\Shared Usage",
            "gded": r"\GPU Adapter Memory(*)\Dedicated Usage",
        })
    r = _pdh.read()
    one = lambda k: (r.get(k) or [(None, 0.0)])[0][1]
    put("disk2", {"lat_ms": round(one("lat") * 1000, 2), "r_ms": round(one("rlat") * 1000, 2), "w_ms": round(one("wlat") * 1000, 2),
                  "queue": round(one("queue"), 2), "busy": round(max(0.0, 100 - one("busy")), 1)})
    th = r.get("threads")   # 08 スレッドの合計（observatory.py が使う）。読めないときは None（画面は「--」。0 と実測のように見せない）
    put("threads", int(th[0][1]) if th else None)
    sw = r.get("swap")   # 21 スワップの使用率（observatory.py が使う）
    put("swap_pct", sw[0][1] if sw else None)
    # 34: 確定済みを押し上げているプロセス（プライベートメモリの上位。数えるのは observatory.py のプロセス一覧）
    top = _priv_top
    put("commit", {"used": round(one("commit") / 1e9, 2), "limit": round(one("limit") / 1e9, 2), "pf": round(one("pf")), "hard": round(one("hard")),
                   "top": [{"name": n, "gb": round(v / 1e9, 2)} for n, v in top]})
    # 37: GPU。エンジンの種類ごとに合計し、いちばん高い種類を使用率とする（タスクマネージャーと同じ考え方）
    by_type, by_pid = {}, {}
    for name, v in r.get("gpu", []):
        m = _PIDRE.search(name or "")
        if not m: continue
        pid, et = int(m.group(1)), m.group(2).lower()
        by_type[et] = by_type.get(et, 0.0) + v; by_pid[pid] = by_pid.get(pid, 0.0) + v
    procs = []
    for pid, v in sorted(by_pid.items(), key=lambda x: -x[1])[:5]:
        if v < 0.5: continue
        try: procs.append({"name": psutil.Process(pid).name(), "pct": round(v, 1)})
        except psutil.Error: pass
    put("gpu", {"pct": round(min(100.0, max(by_type.values()) if by_type else 0.0), 1), "engines": {k: round(min(100.0, v), 1) for k, v in by_type.items()},
                "shared_gb": round(sum(v for _, v in r.get("gshared", [])) / 1e9, 2), "ded_gb": round(sum(v for _, v in r.get("gded", [])) / 1e9, 2), "top": procs})


# ---------------------------------------------------------------- 32 前面のアプリ
_fg = {"since": time.time(), "cur": None, "start": 0.0, "totals": {}, "bands": [], "last": time.time(), "seen": 0.0}


def fg_tick():
    if not IS_WIN: return
    u = ctypes.windll.user32
    hwnd = u.GetForegroundWindow(); pid = wt.DWORD()
    u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    if not hwnd or not pid.value:   # 画面ロック中など。合計には数えない。起動してすぐロック中でも bands・totals を必ず入れる（無いと 32 が描けない）
        put("fg", {"since": _fg["since"], "bands": [], "totals": [], **(extra.get("fg") or {}), "cur": "（ロック中 / 前面なし）", "cur_s": 0}); _fg["last"] = time.time(); return
    try: name = psutil.Process(pid.value).name()
    except psutil.Error: name = "?"
    now = time.time()
    if _fg["cur"] is not None and now - _fg["seen"] > 10:   # ロックやスリープで見ていなかった間は、使っていた時間に入れない
        _fg["bands"].append([_fg["start"], _fg["seen"], _fg["cur"]]); _fg["cur"] = None
    _fg["seen"] = now
    if name != _fg["cur"]:
        if _fg["cur"] is not None: _fg["bands"].append([_fg["start"], now, _fg["cur"]])
        _fg["cur"], _fg["start"] = name, now
    _fg["bands"] = [b for b in _fg["bands"] if b[1] > now - 3600][-400:]
    _fg["totals"][name] = _fg["totals"].get(name, 0.0) + min(10.0, now - _fg["last"]); _fg["last"] = now   # 実際に経った時間を足す
    tot = sorted(_fg["totals"].items(), key=lambda x: -x[1])[:8]
    put("fg", {"cur": name, "cur_s": round(now - _fg["start"]), "since": _fg["since"], "totals": [{"name": n, "s": round(s)} for n, s in tot],
               "bands": [[round(a, 1), round(b, 1), n] for a, b, n in _fg["bands"]] + [[round(_fg["start"], 1), round(now, 1), name]]})


# ---------------------------------------------------------------- 30/31 自分のアプリ・待ち受けポート
def _read_apps():
    apps = []
    try:
        with open(APP_LIST, encoding="utf-8") as f:
            for line in f:
                cells = [c.strip() for c in line.strip().strip("|").split("|")]
                if len(cells) >= 3 and re.match(r"^[A-Za-z]:\\", cells[2]):
                    apps.append({"name": cells[0], "state": cells[1], "dir": os.path.normcase(cells[2].rstrip("\\"))})
    except OSError: pass
    return apps


# 作業フォルダが中にあるだけでは「アプリが動いている」と数えないもの（Claude Code・シェル・エディターなど）
NOT_APP = {"claude.exe", "powershell.exe", "pwsh.exe", "cmd.exe", "bash.exe", "conhost.exe", "openconsole.exe", "windowsterminal.exe",
           "code.exe", "git.exe", "explorer.exe", "notepad.exe", "wsl.exe", "sh.exe", "mintty.exe", "rg.exe"}


_load_procs = {}  # pid → psutil.Process（cpu_percent は前回からの差なので、同じ物を持ち続ける）
_NCPU = psutil.cpu_count() or 1


def _app_load(hit, kids):
    """アプリごとの重さ。見つけたプロセスとその子・孫を合わせた CPU%（PC全体を100%とする）とメモリ（MB、専用の確保分）。
    kids＝親の pid → 子の pid の一覧（apps_tick が 1 回の一覧から作る。children(recursive=True) は呼ぶたびに全プロセスの
    親子表を作り直し、1 回 約 27ms・5 秒ごとに約 0.2 秒かかっていた。2026-12-01）"""
    res, seen = {}, set()
    for d, pids in hit.items():
        if not pids: continue
        tree, todo, got = [], list(pids), set()
        while todo:
            pid = todo.pop()
            if pid in got: continue
            got.add(pid)
            try: tree.append(_load_procs.get(pid) or psutil.Process(pid))
            except psutil.Error: continue
            todo.extend(kids.get(pid, ()))
        cpu = mem = n = 0
        for p in tree:
            if p.pid in seen: continue  # 2つのアプリに同じ子が数えられないように
            seen.add(p.pid)
            q = _load_procs.setdefault(p.pid, p)
            try:
                with q.oneshot():
                    c = q.cpu_percent(None); mi = q.memory_info()
                cpu += c; mem += getattr(mi, "private", 0) or mi.rss; n += 1   # 両方取れたものだけ数える
            except psutil.Error: pass
        res[d] = (cpu / _NCPU, round(mem / 1048576), n)
    for pid in [k for k in _load_procs if k not in seen]: _load_procs.pop(pid, None)
    return res


# 30 の材料（コマンドラインと作業フォルダ）は、プロセスごとに覚えておき、新しいプロセスと 15 秒たったものだけ問い合わせ直す
# （全プロセスに毎回問い合わせると 5 秒ごとに約 0.3 秒かかっていた。2026-12-01）
_where = {}   # pid -> (作られた時刻, 問い合わせた時刻, [パス])
WHERE_TTL = 15.0   # 起動後に作業フォルダを移ったプロセスは、最大 15 秒遅れて見つかる


def _where_of(pid, ct, now):
    c = _where.get(pid)
    if c and c[0] == ct and now - c[1] < WHERE_TTL: return c[2]
    try:
        p = psutil.Process(pid)
        with p.oneshot():
            try: cl = p.cmdline() or []
            except psutil.Error: cl = []
            try: cwd = p.cwd()
            except psutil.Error: cwd = None
    except psutil.Error: cl, cwd = [], None
    where = [os.path.normcase(x) for x in cl if x and (":\\" in x or ":/" in x)]
    if cwd: where.append(os.path.normcase(cwd))
    _where[pid] = (ct, now, where)
    return where


def apps_tick():
    apps = _read_apps(); hit = {a["dir"]: [] for a in apps}; now = time.time(); seen = set(); kids = {}; cts = {}; pairs = []
    # 名前・親・作られた時刻は 1 回の問い合わせでまとめて（procsnap。使えなければ psutil）
    rows = procsnap.snapshot() or psutil.process_iter(["pid", "name", "create_time", "ppid"], ad_value=None)
    for p in rows:
        info = getattr(p, "info", None) or {}
        pid = p.pid; seen.add(pid)
        pp = info.get("ppid"); cts[pid] = info.get("create_time")
        if pp and pp != pid: pairs.append((pp, pid))
        if (info.get("name") or "").lower() in NOT_APP or pid in (0, 4): continue
        where = _where_of(pid, info.get("create_time"), now)
        for d in hit:
            if any(w == d or w.startswith(d + os.sep) for w in where): hit[d].append(pid); break
    for pid in [k for k in _where if k not in seen]: _where.pop(pid, None)
    # 親の番号が使い回されていることがあるので、親より前に作られた子は入れない（psutil の children() と同じ）
    for pp, pid in pairs:
        a, b = cts.get(pp), cts.get(pid)
        if pp in cts and not (a and b and b < a): kids.setdefault(pp, []).append(pid)
    listen = {}
    try:
        for c in psutil.net_connections(kind="inet"):
            if c.status == "LISTEN" and c.laddr: listen.setdefault(c.laddr.port, []).append((c.laddr.ip, c.pid))
    except psutil.AccessDenied: pass
    pid_app = {pid: a["name"] for a in apps for pid in hit[a["dir"]]}
    ports = []
    for port, socks in sorted(listen.items()):
        pids = sorted({pid for _, pid in socks if pid})
        names = []
        for pid in pids:
            try: names.append(psutil.Process(pid).name())
            except psutil.Error: names.append(f"pid{pid}")
        ips = sorted({ip for ip, _ in socks})
        local = all(ip.startswith("127.") or ip == "::1" for ip in ips)
        ports.append({"port": port, "names": names, "apps": sorted({pid_app[p] for p in pids if p in pid_app}), "local": local,
                      "ips": ips[:3], "clash": len(pids) > 1})
    out = []
    load = _app_load(hit, kids)
    for a in apps:
        pids = hit[a["dir"]]
        aports = sorted({p["port"] for p in ports if a["name"] in p["apps"]})
        cpu, mb, n = load.get(a["dir"], (0.0, 0, len(pids)))
        n = max(n, len(pids))   # 権限が無くて数えられなくても、見つけた数より少なくしない（動いているのに ×0 にしない）
        out.append({"name": a["name"], "state": a["state"], "running": bool(pids), "n": n, "ports": aports[:4],
                    "cpu": round(cpu, 1), "mb": mb})
    put("apps", {"apps": out, "ok": bool(apps)})
    # 31 は自分のアプリのポートと、外からも届く待ち受けを上に出す
    ports.sort(key=lambda p: (not p["apps"], p["local"], p["port"]))
    put("ports", ports[:60])


# ---------------------------------------------------------------- 28/29 Claude Code の使用量
_cl = {"files": {}, "rows": [], "day": None, "subs": {}, "scan": 0.0}
CL_SCAN_EVERY = 15.0   # 会話記録のフォルダー全体（約1000ファイル、1回 20〜50ms）を見直す間隔。その間は今日の分だけ stat する（2026-12-02）
_TS = lambda s: datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def _jsonl_files():
    """projects/*/*.jsonl と projects/*/*/subagents/*.jsonl の (パス, stat)。
    glob と 1 つずつの os.stat だと 2.5 秒ごとに約 0.2 秒かかっていた（約 1000 ファイル）。scandir は Windows では
    一覧を読むときに大きさと時刻も一緒に返すので、ファイルごとの問い合わせが要らない（2026-12-01）"""
    top, subs = [], []
    try:
        with os.scandir(PROJ_DIR) as it: projs = [e for e in it if e.is_dir()]
    except OSError: return []
    for pd in projs:
        try:
            with os.scandir(pd.path) as it: ents = list(it)
        except OSError: continue
        for e in ents:
            try:
                if e.is_file() and e.name.endswith(".jsonl"): top.append((e.path, e.stat()))
                elif e.is_dir():
                    try: sub = os.scandir(os.path.join(e.path, "subagents"))
                    except OSError: continue   # subagents が無い（ほとんどの会話）
                    with sub:
                        for f in sub:
                            if f.name.endswith(".jsonl") and f.is_file(): subs.append((f.path, f.stat()))
            except OSError: continue
    return top + subs


def claude_tick():
    if not os.path.isdir(PROJ_DIR): put("claude", {"ok": False}); return
    now = time.time(); day0 = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    if _cl["day"] != day0: _cl.update(files={}, rows=[], day=day0, subs={}, scan=0.0)
    if now - _cl["scan"] >= CL_SCAN_EVERY:   # 新しい会話を見つける（15秒ごと）
        _cl["scan"] = now; listing = _jsonl_files()
    else:   # その間は、今日の分として覚えているファイルだけ見る
        listing = []
        for p, f in list(_cl["files"].items()):
            try: listing.append((p, os.stat(p)))
            except OSError: continue
            # 2分以内に書かれた親の会話は、subagents/ だけ見て新しく起きた子をすぐ拾う（全体の見直しを待つと最大15秒遅れる）
            if f["sub"] or now - listing[-1][1].st_mtime > 120: continue
            try: sub = os.scandir(os.path.join(p[:-6], "subagents"))   # <会話>.jsonl → <会話>/subagents
            except OSError: continue
            with sub:
                for e in sub:
                    try:
                        if e.name.endswith(".jsonl") and e.path not in _cl["files"] and e.is_file(): listing.append((e.path, e.stat()))
                    except OSError: pass
    for path, st in listing:
        if st.st_mtime < day0: continue
        f = _cl["files"].setdefault(path, {"off": 0, "ids": set(), "proj": None, "sub": "subagents" in path, "model": None, "mtime": 0, "first": None, "act": act.new_state()})
        f["mtime"] = st.st_mtime
        if st.st_size <= f["off"]: continue
        if f["proj"] is None:
            parts = os.path.relpath(path, PROJ_DIR).split(os.sep); f["proj"] = parts[0]   # 作業フォルダの名前。画面へはアプリ名に直してから送る
        if f["sub"]: act.read_meta(path, f["act"])   # 子の係の種類と、終わったかだけ
        with open(path, "rb") as fh:
            fh.seek(f["off"]); chunk = fh.read(st.st_size - f["off"])
        end = chunk.rfind(b"\n")
        if end < 0: continue
        f["off"] += end + 1
        for line in chunk[:end].split(b"\n"):
            # 失敗の印。引用符がそのままの '"is_error":true' は JSON の骨組みにしか現れない（中身の文字列の中なら \" になる）
            if b'"is_error":true' in line or b'"is_error": true' in line: act.scan_error_line(line, f["act"])
            if b'"usage"' not in line: continue
            try: d = json.loads(line)
            except ValueError: continue
            if d.get("type") != "assistant": continue
            act.scan_assistant(d, f["act"])   # 道具の名前と時刻だけ（道具への入力は読まない）
            m = d.get("message") or {}; u = m.get("usage") or {}; mid = m.get("id") or d.get("requestId")
            if not u or mid in f["ids"]: continue
            f["ids"].add(mid)
            try: ts = _TS(d["timestamp"])
            except (KeyError, ValueError): continue
            if f["first"] is None: f["first"] = ts
            model = m.get("model") or "?"; f["model"] = model
            if ts < day0: continue
            f["act"]["tok"].append((ts, u.get("output_tokens", 0)))
            _cl["rows"].append((ts, model, u.get("input_tokens", 0), u.get("output_tokens", 0), u.get("cache_read_input_tokens", 0),
                                u.get("cache_creation_input_tokens", 0), f["proj"], f["sub"], path))
        del chunk   # 中身は保持しない
    # 子の「終わったか」は、記録が増えなくても変わるので読み直す（小さなファイル）
    for path, f in _cl["files"].items():
        if f["sub"] and not (f["act"]["meta"] or {}).get("finished") and now - f["mtime"] < 600: act.read_meta(path, f["act"])
    apps = _read_apps()
    a41, sess = act.build(_cl["files"], now, apps)
    put("claude_act", a41); put("claude_sess", sess)
    rows = _cl["rows"]
    fam = lambda m: next((k for k in ("opus", "sonnet", "haiku", "fable") if k in m.lower()), "other")
    models = {}
    for ts, m, i, o, cr, cc, *_ in rows:
        a = models.setdefault(fam(m), {"in": 0, "out": 0, "cr": 0, "cc": 0, "req": 0})
        a["in"] += i; a["out"] += o; a["cr"] += cr; a["cc"] += cc; a["req"] += 1
    # 5分ごとの帯（直近3時間）：モデルごとの出力トークンと全体の読み込み
    buckets = {}
    for ts, m, i, o, cr, cc, *_ in rows:
        if ts < now - 3 * 3600: continue
        b = buckets.setdefault(int(ts // 300) * 300, {})
        k = fam(m); b[k] = b.get(k, 0) + o; b["_read"] = b.get("_read", 0) + i + cr + cc
    # 動いている会話（2分以内に書き込み）と、その子
    active, subs_today = [], {}
    for path, f in _cl["files"].items():
        if f["sub"] and f["first"] and f["first"] >= day0: subs_today[fam(f["model"] or "")] = subs_today.get(fam(f["model"] or ""), 0) + 1
    for path, f in _cl["files"].items():
        if f["sub"] or now - f["mtime"] > 120: continue
        sid = os.path.splitext(os.path.basename(path))[0]
        kids = [g for p2, g in _cl["files"].items() if g["sub"] and (os.sep + sid + os.sep) in p2]
        recent = sum(r[3] for r in rows if r[8] == path and r[0] > now - 600)
        active.append({"app": act.app_name(f["proj"] or "", apps), "model": fam(f["model"] or ""), "out10m": recent, "kids": len(kids),
                       "kids_live": [fam(g["model"] or "") for g in kids if now - g["mtime"] < 60], "idle": round(now - f["mtime"])})
    active.sort(key=lambda a: a["idle"])
    put("claude", {"ok": True, "day0": day0, "models": models, "buckets": sorted([[k, v] for k, v in buckets.items()]), "active": active[:8],
                   "subs_today": subs_today, "sessions_today": sum(1 for f in _cl["files"].values() if not f["sub"] and f["first"] and f["first"] >= day0)})


# ---------------------------------------------------------------- 35/36 イベントログ・USB（PowerShell を1つ常駐）
PS_SCRIPT = r"""
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ep = [datetime]'1970-01-01'
$n = 0
$owner = [int]$env:KIYO_OWNER_PID
# 機器の一覧を取るのは重い（1回 数秒）ので、抜き差しの知らせ（Win32_DeviceChangeEvent）が来たときと、60秒おきだけにする
Register-CimIndicationEvent -ClassName Win32_DeviceChangeEvent -SourceIdentifier kiyoDev | Out-Null
while ($owner -and (Get-Process -Id $owner -ErrorAction SilentlyContinue)) {   # observatory.py が終わったら自分も終わる
  if ($n -gt 0) {
    $e = Wait-Event -SourceIdentifier kiyoDev -Timeout 60
    if ($e) { Start-Sleep -Milliseconds 1500; Get-Event -SourceIdentifier kiyoDev -ErrorAction SilentlyContinue | Remove-Event }
  }
  $o = @{}
  $o.usb = @(Get-CimInstance Win32_PnPEntity -Filter "PNPDeviceID LIKE 'USB%' OR PNPDeviceID LIKE 'USBSTOR%' OR PNPDeviceID LIKE 'HID%'" |
    Where-Object { $_.Present -ne $false -and $_.Name -and $_.Name -notmatch 'Hub|Root|Host Controller|Composite|ハブ|ホスト コントローラー|複合' -and $_.PNPDeviceID -match '^(USB|USBSTOR)\\' } |
    ForEach-Object { @{ id = $_.PNPDeviceID; name = $_.Name; cls = $_.PNPClass } })
  # イベントログ（起動・スリープなど）も同じ間隔で取り直す
  $o.ev = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Id = 1, 12, 13, 41, 42, 6008; StartTime = (Get-Date).AddDays(-7) } -MaxEvents 80 |
      Where-Object { $_.Id -ne 1 -or $_.ProviderName -eq 'Microsoft-Windows-Power-Troubleshooter' } |
      Select-Object -First 30 | ForEach-Object { @{ t = [int64](($_.TimeCreated.ToUniversalTime() - $ep).TotalSeconds); id = $_.Id; p = $_.ProviderName } })
  $o.pnp = @(Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-Kernel-PnP/Configuration'; Id = 410, 420; StartTime = (Get-Date).AddDays(-7) } -MaxEvents 400 |
      ForEach-Object { $x = [xml]$_.ToXml(); $d = ($x.Event.EventData.Data | Where-Object Name -eq 'DeviceInstanceId').'#text'
        if ($d -match '^(USB|USBSTOR)\\') { @{ t = [int64](($_.TimeCreated.ToUniversalTime() - $ep).TotalSeconds); id = $_.Id; dev = $d } } } | Select-Object -First 30)
  $o | ConvertTo-Json -Compress -Depth 4
  $n++
}
"""
EV_NAME = {12: ("起動", "boot"), 13: ("シャットダウン", "shutdown"), 42: ("スリープ", "sleep"), 1: ("復帰", "wake"),
           41: ("異常な再起動", "crash"), 6008: ("予期しない停止", "crash")}


_ps_state = {"known": None, "usb_log": [], "ev": [], "pnp": []}


POWERSHELL = os.path.join(os.environ.get("SystemRoot") or r"C:\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe")   # PATH に頼らない


_ps_run = {"proc": None, "stop": False}
_ps_lock = threading.Lock()   # 終わる途中に新しい PowerShell を起動しないため


def stop():
    """常駐の PowerShell を止める。observatory.py が終わる直前に呼ぶ（os._exit は atexit を通らないので、ここで止めないと最大 60 秒残る）。"""
    with _ps_lock:
        _ps_run["stop"], proc = True, _ps_run["proc"]
    if proc is None or proc.poll() is not None: return
    try:
        proc.kill()
        proc.wait(3)
    except (OSError, subprocess.TimeoutExpired):
        pass   # 止められなくても、PowerShell は親がいないことに気づいて 60 秒以内に自分で終わる


def ps_watch():
    """PowerShell が止まっても、10 秒おいて起動し直す。ふだんは stop() で止める。observatory.py が落ちたときは PowerShell が自分で終わる。"""
    if not IS_WIN: return
    env = dict(os.environ, KIYO_OWNER_PID=str(os.getpid()))
    while True:
        with _ps_lock:
            if _ps_run["stop"]: return
            proc = _ps_run["proc"] = subprocess.Popen([POWERSHELL, "-NoProfile", "-NonInteractive", "-Command", PS_SCRIPT], stdout=subprocess.PIPE,
                                                      stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL, creationflags=0x08000000, env=env)   # CREATE_NO_WINDOW
        _ps_read(proc)
        put("ps_ok", False)
        time.sleep(10)


def _ps_read(proc):
    S = _ps_state
    for raw in proc.stdout:
        try: d = json.loads(raw.decode("utf-8", "replace").lstrip("﻿"))
        except ValueError: continue
        usb = d.get("usb") or []
        if isinstance(usb, dict): usb = [usb]
        cur = {u["id"]: u for u in usb if isinstance(u, dict) and u.get("id")}
        now, known = time.time(), S["known"]
        if known is not None:
            for k in cur.keys() - known.keys(): S["usb_log"].append({"t": now, "kind": "in", "name": cur[k]["name"]})
            for k in known.keys() - cur.keys(): S["usb_log"].append({"t": now, "kind": "out", "name": known[k]["name"]})
        S["known"] = cur; S["usb_log"] = S["usb_log"][-30:]
        if "ev" in d:
            evs = d["ev"] if isinstance(d["ev"], list) else [d["ev"]]
            S["ev"] = [{"t": e["t"], "id": e["id"], "label": EV_NAME.get(e["id"], ("?", "other"))[0], "kind": EV_NAME.get(e["id"], ("?", "other"))[1]}
                       for e in evs if isinstance(e, dict)]
        if "pnp" in d:
            ps = d["pnp"] if isinstance(d["pnp"], list) else [d["pnp"]]
            names = {k.upper(): v["name"] for k, v in cur.items()}
            S["pnp"] = [{"t": p["t"], "kind": "start" if p["id"] == 410 else "removed", "name": names.get(p["dev"].upper(), _vidpid(p["dev"]))}
                        for p in ps if isinstance(p, dict)]
        put("ps_ok", True)
        put("power_ev", S["ev"])
        put("usb", {"now": [{"name": u["name"], "cls": u.get("cls")} for u in cur.values()][:20], "live": S["usb_log"], "hist": S["pnp"]})


def _vidpid(dev):
    m = re.search(r"VID_([0-9A-F]{4})&PID_([0-9A-F]{4})", dev, re.I)
    return f"USB {m.group(1)}:{m.group(2)}" if m else dev.split("\\")[0]


# ---------------------------------------------------------------- 38 温度・ファン（LibreHardwareMonitor）
_LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))   # プロキシを通さず、この PC の中だけに取りに行く


_lhm = {"fail": 0}


def lhm_tick():
    # LibreHardwareMonitor が動いていない間は、3秒ごとでなく約30秒ごとに試す（2026-12-02）
    if _lhm["fail"] >= 3 and _lhm["fail"] % 10:
        _lhm["fail"] += 1; return
    try:
        with _LOCAL_OPENER.open(LHM_URL, timeout=1.5) as r: tree = json.loads(r.read().decode("utf-8", "replace"))
    except Exception:
        _lhm["fail"] += 1; put("temps", {"ok": False}); return
    _lhm["fail"] = 0
    temps, fans = [], []

    def walk(node, hw):
        txt = node.get("Text", ""); val = node.get("Value", "") or ""
        kids = node.get("Children") or []
        if not kids and isinstance(val, str):
            num = re.match(r"\s*(-?[\d.,]+)", val)
            if num:
                v = float(num.group(1).replace(",", "."))
                if "°C" in val: temps.append({"hw": hw, "name": txt, "v": v})
                elif "RPM" in val: fans.append({"hw": hw, "name": txt, "v": v})
        for k in kids: walk(k, txt if node.get("ImageURL", "").find("images_icon") >= 0 or not hw else hw)

    walk(tree, "")
    put("temps", {"ok": True, "temps": temps[:24], "fans": fans[:8]})


# ---------------------------------------------------------------- 25 再起動待ち（読むだけ。何も書き換えない）
def reboot_tick():
    """Windows Update などの「再起動待ち」をレジストリから読む（5分ごと）。"""
    import winreg
    HK = winreg.HKEY_LOCAL_MACHINE
    def has_key(path):
        try: winreg.CloseKey(winreg.OpenKey(HK, path)); return True
        except OSError: return False
    reasons = []
    if has_key(r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired"): reasons.append("Windows Update")
    if has_key(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending"): reasons.append("更新の仕上げ")
    try:
        k = winreg.OpenKey(HK, r"SYSTEM\CurrentControlSet\Control\Session Manager")
        try: v, _ = winreg.QueryValueEx(k, "PendingFileRenameOperations")
        finally: winreg.CloseKey(k)
        if v: reasons.append("ファイルの置き換え待ち")
    except OSError: pass
    put("reboot", {"pending": bool(reasons), "reasons": reasons, "t": time.time()})


def start():
    """observatory.py の main から1回だけ呼ぶ。"""
    if IS_WIN:
        atexit.register(stop)   # 異常で終わるとき（os._exit を通らない）のため
        _loop(reboot_tick, 300.0, "reboot")
        _loop(pdh_tick, 1.0, "pdh")
        _loop(fg_tick, 1.0, "fg")
        threading.Thread(target=ps_watch, daemon=True, name="ps").start()
    _loop(apps_tick, 5.0, "apps")
    _loop(claude_tick, 2.5, "claude")
    _loop(lhm_tick, 3.0, "lhm")
