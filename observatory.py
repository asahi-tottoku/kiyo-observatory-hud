"""KIYO // OBSERVATORY  ― PC実データ常駐プログラム  v4

psutil で Windows の状態を読み、ローカルの HUD 画面 (http://127.0.0.1:8766) に流す。
画面は web/ フォルダ（index.html と ES モジュール）。
agent_logs/ の JSON（Claude が書き出す自己申告の記録）も画面へ渡す。

外部への送信は一切しない。待ち受けは 127.0.0.1（この PC の中だけ）。
通信先（17）は IP アドレスとポートのみ。名前解決（逆引き）もしない。
"""
import json, os, sys, time, threading, glob, webbrowser, platform, subprocess
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import ui_lang
from ui_lang import t as tt   # Python 側の文の言語（画面が /stream?lang= で伝える）

try:
    import psutil
except ImportError:
    sys.exit(tt("psutil が入っていません。  py -m pip install psutil  を実行してください。"))
import collectors
import procsnap
import paths

HOST, PORT = "127.0.0.1", 8766   # --port 番号 で変えられる
TICK = 0.5            # 取得間隔（秒）
SLOW_EVERY = 20       # ドライブ・電源: 10 秒ごと
SERVICE_SEC = 30      # サービス: 30 秒ごと（別スレッド）
# 読む・書くの置き場は paths.py（ふだんはこのフォルダー、exe のときは分かれる）
LOG_DIR = paths.data("agent_logs")
WEB_DIR = paths.res("web")
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon",
        ".mp4": "video/mp4"}  # .mp4 は SHUTTLE 2 の整備塔の開閉の動画
NCPU = psutil.cpu_count() or 1
BOOT_T = psutil.boot_time()
OS_NAME = f"{platform.system()} {platform.release()}".upper()

latest = {}
cond = threading.Condition()

# 注意・危険のしきい値（thresholds.json）。書き換えたら次の読み込みで反映する。壊れていれば既定の値
TH_FILE = paths.data("thresholds.json")   # exe のときは起動で既定を写す（paths.seed）
TH_DEFAULT = {"cpu_pct": {"warn": 70, "crit": 90}, "commit_pct": {"warn": 80, "crit": 90}, "mem_free_gb": {"warn": 2, "crit": 1},
              # 39 取り残し（推定）: 親が消えて orphan_min 分以上 / CPU を使わず idle_min 分以上で、メモリ（確定済み）が mem_mb 以上
              "stale": {"orphan_min": 60, "idle_min": 30, "mem_mb": 200}}
# 取り残しの一覧に出さないもの（Windows の土台。親がいないのが普通）
STALE_SKIP = {"system idle process", "system", "registry", "memory compression", "smss.exe", "csrss.exe", "wininit.exe", "winlogon.exe",
              "services.exe", "lsass.exe", "svchost.exe", "explorer.exe", "fontdrvhost.exe", "dwm.exe", "secure system", "lsaiso.exe"}
_th = {"mtime": None, "val": TH_DEFAULT, "err": None}


def thresholds():
    try: m = os.path.getmtime(TH_FILE)
    except OSError: _th.update(mtime=None, val=TH_DEFAULT, err=None); return _th["val"], None
    if m != _th["mtime"]:
        _th["mtime"] = m
        try:
            with open(TH_FILE, encoding="utf-8-sig") as f: raw = json.load(f)
            val = {}
            for k, d in TH_DEFAULT.items():
                r = raw.get(k) if isinstance(raw, dict) else None
                val[k] = {lv: float(r[lv]) if isinstance(r, dict) and isinstance(r.get(lv), (int, float)) else d[lv] for lv in d}
            _th.update(val=val, err=None)
        except Exception as e:
            _th.update(val=TH_DEFAULT, err=f"thresholds.json を読めません（既定の値を使用）: {type(e).__name__}")
    return _th["val"], _th["err"]
services = {"running": 0, "stopped": 0, "total": 0, "changes": [], "available": hasattr(psutil, "win_service_iter")}


def service_watcher():
    """26: Windows サービスの稼働状態と、状態が変わったもの。"""
    if not services["available"]:
        return
    prev = None
    while True:
        try:
            cur = {}
            for s in psutil.win_service_iter():
                try: cur[s.name()] = s.status()
                except Exception: pass
            run = sum(1 for v in cur.values() if v == "running")
            changes = list(services["changes"])
            if prev is not None:
                for n, st in cur.items():
                    if prev.get(n) != st:
                        changes.append({"t": time.time(), "name": n, "status": st})
            services.update(running=run, stopped=len(cur) - run, total=len(cur), changes=changes[-8:])
            prev = cur
        except Exception:
            pass
        time.sleep(SERVICE_SEC)


def rate(cur, prev, dt):
    return max(0.0, (cur - prev) / dt) if prev is not None else 0.0


PROC = {"top": [], "nodes": [], "nproc": 0, "top_io": [], "conns": [], "conn_info": {"ok": True, "local": 0},
        "spawns": [], "exits": [], "priv": [], "stale": None}
plock = threading.Lock()


def _stale(st, rows, now):
    """39 取り残し（推定）。Windows ではプロセス番号が使い回されるので、親が「別の新しいプロセス」なら親は消えたとみなす。
    どちらの判定も推定で、止める操作はしない（一覧に出すだけ）。"""
    cfg = thresholds()[0]["stale"]
    ctimes = {pid: ct for pid, _, _, ct, _, _ in rows}
    # サインインした時刻の目安 = sihost.exe（シェルの土台）が立ち上がった時刻。無ければ PC の起動時刻
    login_t = min([ct for _, n, _, ct, _, _ in rows if n.lower() == "sihost.exe"] or [BOOT_T])
    last = st.setdefault("cpu_last", {})   # pid -> (作られた時刻, CPU 時間の合計, 最後に増えた時刻)
    alive, out = set(), []
    for pid, name, ppid, ct, cpu, mem in rows:
        alive.add(pid)
        prev = last.get(pid)
        if not prev or prev[0] != ct: prev = (ct, cpu, now)          # 初めて見た（または番号の使い回し）
        elif cpu - prev[1] > 0.01: prev = (ct, cpu, now)            # CPU を使った
        last[pid] = prev
        if pid in (0, 4) or name.lower() in STALE_SKIP: continue
        age = now - ct
        pct = ctimes.get(ppid)
        # PC の起動・サインインから10分以内に立ち上がったもの（スタートアップのアプリ）は、親（userinit など）が消えるのが普通なので数えない
        orphan = bool(ppid) and (pct is None or pct > ct) and age >= cfg["orphan_min"] * 60 and ct - BOOT_T > 600 and not (0 <= ct - login_t <= 600)
        idle_s = now - prev[2]
        # 見張りを始めてからの時間しか分からないので、起動直後は idle を数えない
        idle = idle_s >= cfg["idle_min"] * 60 and mem >= cfg["mem_mb"] * 1e6
        if (orphan or idle) and mem >= 20e6:
            out.append({"pid": pid, "name": name, "mem": round(mem / 1e6), "age": int(age), "idle": int(idle_s),
                        "orphan": orphan, "still": idle})
    for pid in list(last):
        if pid not in alive: last.pop(pid, None)
    out.sort(key=lambda r: (-(r["orphan"] and r["still"]), -r["mem"]))
    return {"rows": out[:30], "n": len(out), "watch": int(now - st.setdefault("watch_t", now)), "cfg": cfg}


# ---------------------------------------------------------------- 40 長い期間の推移（history/ に1日1ファイル、7日で消す）
HIST_DIR = paths.data("history")
HIST_EVERY, HIST_KEEP_DAYS = 10, 7
_hacc = {"n": 0, "cpu": 0.0, "t0": None, "last_clean": 0}


def hist_add(s):
    """sampler から 0.5 秒ごとに呼ぶ。10 秒ぶんの CPU をならして、1行だけ書く。"""
    a = _hacc; a["n"] += 1; a["cpu"] += s["cpu"]
    if a["t0"] is None: a["t0"] = s["t"]
    if s["t"] - a["t0"] < HIST_EVERY: return
    x = s.get("x") or {}; cm = x.get("commit") or {}
    row = {"t": round(s["t"]), "cpu": round(a["cpu"] / a["n"], 1), "mem": s["mem_pct"], "free": s.get("mem_avail"),
           "commit": round(100 * cm["used"] / cm["limit"], 1) if cm.get("limit") else None,
           "top": [[p["name"], round(p["gb"] * 1000)] for p in (cm.get("top") or [])[:8]]}   # 確定済みの多いプロセス（MB）
    a.update(n=0, cpu=0.0, t0=s["t"])
    try:
        os.makedirs(HIST_DIR, exist_ok=True)
        hp = os.path.join(HIST_DIR, time.strftime("%Y-%m-%d") + ".jsonl")
        with open(hp, "ab") as f:
            # 前の行が書きかけで終わっていたら（書き込みの最中に終了したとき）改行を足し、この行まで読めなくならないようにする
            if f.tell() > 0:
                with open(hp, "rb") as r:
                    r.seek(-1, os.SEEK_END); torn = r.read(1) != b"\n"
                if torn: f.write(b"\n")
            f.write((json.dumps(row, ensure_ascii=False) + "\n").encode("utf-8"))
        if s["t"] - a["last_clean"] > 3600:   # 1時間に1回、7日より古いファイルを消す（history/ の中の日付のファイルだけ）
            a["last_clean"] = s["t"]; old = time.strftime("%Y-%m-%d", time.localtime(s["t"] - HIST_KEEP_DAYS * 86400))
            for p in glob.glob(os.path.join(HIST_DIR, "????-??-??.jsonl")):
                if os.path.basename(p)[:10] < old: os.remove(p)
    except OSError as e:
        print("history:", e)


def hist_read(hours):
    """/history?h=6 など。指定の時間ぶんを読み、多すぎれば 600 点ほどにならす。"""
    if not (hours == hours): hours = 6.0   # nan
    hours = max(0.1, min(HIST_KEEP_DAYS * 24, hours)); since = time.time() - hours * 3600
    rows = []
    for p in sorted(glob.glob(os.path.join(HIST_DIR, "????-??-??.jsonl"))):
        if os.path.basename(p)[:10] < time.strftime("%Y-%m-%d", time.localtime(since)): continue
        with open(p, encoding="utf-8") as f:
            for line in f:
                try: r = json.loads(line)
                except ValueError: continue
                if r.get("t", 0) >= since: rows.append(r)
    step = max(1, len(rows) // 600 + (1 if len(rows) % 600 else 0))
    out = []
    for i in range(0, len(rows), step):
        b = rows[i:i + step]
        avg = lambda k: (lambda v: round(sum(v) / len(v), 1) if v else None)([r[k] for r in b if r.get(k) is not None])
        mx = lambda k: (lambda v: max(v) if v else None)([r[k] for r in b if r.get(k) is not None])
        mn = lambda k: (lambda v: min(v) if v else None)([r[k] for r in b if r.get(k) is not None])
        out.append({"t": b[-1]["t"], "cpu": avg("cpu"), "cpu_max": mx("cpu"), "mem": avg("mem"), "commit": mx("commit"), "free": mn("free"), "top": b[-1].get("top", [])})
    return {"hours": hours, "rows": out, "raw": len(rows), "every": HIST_EVERY}


VIEWERS = {"n": 0, "t": time.time()}   # /stream を開いている数と、最後に変わった時刻
viewer_evt = threading.Event()
IDLE_EVERY, IDLE_GRACE = 60.0, 10.0
BUSY_EVERY = 3.0   # 見ている間も3秒に1周（2026-12-01 から 1周は約 15ms〜数十ms（procsnap）。前は psutil で 1周 約1.7〜6秒・約1コアの 70%）


def proc_worker():
    """06〜09・16〜18：プロセス一覧と通信先。Windows では1周に数秒かかることがあるので、
    0.5 秒ごとの配信（sampler）を止めないよう別のスレッドで回す。1周で失敗しても、スレッドは止めずに次の周へ進む。"""
    st = {"procs": {}, "known": None, "names": {}, "io_prev": {}, "last_proc_t": time.time(), "last_conn_t": 0.0, "conns": []}
    while True:
        t0 = time.time()
        try: _proc_round(st)
        except Exception as e: print("proc_worker:", type(e).__name__, e)
        # 画面を見ている人がいなければ（最後の人が閉じて IDLE_GRACE 秒たったら）1分に1回だけ数える。
        # 1周に数秒かかり、休まず回すと約1コアを使い続けるため。画面が開いたら viewer_evt ですぐ起きる
        idle = VIEWERS["n"] == 0 and time.time() - VIEWERS["t"] > IDLE_GRACE
        viewer_evt.wait(IDLE_EVERY if idle else max(0.5, BUSY_EVERY - (time.time() - t0)))
        viewer_evt.clear()


def _proc_round(st):
    procs, known, names, io_prev = st["procs"], st["known"], st["names"], st["io_prev"]
    last_proc_t, last_conn_t, conns = st["last_proc_t"], st["last_conn_t"], st["conns"]
    t0 = time.time()
    # 前の周から長くたっている（見ていない間の1分に1回など）と、その間の起動・終了がまとめて届き、
    # 09 LAUNCH に無い「起動の集中」が出る。だからこの周では起動・終了を知らせない（一覧の更新だけする）
    report = t0 - last_proc_t <= BUSY_EVERY * 2 + 1
    last_proc_t = t0
    rows, seen, spawns, exits, priv = [], set(), [], [], {}
    stale_rows = []   # 39 取り残し（推定）の材料
    # num_threads は取らない（Windows では1周の時間が約2倍になる。スレッドの合計は collectors の性能カウンターで取る）。
    # CPU% も cpu_percent() を呼ばず、ここで取った cpu_times の差から出す（呼ぶとプロセスごとにもう一度問い合わせて約2秒かかる）
    # 全プロセスを Windows に 1 回でまとめて問い合わせる（procsnap。約 15ms）。使えないときだけ psutil で 1 つずつ（約 2〜6 秒）
    snap = procsnap.snapshot()
    it = snap if snap is not None else psutil.process_iter(["pid", "name", "ppid", "memory_info", "io_counters", "create_time", "cpu_times"], ad_value=None)
    for p in it:
        info = getattr(p, "info", None) or {}   # 途中で消えたプロセスなどは info が欠けることがある
        pid = info.get("pid", p.pid); seen.add(pid)
        ct, cts = info.get("create_time"), info.get("cpu_times")
        c = 0.0
        if cts is not None:
            tot, prev, tn = cts.user + cts.system, procs.get(pid), time.time()
            # 番号の使い回しは作られた時刻で見分ける。時間の幅はプロセスごとに見た時刻の差（1周の長さがぶれてもずれない）
            if prev and prev[0] == ct: c = max(0.0, (tot - prev[1]) / max(1e-3, tn - prev[2]) * 100 / NCPU)
            elif ct and 0 < tn - ct < 10:   # 生まれたての（10 秒未満）プロセスは、生まれてからの平均で数える（次の周まで 0% だと、負荷の直後に別のプロセスが原因に出ていた。2026-12-04）
                c = max(0.0, min(100.0, tot / max(0.5, tn - ct) * 100 / NCPU))
            procs[pid] = (ct, tot, tn)
        name = info.get("name") or f"pid{pid}"; names[pid] = name
        mi = info.get("memory_info"); io = info.get("io_counters")
        rd = wr = 0.0
        if io:
            pr = io_prev.get(pid)
            ti = time.time()   # CPU% と同じく、プロセスごとに見た時刻の差で割る
            if pr and pr[3] == ct: dti = max(1e-3, ti - pr[2]); rd, wr = rate(io.read_bytes, pr[0], dti) / 1e6, rate(io.write_bytes, pr[1], dti) / 1e6
            io_prev[pid] = (io.read_bytes, io.write_bytes, ti, ct)   # ct: 番号の使い回しを見分ける
        if mi is not None and hasattr(mi, "private"): priv[name] = priv.get(name, 0) + mi.private   # 34 確定済みの内訳
        rows.append({"pid": pid, "name": name, "cpu": round(c, 1), "mem": round(mi.rss / 1e6, 1) if mi else 0.0,
                     "ppid": info.get("ppid"), "rd": round(rd, 3), "wr": round(wr, 3)})
        if ct and cts is not None and mi is not None:
            stale_rows.append((pid, name, info.get("ppid"), ct, cts.user + cts.system, getattr(mi, "private", mi.rss)))
        if report and known is not None and pid not in known:
            spawns.append({"pid": pid, "name": name, "ppid": info.get("ppid"), "parent": names.get(info.get("ppid") or -1, "")})
    if report and known is not None:
        exits = [{"pid": pid, "name": names.get(pid, "")} for pid in known - seen]
    for pid in list(procs):
        if pid not in seen: procs.pop(pid, None); io_prev.pop(pid, None)
    for pid in list(names):   # 消えたプロセスの名前は、次の周まで残す（起動してすぐ親が消えたときの「親 → 子」に使う）
        if pid not in seen and pid not in (known or ()): names.pop(pid)
    known = seen
    stale = _stale(st, stale_rows, t0)
    groups = {}
    for r in rows:
        if r["pid"] == 0: continue
        g = groups.setdefault(r["name"], {"pid": r["pid"], "name": r["name"], "cpu": 0.0, "mem": 0.0, "count": 0})
        g["cpu"] += r["cpu"]; g["mem"] += r["mem"]; g["count"] += 1
    top = sorted(groups.values(), key=lambda g: (-g["cpu"], -g["mem"]))[:10]
    for g in top: g["cpu"] = round(g["cpu"], 1); g["mem"] = round(g["mem"], 1)
    top_io = [r for r in sorted(rows, key=lambda r: -(r["rd"] + r["wr"])) if r["rd"] + r["wr"] > 0][:8]   # 16
    if time.time() - last_conn_t >= 2:   # 17 通信先（ESTABLISHED のみ。ループバックは数だけ数える）
        last_conn_t = time.time()
        try:
            agg, local = {}, 0
            for c in psutil.net_connections(kind="inet"):
                if not c.raddr or c.status != "ESTABLISHED" or not c.pid: continue
                ip = c.raddr.ip
                if ip.startswith("127.") or ip == "::1": local += 1; continue
                k = (c.pid, ip)
                a = agg.setdefault(k, {"pid": c.pid, "name": names.get(c.pid, f"pid{c.pid}"), "ip": ip, "ports": set(), "n": 0})
                a["ports"].add(c.raddr.port); a["n"] += 1
            # new＝前の回（2 秒前）にはどこにも無かった相手。上位 80 件で切る前の全部と比べるので、上位に入っただけの古い相手は new にならない
            ips_now, ips_prev = {a["ip"] for a in agg.values()}, st.get("ips_prev")
            st["ips_prev"] = ips_now
            conns = sorted(({**a, "ports": sorted(a["ports"])[:4], "new": ips_prev is not None and a["ip"] not in ips_prev}
                            for a in agg.values()), key=lambda a: -a["n"])[:80]
            conn_info = {"ok": True, "local": local}
        except psutil.AccessDenied:
            conns, conn_info = [], {"ok": False, "local": 0}
            st["ips_prev"] = None   # 次に取れた回は new を付けない（古い集合と比べて、まとめて new にしないため）
        with plock: PROC.update(conns=conns, conn_info=conn_info)
    conn_pids = {c["pid"] for c in conns}
    pick = {r["pid"]: r for r in sorted(rows, key=lambda r: -r["mem"])[:90]}
    for r in top_io: pick.setdefault(r["pid"], r)
    for r in rows:
        if r["pid"] in conn_pids and len(pick) < 140: pick.setdefault(r["pid"], r)
    with plock:
        PROC.update(top=top, nodes=list(pick.values()), nproc=len(rows), top_io=top_io, stale=stale,
                    priv=sorted(priv.items(), key=lambda x: -x[1])[:8])
        PROC["spawns"] += spawns; PROC["exits"] += exits   # sampler が次の配信で取り出す
    st.update(known=known, last_proc_t=last_proc_t, last_conn_t=last_conn_t, conns=conns)


def sampler():
    """0.5 秒ごとの配信。1 回の失敗（スリープの直後など）で止まると画面が固まるので、少し待って最初からやり直す。"""
    err = None
    while True:
        try: _sample_loop()
        except Exception as e:
            if repr(e) != err: err = repr(e); stop_log(f"取得をやり直します: {err[:200]}")
        time.sleep(1)


def _cpu_stats():
    return procsnap.cpu_stats() or (psutil.cpu_stats() if sys.platform != "win32" else procsnap.CpuStats(0, 0, 0, 0))


def _rate32(cur, prev, dt):
    return ((cur - prev) & 0xFFFFFFFF) / dt   # 32 ビットで一周する回数の差


def _swap(xs, vm):
    """21 スワップ。ページファイルの使用率は性能カウンターの係が取った値を使う（psutil.swap_memory() は 1 回 約 40ms かかる）。"""
    pct, limit = xs.get("swap_pct"), (xs.get("commit") or {}).get("limit")
    if pct is None or not limit:
        s = psutil.swap_memory(); return {"pct": s.percent, "used": round(s.used / 1e9, 2), "total": round(s.total / 1e9, 2)}
    total = max(0.0, limit - vm.total / 1e9)   # 確定できる上限 − 物理メモリ（psutil と同じ数え方）
    return {"pct": round(pct, 1), "used": round(total * pct / 100, 2), "total": round(total, 2)}


def _sample_loop():
    global latest
    last = {"disk": psutil.disk_io_counters(), "stats": _cpu_stats(), "nic": psutil.net_io_counters(pernic=True)}
    last_t = time.time()
    psutil.cpu_percent(percpu=True); psutil.cpu_times_percent()
    tick = 0; isup = {}
    drives, power = [], None
    while True:
        time.sleep(TICK)
        now = time.time(); dt = max(1e-3, now - last_t); last_t = now
        cores = psutil.cpu_percent(percpu=True)
        vm = psutil.virtual_memory()
        disk = psutil.disk_io_counters()
        st = _cpu_stats()
        ct = psutil.cpu_times_percent()._asdict()
        nic = psutil.net_io_counters(pernic=True)
        disk_mbs = 0.0
        if disk and last["disk"]:
            disk_mbs = rate(disk.read_bytes + disk.write_bytes, last["disk"].read_bytes + last["disk"].write_bytes, dt) / 1e6
        net_mbs = sum(rate(v.bytes_sent + v.bytes_recv, last["nic"][k].bytes_sent + last["nic"][k].bytes_recv, dt)
                      for k, v in nic.items() if k in last["nic"]) / 1e6
        kernel = {  # 19
            "ctx": _rate32(st.ctx_switches, last["stats"].ctx_switches, dt),
            "intr": _rate32(st.interrupts, last["stats"].interrupts, dt),
            "soft": _rate32(st.soft_interrupts, last["stats"].soft_interrupts, dt),   # Windows では DPC
            "sys": _rate32(st.syscalls, last["stats"].syscalls, dt),
        }
        if tick % SLOW_EVERY == 0:   # NIC が上がっているかは 10 秒ごとで足りる（1回 約5ms。2026-12-02）
            try: isup = {k: v.isup for k, v in psutil.net_if_stats().items()}
            except Exception: isup = {}
        nics = []  # 23
        for k, v in nic.items():
            p = last["nic"].get(k)
            if not p or not isup.get(k, True): continue
            nics.append({"name": k, "up": rate(v.bytes_sent, p.bytes_sent, dt) / 1e6, "down": rate(v.bytes_recv, p.bytes_recv, dt) / 1e6,
                         "total": (v.bytes_sent + v.bytes_recv) / 1e9})
        nics = sorted(nics, key=lambda n: -(n["up"] + n["down"] + n["total"] * 1e-3))[:5]
        last.update(disk=disk, stats=st, nic=nic)

        with plock:
            P = dict(PROC); PROC["spawns"], PROC["exits"] = [], []
        top, nodes, nproc, top_io = P["top"], P["nodes"], P["nproc"], P["top_io"]
        conns, conn_info, spawns, exits = P["conns"], P["conn_info"], P["spawns"], P["exits"]
        collectors.set_private_top(P["priv"])

        if tick % SLOW_EVERY == 0:   # 22 ドライブ / 24 電源
            drives = []
            for part in psutil.disk_partitions(all=False):
                if "cdrom" in part.opts or not part.fstype: continue
                try:
                    u = psutil.disk_usage(part.mountpoint)
                    drives.append({"mount": part.mountpoint, "pct": u.percent, "free": round(u.free / 1e9, 1), "total": round(u.total / 1e9, 1)})
                except Exception: pass
            drives = drives[:6]
            try:
                b = psutil.sensors_battery()
                power = None if b is None else {"pct": b.percent, "plugged": b.power_plugged,
                         "secs": b.secsleft if isinstance(b.secsleft, int) and b.secsleft > 0 else None}
            except Exception: power = None
        tick += 1
        th, th_err = thresholds()
        xs = collectors.snapshot()   # 28〜38（collectors.py）
        nthreads = xs.get("threads")   # スレッドの合計は性能カウンターから。読めないときは None（画面は「--」）

        sample = {
            "t": now, "os": OS_NAME,
            "cpu": round(sum(cores) / len(cores), 1), "cores": [round(c) for c in cores],
            "mem_used": round(vm.used / 1e9, 2), "mem_total": round(vm.total / 1e9, 2), "mem_pct": vm.percent,
            "mem_avail": round(vm.available / 1e9, 2), "th": th, "th_err": th_err,
            "disk": round(disk_mbs, 2), "net": round(net_mbs, 3),
            "nproc": nproc, "nthreads": nthreads, "top": top, "nodes": nodes, "spawns": spawns, "exits": exits,
            "top_io": top_io, "conns": conns, "conn_info": conn_info,
            "kernel": {k: round(v) for k, v in kernel.items()},
            "cputime": {k: round(v, 1) for k, v in ct.items()},
            "swap": _swap(xs, vm),
            "drives": drives, "nics": [{**n, "up": round(n["up"], 3), "down": round(n["down"], 3), "total": round(n["total"], 2)} for n in nics],
            "power": power, "uptime": int(now - BOOT_T), "stale": P.get("stale"),
            "services": {k: services[k] for k in ("available", "running", "stopped", "total", "changes")},
            "x": xs,   # 28〜38（collectors.py）
        }
        with cond:
            latest = sample; cond.notify_all()
        hist_add(sample)


def agent_sessions():
    out = []
    for path in sorted(glob.glob(os.path.join(LOG_DIR, "*.json")), key=os.path.getmtime, reverse=True)[:10]:
        try:
            with open(path, encoding="utf-8") as f: d = json.load(f)
            d["_file"] = os.path.basename(path); out.append(d)
        except Exception as e:
            out.append({"_file": os.path.basename(path), "_error": str(e)})
    return out


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def _send(self, code, ctype, body):
        self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Cache-Control", "no-store")
        self.end_headers(); self.wfile.write(body)

    def _static(self, path):
        """web/ の中のファイルだけを返す（.. などでフォルダの外へは出さない）。"""
        rel = path.split("?", 1)[0].lstrip("/") or "index.html"
        if "\\" in rel or ":" in rel:   # 共有フォルダー（\\相手\…）や別ドライブ。realpath が見に行く（＝外へ通信する）前に断る
            return self._send(404, "text/plain", b"not found")
        root = os.path.realpath(WEB_DIR)
        try:
            full = os.path.realpath(os.path.join(WEB_DIR, rel))
            inside = os.path.commonpath([root, full]) == root
        except ValueError:   # 別ドライブ（/D:/…）や変わった書き方
            inside = False
        ext = os.path.splitext(full)[1].lower() if inside else ""
        if not inside or ext not in MIME or not os.path.isfile(full):
            return self._send(404, "text/plain", b"not found")
        with open(full, "rb") as f: self._send(200, MIME[ext], f.read())

    def _host_ok(self):
        """宛先の名前（Host）が 127.0.0.1 か localhost のときだけ答える。
        外のページが自分の名前をこの PC に向け直す手口（DNS リバインディング）で、中身を読まれないようにする。"""
        host = (self.headers.get("Host") or "").strip().lower()
        port = self.server.server_address[1]
        return host in (f"127.0.0.1:{port}", f"localhost:{port}", "127.0.0.1", "localhost")

    def do_POST(self):
        """/quit だけ受け付ける（メニューの「終了」）。外のページから押させないよう、宛先の名前・送り元（Origin）・
        専用の印（X-Kiyo-Quit。付けるとブラウザは事前の問い合わせをするので、外のページからは送れない）を確かめる。"""
        port = self.server.server_address[1]
        origin_ok = (self.headers.get("Origin") or "") in (f"http://127.0.0.1:{port}", f"http://localhost:{port}")
        if not self._host_ok() or self.path != "/quit" or not origin_ok or self.headers.get("X-Kiyo-Quit") != "1":
            return self._send(403, "text/plain", b"forbidden")
        self._send(200, "text/plain; charset=utf-8", tt("停止します").encode())
        try: self.wfile.flush()
        except OSError: pass
        ua = self.headers.get("User-Agent") or ""   # ブラウザの画面か、道具（curl など）から送られたかを見分ける
        stop_log("終了: /quit（" + ("ブラウザの画面のメニュー" if "Mozilla" in ua else "道具から: " + (ua[:40] or "名前なし")) + "）")
        threading.Thread(target=self.server.shutdown, daemon=True).start()   # 返事を返してから止める

    def do_GET(self):
        if not self._host_ok():
            return self._send(403, "text/plain", b"forbidden")
        if self.path == "/ping":   # 2回目の起動のとき「もう動いているか」を確かめる
            self._send(200, "application/json", b'{"app": "kiyo-observatory"}')
        elif self.path == "/agent":
            self._send(200, "application/json; charset=utf-8", json.dumps({"sessions": agent_sessions()}, ensure_ascii=False).encode())
        elif self.path.split("?", 1)[0] == "/history":
            try: h = float(self.path.split("h=", 1)[1].split("&", 1)[0]) if "h=" in self.path else 6.0
            except ValueError: h = 6.0
            self._send(200, "application/json; charset=utf-8", json.dumps(hist_read(h), ensure_ascii=False).encode())
        elif self.path.split("?", 1)[0] == "/stream":
            q = self.path.partition("?")[2]   # 画面の言語（lang=ja / en）。トレイ・黒い窓の文をそろえる
            if "lang=" in q and ui_lang.set_lang(q.split("lang=", 1)[1].split("&", 1)[0]) and TRAY["t"]: TRAY["t"].retip()
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.send_header("Cache-Control", "no-store"); self.end_headers()
            last = None
            with plock: VIEWERS["n"] += 1; VIEWERS["t"] = time.time()
            viewer_evt.set()   # 休んでいたプロセス一覧の係をすぐ起こす
            try:
                while True:
                    with cond:
                        cond.wait(timeout=5); s = latest
                    if s is last or not s: self.wfile.write(b": ping\n\n")
                    else: self.wfile.write(b"data: " + json.dumps(s, ensure_ascii=False).encode() + b"\n\n"); last = s
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass
            finally:
                with plock: VIEWERS["n"] -= 1; VIEWERS["t"] = time.time()
        else:
            self._static(self.path)


class Server(ThreadingHTTPServer):
    # Windows ではアドレスの再利用を許すと、使用中のポートにも重ねて待ち受けてしまうので許さない
    allow_reuse_address = sys.platform != "win32"


APP_BROWSERS = (("Chrome", ("Google", "Chrome", "Application", "chrome.exe"), "chrome-profile"),
                ("Edge", ("Microsoft", "Edge", "Application", "msedge.exe"), "edge-profile"))   # 上から順に探す


def find_app_browser():
    """専用の窓（--app）で開けるブラウザ。Chrome を先に、無ければ Edge（Windows 11 には必ずある）。
    (名前, exe, 設定フォルダー) か None。"""
    for name, rel, prof in APP_BROWSERS:
        for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)"), os.environ.get("LOCALAPPDATA")):
            exe = base and os.path.join(base, *rel)
            if exe and os.path.isfile(exe):
                return name, exe, paths.data(prof)
    return None


def open_window(url):
    """Chrome（無ければ Edge）の、タブもアドレスバーも無い専用の窓（--app）で開く。設定フォルダーを分けるので、
    窓の大きさと位置を覚え、ふだんのブラウザ（ログインや拡張機能）とは混ざらない。
    どちらも無いときや --browser を付けたときは、今までどおり既定のブラウザのタブで開く。"""
    found = None if "--browser" in sys.argv else find_app_browser()
    if found:
        name, exe, prof = found   # 設定フォルダーはふだんこのフォルダーの中（Git には入れない）、exe のときは %LOCALAPPDATA%
        try:
            subprocess.Popen([exe, f"--app={url}", f"--user-data-dir={prof}", "--no-first-run", "--no-default-browser-check", "--window-size=1600,900"])
            return
        except OSError as e: print(tt("{name} を開けなかったので、既定のブラウザで開きます:", name=name), e)
    webbrowser.open(url)


TRAY = {"t": None}   # 言語が変わったときに説明を言い直すため


class Tray:
    """画面右下（通知領域・トレイ）のアイコン。部品は入れず、Windows に元からある仕組み（ctypes）だけで作る。
    ダブルクリック＝窓を開く、右クリック＝「開く」「終了」。サーバーが止まればアイコンも消える。"""
    WM_RETIP = 0x0400 + 21   # 言語が変わったので説明を言い直す

    def __init__(self, url, srv):
        self.url, self.srv, self.hwnd, self.ready = url, srv, None, threading.Event()
        self.thread = threading.Thread(target=self._run, daemon=True, name="tray")
        self.thread.start()
        self.ready.wait(3)

    def retip(self):
        """言語が変わったら、マウスを乗せたときの説明を言い直す（トレイの係のスレッドで行う）。"""
        if self.hwnd:
            import ctypes
            ctypes.windll.user32.PostMessageW(self.hwnd, self.WM_RETIP, 0, 0)

    def close(self):
        if self.hwnd:
            import ctypes
            ctypes.windll.user32.PostMessageW(self.hwnd, 0x0010, 0, 0)   # WM_CLOSE
            self.thread.join(3)

    def _run(self):
        try:
            self._loop()
        except Exception as e:   # トレイが作れなくても、本体は動き続ける
            print(tt("トレイのアイコンを作れませんでした:"), e)
        finally:
            self.ready.set()

    def _loop(self):
        import ctypes
        from ctypes import wintypes as W
        u32, sh32, k32 = ctypes.windll.user32, ctypes.windll.shell32, ctypes.windll.kernel32
        LRESULT = ctypes.c_ssize_t
        WNDPROC = ctypes.WINFUNCTYPE(LRESULT, W.HWND, W.UINT, W.WPARAM, W.LPARAM)

        class WNDCLASSW(ctypes.Structure):
            _fields_ = [("style", W.UINT), ("lpfnWndProc", WNDPROC), ("cbClsExtra", ctypes.c_int), ("cbWndExtra", ctypes.c_int),
                        ("hInstance", W.HINSTANCE), ("hIcon", W.HICON), ("hCursor", W.HANDLE), ("hbrBackground", W.HBRUSH),
                        ("lpszMenuName", W.LPCWSTR), ("lpszClassName", W.LPCWSTR)]

        class NOTIFYICONDATAW(ctypes.Structure):
            _fields_ = [("cbSize", W.DWORD), ("hWnd", W.HWND), ("uID", W.UINT), ("uFlags", W.UINT), ("uCallbackMessage", W.UINT),
                        ("hIcon", W.HICON), ("szTip", W.WCHAR * 128), ("dwState", W.DWORD), ("dwStateMask", W.DWORD),
                        ("szInfo", W.WCHAR * 256), ("uVersion", W.UINT), ("szInfoTitle", W.WCHAR * 64), ("dwInfoFlags", W.DWORD),
                        ("guidItem", ctypes.c_byte * 16), ("hBalloonIcon", W.HICON)]

        u32.DefWindowProcW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
        u32.DefWindowProcW.restype = LRESULT
        u32.CreateWindowExW.argtypes = [W.DWORD, W.LPCWSTR, W.LPCWSTR, W.DWORD, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                                        W.HWND, W.HMENU, W.HINSTANCE, W.LPVOID]
        u32.CreateWindowExW.restype = W.HWND
        u32.LoadIconW.argtypes = [W.HINSTANCE, W.LPVOID]
        u32.LoadIconW.restype = W.HICON
        u32.LoadImageW.argtypes = [W.HINSTANCE, W.LPCWSTR, W.UINT, ctypes.c_int, ctypes.c_int, W.UINT]
        u32.LoadImageW.restype = W.HICON
        u32.CreatePopupMenu.restype = W.HMENU
        u32.AppendMenuW.argtypes = [W.HMENU, W.UINT, ctypes.c_size_t, W.LPCWSTR]
        u32.TrackPopupMenu.argtypes = [W.HMENU, W.UINT, ctypes.c_int, ctypes.c_int, ctypes.c_int, W.HWND, W.LPVOID]
        u32.DestroyMenu.argtypes = [W.HMENU]
        u32.PostMessageW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
        u32.SetForegroundWindow.argtypes = [W.HWND]
        u32.DestroyWindow.argtypes = [W.HWND]
        u32.GetMessageW.argtypes = [ctypes.POINTER(W.MSG), W.HWND, W.UINT, W.UINT]
        u32.TranslateMessage.argtypes = [ctypes.POINTER(W.MSG)]
        u32.DispatchMessageW.argtypes = [ctypes.POINTER(W.MSG)]
        sh32.Shell_NotifyIconW.argtypes = [W.DWORD, ctypes.POINTER(NOTIFYICONDATAW)]
        k32.GetModuleHandleW.restype = W.HMODULE

        WM_TRAY, WM_DESTROY, WM_CLOSE = 0x0400 + 20, 0x0002, 0x0010
        WM_LBUTTONDBLCLK, WM_RBUTTONUP = 0x0203, 0x0205
        NIM_ADD, NIM_MODIFY, NIM_DELETE, NIF_MESSAGE, NIF_ICON, NIF_TIP = 0, 1, 2, 1, 2, 4
        ID_OPEN, ID_QUIT = 1, 2
        nid = NOTIFYICONDATAW()
        u32.RegisterWindowMessageW.argtypes = [W.LPCWSTR]
        taskbar_created = u32.RegisterWindowMessageW("TaskbarCreated")   # エクスプローラーが立ち上がり直したという知らせ

        def proc(hwnd, msg, wp, lp):
            if msg == taskbar_created:   # アイコンが消えているので置き直す
                sh32.Shell_NotifyIconW(NIM_ADD, ctypes.byref(nid))
                return 0
            if msg == WM_TRAY:
                if lp == WM_LBUTTONDBLCLK:
                    open_window(self.url)
                elif lp == WM_RBUTTONUP:
                    m = u32.CreatePopupMenu()
                    u32.AppendMenuW(m, 0, ID_OPEN, tt("OBSERVATORY を開く"))
                    u32.AppendMenuW(m, 0x800, 0, None)   # 区切り線
                    u32.AppendMenuW(m, 0, ID_QUIT, tt("終了"))
                    pt = W.POINT()
                    u32.GetCursorPos(ctypes.byref(pt))
                    u32.SetForegroundWindow(hwnd)
                    cmd = u32.TrackPopupMenu(m, 0x0100 | 0x0020, pt.x, pt.y, 0, hwnd, None)   # TPM_RETURNCMD | TPM_RIGHTBUTTON
                    u32.DestroyMenu(m)
                    u32.PostMessageW(hwnd, 0, 0, 0)
                    if cmd == ID_OPEN:
                        open_window(self.url)
                    elif cmd == ID_QUIT:
                        stop_log("終了: トレイの右クリック")
                        threading.Thread(target=self.srv.shutdown, daemon=True).start()
                return 0
            if msg == self.WM_RETIP:
                nid.szTip = tt("KIYO // OBSERVATORY（右クリックで開く・終了）")
                sh32.Shell_NotifyIconW(NIM_MODIFY, ctypes.byref(nid))
                return 0
            if msg == WM_CLOSE:
                u32.DestroyWindow(hwnd)
                return 0
            if msg == WM_DESTROY:
                sh32.Shell_NotifyIconW(NIM_DELETE, ctypes.byref(nid))
                u32.PostQuitMessage(0)
                return 0
            return u32.DefWindowProcW(hwnd, msg, wp, lp)

        self._proc = WNDPROC(proc)   # 消されないように持っておく
        hinst = k32.GetModuleHandleW(None)
        wc = WNDCLASSW(lpfnWndProc=self._proc, hInstance=hinst, lpszClassName="KiyoObservatoryTray")
        u32.RegisterClassW(ctypes.byref(wc))
        self.hwnd = u32.CreateWindowExW(0, "KiyoObservatoryTray", "KIYO // OBSERVATORY", 0, 0, 0, 0, 0, None, None, hinst, None)
        nid.cbSize = ctypes.sizeof(NOTIFYICONDATAW)
        nid.hWnd, nid.uID, nid.uFlags, nid.uCallbackMessage = self.hwnd, 1, NIF_MESSAGE | NIF_ICON | NIF_TIP, WM_TRAY
        # 自分のアイコン（IMAGE_ICON・小さいアイコンの大きさ・LR_LOADFROMFILE）。読めなければ Windows の標準のアイコン
        nid.hIcon = (u32.LoadImageW(None, paths.res("icon.ico"), 1, u32.GetSystemMetrics(49), u32.GetSystemMetrics(50), 0x10)
                     or u32.LoadIconW(None, 32512))
        nid.szTip = tt("KIYO // OBSERVATORY（右クリックで開く・終了）")
        sh32.Shell_NotifyIconW(NIM_ADD, ctypes.byref(nid))
        self.ready.set()
        msg = W.MSG()
        while u32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            u32.TranslateMessage(ctypes.byref(msg))
            u32.DispatchMessageW(ctypes.byref(msg))


def notify(msg):
    """黒い窓が無い起動（pythonw）では print が見えないので、小さな知らせの窓で出す。"""
    print(msg)
    if sys.stdout is None and sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, msg, "KIYO // OBSERVATORY", 0x40)
        except Exception:
            pass


def already_running(port):
    """そのポートで、このアプリがもう動いているか（/ping に答えるか）。"""
    import http.client
    try:
        c = http.client.HTTPConnection(HOST, port, timeout=2)
        c.request("GET", "/ping", headers={"Host": f"{HOST}:{port}"})
        r = c.getresponse()
        return r.status == 200 and b"kiyo-observatory" in r.read()
    except (OSError, http.client.HTTPException):
        return False


CMD = os.path.basename(sys.executable) if paths.FROZEN else "py observatory.py"   # 知らせに出す、起動のしかた


def usage():
    return "\n".join(["KIYO // OBSERVATORY v4", f"  {CMD} [--port N] [--no-browser] [--browser] [--no-tray]",
                      "  --port N      " + tt("待ち受けの番号（既定 8766）"), "  --no-browser  " + tt("窓を自動で開かない"),
                      "  --browser     " + tt("Chrome の専用の窓でなく、いつものブラウザで開く"), "  --no-tray     " + tt("トレイのアイコンを出さない")])


STOP_LOG = os.path.join(HIST_DIR, "stops.log")


def stop_log(msg):
    """起動と止まった理由を history/stops.log に1行ずつ書く（途中で止まる件を調べるため。中身は時刻・理由だけ）。
    100KB を超えたら最後の 200 行だけ残す。書けなくても本体は止めない。"""
    try:
        os.makedirs(HIST_DIR, exist_ok=True)
        if os.path.exists(STOP_LOG) and os.path.getsize(STOP_LOG) > 100_000:
            with open(STOP_LOG, encoding="utf-8", errors="replace") as f: keep = f.readlines()[-200:]
            with open(STOP_LOG, "w", encoding="utf-8") as f: f.writelines(keep)
        with open(STOP_LOG, "a", encoding="utf-8") as f:
            f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} pid={os.getpid()} {msg}\n")
    except OSError:
        pass


def watch_crash():
    """Python の外側（拡張部品の中）で落ちたとき、どの処理の途中だったかを history/crash.log に残す。"""
    import faulthandler
    try:
        os.makedirs(HIST_DIR, exist_ok=True)
        p = os.path.join(HIST_DIR, "crash.log")
        f = open(p, "w" if os.path.exists(p) and os.path.getsize(p) > 100_000 else "a", encoding="utf-8")
        faulthandler.enable(f)   # f は開いたままにする（落ちるときに書くため）
    except OSError:
        pass


def main():
    if any(a in ("-h", "--help", "/?") for a in sys.argv[1:]):   # 使い方だけ見せて終わる（前はサーバーを起動してしまっていた）
        notify(usage()); return
    port = PORT
    if "--port" in sys.argv:
        try:
            port = int(sys.argv[sys.argv.index("--port") + 1])
            if not 0 < port < 65536: raise ValueError
        except (IndexError, ValueError): notify(tt("--port のあとに番号を書いてください（例: --port 8770）")); sys.exit(1)
    watch_crash()
    if not os.path.isdir(LOG_DIR):   # exe の初回だけ、見本のログも写す（消した人には戻さない）
        os.makedirs(LOG_DIR, exist_ok=True)
        paths.seed(os.path.join("agent_logs", "sample_session.json"))
    paths.seed("thresholds.json")
    try:
        srv = Server((HOST, port), Handler); srv.daemon_threads = True
    except OSError:
        if already_running(port):   # もう動いているなら、窓だけ開いて終わる（二重に起動しない）
            if "--no-browser" not in sys.argv:
                open_window(f"http://{HOST}:{port}/")
            return
        notify(tt("ポート {port} はほかのアプリが使っています。  {cmd} --port 8770  のように別の番号で起動してください。", port=port, cmd=CMD))
        sys.exit(1)
    threading.Thread(target=proc_worker, daemon=True).start()
    threading.Thread(target=sampler, daemon=True).start()
    threading.Thread(target=service_watcher, daemon=True).start()
    collectors.start()
    url = f"http://{HOST}:{port}/"
    print(tt("KIYO // OBSERVATORY v4  起動  {url}", url=url))
    print(tt("止めるときは画面のメニューの「終了」か、この窓で Ctrl+C"))
    if "--no-browser" not in sys.argv:
        threading.Timer(1.2, lambda: open_window(url)).start()
    tray = TRAY["t"] = Tray(url, srv) if sys.platform == "win32" and "--no-tray" not in sys.argv else None
    stop_log(f"起動 port={port} {'exe' if paths.FROZEN else 'pythonw' if sys.stdout is None or 'pythonw' in sys.executable.lower() else 'python'}")
    try: srv.serve_forever()
    except KeyboardInterrupt: stop_log("終了: Ctrl+C")
    except BaseException as e:
        stop_log(f"異常で終了: {type(e).__name__}: {str(e)[:200]}"); raise
    if tray: tray.close()   # アイコンを消してから終わる（残ると、マウスを乗せるまで幽霊のアイコンが残る）
    try: srv.server_close()   # 待ち受けを閉じる（閉じないと、止まった後も問い合わせが待たされる）
    except OSError: pass
    stop_log("停止しました")
    try: print(tt("停止しました"))
    except OSError: pass   # 出力先が閉じている（起動した窓が先に閉じた）ときも止まる
    collectors.stop()   # 常駐の PowerShell を止める（os._exit では後始末が働かず、最大 60 秒残っていた）
    os._exit(0)   # 残った裏の係を待たずに必ず終わる


if __name__ == "__main__":
    main()
