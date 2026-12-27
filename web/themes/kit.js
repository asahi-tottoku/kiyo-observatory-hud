/* テーマ（宇宙・脳・コックピット）の描画の小道具。
   design/themes_v2.js の参考画像の描き方を、本番の実データで動くように移したもの。
   数値はすべて D（実測）と D.sess（自己申告ログ）から取る。ダミーの値は使わない */
import { CFG, TH, FONT, FS, glowK } from '../core/config.js';
import { D, orbitSubs } from '../core/data.js';
import { ctx, swapCtx } from '../core/draw.js';
import { clamp, hash, rgba as rgbaU } from '../core/util.js';
import { t } from '../core/i18n.js';

export const rgba = (c, a = 1) => rgbaU(c, a);
/* 色。base はユーザーの基本色（異常時は注意・危険の色へ移る）、hi は明るい文字、acc はテーマの差し色。warn / crit はテーマ固定 */
export const C = { base: [143, 214, 255], hi: '#dff4ff', acc: '#b28cff', warn: '#ffb347', crit: '#ff4d5e' };
export function pal() {
  const th = TH();
  C.base = D.ACC;
  C.hi = th.hi || th.text;
  C.acc = th.acc2 || th.normal;
  C.warn = th.warn;
  C.crit = th.crit;
  return C;
}

/* 決まった乱数（同じ種なら毎回同じ絵） */
export function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gauss = r => (r() + r() + r() - 1.5) / 1.5;
export const off = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
export function makeNoise(seed) {
  const r = rng(seed),
    P = new Float32Array(65536);
  for (let i = 0; i < P.length; i++) P[i] = r();
  const f = t => t * t * (3 - 2 * t),
    g = (a, b) => P[((a & 255) << 8) | (b & 255)];
  return (x, y) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      u = f(x - xi),
      v = f(y - yi);
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
}

/* 重い下地（銀河・星雲・脳の模様）は、ウィンドウの大きさが変わったときだけ作り直す。
   ドラッグで大きさを変えている間は前の絵を伸び縮みさせて使い、止まって 0.35 秒たってから作り直す */
const TEX = new Map();
export function sized(key, w, h, build) {
  const now = performance.now() / 1000,
    sz = Math.round(w) + 'x' + Math.round(h);
  let e = TEX.get(key);
  if (!e) {
    e = { sz, c: build(), t: now };
    TEX.set(key, e);
    return e.c;
  }
  if (e.sz !== sz) {
    if (e.want !== sz) {
      e.want = sz;
      e.t = now;
    } else if (now - e.t > 0.35) {
      e.c = build();
      e.sz = sz;
      e.want = null;
    }
  } else e.want = null;
  return e.c;
}

/* 丸いぼかしの光（中心が一番濃く、縁で消える）。形はいつも同じなので、色と大きさの段ごとに 1 度だけ絵を作り、濃さを変えてはり付ける。
   その場でグラデーションを作ると、1 つずつ GPU の別の仕事になって重い（FAIRY の 07 は 1 コマに約 500 個。2026-12-27）。
   mid＝半径の at（ふだん 1/4）の所の濃さ（中心を 1 として。0 なら縁までまっすぐ薄れる）、out＝そこから縁までの色（ふだんは中心と同じ）。
   絵を作るのは同じ色と大きさが 0.25 秒より長く使われてから（注意・危険で色が移っている間は毎コマ色が変わるので、作らずその場で描く） */
const SOFT = new Map(), // 色 → (大きさの段と mid → 絵)
  SOFT_MAX = 160; // これより大きい光（画面の画素の半径）は数が少ないので、その場で描く
export function softDot(x, y, r, color, a, mid = 0, at = 0.25, out = color) {
  if (!(r > 0) || !(a > 0)) return;
  const R = r * (window.devicePixelRatio || 1);
  if (R <= SOFT_MAX && a <= 1 && (typeof color !== 'string' || color[0] === '#')) {
    const q = Math.max(4, Math.ceil(Math.log2(R) * 2)), // 大きさの段（√2 倍ごと）。縮めて使うのは 7 割まで
      ck =
        typeof color !== 'string'
          ? ((color[0] | 0) << 16) | ((color[1] | 0) << 8) | (color[2] | 0)
          : out === color
            ? color
            : color + '|' + at + out,
      key = q * 65536 + Math.round(mid * 65535),
      now = performance.now();
    let m = SOFT.get(ck);
    if (!m) SOFT.set(ck, (m = new Map()));
    let e = m.get(key);
    if (!e) {
      if (++softN > 600) softTrim(now);
      m.set(key, (e = { t0: now, used: now, im: null }));
    }
    e.used = now;
    if (!e.im && now - e.t0 > 250) e.im = softImg(color, Math.pow(2, q / 2), mid, at, out);
    if (e.im) {
      const ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * a;
      ctx.drawImage(e.im, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = ga;
      return;
    }
  }
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  if (mid) g.addColorStop(at, rgba(out, a * mid));
  g.addColorStop(1, rgba(out, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
}
let softN = 0;
// 5 秒使っていない絵を捨てる
function softTrim(now) {
  softN = 1;
  for (const [ck, m] of SOFT) {
    for (const [k, v] of m) if (now - v.used > 5000) m.delete(k);
    softN += m.size;
    if (!m.size) SOFT.delete(ck);
  }
}
function softImg(color, R, mid, at, out) {
  const n = Math.ceil(R) * 2,
    c = new OffscreenCanvas(n, n),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, rgba(color, 1));
  if (mid) gr.addColorStop(at, rgba(out, mid));
  gr.addColorStop(1, rgba(out, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
  return c.transferToImageBitmap();
}
/* 動かない飾り（影つきの線など、描くのが重い物）を窓の大きさの透明な絵に 1 度だけ描き、毎コマはり付ける。
   draw(k) は k 倍の濃さで描く関数、k＝今の濃さ（0〜1）、stamp＝見た目を決める値（色など。変わったら描き直す）。
   色が移っている間（stamp が毎コマ変わる）は、絵を作らずにその場で描く。'lighter' で重ねる物に使う（2026-12-27） */
const STILL = new Map();
export function still(key, w, h, stamp, k, draw) {
  const t = ctx.getTransform().a || 1,
    W = Math.ceil(w * t),
    H = Math.ceil(h * t),
    s = `${W}x${H}|${t}|${stamp}`,
    now = performance.now();
  let e = STILL.get(key);
  if (!e || e.s !== s) STILL.set(key, (e = { s, t0: now, im: null }));
  if (!e.im && now - e.t0 > 250) {
    const c = new OffscreenCanvas(W, H),
      g = c.getContext('2d'),
      p = swapCtx(g);
    g.setTransform(t, 0, 0, t, 0, 0);
    g.globalCompositeOperation = 'lighter';
    try {
      draw(1);
    } finally {
      swapCtx(p);
    }
    e.im = c.transferToImageBitmap();
  }
  if (!e.im) return draw(k);
  ctx.save();
  ctx.globalAlpha *= k;
  ctx.drawImage(e.im, 0, 0, W / t, H / t);
  ctx.restore();
}
/* 光る点。光の強さの設定（glowK）が 0 なら芯だけ */
export function glowDot(x, y, r, color, a = 1) {
  const gk = Math.min(1.6, glowK() || 0),
    gr = r * (1 + 3 * Math.min(1, gk));
  if (gk > 0.02) softDot(x, y, gr, color, 0.9 * a, (0.35 * Math.min(1, gk)) / 0.9);
  else {
    ctx.fillStyle = rgba(color, 0.8 * a);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = rgba('#ffffff', 0.85 * a);
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.6, r * 0.55), 0, 7);
  ctx.fill();
}
export function spikes(x, y, len, color, a = 1, c = ctx) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  [
    [1, 0],
    [0, 1]
  ].forEach(([dx, dy]) => {
    const g = c.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
    g.addColorStop(0, rgba(color, 0));
    g.addColorStop(0.5, rgba(color, 0.9 * a));
    g.addColorStop(1, rgba(color, 0));
    c.strokeStyle = g;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(x - dx * len, y - dy * len);
    c.lineTo(x + dx * len, y + dy * len);
    c.stroke(); // 飾り: 星の光の筋
  });
  c.restore();
}
/* 文字（ベースラインは下。黒い影で模様の上でも読める）。大きさは右クリックの「文字の大きさ」に従う */
export const fnt = (px, bold) => `${bold ? 'bold ' : ''}${Math.round(px * FS.k * 10) / 10}px ${FONT()}`;
export function label(txt, x, y, color = C.hi, size = 12, align = 'left', bold = false) {
  ctx.save();
  ctx.font = fnt(size, bold);
  ctx.fillStyle = typeof color === 'string' ? color : rgba(color, 1);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,.95)';
  ctx.shadowBlur = 4;
  ctx.fillText(t(txt), x, y);
  ctx.restore();
}
/* label() で書いた文字が占める箱 [x0, y0, x1, y1]（札どうしのぶつかりを調べるため） */
export function textBox(txt, x, y, size = 12, align = 'left', bold = false) {
  ctx.save();
  ctx.font = fnt(size, bold);
  const tw = ctx.measureText(t(txt)).width;
  ctx.restore();
  const s = size * FS.k;
  const x0 = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
  return [x0 - 2, y - s * 0.95, x0 + tw + 2, y + s * 0.3];
}
/* 箱をまとめた外側の箱 */
export const joinBox = (...bs) => [
  Math.min(...bs.map(b => b[0])),
  Math.min(...bs.map(b => b[1])),
  Math.max(...bs.map(b => b[2])),
  Math.max(...bs.map(b => b[3]))
];
/* 右上の凡例。橙の行は注意色で書く。入りきらないときは行を分ける（3行まで）。draw=false なら描かずに場所だけ返す。
   返り値＝凡例が占める箱 [x0, y0, x1, y1]（ほかの札を重ねないため） */
export function legend(w, items, y = 16, draw = true) {
  ctx.save();
  ctx.font = fnt(10);
  ctx.textBaseline = 'alphabetic';
  const maxW = w - 18,
    gap = 14,
    lh = 13 * FS.k,
    rows = [[]],
    maxRows = w < 480 ? 1 : 3; // 狭い窓では1行だけ（入りきらない項目は出さず、絵と札の場所を空ける）。広げると全部出る
  let rw = 0;
  for (const it of items) {
    const tw = ctx.measureText(t(it)).width;
    if (tw > maxW) continue;
    if (rows[rows.length - 1].length && rw + gap + tw > maxW) {
      if (rows.length >= maxRows) break;
      rows.push([]);
      rw = 0;
    }
    rows[rows.length - 1].push([it, tw]);
    rw += (rw ? gap : 0) + tw;
  }
  let x0 = w - 10;
  if (draw && rows.length > 1)
    rows.forEach((row, r) => {
      const rw2 = row.reduce((a, [, tw]) => a + tw, 0) + gap * (row.length - 1); // 行を分けたときは、絵の上でも読めるよう薄い暗幕を敷く
      ctx.fillStyle = 'rgba(4,3,14,.72)';
      ctx.fillRect(w - 10 - rw2 - 4, y + r * lh - 10 * FS.k - 1, rw2 + 8, lh);
    });
  rows.forEach((row, r) => {
    let x = w - 10;
    for (let i = row.length - 1; i >= 0; i--) {
      const [it, tw] = row[i];
      x -= tw;
      if (draw) {
        ctx.fillStyle = it.includes('橙') ? C.warn : rgba(C.hi, 0.62);
        ctx.shadowColor = 'rgba(0,0,0,.9)';
        ctx.shadowBlur = 3;
        ctx.fillText(t(it), x, y + r * lh); // 橙の行の見分けは日本語の元の文で
      }
      x -= gap;
    }
    x0 = Math.min(x0, x + gap);
  });
  ctx.restore();
  const box = [x0 - 2, y - 10 * FS.k, w - 8, y + (rows.length - 1) * lh + 4];
  lastLegend = { canvas: ctx.canvas, box }; // 起動の知らせ（LAUNCH）を凡例と重ねないため
  return box;
}
let lastLegend = null,
  lastCenter = null; // 直前に centerReadout が書いた CPU の数値の箱（起動の知らせ・原因の札を重ねないため）
/* 同じ窓で 1 秒以内に centerReadout が書いた CPU の数値 { box, zone, H }（無ければ null）。テーマを替えた窓に古い箱を残さないよう時刻も見る */
const centerNow = () => (lastCenter && lastCenter.canvas === ctx.canvas && performance.now() - lastCenter.t < 1000 ? lastCenter : null);
const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/* 起動の知らせの位置。同じ窓の凡例と重なるなら、凡例のすぐ下へずらす（小さな窓で文字が重ならないように）。
   CPU の数値（centerReadout）と重なるなら、その下へ（下に入らなければ右へ）ずらす（2026-12-06。MOON・AURORA など小さな窓で重なっていた）。
   名前の長さで場所が変わらないよう、重なりは決まった幅（約 32 文字ぶん）で調べる。それより長い名前のときだけ、その幅で調べる */
export function launchAt(at = [10, 44]) {
  const lg = lastLegend && lastLegend.canvas === ctx.canvas ? lastLegend.box : null,
    s = 15 * FS.k,
    lb = D.bursts[D.bursts.length - 1],
    tw = x => (lb ? textBox(launchText(lb.name, x), x, 0, 15, 'left', true)[2] - x : 0),
    span = (x, y) => [x - 2, y - s * 0.95, x + Math.max(240 * FS.k, tw(x)), y + 18 + 11 * FS.k * 0.3];
  let [x, y] = at;
  if (lg && overlap([0, y - s * 0.95, 1e9, y + 18 + 11 * FS.k * 0.3], lg)) y = lg[3] + s + 2;
  const cr = centerNow();
  if (cr && overlap(span(x, y), cr.box)) {
    const y2 = cr.box[3] + s + 2;
    if (y2 + 18 + 11 * FS.k * 0.3 < cr.H - 26) y = y2;
    else x = cr.box[2] + 8; // 背の低い窓：CPU の数値の右へ
  }
  return [x, y];
}
/* 中央の CPU（実測。0.5 秒ごとの値をならしたもの）。cap＝数値の上の小さな見出し（COCKPIT は見本どおり「全体CPU」） */
export function centerReadout(cx, cy, size = 1, zoneR = 52 * size, cap = 'CPU') {
  const v = D.S ? D.disp.cpu : 0;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = rgba(C.base, 1);
  ctx.shadowBlur = 16 * Math.min(1.5, glowK());
  ctx.font = `${Math.round(14 * size)}px Bahnschrift, ${FONT()}`;
  ctx.fillText(t(cap), cx, cy - 12 * size);
  ctx.font = `600 ${Math.round(34 * size)}px Bahnschrift, ${FONT()}`;
  ctx.fillText(D.S ? v.toFixed(0) + '%' : '--', cx, cy + 22 * size);
  const hw = ctx.measureText('100%').width / 2 + 4,
    tf = ctx.getTransform();
  ctx.restore();
  // 文字の箱（いちばん広い 100% の幅）と、そのまわりの丸い場所（SPACE などは数値を円で囲む）。起動の知らせ・原因の札をここに重ねない
  lastCenter = {
    canvas: ctx.canvas,
    t: performance.now(),
    box: [cx - hw, cy - 28 * size, cx + hw, cy + 30 * size],
    zone: [cx - zoneR, cy - zoneR, cx + zoneR, cy + zoneR], // zoneR＝数値を囲む円の半径（COCKPIT の計器など、円が大きいテーマは渡す）
    H: ctx.canvas.height / (Math.abs(tf.d) || 1)
  };
}

/* ---------------- 07 用：実測のデータ ---------------- */
/* プロセスの一覧（生まれた直後・消える途中も含む）。fresh＝起動から4秒、heat＝CPU の熱さ */
export function procs(now) {
  const out = [];
  for (const o of D.nodes.values()) {
    const age = now - o.born,
      fresh = age >= 0 && age < 4,
      fade = o.dead ? Math.max(0, 1 - (now - o.dead) / 1.2) : 1;
    out.push({ o, fresh, fade, heat: Math.min(1, o.cpu / 25), dead: !!o.dead });
  }
  return out;
}
/* 名前を出すかどうか（右クリック →「プロセス名」の設定に従う） */
export function named(p) {
  const lv = (CFG.opt['07'] || {}).names || 'mid',
    o = p.o,
    io = (o.rd || 0) + (o.wr || 0);
  return lv === 'off'
    ? false
    : lv === 'few'
      ? p.heat > 0.4 || o.mem > 1500
      : lv === 'many'
        ? o.mem > 150 || p.heat > 0.1 || io > 0.2
        : o.mem > 400 || p.heat > 0.4 || io > 1;
}
/* 通信先（IP ごとにまとめる。名前の逆引きはしない）。ipN＝名前を出す数（右クリック →「通信先名」） */
export function endpoints() {
  const S = D.S,
    eps = new Map(),
    op = CFG.opt['07'] || {},
    ipN = op.ips === 'off' ? 0 : op.ips === 'many' ? 12 : 6;
  if (S)
    for (const c of S.conns || []) {
      let e = eps.get(c.ip);
      if (!e) {
        e = { ip: c.ip, n: 0, h: hash(c.ip), pids: new Set(), ports: new Set() };
        eps.set(c.ip, e);
      }
      e.n += c.n;
      e.pids.add(c.pid);
      (c.ports || []).forEach(p => e.ports.add(p));
    }
  return {
    list: [...eps.values()].sort((a, b) => b.n - a.n),
    ipN,
    fresh: (pid, ip) => now() - (D.connSeen.get(pid + '|' + ip) || -99) < 3
  };
}
const now = () => performance.now() / 1000;
/* カーネルの活動（19 の粒子と同じ考え方）：処理の切り替え/s が「ふだん（30秒平均）の何倍か」 */
export function kernelRate() {
  const d = D.disp;
  return d.ctxAvg > 0 ? clamp(d.ctx / d.ctxAvg, 0.2, 5) : 1;
}
/* 07 の右下と左下の文字、起動の衝撃波（09）。どのテーマでも同じ意味で出す */
/* 起動の知らせ（fieldFooter が出す ▲ LAUNCH）が出ている間、その文字が占める箱。出ていなければ null */
const launchAt0 = new WeakMap(); // 窓（canvas）ごとに、fieldFooter が起動の知らせを置いた元の場所（opt.launch）
const remoteAt = new WeakMap(); // 窓（canvas）ごとに、左下の「REMOTE n」の文字の箱（窓のボタンをその右隣に置くため。2026-12-07）
export const remoteBox = cv => remoteAt.get(cv) || null;
/* 「▲ LAUNCH  名前」の文字。x から書いて窓の右からはみ出すなら、名前の後ろを「…」で切る（長い名前・狭い窓・大きな文字。2026-12-07） */
function launchText(name, x) {
  const tf = ctx.getTransform ? ctx.getTransform() : null,
    W = ctx.canvas.width / ((tf && Math.abs(tf.a)) || 1);
  return cutText('▲ LAUNCH  ', name, W - x - 6, 15);
}
export function launchBox(nowT, at0 = [10, 44]) {
  const lb = D.bursts[D.bursts.length - 1];
  if (!lb || nowT - lb.t >= 3.5 || nowT < lb.t) return null;
  const at = launchAt(at0);
  return joinBox(
    textBox(launchText(lb.name, at[0]), at[0], at[1], 15, 'left', true),
    textBox(`+${lb.n} new processes / 2s`, at[0], at[1] + 18, 11)
  );
}
/* opt.launch＝[x, y]：起動の知らせの位置（既定は左上。計器などと重なるテーマが変える） */
export function fieldFooter(w, h, nowT, cx, cy, R, nEps, what, opt = {}) {
  launchAt0.set(ctx.canvas, opt.launch || [10, 44]); // 次のフレームの causeSpot が、起動の知らせの場所を避けるため
  const [lx, ly] = launchAt(opt.launch || [10, 44]);
  for (const b of D.bursts) {
    const q = (nowT - b.t) / 1.4;
    if (q >= 0 && q < 1) {
      ctx.save();
      ctx.strokeStyle = rgba(C.warn, (1 - q) * 0.9);
      ctx.lineWidth = 3;
      ctx.shadowColor = C.warn;
      ctx.shadowBlur = 12 * glowK();
      ctx.beginPath();
      ctx.arc(cx, cy, 20 + R * (1 - Math.pow(1 - q, 3)), 0, 7);
      ctx.stroke();
      ctx.restore();
    }
  }
  const lb = D.bursts[D.bursts.length - 1];
  if (lb && nowT - lb.t < 3.5) {
    const al = Math.min(1, (nowT - lb.t) * 4) * Math.min(1, (lb.t + 3.5 - nowT) * 2);
    label(launchText(lb.name, lx), lx, ly, rgba(C.warn, al), 15, 'left', true);
    label(`+${lb.n} new processes / 2s`, lx, ly + 18, rgba(C.warn, al * 0.8), 11);
  }
  const S = D.S;
  if (!S) {
    label('NO DATA', w / 2, h / 2, rgba(C.hi, 0.5), 14, 'center');
    return;
  }
  // opt.plate＝下の読みの下に敷く暗い板の色（明るい絵の上で読めるように）。板があるときは文字も少し濃く
  const dim = opt.plate ? 0.8 : 0.55,
    foot = (txt, x, col, al) => {
      if (opt.plate) {
        const b = textBox(txt, x, h - 10, 10, al);
        ctx.fillStyle = opt.plate;
        ctx.fillRect(b[0] - 3, b[1] - 2, b[2] - b[0] + 6, b[3] - b[1] + 4);
      }
      label(txt, x, h - 10, col, 10, al);
    };
  foot(`REMOTE ${nEps}`, 10, rgba(C.hi, dim), 'left');
  remoteAt.set(ctx.canvas, textBox(`REMOTE ${nEps}`, 10, h - 10, 10));
  if (S.kernel && w > 300) {
    const r = kernelRate();
    // 窓のボタンの並び（wm.js の actBox）が同じ段にあれば、その右に入る長さの文にする。短い文も入らなければ出さない
    const ab = ctx.canvas.actBox,
      x0 = ab && ab[1] < h - 4 && ab[3] > h - 16 ? ab[2] + 6 : 0,
      txt = [
        w > 560 && t('{what} = 処理の切り替え {n}/s · ふだんの {r} 倍（実測）', { what: t(what), n: fmtK(S.kernel.ctx), r: r.toFixed(1) }),
        `${t(what)} ×${r.toFixed(1)}`
      ].find(s => s && (!x0 || textBox(s, w - 10, h - 10, 10, 'right')[0] > x0));
    if (txt) foot(txt, w - 10, r > 1.3 ? C.hi : rgba(C.hi, dim), 'right');
  }
}
/* 10・11 の線：本当の会話（会話記録＝実測）は実線、自己申告ログは破線（設計原則1。widgets/agent.js の SD と同じ） */
export const SD = a => (D.real ? [] : a);
/* 作業中の子の読み：終わりが分かれば進みの %、分からない（open）なら経過時間（例 45s・3:07）。idle は '--'、失敗は ×（100% と出さない） */
export function progText(a, idle = '--') {
  if (a.s === 'idle') return idle;
  if (a.s === 'fail') return '×';
  if (a.open) {
    const t = Math.floor(a.el);
    return t < 60 ? t + 's' : Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  }
  return Math.round((a.s === 'run' ? a.p : 1) * 100) + '%';
}
/* 子の進みの弧の [始まりの角, 終わりの角]（base＝0 の向き。ふつうは真上）。終わりの分かる作業は base から進みの分だけ。
   終わりの分からない作業（a.open）は、秒針の位置（1 分で一周）を頭にした短い尾（約 70°）にする：いっぱいの輪にならず、終わった子と見分けがつく */
export function arcSpan(a, base = -Math.PI / 2, min = 0) {
  if (a.open && a.s === 'run') {
    const hd = base + Math.PI * 2 * a.p;
    return [hd - 1.2, hd];
  }
  return [base, base + Math.PI * 2 * Math.max(min, a.p)];
}
/* 終わりの分からない作業の目盛りの長さ（分）。10 分から始め、経過が 9 割を超えたら 20・50・100 分…と伸ばす（いっぱいに見せない） */
export const openSpan = el => niceMax(Math.max(10, el / 60 / 0.9));
/* 動いている会話の経過秒（実測）。会話記録の最初の記録の時刻（sess.began）があればそこから、無ければ映している窓の始まり（t0）からの rt。
   終わりが分からないので、進みの割合（rt/dur はいつも 1＝100%）の代わりに使う */
export const liveElapsed = (sess, rt) => (sess && sess.began ? Math.max(rt, Date.now() / 1000 - sess.began) : rt);
const fmtK = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));

/* ---------------- 10・11 用：自己申告ログ ---------------- */
/* いま再生している時刻 rt での、モデルごとの状態。run＝作業中、done＝終わった、fail＝失敗で終わった、idle＝まだ */
/* ふわふわ漂うずれ（10 ORBIT の蛍・クラゲなど）。名前ごとに違う周期の sin を重ねるので、毎回同じ道すじにならない。
   amp＝最大のずれ(px)、sp＝速さ。データには関係しない飾りの動き（位置の意味は変えない程度に小さく） */
export function drift(key, now, amp, sp = 1) {
  const k = hash(String(key)) * 97;
  const x = Math.sin(now * 0.43 * sp + k) * 0.6 + Math.sin(now * 1.13 * sp + k * 1.7) * 0.3 + Math.sin(now * 2.9 * sp + k * 2.3) * 0.1;
  const y =
    Math.sin(now * 0.37 * sp + k * 1.3) * 0.6 + Math.sin(now * 0.97 * sp + k * 2.1) * 0.3 + Math.sin(now * 3.1 * sp + k * 0.7) * 0.1;
  return [x * amp, y * amp];
}
export function agents() {
  const { sess, rt, dur } = D.sess,
    orch = sess ? sess.orchestrator || 'Opus' : 'Opus';
  const subs = orbitSubs(orch, sess ? [...new Set(sess.events.map(e => e.model).filter(m => m !== orch))] : []);
  /* 動いている会話で、まだ終わっていない作業（e.run）は終わりの時刻が分からない（end は今まで伸ばしている）ので、
     進みの割合は出せない（出すといつも 100%）。open＝終わり不明、el＝始まりからの経過秒（実測）。
     p は秒針のように「経過秒の 1 分の中の位置」（(el % 60)/60。1 分で一周して 0 に戻る）。いっぱいのまま止まらないので、
     終わった子（p＝1）と見分けがつく。弧は arcSpan() で短い尾の形にする（いっぱいの輪にしない）。
     数字を出す所は割合でなく経過時間を出す（progText）。COCKPIT の計器・LOOM の帯は el から目盛りつきで描く。
     失敗した子は p＝0（100% に見せない。× と危険色の点滅で分かる） */
  const open = !!(sess && sess.real && sess.live);
  const st = m => {
    let s = 'idle',
      p = 0,
      ev = null,
      op = false,
      el = 0;
    for (const e of sess ? sess.events : []) {
      if (e.model !== m || rt < e.start) continue;
      ev = e;
      if (rt <= e.end) {
        s = 'run';
        el = Math.max(0, rt - e.start);
        op = open && !!e.run;
        p = op ? (el % 60) / 60 : (rt - e.start) / Math.max(0.1, e.end - e.start);
        break;
      }
      s = e.ok === false ? 'fail' : 'done';
      p = s === 'fail' ? 0 : 1;
    }
    return { m, s, p, ev, open: op, el };
  };
  const conns = (sess && sess.connectors ? sess.connectors : []).map(c => {
    const evs = sess.events.filter(e => (e.tools || []).includes(c.id)),
      on = evs.find(e => rt >= e.start && rt <= e.end);
    return { id: c.id, label: c.label || c.id, on: on ? on.model : null, used: evs.filter(e => rt >= e.start).length };
  });
  const synth = !!(sess && sess.synth && rt >= sess.synth[0] && rt <= sess.synth[1]);
  const sa = subs.map(st),
    o = st(orch);
  const orchBusy = synth || o.s === 'run' || sa.some(a => a.s === 'run');
  return { sess, rt, dur, orch, orchState: o, subs: sa, conns, synth, orchBusy, nRun: sa.filter(a => a.s === 'run').length };
}

/* ---------------- コックピットのアナログ計器 ----------------
   v＝値、max＝目盛りの最大。opt.nameAt(x, y) があれば名前はそれで描く（10 の公式の書き方の太字）。zone なら 70〜90% を注意色・90% 以上を危険色の帯にする（意味は固定）。S＝自己申告なら目盛りと弧を破線に */
export function agauge(x, y, r, name, v, max, txt, opt = {}) {
  const f = Math.max(0, Math.min(1, (v || 0) / (max || 1))),
    a0 = Math.PI * 0.75,
    a1 = Math.PI * 2.25,
    small = r < 42,
    S = opt.S,
    gk = Math.min(1.5, glowK());
  const col = opt.fail ? C.crit : opt.zone && f >= 0.9 ? C.crit : opt.zone && f >= 0.7 ? C.warn : opt.color || C.base;
  const cs = rgba(col, 1);
  ctx.save();
  const bz = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  bz.addColorStop(0, '#5d6a6a');
  bz.addColorStop(0.5, '#1c2525');
  bz.addColorStop(1, '#3a4545');
  ctx.fillStyle = bz;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.2, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#0b1212';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.07, 0, 7);
  ctx.fill();
  if (!small)
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      ctx.fillStyle = '#7a8686';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 1.135, y + Math.sin(a) * r * 1.135, 2.4, 0, 7);
      ctx.fill();
    }
  const face = ctx.createRadialGradient(x, y - r * 0.3, 0, x, y, r);
  face.addColorStop(0, '#0c1b19');
  face.addColorStop(1, '#020706');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  if (opt.zone) {
    ctx.lineWidth = r * 0.07;
    [
      [0.7, 0.9, C.warn],
      [0.9, 1, C.crit]
    ].forEach(([s, e, c]) => {
      ctx.strokeStyle = rgba(c, 0.75);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.9, a0 + (a1 - a0) * s, a0 + (a1 - a0) * e);
      ctx.stroke();
    });
  }
  ctx.strokeStyle = rgba(C.base, 0.75);
  if (S) ctx.setLineDash([2, 2]);
  const N = small ? 20 : 50;
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N,
      major = i % (N / 10) === 0,
      l = r * (major ? 0.16 : 0.08);
    ctx.lineWidth = major ? 1.6 : 0.8;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84);
    ctx.lineTo(x + Math.cos(a) * (r * 0.84 - l), y + Math.sin(a) * (r * 0.84 - l));
    ctx.stroke();
    if (major && !small && i % (N / 5) === 0)
      label(
        fmtTick((max * i) / N),
        x + Math.cos(a) * r * 0.55,
        y + Math.sin(a) * r * 0.55 + 4,
        rgba(C.base, 0.65),
        Math.max(8, r * 0.11),
        'center'
      );
  }
  ctx.setLineDash([]);
  if (S) ctx.setLineDash([4, 3]);
  ctx.strokeStyle = cs;
  ctx.lineWidth = r * 0.06;
  ctx.shadowColor = cs;
  ctx.shadowBlur = 12 * gk;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.95, a0, a0 + (a1 - a0) * f);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  const an = a0 + (a1 - a0) * f,
    nx = Math.cos(an),
    ny = Math.sin(an);
  ctx.fillStyle = opt.fail ? C.crit : '#f4fffb';
  ctx.shadowColor = cs;
  ctx.shadowBlur = 10 * gk;
  ctx.beginPath();
  ctx.moveTo(x + nx * r * 0.82, y + ny * r * 0.82);
  ctx.lineTo(x - ny * r * 0.045 - nx * r * 0.15, y + nx * r * 0.045 - ny * r * 0.15);
  ctx.lineTo(x + ny * r * 0.045 - nx * r * 0.15, y - nx * r * 0.045 - ny * r * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  const cap = ctx.createRadialGradient(x - 2, y - 2, 0, x, y, r * 0.12);
  cap.addColorStop(0, '#9aa6a6');
  cap.addColorStop(1, '#1d2626');
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.11, 0, 7);
  ctx.fill();
  const gl = ctx.createLinearGradient(x, y - r, x, y);
  gl.addColorStop(0, 'rgba(255,255,255,.07)');
  gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.45, r * 0.8, r * 0.45, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  if (small) {
    if (opt.nameAt) opt.nameAt(x, y + r * 1.2 + 12);
    else if (name) label(name, x, y + r * 1.2 + 12, opt.fail ? C.crit : C.hi, 10, 'center');
    if (txt) label(txt, x, y + r * 0.62, cs, 10, 'center');
  } else {
    if (opt.nameAt) opt.nameAt(x, y + r * 1.2 + 15);
    else if (name) label(name, x, y + r * 1.2 + 15, C.hi, Math.max(10, Math.min(13, r * 0.14)), 'center');
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.65)';
    ctx.strokeStyle = rgba(col, 0.5);
    const bw = r * 0.9,
      bh = r * 0.26;
    ctx.fillRect(x - bw / 2, y + r * 0.36, bw, bh);
    ctx.strokeRect(x - bw / 2 + 0.5, y + r * 0.36 + 0.5, bw, bh);
    ctx.restore();
    label(txt, x, y + r * 0.36 + r * 0.26 * 0.78, cs, Math.max(10, Math.min(18, r * 0.19)), 'center');
  }
}
const fmtTick = v =>
  v >= 100 ? String(Math.round(v)) : v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/0$/, '');
/* 目盛りの最大を、きりのよい数へ（例：37 → 50、288 → 500） */
export function niceMax(v, min = 1) {
  v = Math.max(min, v);
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const k of [1, 2, 5, 10]) if (v <= k * p) return k * p;
  return 10 * p;
}
/* 07：異常の原因のプロセスに輪と「原因: 名前」の札（設計原則 4。07 は揺らさず、原因に輪を付ける）。
   causeSpot は名前の札を置く前に呼び、札の場所を先に取る（名前の札と重ねない）。最後に causeDraw で描く。
   list＝[{ o: { pid, name, mem }, dead }]、where(pid)＝[x, y] か [x, y, 半径]（大きな球・歯車のとき。輪と札をその外に出す）か null。同じ名前が複数あればメモリの多いもの */
const causeCut = new Map(), // 「…」で切った札の文字（名前・幅・字の大きさごと。毎フレーム測り直さない）
  causeLast = new WeakMap(); // 窓（canvas）ごとに、前のフレームで選んだ札の置き方（同じくらいの場所なら動かさない）
/* 「原因: 名前」の札の文字。max（px）より長ければ、名前の後ろを削って「…」を付ける。moon.js も同じ切り方で場所を選ぶ */
export function causeText(name, max) {
  return cutText(t('原因: '), name, max, 11);
}
/* pre＋name を太字 size px で書いたとき max（px）より長ければ、name の後ろを削って「…」を付ける（causeText・起動の知らせで共通） */
function cutText(pre, name, max, size) {
  name = String(name);
  const key = `${pre}|${fnt(size, true)}|${max | 0}|${name}`;
  let tx = causeCut.get(key);
  if (tx) return tx;
  const tw = s => {
    const b = textBox(s, 0, 0, size, 'left', true);
    return b[2] - b[0];
  };
  tx = pre + name;
  if (tw(tx) > max) {
    let lo = 1,
      hi = name.length - 1; // 収まるいちばん長い頭の部分（1 文字までは残す）
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (tw(`${pre}${name.slice(0, m)}…`) <= max) lo = m;
      else hi = m - 1;
    }
    tx = `${pre}${name.slice(0, lo)}…`;
  }
  // いっぱいなら一番古いものだけ捨てる（全部消すと、▲ LAUNCH の位置を探す間に入れ替わり続けて毎フレーム測り直していた。2026-12-07 /code-review）
  if (causeCut.size >= 256) causeCut.delete(causeCut.keys().next().value);
  causeCut.set(key, tx);
  return tx;
}
/* opt.launch＝起動の知らせの元の場所（fieldFooter の opt.launch と同じ。省くと、前のフレームで fieldFooter が使った場所） */
export function causeSpot(fits, list, where, w, now, opt = {}) {
  const cause = D.causes && D.causes[0];
  if (!cause || !cause.proc) return null;
  let tg = null;
  for (const p of list) if (p && p.o.name === cause.proc && !p.dead && (!tg || p.o.mem > tg.o.mem)) tg = p;
  const q = tg && where(tg.o.pid);
  if (!q) return null;
  const [x, y, r0 = 0] = q,
    base = Math.max(11, r0 + 5),
    rr = base + 3 * Math.sin(now * 3),
    oy = base + 3,
    up = y - oy - 11 >= 55,
    H = ctx.canvas.height / (Math.abs(ctx.getTransform().d) || 1),
    // 凡例と中央の CPU の数値（文字の箱と、そのまわりの丸い場所）には、どんなときも重ねない（2026-12-06）
    lg = lastLegend && lastLegend.canvas === ctx.canvas ? lastLegend.box : null,
    cr = centerNow(),
    zx = cr ? (cr.zone[0] + cr.zone[2]) / 2 : 0,
    zy = cr ? (cr.zone[1] + cr.zone[3]) / 2 : 0,
    zr = cr ? (cr.zone[2] - cr.zone[0]) / 2 : 0,
    near = (b, px, py) => [Math.max(b[0], Math.min(b[2], px)), Math.max(b[1], Math.min(b[3], py))],
    // 起動の知らせ（▲ LAUNCH と +N new processes の 2 行）が出ている間は、その箱にも重ねない（2026-12-07 確かめ役の指摘）
    lb = launchBox(now, opt.launch || launchAt0.get(ctx.canvas) || [10, 44]),
    // 丸い場所は、外側の四角（cr.zone）で避ける（円の四隅の外にも文字を寄せない）
    hard = b => (lg && overlap(b, lg)) || (lb && overlap(b, lb)) || (cr && (overlap(b, cr.box) || overlap(b, cr.zone))),
    // 輪から札へ引く線が CPU の丸い場所を横切るか（輪がその中にあるときは、線が円にかかるのはしかたないので見ない）
    inZone = cr && Math.hypot(x - zx, y - zy) < zr,
    crossZone = (ax, ay, bx, by) => {
      if (!cr || inZone) return false;
      const vx = bx - ax,
        vy = by - ay,
        t = Math.max(0, Math.min(1, ((zx - ax) * vx + (zy - ay) * vy) / (vx * vx + vy * vy || 1)));
      return Math.hypot(ax + t * vx - zx, ay + t * vy - zy) < zr;
    },
    away = cr ? (x >= zx ? 1 : -1) : x < w / 2 ? 1 : -1, // CPU の数値から遠い向き（数値が無いテーマでは、窓の広く空いている真ん中の向き）
    step = 14,
    K = Math.min(24, Math.ceil((Math.max(w, H) * 0.4) / step));
  // 札の置き方の候補（文字ごと）。輪のすぐ上・下・横から始めて、段ずつ離していく。c＝輪からの離れ具合＋好みの順（小さいほど先に試す）
  const cands = tx => {
    const tb = textBox(tx, 0, 0, 11, 'left', true),
      hw = (tb[2] - tb[0]) / 2 + 4,
      u = tb[1] - 2,
      d = tb[3] + 2,
      out = [];
    const add = (id, lx, ly, pref) => {
      lx = Math.max(hw, Math.min(w - hw, lx));
      const b = [lx - hw, ly + u, lx + hw, ly + d],
        [nx, ny] = near(b, x, y),
        dist = Math.hypot(nx - x, ny - y) - oy;
      if (dist < 0) return; // 窓の端に寄せた結果、札が輪にかかるものは使わない
      out.push({ id, lx, ly, b, nx, ny, dist, c: dist + pref });
    };
    for (let k = 0; k <= K; k++) {
      const s = k * step,
        ty = y - oy - 8 - s,
        by = y + oy + 16 + s;
      add('t' + k, x, ty, up ? 0 : 3); // 上（真ん中寄せ）
      add('b' + k, x, by, up ? 3 : 0); // 下
      add('ta' + k, x + away * (hw - 10), ty, up ? 4 : 7); // 上で、中心から遠い側へ伸ばす
      add('ba' + k, x + away * (hw - 10), by, up ? 7 : 4);
      add('sa' + k, x + away * (oy + 4 + hw), y + 4 - s, 5); // 横（中心から遠い側）
      add('tn' + k, x - away * (hw - 10), ty, up ? 8 : 11);
      add('bn' + k, x - away * (hw - 10), by, up ? 11 : 8);
      add('sn' + k, x - away * (oy + 4 + hw), y + 4 - s, 9);
      if (k) {
        add('sa-' + k, x + away * (oy + 4 + hw), y + 4 + s, 5);
        add('sn-' + k, x - away * (oy + 4 + hw), y + 4 + s, 9);
        // 横へ段ずつ離す（輪の上下が CPU の数値・起動の知らせでふさがっている狭い窓でも、横の空きに置けるように。2026-12-07）
        for (let r = 0; r < 7; r++) {
          add(`sA${r}_${k}`, x + away * (oy + 4 + hw + s), y + 4 + r * step, 6);
          add(`sN${r}_${k}`, x - away * (oy + 4 + hw + s), y + 4 + r * step, 10);
        }
      }
    }
    out.sort((a, b) => a.c - b.c);
    return { tx, out };
  };
  // 文字の段：窓の幅で切ったもの → 空いている幅に合わせて短く切ったもの
  const tx0 = causeText(tg.o.name, w - 16),
    tw0 = textBox(tx0, 0, 0, 11, 'left', true),
    lev = [tx0];
  for (const m of [Math.max(80, (tw0[2] - tw0[0]) * 0.6), Math.max(70, (tw0[2] - tw0[0]) * 0.38), 60]) {
    const t = causeText(tg.o.name, m);
    if (t !== lev[lev.length - 1]) lev.push(t);
  }
  const C_ = [],
    candOf = i => C_[i] || (C_[i] = cands(lev[i])),
    // 札が置けるか。top＝札の上端の下限（上のほうは起動の知らせ・見出しの行）、soft＝ほかの札・計器（fits）も避けるか
    ok = (L, top, soft) => {
      const b = L.b;
      if (b[0] < 0 || b[2] > w || b[1] < top || b[3] > H - (soft ? 24 : 2) || hard(b)) return false;
      if (L.dist > 4 && crossZone(x, y, L.nx, L.ny)) return false;
      return !soft || !fits || fits.free(b[0], b[1], b[2], b[3]);
    },
    // 試す順：①輪の近く（90px まで）で、ほかの札にも重ねない（文字は窓の幅で切ったもの → 短く切ったもの）→ ②もっと遠くまで → ③上の行も使う →
    // ④ほかの札には重なってもよい（凡例・CPU の数値・円だけは必ず避ける）。どこにも置けなければ、輪だけを描く
    passes = [
      [0, 46, true, 90],
      [1, 46, true, 90],
      [0, 46, true, 1e9],
      [1, 46, true, 1e9],
      [2, 46, true, 1e9],
      [0, 2, true, 1e9],
      [1, 2, true, 1e9],
      [2, 2, true, 1e9],
      [0, 2, false, 1e9],
      [1, 2, false, 1e9],
      [2, 2, false, 1e9],
      [3, 2, false, 1e9]
    ],
    prev = causeLast.get(ctx.canvas);
  let L = null,
    tx = null,
    key = null;
  for (let pi = 0; pi < passes.length && !L; pi++) {
    const [li, top, soft, maxD] = passes[pi];
    if (li >= lev.length) continue;
    const { out } = candOf(li);
    const best = out.find(c => c.dist <= maxD && ok(c, top, soft));
    if (!best) continue;
    L = best;
    // 前のフレームと同じ段・同じ置き方がまだ使え、離れ具合もほぼ同じなら、それを続ける（札が行ったり来たりしないように）
    if (prev && prev.name === tg.o.name && prev.pi === pi && prev.id !== best.id) {
      const pv = out.find(c => c.id === prev.id);
      if (pv && pv.dist <= maxD && pv.c <= best.c + 16 && ok(pv, top, soft)) L = pv;
    }
    tx = lev[li];
    key = { name: tg.o.name, pi, id: L.id };
  }
  causeLast.set(ctx.canvas, key);
  let lead = null;
  if (L) {
    const { lx, ly, b } = L;
    // 札が輪から離れたときは、輪の縁から札まで細い線でつなぐ（どの輪の札か分かるように）
    if (L.dist > 6) {
      const dx = L.nx - x,
        dy = L.ny - y,
        dl = Math.hypot(dx, dy) || 1;
      lead = [x + (dx / dl) * (base + 4), y + (dy / dl) * (base + 4), L.nx - (dx / dl) * 2, L.ny - (dy / dl) * 2];
    }
    if (fits) {
      // 札のまわりに少し間をあけて場所を取る（ほかの名前の札が続けて読めたりしないように。2026-12-05）。線も取る
      fits.blockBox(b[0] - 6, b[1], b[2] + 6, b[3]);
      if (lead) fits.line([lead.slice(0, 2), lead.slice(2)], 1);
    }
    L = { lx, ly, b };
  }
  // 輪そのものの場所も取る。大きな球・歯車（r0 が大きい）の輪は、場所を取ると周りの札がまとめて出なくなるので取らない（2026-12-05 /code-review）
  if (fits && r0 < 20) fits.blockBox(x - base - 4, y - base - 4, x + base + 4, y + base + 4);
  return { x, y, rr, tx, lx: L ? L.lx : x, ly: L ? L.ly : y, b: L ? L.b : null, lead, col: cause.lvl >= 2 ? C.crit : C.warn };
}
/* opt.halo＝輪の外に細く淡い 2 本目の輪（rr+4）。opt.under＝輪と引き出し線の下に敷く暗い線の色（明るい絵の上で埋もれないように）。opt.plate＝札の下に敷く暗い板の色、opt.edge＝その板の縁の色。
   板は causeSpot が取った札の箱の中に収める（ほかの文字に重ねない） */
export function causeDraw(cz, opt = {}) {
  if (!cz) return;
  ctx.save();
  ctx.setLineDash([]);
  if (opt.under) {
    ctx.strokeStyle = opt.under;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(cz.x, cz.y, cz.rr, 0, 6.283);
    if (cz.lead) {
      ctx.moveTo(cz.lead[0], cz.lead[1]);
      ctx.lineTo(cz.lead[2], cz.lead[3]);
    }
    ctx.stroke();
  }
  if (cz.lead) {
    const [ax, ay, bx, by] = cz.lead;
    ctx.strokeStyle = rgba(cz.col, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(cz.col, 0.95);
  ctx.lineWidth = 2;
  ctx.shadowColor = rgba(cz.col, 1);
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(cz.x, cz.y, cz.rr, 0, 6.283);
  ctx.stroke();
  if (opt.halo) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(cz.col, 0.4);
    ctx.beginPath();
    ctx.arc(cz.x, cz.y, cz.rr + 4, 0, 6.283);
    ctx.stroke();
  }
  ctx.restore();
  if (!cz.tx) return;
  if (cz.b && opt.plate) {
    const b = cz.b;
    ctx.save();
    ctx.fillStyle = opt.plate;
    ctx.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    if (opt.edge) {
      ctx.strokeStyle = opt.edge;
      ctx.lineWidth = 1;
      ctx.strokeRect(b[0] + 0.5, b[1] + 0.5, b[2] - b[0] - 1, b[3] - b[1] - 1);
    }
    ctx.restore();
  }
  label(cz.tx, cz.lx, cz.ly, cz.col, 11, 'center', true);
}
/* 名前の札が重なるときは、あとのほうを出さない（同じ名前のプロセスが近くに集まると読めなくなるため）。
   fits(中心x, 中心y, 幅, 高さ)：すでに置いた箱（それぞれ自分の大きさ）と重ならなければ登録して true。
   fits.box(x0, y0, x1, y1)：同じことを箱の四隅で。fits.block(...)・fits.blockBox(...)：調べずに場所だけ取る（計器・凡例など） */
export function placer() {
  const used = [],
    soft = [], // fits.avoid() の箱：名前を置く予定の所。線の道を選ぶときだけ避ける（名前の置き場所選びには数えない）
    segs = []; // fits.line() で登録した線（[x0, y0, x1, y1, 太さの半分]）。名前の札は線にも重ねない
  const segLen = (x0, y0, x1, y1, pad) => {
    let s = 0;
    for (const g of segs) s += clipLen(g[0], g[1], g[2], g[3], x0 - pad - g[4], y0 - pad - g[4], x1 + pad + g[4], y1 + pad + g[4]);
    return s;
  };
  const boxHit = (x0, y0, x1, y1, pad) => {
    for (const [ux, uy, uw, uh] of used)
      if (Math.abs(ux - (x0 + x1) / 2) * 2 < uw + (x1 - x0) + 2 * pad && Math.abs(uy - (y0 + y1) / 2) * 2 < uh + (y1 - y0) + 2 * pad)
        return true;
    return false;
  };
  const fits = (x, y, w = 96, h = 26, force = false) => {
    if (!force && !fits.free(x - w / 2, y - h / 2, x + w / 2, y + h / 2)) return false;
    used.push([x, y, w, h]);
    return true;
  };
  fits.box = (x0, y0, x1, y1, force) => fits((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, force);
  fits.block = (x, y, w, h) => fits(x, y, w, h, true);
  fits.blockBox = (x0, y0, x1, y1) => fits.box(x0, y0, x1, y1, true);
  // 箱が空いているか（場所取りはしない）。pad＝まわりに取る余白（いまの所から移るときは余白を多めに取り、行ったり来たりを防ぐ）
  fits.free = (x0, y0, x1, y1, pad = 0) => !boxHit(x0, y0, x1, y1, pad) && segLen(x0, y0, x1, y1, pad) === 0;
  // 線を登録する（pts＝[[x,y], ...] の折れ線。曲線は細かく区切って渡す）。このあとに置く名前は、この線の上を避ける
  fits.line = (pts, lw = 1.5) => {
    for (let i = 1; i < pts.length; i++) segs.push([pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], lw / 2 + 1]);
  };
  // 折れ線が、登録した箱（両端を含む箱は除く＝線の行き先の印）を横切る長さ。コネクタの線の道を選ぶため。pad＝箱のまわりに足す余白
  fits.crosses = (pts, pad = 0) => {
    const [ax, ay] = pts[0],
      [bx, by] = pts[pts.length - 1],
      inB = (px, py, b) => Math.abs(px - b[0]) * 2 < b[2] + 2 * pad && Math.abs(py - b[1]) * 2 < b[3] + 2 * pad;
    let s = 0;
    for (const b of used.concat(soft)) {
      if (inB(ax, ay, b) || inB(bx, by, b)) continue;
      for (let i = 1; i < pts.length; i++)
        s += clipLen(
          pts[i - 1][0],
          pts[i - 1][1],
          pts[i][0],
          pts[i][1],
          b[0] - b[2] / 2 - pad,
          b[1] - b[3] / 2 - pad,
          b[0] + b[2] / 2 + pad,
          b[1] + b[3] / 2 + pad
        );
    }
    return s;
  };
  // 線の道の悪さ（stickyPick に渡す数。0＝名前・印から 3px 以上離れている）。名前・印を横切る長さをいちばん重く、
  // 窓の外へ出る点を次に、3px 以内をかすめる長さを軽く数える（どの道も横切るときは、かすめるだけの道を、それも無ければ
  // いちばん短く横切る道を選ぶ）。win＝[幅, 高さ]（窓の外へはみ出す道を避ける）
  fits.cost = (pts, win) => {
    let out = 0;
    if (win) for (const [x, y] of pts) if (x < 2 || y < 2 || x > win[0] - 2 || y > win[1] - 2) out++;
    return Math.round(fits.crosses(pts)) * 1000 + out * 300 + Math.round(fits.crosses(pts, 3));
  };
  fits.avoid = (x0, y0, x1, y1) => soft.push([(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0]);
  // 箱がすでに使われている場所と重なる量（場所取りはしない）。どの候補も重なるときに、いちばん重ならない所を選ぶため。
  // 線が横切る分は、横切る長さ×8（細い線でも文字を貫くと読みにくいので重く数える）
  fits.overlap = (x0, y0, x1, y1) => {
    let s = 0;
    for (const [ux, uy, uw, uh] of used) {
      const ox = Math.min(x1, ux + uw / 2) - Math.max(x0, ux - uw / 2),
        oy = Math.min(y1, uy + uh / 2) - Math.max(y0, uy - uh / 2);
      if (ox > 0 && oy > 0) s += ox * oy;
    }
    return s + segLen(x0, y0, x1, y1, 0) * 8;
  };
  return fits;
}
/* 線分のうち箱 [x0,y0,x1,y1] の中にある長さ（Liang–Barsky の切り取り） */
export function clipLen(ax, ay, bx, by, x0, y0, x1, y1) {
  const dx = bx - ax,
    dy = by - ay;
  let t0 = 0,
    t1 = 1;
  for (const [p, q] of [
    [-dx, ax - x0],
    [dx, x1 - ax],
    [-dy, ay - y0],
    [dy, y1 - ay]
  ]) {
    if (p === 0) {
      if (q < 0) return 0;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return 0;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return 0;
        if (r < t1) t1 = r;
      }
    }
  }
  return t1 > t0 ? (t1 - t0) * Math.hypot(dx, dy) : 0;
}
/* 2 点 a→b を結ぶ2次曲線の制御点の候補（テーマのふつうの形のあとに足す。前の道を覚えておくため、並びは変えない）。
   まん中で横へ L×0.15〜0.6 ふくらむ形（両側）→ 左右・上下へ 30〜90px ふくらむ形 → 始めのほう・終わりのほうでふくらむ形 */
export function bendCands(a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy) || 1,
    nx = -dy / L,
    ny = dx / L,
    mx = (a[0] + b[0]) / 2,
    my = (a[1] + b[1]) / 2,
    out = [];
  // 制御点をまん中から o×2 ずらすと、曲線のまん中は o ずれる
  for (const f of [0.15, 0.3, 0.45, 0.6]) for (const sg of [1, -1]) out.push([mx + nx * L * f * 2 * sg, my + ny * L * f * 2 * sg]);
  for (const o of [30, 60, 90]) out.push([mx + o * 2, my], [mx - o * 2, my], [mx, my + o * 2], [mx, my - o * 2]);
  for (const u of [0.2, 0.8]) for (const sg of [1, -1]) out.push([a[0] + dx * u + nx * L * 0.5 * sg, a[1] + dy * u + ny * L * 0.5 * sg]);
  return out;
}
/* 楕円（中心 x, y、半径 rx・ry、回転なし）を道に足す。ただし箱 boxes（[x0, y0, x1, y1] の並び）のまわり pad の中は切って描かない
   （名前の文字に輪の線をかけないため。地図の文字のまわりを抜くのと同じ）。ctx.beginPath() のあとに呼び、そのあと stroke する */
export function ellipseSkip(x, y, rx, ry, boxes, pad = 2, c = ctx) {
  const hit = a => {
    const px = x + rx * Math.cos(a),
      py = y + ry * Math.sin(a);
    return boxes.some(b => px > b[0] - pad && px < b[2] + pad && py > b[1] - pad && py < b[3] + pad);
  };
  const N = Math.max(48, Math.ceil((Math.PI * 2 * Math.sqrt((rx * rx + ry * ry) / 2)) / 1.5)), // 1.5px ごとに調べる
    step = (Math.PI * 2) / N,
    out = boxes && boxes.length ? Array.from({ length: N }, (_, i) => !hit(i * step)) : null;
  if (!out || out.every(Boolean)) {
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    return;
  }
  // 切れ目から数え始め、抜かない所がつづく区間ごとに弧を足す
  const s0 = out.indexOf(false);
  for (let i = 1; i < N;) {
    if (!out[(s0 + i) % N]) {
      i++;
      continue;
    }
    let j = i;
    while (j < N && out[(s0 + j) % N]) j++;
    const a0 = (s0 + i) * step,
      a1 = (s0 + j - 1) * step;
    c.moveTo(x + rx * Math.cos(a0), y + ry * Math.sin(a0));
    c.ellipse(x, y, rx, ry, 0, a0, a1);
    i = j;
  }
}
/* 楕円を折れ線に（fits.line に渡すため） */
export const ellPts = (x, y, rx, ry, n = 64) =>
  Array.from({ length: n + 1 }, (_, i) => [x + rx * Math.cos((i / n) * Math.PI * 2), y + ry * Math.sin((i / n) * Math.PI * 2)]);
/* 2次曲線を折れ線に（fits.line に渡すため） */
export const quadPts = (p0, q, p1, n = 16) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * q[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * q[1] + t * t * p1[1]];
  });
/* 名前の置き場所を候補から選ぶ（線・印・ほかの名前を避ける）。key ごとに前の場所を覚え、空いているうちは動かさない（ちらつかせない）。
   いまの所がふさがったら、余白 8px（無ければ 3px）を取って空いている最初の候補へ。いちばん目の候補（ふつうの場所）が 2.5 秒続けて空いていたら戻る。
   どれも空いていなければ、重なりのいちばん少ない候補（いまの所と大差なければ動かさない）。boxOf(c)＝候補 c の箱。返り値＝候補の番号 */
const SPOT = new WeakMap(),
  SPOT0 = {};
const spotMem = key => {
  const cv = (ctx && ctx.canvas) || SPOT0;
  let mem = SPOT.get(cv);
  if (!mem) SPOT.set(cv, (mem = new Map()));
  if (!mem.has(key)) mem.set(key, { id: null, t0: null });
  return mem.get(key);
};
/* pickSpot・stickyPick が key について前に選んだ候補の名前（まだ選んでいなければ null） */
export const spotId = key => spotMem(key).id;
/* ids＝候補ごとの変わらない名前（候補の並び順が変わっても、前と同じ場所を覚えておくため。省略すると並びの番号） */
export function pickSpot(key, cands, boxOf, fits, w, h, ids) {
  const m = spotMem(key),
    t = performance.now() / 1000,
    id = ids || cands.map((_, i) => i),
    bx = cands.map(boxOf),
    inWin = b => b[0] >= 1 && b[2] <= w - 1 && b[1] >= 1 && b[3] <= h - 1,
    ok = (i, pad) => inWin(bx[i]) && fits.free(...bx[i], pad),
    cur = m.id === null ? -1 : id.indexOf(m.id);
  let pick = -1;
  if (m.first !== id[0]) [m.first, m.t0] = [id[0], null]; // いちばん目の候補が変わったら、戻るまでの時間を数え直す
  if (cur >= 0 && ok(cur, 0)) {
    pick = cur;
    if (cur !== 0 && ok(0, 4)) {
      if (m.t0 === null) m.t0 = t;
      else if (t - m.t0 > 2.5) pick = 0;
    } else m.t0 = null;
  } else {
    // 移るときは、まわりに広く空きのある所を先に選ぶ（すぐにまたふさがって行ったり来たりしないように）
    for (const pad of [8, 3, 0]) for (let i = 0; i < cands.length && pick < 0; i++) if (ok(i, pad)) pick = i;
    if (pick < 0) {
      let best = Infinity;
      cands.forEach((_, i) => {
        if (!inWin(bx[i])) return;
        const ov = fits.overlap(...bx[i]);
        if (ov < best) [best, pick] = [ov, i];
      });
      if (cur >= 0 && inWin(bx[cur]) && fits.overlap(...bx[cur]) <= best * 1.5 + 150) pick = cur; // 大差なければ動かさない
    }
    if (pick < 0) pick = 0;
  }
  if (id[pick] !== m.id) m.t0 = null;
  m.id = id[pick];
  return pick;
}
/* 道などを n 個の候補から選ぶ（cost(i)＝重なりの量）。前の候補の cost が 0 のうちは動かさない。ふさがったら cost 0 の最初の候補
   （len(i) を渡すと、cost 0 のうち len のいちばん小さい候補。同じなら前のほう。遠回りの道より短い道を選ぶため）、
   どれもふさがっていれば cost のいちばん小さい候補（前の候補と大差なければ動かさない） */
export function stickyPick(key, n, cost, len) {
  const m = spotMem(key),
    cur = m.id !== null && m.id < n ? m.id : -1;
  if (cur >= 0 && cost(cur) === 0) return cur;
  let pick = -1,
    best = Infinity,
    zero = -1,
    zl = Infinity;
  for (let i = 0; i < n; i++) {
    const c = cost(i);
    if (c === 0) {
      if (!len) {
        zero = i;
        break;
      }
      const l = len(i);
      if (l < zl) [zl, zero] = [l, i];
    } else if (zero < 0 && c < best) [best, pick] = [c, i];
  }
  if (zero >= 0) pick = zero;
  else if (cur >= 0 && pick >= 0 && cost(cur) <= cost(pick) + 20) pick = cur;
  m.id = pick;
  return pick;
}
/* 折れ線の長さ（stickyPick の len に使う） */
export const polyLen = pts => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
