"""KIYO // OBSERVATORY ― Claude Code の動き（41 と、10・11・12・14・27 の実データ）。

collectors.claude_tick が会話記録（~/.claude/projects の *.jsonl）を差分で読むついでに、ここで次のものだけを拾う。
  取る   … 時刻・道具の名前（種類と短い見出しに直す）・失敗の印（is_error）・子の係の種類（agentType）・子が終わったか
  取らない … 道具への入力（ファイル名・コマンド・アドレス・検索の言葉）・結果の中身・会話の文章・子への指示文・パス・会話の番号
会話の番号は、起動ごとに変わる塩を足したハッシュ（8 文字）にしてから外へ出す。ファイルには何も書かない（メモリの中だけ）。
"""
import hashlib, json, os, re, time
from datetime import datetime

SALT = os.urandom(16)   # 起動ごとに変わる。会話の番号をそのまま出さないためだけに使う
MAX_TU = 3000           # 1 つの会話で覚えておく道具の使用の数（古いものから捨てる）
WIN = 1800              # 10・12・14 に映す長さ（秒）。動いている会話は直近 30 分
ACT = 600               # 41 の時間の幅（秒）。直近 10 分
LIVE = 120              # この秒数のうちに書き込みがあれば「動いている」
RECENT = 20             # 10 の線を点けるのは、この秒数のうちに使った道具
ACT_MAX = 6             # 41 に並べる会話の数
SESS_MAX = 8            # 10・11・12・14・27 に送る会話の数（先頭を映す。ほかは右クリックの「映す会話」で選ぶ）


def hid(s):
    return hashlib.sha256(SALT + s.encode("utf-8", "replace")).hexdigest()[:8]


def _ts(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


# ---------------------------------------------------------------- 道具の種類
CATS = {   # id: (見出し, 名前)。色は画面側（web/widgets/activity.js）で決める。注意の橙・危険の赤は使わない
    "read": ("READ", "読む・探す"), "write": ("WRITE", "書く・直す"), "cmd": ("CMD", "コマンド"), "web": ("WEB", "Web"),
    "browser": ("BROWSER", "ブラウザ"), "agent": ("AGENT", "子に渡す"), "mcp": ("MCP", "つながり(MCP)"), "other": ("OTHER", "そのほか"),
}
_NAMES = {
    "read": {"Read", "Grep", "Glob", "LS", "NotebookRead"},
    "write": {"Edit", "Write", "MultiEdit", "NotebookEdit"},
    "cmd": {"Bash", "PowerShell", "BashOutput", "KillShell", "KillBash", "Monitor"},
    "web": {"WebFetch", "WebSearch"},
    "agent": {"Agent", "Task", "Workflow", "SendMessage"},
}
_BY_NAME = {n: c for c, ns in _NAMES.items() for n in ns}
# MCP のサーバーの見出し（名前の一部で決める）。分からないもの・長い ID のものは「MCP」
_MCP = [("claude_browser", "browser", None), ("claude-in-chrome", "browser", None), ("computer-use", "mcp", "PC"),
        ("gmail", "mcp", "GMAIL"), ("calendar", "mcp", "GCAL"), ("google-drive", "mcp", "DRIVE"), ("shopify", "mcp", "SHOPIFY"),
        ("terminal", "mcp", "TERMINAL"), ("visualize", "mcp", "VISUAL"), ("scheduled-tasks", "mcp", "SCHED"),
        ("mcp-registry", "mcp", "REGISTRY"), ("ccd_", "mcp", "APP")]


def category(name):
    """道具の名前 → (種類, 見出し)。MCP の長い ID は捨てる"""
    if not isinstance(name, str): return "other", "OTHER"
    if name.startswith("mcp__"):
        server = name.split("__")[1].lower() if name.count("__") >= 2 else ""
        for key, cat, lab in _MCP:
            if key in server: return cat, lab or CATS[cat][0]
        return "mcp", "MCP"
    c = _BY_NAME.get(name, "other")
    return c, CATS[c][0]


# ---------------------------------------------------------------- 1 行ずつ拾う（collectors.claude_tick から呼ぶ）
def new_state():
    return {"tu": [], "tids": set(), "err": set(), "meta": None, "tok": []}


def scan_error_line(line, st):
    """失敗した道具の結果がある行（'"is_error":true' を含む行だけ）から、どの道具が失敗したかの印だけを拾う。結果の中身は見ない"""
    try: d = json.loads(line)
    except ValueError: return
    if d.get("type") != "user": return
    c = (d.get("message") or {}).get("content")
    if not isinstance(c, list): return
    for it in c:
        if isinstance(it, dict) and it.get("type") == "tool_result" and it.get("is_error") is True and isinstance(it.get("tool_use_id"), str):
            st["err"].add(it["tool_use_id"])


def scan_assistant(d, st):
    """Claude の返事の行から、道具の名前と時刻だけを拾う（input は読まない）"""
    c = (d.get("message") or {}).get("content")
    if not isinstance(c, list): return
    ts = None
    for it in c:
        if not isinstance(it, dict) or it.get("type") != "tool_use": continue
        tid = it.get("id")
        if not isinstance(tid, str) or tid in st["tids"]: continue
        if ts is None:
            try: ts = _ts(d["timestamp"])
            except (KeyError, ValueError, AttributeError): return
        st["tids"].add(tid)
        cat, lab = category(it.get("name"))
        st["tu"].append((ts, cat, lab, tid))
    if len(st["tu"]) > MAX_TU:
        drop = st["tu"][:-MAX_TU]; st["tu"] = st["tu"][-MAX_TU:]
        for x in drop: st["tids"].discard(x[3])


def read_meta(path, st):
    """子の .meta.json から、係の種類・親の道具の印・終わったかだけを取る（指示文 description は読み捨てる）"""
    if st["meta"] and st["meta"].get("finished"): return
    try:
        with open(path[:-6] + ".meta.json", encoding="utf-8") as f: m = json.load(f)
    except (OSError, ValueError): m = {}
    t = m.get("agentType")
    st["meta"] = {"type": re.sub(r"[^\w\-.:]", "", t)[:32] if isinstance(t, str) else "agent",
                  "tool": m.get("toolUseId") if isinstance(m.get("toolUseId"), str) else None,
                  "finished": m.get("finished") is True}


# ---------------------------------------------------------------- まとめる
def _fam(m):
    m = (m or "").lower()
    return next((k.capitalize() for k in ("opus", "sonnet", "haiku", "fable") if k in m), "Other")


def _enc(d):
    return re.sub(r"[^a-z0-9]", "-", d.lower())


def app_name(projdir, apps):
    """会話記録のフォルダ名（作業フォルダの記号を - にしたもの）から、アプリ一覧のアプリ名を引く。無ければ「その他」"""
    p = projdir.lower()
    best = None
    for a in apps:
        e = _enc(a["dir"])
        if p == e or p.startswith(e + "-"):
            if best is None or len(e) > len(best[0]): best = (e, a["name"])
    return best[1] if best else "その他"


def _first_ts(f, st):
    xs = [x[0] for x in st["tu"]] + [r[0] for r in st["tok"]]
    return min(xs) if xs else None


def build(files, now, apps):
    """files: collectors._cl["files"]（パス → 状態）。返すのは (41 用のまとめ, 10・12・14 用のセッションの一覧)。
    どちらにもパス・会話の番号・道具への入力は入らない"""
    parents, kids = {}, {}
    for path, f in files.items():
        st = f.get("act")
        if not st: continue
        if f["sub"]:
            parts = path.split(os.sep)
            try: sid = parts[parts.index("subagents") - 1]
            except ValueError: continue
            kids.setdefault(sid, []).append((path, f, st))
        else:
            parents[os.path.splitext(os.path.basename(path))[0]] = (path, f, st)
    errs = set()
    for _, _, st in parents.values(): errs |= st["err"]
    for ks in kids.values():
        for _, _, st in ks: errs |= st["err"]

    rows = []
    for sid, (path, f, st) in parents.items():
        ks = kids.get(sid, [])
        last = max([f["mtime"]] + [g["mtime"] for _, g, _ in ks])
        first = _first_ts(f, st)
        if first is None: continue
        rows.append((last, sid, path, f, st, ks, first))
    rows.sort(key=lambda r: -r[0])

    act_sess, sessions, counts = [], [], {}
    for n, (last, sid, path, f, st, ks, first) in enumerate(rows[:max(ACT_MAX, SESS_MAX)]):
        live = now - last < LIVE
        proj = os.path.relpath(path, os.path.dirname(os.path.dirname(path))).split(os.sep)[0]
        app = app_name(proj, apps)
        model = _fam(f.get("model"))
        kid_rows = []
        for kp, g, kst in ks:
            if g.get("first") is None and not kst["tu"]: continue
            meta = kst["meta"] or {"type": "agent", "tool": None, "finished": False}
            t0 = _first_ts(g, kst) or g["mtime"]
            run = (not meta["finished"]) and now - g["mtime"] < LIVE
            times = [x[0] for x in kst["tu"]] + [r[0] for r in kst["tok"]]
            t1 = now if run else (max(times) if times else g["mtime"])
            ok = not (meta["tool"] and meta["tool"] in errs)
            kid_rows.append({"id": hid(kp), "type": meta["type"], "model": _fam(g.get("model")), "t0": t0, "t1": t1, "run": run, "ok": ok,
                             "tu": kst["tu"], "tok": kst["tok"]})
        kid_rows.sort(key=lambda k: k["t0"])

        # ---- 41：直近 10 分の印
        def marks(tu):
            return [[round(t, 1), c, 1 if tid in errs else 0] for t, c, _, tid in tu if t >= now - ACT]
        pm = marks(st["tu"])
        kids_out = []
        for k in kid_rows:
            if k["t1"] < now - ACT: continue
            km = marks(k["tu"])
            kids_out.append({"id": k["id"], "type": k["type"], "model": k["model"], "t0": round(k["t0"], 1), "t1": round(k["t1"], 1),
                             "run": k["run"], "ok": k["ok"], "marks": km})
            if n < ACT_MAX:
                for m in km: counts[m[1]] = counts.get(m[1], 0) + 1
        if n < ACT_MAX:
            for m in pm: counts[m[1]] = counts.get(m[1], 0) + 1
        if n < ACT_MAX and (pm or kids_out or live):
            act_sess.append({"id": hid(path), "app": app, "model": model, "live": live, "last": round(last, 1), "marks": pm, "kids": kids_out})

        # ---- 10・11・12・14・27：agent_logs と同じ形
        if len(sessions) < SESS_MAX:
            t1 = now if live else last
            t0 = max(first, t1 - WIN)
            rel = lambda t: round(max(0.0, t - t0), 2)
            tok = lambda rs, a=t0: round(sum(r[1] for r in rs if r[0] >= a) / 1000, 1)
            conns = {}
            def use(tu, a=t0):
                cs = []
                for t, c, lab, tid in tu:
                    if t < a: continue
                    key = c if c != "mcp" else "mcp:" + lab
                    if key not in conns: conns[key] = {"id": key, "label": lab, "name": CATS[c][1] if c != "mcp" else lab + "（MCP）", "n": 0}
                    conns[key]["n"] += 1
                    if key not in cs: cs.append(key)
                return cs
            use(st["tu"])
            recent = []
            for t, c, lab, tid in st["tu"]:
                key = c if c != "mcp" else "mcp:" + lab
                if t >= now - RECENT and key not in recent: recent.append(key)
            ev = [{"model": model, "start": 0.0, "end": rel(t1), "run": live, "task": "親の会話", "tokens_k": tok(st["tok"]), "ok": True,
                   "tools": recent if live else []}]
            for k in kid_rows:
                if k["t1"] < t0: continue
                # 親と同じモデルの子は「Opus S」（S＝サブエージェント）のように別の名前にして、10・11・14 で親の行と分けて描く
                km = k["model"] + " S" if k["model"] == model else k["model"]
                ev.append({"id": k["id"], "model": km, "start": rel(k["t0"]), "end": rel(k["t1"]), "run": k["run"], "task": k["type"],
                           "tokens_k": tok(k["tok"]), "ok": k["ok"], "tools": use(k["tu"])})
            sessions.append({"session": f"{app} · {time.strftime('%H:%M', time.localtime(last))}", "_file": "live:" + hid(path),
                             # began＝会話の最初の記録の時刻（t0 は直近 30 分の窓の始まりなので、長い会話の経過時間は began から数える。10 の司令役の針）
                             "real": True, "live": live, "t0": round(t0, 2), "began": round(first, 2), "orchestrator": model,
                             "connectors": sorted(conns.values(), key=lambda c: -c["n"]), "events": ev})
    return {"now": round(now, 1), "win": ACT, "sessions": act_sess, "counts": counts}, sessions
