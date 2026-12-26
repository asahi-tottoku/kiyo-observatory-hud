/* データ：SSE（/stream）と自己申告ログ（/agent）を受け、全ウィンドウで共有する状態 D を育てる */
import { CFG, TH, PREVIEW, save } from './config.js';
import { hex2, mix, rgba, clamp, hash } from './util.js';
import { causes } from './alarm.js';
import { lang } from './i18n.js';

export const HIST = 60;
export const D = {
  S: null,
  lastRecv: 0,
  disp: { cpu: 0, mem: 0, disk: 0, net: 0, cpuSlow: 0, ctx: 0, ctxAvg: 0, intrAvg: 0 },
  hist: {
    cpu: [],
    memp: [],
    disk: [],
    net: [],
    ctx: [],
    swap: [],
    nproc: [],
    pio: [],
    conn: [],
    nic: [],
    batt: [],
    svc: [],
    dlat: [],
    dq: [],
    commit: [],
    pf: [],
    gpu: []
  },
  nodes: new Map(),
  spawnMarks: [],
  bursts: [],
  connSeen: new Map(),
  launches: [],
  sessions: [],
  logSessions: [], // agent_logs の自己申告ログ（見本を含む）
  realSessions: [], // 会話記録から作った本当のセッション（collectors → claude_activity.py）
  real: false, // いま 10・11・12・14・27 が会話記録（実測）から描いているか
  idle: false, // 本当の会話が今は動いていない（最後の会話を薄く映す）
  replay: { sess: null, rt: 0, dur: 1 }, // 14 REPLAY 用（動いていない会話は繰り返し再生する）
  replayStart: performance.now(),
  sess: { sess: null, rt: 0, dur: 1 },
  level: 0,
  ACC: [57, 208, 255],
  causes: []
};

/* 渡す・返すの見せ場を、画面が初めて気づいた時刻から始めるための印（2026-12-01）。
   会話記録は 2.5 秒ごとに読むうえ、子の記録は子が最初に返事を書くまで現れないので、画面が子に気づくのは始まりの数秒後になる。
   始まり（e.start）から 0.7 秒だけ出す作りだと、気づいたときには過ぎていて、渡す玉が出ない子があった。
   e.hs＝渡すを見せ始める時刻、e.he＝返すを見せ始める時刻（どちらも会話の t0 からの秒）。データの時刻（start・end）は変えない */
const SEEN = new Map();
const FRESH = 90; // 子の始まりから画面が気づくまでの遅れの上限（秒）。会話記録の読み込み 2.5 秒＋子の最初の返事まで
let seenFirst = true; // 開いて最初に届いた会話記録か（そのとき既にいた子は、渡していないので見せ場を作らない＝因果を捏造しない）
function markSeen(list) {
  const now = Date.now() / 1000;
  let n = 0;
  for (const s of list) {
    if (!s.real) continue;
    for (const e of s.events) {
      n++;
      // 鍵は子の id（サーバーの塩つきハッシュ）。t0 は 30 分の窓でずれるので、時刻を鍵にしない
      const k = s._file + '|' + (e.id || e.model + '|' + Math.round(s.t0 + e.start));
      let m = SEEN.get(k);
      if (!m) {
        // 開いた後に新しく現れた子。始まりが今から FRESH 秒より前の子は「新しい」と見なさない
        // （サーバーの起動し直しで id・_file が全部変わったときや、止まっていた古い会話が動き出したときに、古い子へ渡す・返すを一斉に出さない）
        const fresh = !seenFirst && s.live && now - (s.t0 + e.start) < FRESH;
        m = { hs: fresh ? now : s.t0 + e.start, run: !!e.run, he: null };
        // 気づいたときにはもう終わっていた短い子も、渡す→返すを続けて見せる
        if (fresh && !e.run) m.he = now + 0.7;
        SEEN.set(k, m);
      }
      // 終わったと気づいた今から返す。渡す玉（hs から 0.7 秒）と重ならないよう、渡すが終わってから。
      // ただし最初の一覧（開いた時・つなぎ直し・裏から表に戻った直後）で終わっていた子は、見ていない間に終わったので、
      // 返すは過去の時刻（終わった時刻）にして玉を出さない（因果を捏造しない）
      if (m.run && !e.run && m.he === null) m.he = seenFirst ? Math.min(s.t0 + e.end, now - 0.7) : Math.max(s.t0 + e.end, now, m.hs + 0.7);
      m.run = m.run || !!e.run;
      e.hs = m.hs - s.t0;
      e.he = m.he !== null ? m.he - s.t0 : e.run ? Infinity : e.end; // 作業中は返さない
    }
  }
  if (list.length) seenFirst = false;
  // 古い順に忘れる。上限は今の一覧の子の数の 2 倍以上にする（一覧にある子を忘れると、次の集計で「新しい子」として
  // 渡す玉を出し直してしまう。会話は最大 8 つ届く）
  const cap = Math.max(400, 2 * n);
  while (SEEN.size > cap) SEEN.delete(SEEN.keys().next().value);
}

function onSample(s) {
  const now = performance.now() / 1000;
  D.S = s;
  D.lastRecv = now;
  const rs = s.x && Array.isArray(s.x.claude_sess) ? s.x.claude_sess.filter(x => x.events && x.events.length) : [];
  markSeen(rs);
  D.realSessions = rs;
  // 会話記録の集計が一度でも届いたか（フォルダーが無いときは claude だけ、読めないときは claude_err が届く）
  if (s.x && (Array.isArray(s.x.claude_sess) || s.x.claude || s.x.claude_err)) D.claudeSeen = true;
  pickSessions();
  const push = (k, v) => {
    const a = D.hist[k];
    a.push({ t: now, v });
    while (a.length && a[0].t < now - HIST) a.shift();
  };
  push('cpu', s.cpu);
  push('memp', s.mem_pct);
  push('disk', s.disk);
  push('net', s.net);
  push('ctx', s.kernel ? s.kernel.ctx : 0);
  push('swap', s.swap ? s.swap.pct : 0);
  push('nproc', s.nproc || 0);
  push(
    'pio',
    (s.top_io || []).reduce((a, p) => a + p.rd + p.wr, 0)
  );
  push(
    'conn',
    (s.conns || []).reduce((a, c) => a + c.n, 0)
  );
  push(
    'nic',
    (s.nics || []).reduce((a, n) => a + n.up + n.down, 0)
  );
  push('batt', s.power ? s.power.pct : 0);
  push('svc', s.services && s.services.available ? s.services.running : 0);
  const x = s.x || {};
  if (x.disk2) {
    push('dlat', x.disk2.lat_ms);
    push('dq', x.disk2.queue);
  }
  if (x.commit && x.commit.limit) {
    push('commit', (100 * x.commit.used) / x.commit.limit);
    push('pf', x.commit.pf);
  }
  if (x.gpu) push('gpu', x.gpu.pct);
  const nodes = D.nodes;
  for (const n of s.nodes || []) {
    let o = nodes.get(n.pid);
    if (!o) {
      o = mkNode(n, -99);
      nodes.set(n.pid, o);
    }
    Object.assign(o, { cpu: n.cpu, mem: n.mem, ppid: n.ppid, rd: n.rd || 0, wr: n.wr || 0, seen: now });
  }
  for (const sp of s.spawns || []) {
    let o = nodes.get(sp.pid);
    if (!o) {
      o = mkNode({ pid: sp.pid, name: sp.name, cpu: 0, mem: 20, ppid: sp.ppid }, now);
      nodes.set(sp.pid, o);
    }
    o.born = now;
    o.seen = now;
    o.ppid = sp.ppid;
    D.spawnMarks.push({ t: now, name: sp.name, parent: sp.parent });
  }
  for (const ex of s.exits || []) {
    const o = nodes.get(ex.pid);
    if (o && !o.dead) o.dead = now;
  }
  for (const c of s.conns || []) {
    const k = c.pid + '|' + c.ip,
      o = D.connSeen.get(k);
    if (o === undefined) D.connSeen.set(k, D.connSeen.size ? now : -99);
    else {
      D.connSeen.delete(k); // いま見えている相手を後ろへ回す（古い順に忘れるため）
      D.connSeen.set(k, o);
    }
  }
  while (D.connSeen.size > 1000) D.connSeen.delete(D.connSeen.keys().next().value); // つけっぱなしでも増え続けないように（一度に届くのは 80 件まで）
  const recent = D.spawnMarks.filter(m => m.t > now - 2),
    lb = D.bursts[D.bursts.length - 1]; // 09
  if (recent.length >= 3 && !(lb && lb.t > now - 2.5)) {
    const cnt = {};
    recent.forEach(m => (cnt[m.name] = (cnt[m.name] || 0) + 1));
    const b = { t: now, wall: Date.now(), name: Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0], n: recent.length };
    D.bursts.push(b);
    D.launches.push(b);
    if (D.launches.length > 20) D.launches.shift();
  } else if (lb && now - lb.t < 2.5) lb.n = Math.max(lb.n, recent.length);
  while (D.spawnMarks.length && D.spawnMarks[0].t < now - HIST) D.spawnMarks.shift();
  while (D.bursts.length && D.bursts[0].t < now - HIST) D.bursts.shift();
  for (const [pid, o] of nodes) if ((o.dead && now - o.dead > 1.2) || (now - o.seen > 4 && now - o.born > 4)) nodes.delete(pid);
}
function mkNode(n, born) {
  return {
    pid: n.pid,
    name: n.name,
    cpu: n.cpu,
    mem: n.mem,
    ppid: n.ppid,
    rd: 0,
    wr: 0,
    seen: performance.now() / 1000,
    born,
    dead: 0,
    a: hash(n.name) * Math.PI * 2 + (hash('p' + n.pid) - 0.5) * 0.5,
    rn: 0.32 + 0.62 * hash('r' + n.pid),
    flow: hash('f' + n.pid),
    x: 0,
    y: 0
  };
}
// 「裏に回したら休む」（設定 bgRest、既定は入）: タブが隠れたら受け取りを止める。サーバーは見ている人がいないとみなし、
// プロセス一覧を1分に1回まで休む。表に戻ったらすぐつなぎ直す（サーバーもすぐ通常の速さに戻る）
let es = null,
  resting = false;
function connect() {
  if (es || resting) return;
  es = new EventSource('/stream?lang=' + lang()); // 画面の言語をサーバーへ（トレイ・黒い窓の文をそろえる）
  es.onmessage = e => {
    try {
      onSample(JSON.parse(e.data));
    } catch (_) {}
  };
  es.onerror = () => {
    if (es) es.close();
    es = null;
    // つなぎ直した最初の会話記録は、開いたときと同じ扱いにする（サーバーの起動し直しで子の id・_file が全部変わっても、
    // 窓の中の子を「新しく現れた」と見なして渡す・返すを一斉に出さない。markSeen）
    seenFirst = true;
    setTimeout(connect, 2000);
  };
}
export function syncVisibility() {
  resting = document.hidden && CFG.bgRest !== false;
  if (resting) {
    if (es) {
      es.close();
      es = null;
    }
    // 裏にいた間に現れた子は見ていないので、表に戻った最初の会話記録は開いたときと同じ扱い（渡す・返すを後から出さない）
    seenFirst = true;
  } else connect();
}
document.addEventListener('visibilitychange', syncVisibility);
async function loadAgent() {
  try {
    const d = await (await fetch('/agent', { cache: 'no-store' })).json();
    D.logSessions = (d.sessions || []).filter(x => x.events && x.events.length);
    pickSessions();
  } catch (_) {}
}
/* 映すセッションを決める。会話記録の本当の会話（実測）があればそれ、無ければ agent_logs（自己申告）。
   見本しか無いときだけ DEMO を重ねる。本当の会話が止まっていても見本には戻さない（「待機中」で最後の会話を薄く映す） */
export function pickSessions() {
  const real = D.realSessions.length > 0,
    // 右クリックの「映す会話」で選んだ会話（CFG.pinSess）があれば先頭に回す。無ければ（一覧から外れた・サーバーを起動し直して
    // 会話の印が変わった）選んだことを忘れて、いちばん最近動いた会話（自動）に戻る。メニューで一度知らせる（D.pinMissing）。
    // 覚えたままにすると、起動し直した後は二度と一致しないのに知らせが出続け、外れた会話が一覧に戻ると黙って切り替わった
    pin = real && CFG.pinSess ? D.realSessions.find(x => x._file === CFG.pinSess) : null,
    // 起動直後で会話記録の集計がまだ届いていないあいだは、見本も描かない（見本を DEMO の印なしで見せない。設計原則 6）。
    // 窓には「読み込み中」を重ねる（D.loading）
    list = pin ? [pin, ...D.realSessions.filter(x => x !== pin)] : real ? D.realSessions : D.claudeSeen ? D.logSessions : [];
  D.pinned = !!pin;
  if (real && CFG.pinSess && !pin) {
    CFG.pinSess = null;
    save();
    D.pinMissing = true;
  }
  const sig = s => s.map(x => x._file + (x.real ? '' : x.session)).join('|');
  if (sig(list) !== sig(D.sessions)) D.replayStart = performance.now();
  D.sessions = list;
  D.real = real;
  const s0 = list[0];
  D.idle = real && !s0.live;
  D.loading = !real && !D.claudeSeen;
  // 見本のログ（"demo": true か、ファイル名が sample で始まる）を出しているときは、10・11・12・14・27 に DEMO と出す
  D.demo = !real && !!s0 && (s0.demo === true || /^sample/i.test(s0._file || ''));
}
/* 10 ORBIT に並べる子の一覧。メニューの「待機中のエージェント」がオンなら、動いていないモデルも決まった順で足す
   （位置が子の出入りで入れ替わらないよう、待機の顔ぶれは固定の順。そこに無い子は後ろに付ける）。オフなら実際に動いた子だけ */
const STANDBY = ['Haiku', 'Sonnet', 'Fable', 'Opus'];
export function orbitSubs(orch, subs) {
  if (!CFG.standby) return subs;
  const all = STANDBY.map(m => (m === orch ? m + ' S' : m));
  return [...all, ...subs.filter(m => !all.includes(m))];
}
export function startData() {
  syncVisibility();
  loadAgent();
  setInterval(loadAgent, 10000);
}

/* 世界の色（異常度）。注意・危険の色はテーマ固定で、ユーザーの色では上書きしない */
/* 判定は core/alarm.js（CPU・COMMIT・空きメモリ。しきい値は thresholds.json）。D.causes に原因の一覧（重い順） */
function targetLevel() {
  D.causes = causes(D.S, D.disp.cpuSlow);
  return D.causes.length ? D.causes[0].lvl : 0;
}
export function alarmMix(base) {
  // base(RGB配列) を、いまの異常度に応じて注意色・危険色へ移す
  const t = TH(),
    L = D.level;
  return L <= 1 ? mix(base, hex2(t.warn), clamp(L, 0, 1)) : mix(hex2(t.warn), hex2(t.crit), clamp(L - 1, 0, 1));
}
export const ac = (a = 1) => rgba(D.ACC, a);
export const live = () => D.S && performance.now() / 1000 - D.lastRecv < 6; // 0.5 秒ごとに届く。6 秒途切れたら OFFLINE

/* 1フレームに1回だけ呼ぶ */
export function tick(now, dt) {
  const S = D.S,
    d = D.disp;
  if (S) {
    // ならしは時間（dt）で決める。描く回数（1秒に30回まで）が変わっても、なめらかさは同じ（前の 60 回で 0.15 / 0.1 と同じ速さ）
    const k1 = 1 - Math.exp(-dt / 0.1),
      k2 = 1 - Math.exp(-dt / 0.16);
    for (const k of ['cpu', 'disk', 'net']) d[k] += (S[k] - d[k]) * k1;
    d.mem += (S.mem_used - d.mem) * k1;
    d.ctx += ((S.kernel ? S.kernel.ctx : 0) - d.ctx) * k2;
    // ふだんの量（約30秒でならした値）。19 の粒子は「ふだんと比べて何倍か」で動かす
    const kc = S.kernel ? S.kernel.ctx : 0,
      ki = S.kernel ? S.kernel.intr : 0,
      ka = 1 - Math.exp(-dt / 30);
    if (!(d.ctxAvg > 0)) {
      d.ctxAvg = kc;
      d.intrAvg = ki;
    } else {
      d.ctxAvg += (kc - d.ctxAvg) * ka;
      d.intrAvg += (ki - d.intrAvg) * ka;
    }
    d.cpuSlow += (S.cpu - d.cpuSlow) * (1 - Math.exp(-dt / 1.5));
  }
  D.level += (targetLevel() - D.level) * (1 - Math.exp(-dt / 0.8));
  D.ACC = alarmMix(hex2(CFG.accentOn ? CFG.accent : TH().normal));
  if (PREVIEW.k === 'accent') {
    const q = 0.5 + 0.5 * Math.sin((now - PREVIEW.t0) * 6);
    const lum = (D.ACC[0] + D.ACC[1] + D.ACC[2]) / 3;
    D.ACC = mix(D.ACC, lum > 190 ? [40, 40, 40] : [255, 255, 255], 0.8 * q);
  } // 基本色が効く場所を点滅させる（明るい色なら暗く）
  const sess = D.sessions[0];
  let rt = 0,
    dur = 1;
  if (sess && sess.real && sess.live) {
    // 動いている本当の会話：再生ではなく、そのまま今の様子（rt＝今）。作業中の子は今まで伸ばす
    rt = Math.max(0, Date.now() / 1000 - sess.t0);
    dur = Math.max(rt, 1);
    for (const e of sess.events) {
      if (e.run) e.end = Math.max(e.start, rt);
      if (e.end > dur) dur = e.end;
    } // 毎フレームの配列づくりと展開をやめる（events が多いと展開は上限で壊れる。2026-12-02）
    D.sess = D.replay = { sess, rt, dur };
    return;
  }
  if (sess) {
    dur = Math.max(1, ...sess.events.map(e => e.end), ...(sess.synth ? [sess.synth[1]] : [0]));
    rt = ((performance.now() - D.replayStart) / 1000) % (dur + 3);
  }
  // 止まっている本当の会話：10・11・12・27 は最後の様子のまま（待機中）、14 だけ繰り返し再生する
  // 本当の会話は長い（最大 30 分）ので、1 周 約 40 秒に縮めて再生する
  const k = sess && sess.real ? Math.max(1, dur / 40) : 1;
  if (k > 1) rt = (((performance.now() - D.replayStart) / 1000) * k) % (dur + 3 * k);
  D.replay = { sess, rt, dur, k };
  D.sess = sess && sess.real ? { sess, rt: dur, dur } : D.replay;
}
