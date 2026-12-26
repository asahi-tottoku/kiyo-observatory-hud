/* 28〜38（v4.1 で追加した実測。データは observatory.py の collectors.py が S.x に入れる） */
import { F, FS } from '../core/config.js';
import { t } from '../core/i18n.js';
import { D, ac } from '../core/data.js';
import { ctx, PAL, txt, fitText, glow, noglow, empty, VIEW } from '../core/draw.js';
import { clamp, fmtN, hash, mcol, rgba } from '../core/util.js';

const X = () => (D.S && D.S.x) || {};
const MC = { opus: mcol('Opus'), sonnet: mcol('Sonnet'), haiku: mcol('Haiku'), fable: mcol('Fable'), other: '#cccccc' };
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const hm = s =>
  s >= 3600
    ? `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`
    : s >= 60
      ? `${Math.floor(s / 60)}m${String(Math.round(s % 60)).padStart(2, '0')}s`
      : `${Math.round(s)}s`;
const clock = t => new Date(t * 1000).toTimeString().slice(0, 5);
const day = s => {
  const d = new Date(s * 1000),
    n = new Date();
  return d.toDateString() === n.toDateString() ? t('今日') : `${d.getMonth() + 1}/${d.getDate()}`;
};
const waiting = (w, h) => empty(t('取得中…'), w, h);
const STATE_ORDER = ['使用中', '開発中', '寝かせ中', '構想のみ'];
const mbText = mb => (mb >= 1024 ? (mb / 1024).toFixed(1) + 'GB' : mb + 'MB');
function bar(x, y, w, h, f, col) {
  ctx.strokeStyle = PAL.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = col;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 1) * clamp(f, 0, 1)), h - 1);
}
const psDown = w => {
  if (X().ps_ok !== false) return 0;
  txt(fitText(t('⚠ 監視の PowerShell が止まっています（10秒後に再起動）'), F(9), w - 4), 2, 0, F(9), PAL.warn);
  return 14;
};
const lvl = (v, warn, crit) => (v >= crit ? PAL.crit : v >= warn ? PAL.warn : ac());

export default [
  /* 28 Claude Code の使用量（実測。会話記録から数だけ） */
  {
    id: '28',
    title: 'CLAUDE USAGE',
    sub: '実測 · 会話記録のトークン（今日）',
    kind: 'M',
    min: { w: 4, h: 4 },
    def: { w: 8, h: 8 },
    fps: 4,
    // ホイールで送るときの高さ。モデルの行は上半分に入る決まりなので、行が全部入る高さの 2 倍と、下のグラフが 60px 取れる高さの大きいほう
    scrollH() {
      const c = X().claude;
      if (!c || !c.ok) return 0;
      const n = Math.max(1, Object.keys(c.models).length),
        list = 15 + n * 16 * FS.k;
      return Math.ceil(Math.max(2 * (list - 2 * FS.k) + 2, list + 6 + 60 + 12));
    },
    render(w, h) {
      const c = X().claude;
      if (!c) return waiting(w, h);
      if (!c.ok) return empty(t('~/.claude/projects が見つかりません'), w, h);
      const ms = Object.entries(c.models).sort((a, b) => b[1].out + b[1].in + b[1].cr + b[1].cc - (a[1].out + a[1].in + a[1].cr + a[1].cc));
      const tot = m => m.in + m.cr + m.cc + m.out,
        mx = Math.max(1, ...ms.map(([, m]) => tot(m)));
      txt(
        t('会話 {s}   子 {k}', { s: c.sessions_today, k: Object.values(c.subs_today).reduce((a, b) => a + b, 0) }),
        w - 2,
        0,
        F(10),
        PAL.mute,
        'right'
      );
      txt(t('読み込み（うちキャッシュ）/ 出力'), 2, 0, F(9), PAL.mute);
      let y = 15;
      const bw = Math.max(30, w - 190);
      for (const [k, m] of ms) {
        if (y + 14 * FS.k > h * 0.5 && y > 15) break;
        const col = MC[k] || MC.other;
        txt(cap(k), 2, y, F(10, true), col);
        bar(56, y + 2, bw, 8, tot(m) / mx, rgba(col, 0.35));
        ctx.fillStyle = col;
        ctx.fillRect(57, y + 3, (bw - 1) * clamp(m.out / mx, 0, 1) + 1, 7);
        txt(
          `${fmtN(m.in + m.cr + m.cc)} (${Math.round((100 * m.cr) / Math.max(1, m.in + m.cr + m.cc))}%) / ${fmtN(m.out)}`,
          w - 2,
          y,
          F(10),
          PAL.text,
          'right'
        );
        y += 16 * FS.k;
      }
      if (!ms.length) {
        txt(t('今日はまだ使っていません'), 2, y, F(10), PAL.mute);
        y += 16 * FS.k;
      }
      // 直近3時間・5分ごとの出力トークン（モデル別に積む）
      const gy = y + 6,
        gh = h - gy - 12;
      if (gh < 20) return;
      const t1 = Math.floor(Date.now() / 1000 / 300) * 300,
        t0 = t1 - 35 * 300,
        BW = (w - 4) / 36,
        bk = new Map(c.buckets),
        bmx = Math.max(
          1,
          ...c.buckets.map(([, b]) =>
            Object.entries(b)
              .filter(([k]) => k !== '_read')
              .reduce((a, [, v]) => a + v, 0)
          )
        );
      ctx.strokeStyle = PAL.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(2.5, gy + 0.5, w - 5, gh);
      for (let i = 0; i < 36; i++) {
        const b = bk.get(t0 + i * 300);
        if (!b) continue;
        let yy = gy + gh;
        for (const k of ['opus', 'fable', 'sonnet', 'haiku', 'other']) {
          const v = b[k] || 0;
          if (!v) continue;
          const hh = ((gh - 2) * v) / bmx;
          ctx.fillStyle = rgba(MC[k], 0.8);
          ctx.fillRect(3 + i * BW, yy - hh, Math.max(1, BW - 1), hh);
          yy -= hh;
        }
      }
      txt('-3h', 3, h - 10, F(8), PAL.mute);
      txt(t('出力トークン / 5分'), w / 2, h - 10, F(8), PAL.mute, 'center');
      txt('now', w - 3, h - 10, F(8), PAL.mute, 'right');
    }
  },
  /* 29 動いている会話と子 */
  {
    id: '29',
    title: 'CLAUDE SESSIONS',
    sub: '実測 · 2分以内に動いた会話と子',
    kind: 'M',
    min: { w: 4, h: 3 },
    def: { w: 6, h: 6 },
    fps: 4,
    render(w, h, now) {
      const c = X().claude;
      if (!c) return waiting(w, h);
      if (!c.ok) return empty(t('~/.claude/projects が見つかりません'), w, h);
      if (!c.active.length) return txt(t('いま動いている会話はありません'), 2, 2, F(10), PAL.mute);
      let y = 2;
      for (const a of c.active) {
        if (y + 15 * FS.k > h) break;
        const col = MC[a.model] || MC.other,
          on = a.idle < 20;
        if (on) glow(col, 8);
        ctx.fillStyle = rgba(col, on ? 1 : 0.4);
        ctx.beginPath();
        ctx.arc(7, y + 6, on ? 4 + Math.sin(now * 6) : 3, 0, 7);
        ctx.fill();
        noglow();
        txt(fitText(a.app === 'その他' ? t('その他') : a.app, F(10, true), w * 0.42), 16, y, F(10, true), on ? PAL.text : rgba(PAL.text, 0.6));
        let kx = 16 + w * 0.42 + 4;
        for (const k of a.kids_live.slice(0, 6)) {
          ctx.fillStyle = MC[k] || MC.other;
          ctx.fillRect(kx, y + 3, 6, 6);
          kx += 8;
        }
        txt(t('子{k}  出力{o}/10m  {s}s前', { k: a.kids, o: fmtN(a.out10m), s: a.idle }), w - 2, y, F(9), PAL.mute, 'right');
        y += 16 * FS.k;
      }
    }
  },
  /* 30 自分のアプリ（アプリ一覧.md） */
  {
    id: '30',
    title: 'MY APPS',
    sub: '実測 · アプリ一覧のアプリが動いているか',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 6, h: 8 },
    fps: 2,
    render(w, h) {
      const a = X().apps;
      if (!a) return waiting(w, h);
      if (!a.ok) return empty(t('アプリ一覧.md を読めません'), w, h);
      // 動いているものを重い順（CPU、同じならメモリ）に上へ。止まっているものは一覧の状態の順（使用中→開発中→寝かせ中→構想のみ）
      const rank = s => {
        const i = STATE_ORDER.indexOf(s);
        return i < 0 ? STATE_ORDER.length : i;
      };
      const list = a.apps
        .slice()
        .sort(
          (p, q) =>
            q.running - p.running ||
            (q.cpu || 0) - (p.cpu || 0) ||
            (q.mb || 0) - (p.mb || 0) ||
            (!p.running && rank(p.state) - rank(q.state))
        );
      const on = list.filter(p => p.running);
      const sumCpu = on.reduce((s, p) => s + (p.cpu || 0), 0),
        sumMb = on.reduce((s, p) => s + (p.mb || 0), 0);
      txt(
        t('動作中 {a} / {b}  計 {c}% {m}', { a: on.length, b: list.length, c: sumCpu.toFixed(1), m: mbText(sumMb) }),
        w - 2,
        0,
        F(9),
        PAL.mute,
        'right'
      );
      const cpuTop = Math.max(5, ...on.map(p => p.cpu || 0));
      let y = 14;
      // 入りきらないときは、最後の1行を「ほか N 件」にする
      const rowH = 15 * FS.k,
        fit = Math.max(0, Math.floor((h - 14 - 14 * FS.k) / rowH) + 1),
        shown = list.length > fit ? Math.max(0, fit - 1) : list.length;
      for (const [i, p] of list.entries()) {
        if (i >= shown) {
          const rest = list.length - shown;
          if (y + 14 * FS.k > h) break; // 窓がとても低いときは窓の外に書かない
          const how = VIEW.h < Infinity ? t('ホイールで送る') : t('ウィンドウを伸ばす'); // 統合した窓は送れない
          txt(t('ほか {n} 件（{how}と見えます）', { n: rest, how }), 16, y, F(9), rgba(PAL.mute, 0.8));
          break;
        }
        if (p.running) {
          // 行の下の細い実線＝CPU（いちばん重いアプリ、または 5% を幅いっぱいとする）
          ctx.fillStyle = rgba(ac(), 0.55);
          ctx.fillRect(16, y + 13 * FS.k, Math.max(1, (w - 18) * Math.min(1, (p.cpu || 0) / cpuTop)), 1.5);
        }
        ctx.fillStyle = p.running ? ac() : rgba(PAL.mute, 0.5);
        if (p.running) glow(ac(), 6);
        ctx.beginPath();
        ctx.arc(6, y + 6, 3.5, 0, 7);
        ctx.fill();
        noglow();
        // 狭いときはポートを省いて、名前の場所を残す
        const load = `${(p.cpu || 0).toFixed(1)}%  ${mbText(p.mb || 0)}`,
          ports = p.ports.length ? ':' + p.ports.join(' :') + ' ' : '';
        const right = p.running ? (w >= 300 ? `${load}  ${ports}×${p.n}` : `${load} ×${p.n}`) : `${t('停止中')} · ${t(p.state)}`;
        ctx.font = F(9);
        const rw = ctx.measureText(right).width;
        txt(fitText(p.name, F(10), Math.max(20, w - 26 - rw)), 16, y, F(10), p.running ? PAL.text : PAL.mute);
        txt(right, w - 2, y, F(9), p.running ? ac() : PAL.mute, 'right');
        y += 15 * FS.k;
      }
    }
  },
  /* 31 待ち受けポート */
  {
    id: '31',
    title: 'PORTS',
    sub: '実測 · 待ち受け中のポート（自分のアプリを上に）',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 6, h: 8 },
    fps: 2,
    render(w, h) {
      const ps = X().ports;
      if (!ps) return waiting(w, h);
      if (!ps.length) return empty(t('待ち受けはありません'), w, h);
      txt(t('■ = このPCの中だけ   □ = ネットワークからも届く'), 2, 0, F(9), PAL.mute);
      let y = 15;
      for (const p of ps) {
        if (y + 14 * FS.k > h) break;
        const col = p.clash ? PAL.warn : p.apps.length ? ac() : PAL.text;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        p.local ? ctx.fillRect(3, y + 3, 7, 7) : ctx.strokeRect(3.5, y + 3.5, 7, 7);
        txt(String(p.port).padStart(5), 16, y, F(10, true), col);
        txt(
          fitText(
            (p.apps.length ? p.apps.join(',') + ' · ' : '') + p.names.join(', ') + (p.clash ? '  ⚠ ' + t('重複') : ''),
            F(10),
            w - 66
          ),
          62,
          y,
          F(10),
          p.apps.length || p.clash ? col : rgba(PAL.text, 0.7)
        );
        y += 15 * FS.k;
      }
    }
  },
  /* 32 前面のアプリ（ウィンドウのタイトルは取らない） */
  {
    id: '32',
    title: 'FOREGROUND',
    sub: '実測 · 前面のアプリ（直近60分）',
    kind: 'M',
    min: { w: 4, h: 4 },
    def: { w: 8, h: 6 },
    fps: 2,
    render(w, h) {
      const f = X().fg;
      if (!f) return waiting(w, h);
      const tnow = Date.now() / 1000,
        col = n => `hsl(${150 + Math.round(hash(n) * 140)},65%,62%)`;
      txt(fitText(t(f.cur), F(14, true), w - 90), 2, 0, F(14, true), PAL.text);
      txt(hm(f.cur_s), w - 2, 3, F(11), ac(), 'right');
      const by = 22,
        bh = 12,
        x0 = 2,
        x1 = w - 2,
        BX = t => x0 + (x1 - x0) * (1 - (tnow - t) / 3600);
      ctx.strokeStyle = PAL.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.5, by + 0.5, x1 - x0 - 1, bh);
      for (const [a, b, n] of f.bands || []) {
        const xa = Math.max(x0, BX(a)),
          xb = Math.min(x1, BX(b));
        if (xb <= xa) continue;
        ctx.fillStyle = col(n);
        ctx.globalAlpha = 0.75;
        ctx.fillRect(xa, by + 1, Math.max(1, xb - xa), bh - 1);
        ctx.globalAlpha = 1;
      }
      txt('-60m', x0, by + bh + 2, F(8), PAL.mute);
      txt('now', x1, by + bh + 2, F(8), PAL.mute, 'right');
      let y = by + bh + 14;
      const tot = Math.max(
        1,
        (f.totals || []).reduce((a, t) => a + t.s, 0)
      );
      txt(t('起動してからの合計（{t}〜）', { t: clock(f.since) }), 2, y, F(9), PAL.mute);
      y += 13 * FS.k;
      for (const t of f.totals || []) {
        if (y + 13 * FS.k > h) break;
        ctx.fillStyle = col(t.name);
        ctx.fillRect(3, y + 3, 7, 7);
        txt(fitText(t.name, F(10), w - 130), 16, y, F(10), PAL.text);
        bar(w - 110, y + 3, 50, 6, t.s / tot, ac(0.8));
        txt(hm(t.s), w - 2, y, F(9), PAL.mute, 'right');
        y += 14 * FS.k;
      }
    }
  },
  /* 33 ディスクの応答時間と待ち行列 */
  {
    id: '33',
    title: 'DISK LATENCY',
    sub: '実測 · ディスクの応答の時間（ms）と順番待ちの数',
    kind: 'M',
    fps: 15,
    min: { w: 3, h: 4 },
    def: { w: 5, h: 4 },
    views: ['graph', 'meter', 'scope', 'list'],
    metric: () => {
      const d = X().disk2 || { lat_ms: 0, r_ms: 0, w_ms: 0, queue: 0, busy: 0 };
      return {
        val: d.lat_ms,
        fmt: v => v.toFixed(v >= 10 ? 0 : 1),
        unit: 'ms',
        arr: D.hist.dlat,
        max: Math.max(50, ...D.hist.dlat.map(p => p.v)),
        zones: true,
        sub: `R ${d.r_ms}  W ${d.w_ms}  ${t('待ち')} ${d.queue}  ${t('使用')} ${d.busy}%`
      };
    },
    render(w, h) {
      const d = X().disk2;
      if (!d) return waiting(w, h);
      let y = 2;
      for (const [k, v, u, f, col] of [
        [t('応答（平均）'), d.lat_ms, 'ms', d.lat_ms / 50, lvl(d.lat_ms, 20, 50)],
        [t('読み'), d.r_ms, 'ms', d.r_ms / 50, lvl(d.r_ms, 20, 50)],
        [t('書き'), d.w_ms, 'ms', d.w_ms / 50, lvl(d.w_ms, 20, 50)],
        [t('待ち行列'), d.queue, '', d.queue / 4, lvl(d.queue, 2, 4)],
        [t('使用中'), d.busy, '%', d.busy / 100, lvl(d.busy, 80, 95)]
      ]) {
        if (y + 14 * FS.k > h) break;
        txt(k, 2, y, F(10), PAL.text);
        bar(84, y + 3, Math.max(20, w - 150), 7, f, col);
        txt(`${v}${u}`, w - 2, y, F(10), col === ac() ? PAL.mute : col, 'right');
        y += 15 * FS.k;
      }
    }
  },
  /* 34 確定済みメモリとページフォールト */
  {
    id: '34',
    title: 'COMMIT',
    sub: '実測 · 使うと約束したメモリ / 上限 と、ページの読み直し',
    kind: 'M',
    min: { w: 3, h: 4 },
    def: { w: 5, h: 7 },
    views: ['list', 'graph', 'meter', 'scope'],
    fps: 4,
    metric: () => {
      const c = X().commit || { used: 0, limit: 1, pf: 0 };
      return {
        val: c.limit ? (100 * c.used) / c.limit : 0,
        fmt: v => v.toFixed(0),
        unit: '%',
        arr: D.hist.commit,
        max: 100,
        zones: true,
        sub: `${c.used} / ${c.limit} GB  PF ${fmtN(c.pf)}/s`
      };
    },
    render(w, h) {
      const c = X().commit;
      if (!c) return waiting(w, h);
      const f = c.limit ? c.used / c.limit : 0,
        col = lvl(f * 100, 70, 90);
      txt(`${c.used} / ${c.limit} GB`, 2, 0, F(12, true), PAL.text);
      txt(`${(f * 100).toFixed(0)}%`, w - 2, 0, F(12, true), col, 'right');
      bar(2, 17, w - 5, 7, f, col);
      txt(t('ページフォールト {a}/s   ディスクとのやり取り {b} ページ/s', { a: fmtN(c.pf), b: fmtN(c.hard) }), 2, 29, F(9), PAL.mute);
      let y = 44;
      txt(t('確定済みを使っているプロセス（プライベート）'), 2, y, F(9), PAL.mute);
      y += 13 * FS.k;
      const mx = Math.max(0.1, ...c.top.map(t => t.gb));
      for (const t of c.top) {
        if (y + 13 * FS.k > h) break;
        txt(fitText(t.name, F(10), w - 130), 2, y, F(10), PAL.text);
        bar(w - 110, y + 3, 50, 6, t.gb / mx, ac(0.8));
        txt(t.gb.toFixed(2) + 'G', w - 2, y, F(10), PAL.mute, 'right');
        y += 14 * FS.k;
      }
    }
  },
  /* 35 スリープ・復帰・起動の履歴 */
  {
    id: '35',
    title: 'POWER EVENTS',
    sub: '実測 · イベントログ（7日）',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 5, h: 6 },
    fps: 1,
    render(w, h) {
      const ev = X().power_ev;
      if (!ev) return waiting(w, h);
      if (!ev.length) return empty(t('7日以内の記録はありません'), w, h);
      const ic = { boot: '▲', shutdown: '▼', sleep: '◐', wake: '◑', crash: '✕', other: '·' };
      let y = 2 + psDown(w);
      for (const e of ev) {
        if (y + 14 * FS.k > h) break;
        const col = e.kind === 'crash' ? PAL.crit : e.kind === 'boot' || e.kind === 'wake' ? ac() : PAL.text;
        txt(`${day(e.t)} ${clock(e.t)}`, 2, y, F(10), PAL.mute);
        txt(`${ic[e.kind] || '·'} ${t(e.label)}`, 84, y, F(10), col);
        txt(`ID ${e.id}`, w - 2, y, F(9), rgba(PAL.mute, 0.7), 'right');
        y += 15 * FS.k;
      }
    }
  },
  /* 36 USB の抜き差し */
  {
    id: '36',
    title: 'USB',
    sub: '実測 · 抜き差しと、いまつながっている機器',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 5, h: 6 },
    fps: 2,
    render(w, h) {
      const u = X().usb;
      if (!u) return waiting(w, h);
      const tnow = Date.now() / 1000;
      let y = 2 + psDown(w);
      const live = u.live.slice().reverse(),
        hist = u.hist || [];
      if (!live.length) {
        txt(t('起動してからの抜き差しはありません'), 2, y, F(9), PAL.mute);
        y += 14 * FS.k;
      }
      for (const e of live) {
        if (y + 14 * FS.k > h) break;
        const fresh = tnow - e.t < 10,
          col = e.kind === 'in' ? ac() : PAL.text;
        if (fresh) glow(col, 10);
        txt(`${clock(e.t)} ${e.kind === 'in' ? t('＋ 接続') : t('－ 取り外し')}`, 2, y, F(10, fresh), col);
        noglow();
        txt(fitText(e.name, F(10), w - 110), w - 2, y, F(10), PAL.text, 'right');
        y += 15 * FS.k;
      }
      y += 3 * FS.k;
      if (y + 14 * FS.k > h) return;
      txt(t('いまつながっている {n}', { n: u.now.length }), 2, y, F(9), PAL.mute);
      y += 13 * FS.k;
      for (const d of u.now) {
        if (y + 13 * FS.k > h) break;
        txt(fitText(d.name, F(10), w - 4), 8, y, F(10), rgba(PAL.text, 0.8));
        y += 14 * FS.k;
      }
      if (y + 26 * FS.k > h || !hist.length) return;
      y += 3 * FS.k;
      txt(t('7日以内の記録（イベントログ。取り外しは記録されないことがある）'), 2, y, F(9), PAL.mute);
      y += 13 * FS.k;
      for (const e of hist) {
        if (y + 13 * FS.k > h) break;
        txt(`${day(e.t)} ${clock(e.t)}  ${e.kind === 'start' ? t('開始') : t('取り外し')}  ${e.name}`, 8, y, F(9), rgba(PAL.text, 0.6));
        y += 13 * FS.k;
      }
    }
  },
  /* 37 GPU */
  {
    id: '37',
    title: 'GPU',
    sub: '実測 · 使用率（いちばん忙しい部分）と共有メモリ',
    kind: 'M',
    fps: 15,
    min: { w: 3, h: 4 },
    def: { w: 5, h: 5 },
    views: ['graph', 'meter', 'scope', 'list'],
    metric: () => {
      const g = X().gpu || { pct: 0, shared_gb: 0, ded_gb: 0 };
      return {
        val: g.pct,
        fmt: v => v.toFixed(0),
        unit: '%',
        arr: D.hist.gpu,
        max: 100,
        zones: true,
        sub: `${t('共有')} ${g.shared_gb}GB${g.ded_gb ? `  ${t('専用')} ` + g.ded_gb + 'GB' : ''}`
      };
    },
    render(w, h) {
      const g = X().gpu;
      if (!g) return waiting(w, h);
      let y = 2;
      for (const [k, v] of Object.entries(g.engines).sort((a, b) => b[1] - a[1])) {
        if (y + 14 * FS.k > h) break;
        txt(k || '?', 2, y, F(10), PAL.text);
        bar(110, y + 3, Math.max(20, w - 160), 7, v / 100, lvl(v, 70, 90));
        txt(v.toFixed(0) + '%', w - 2, y, F(10), PAL.mute, 'right');
        y += 15 * FS.k;
      }
      y += 4 * FS.k;
      txt(t('共有メモリ {a} GB   専用 {b} GB', { a: g.shared_gb, b: g.ded_gb }), 2, y, F(9), PAL.mute);
      y += 14 * FS.k;
      for (const p of g.top) {
        if (y + 13 * FS.k > h) break;
        txt(fitText(p.name, F(10), w - 60), 8, y, F(10), PAL.text);
        txt(p.pct.toFixed(0) + '%', w - 2, y, F(10), ac(), 'right');
        y += 14 * FS.k;
      }
    }
  },
  /* 38 温度・ファン（LibreHardwareMonitor） */
  {
    id: '38',
    title: 'TEMPS / FANS',
    sub: '実測 · 温度とファンの回転（LibreHardwareMonitor から）',
    kind: 'M',
    min: { w: 3, h: 4 },
    def: { w: 5, h: 7 },
    fps: 2,
    render(w, h) {
      const tm = X().temps;
      if (!tm) return waiting(w, h);
      if (!tm.ok) {
        const lines = [
          'LibreHardwareMonitor から取れていません。',
          '管理者として起動し、Options →',
          'Remote Web Server → Run をオンに',
          '（ポート 8085）すると表示されます。'
        ].map(s => t(s));
        lines.forEach((s, i) => txt(fitText(s, F(10), w - 4), 2, 2 + i * 15, F(10), i ? PAL.mute : PAL.warn));
        return;
      }
      let y = 2;
      for (const s of tm.temps) {
        if (y + 14 * FS.k > h) break;
        const col = lvl(s.v, 80, 95);
        txt(fitText(`${s.hw ? s.hw + ' · ' : ''}${s.name}`, F(10), w - 120), 2, y, F(10), PAL.text);
        bar(w - 100, y + 3, 50, 7, s.v / 105, col);
        txt(s.v.toFixed(0) + '°C', w - 2, y, F(10), col === ac() ? PAL.mute : col, 'right');
        y += 15 * FS.k;
      }
      if (tm.fans.length && y + 28 < h) {
        y += 4 * FS.k;
        for (const s of tm.fans) {
          if (y + 14 * FS.k > h) break;
          txt(fitText(s.name, F(10), w - 80), 2, y, F(10), PAL.text);
          txt(`${Math.round(s.v)} RPM`, w - 2, y, F(10), PAL.mute, 'right');
          y += 15 * FS.k;
        }
      }
    }
  }
];
