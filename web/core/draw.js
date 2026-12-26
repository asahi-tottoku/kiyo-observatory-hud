/* 描画の小道具。begin() で「いま描いているウィンドウ」の ctx と色を決めてから使う */
import { TH, F, FS, glowK, viewK } from './config.js';
import { D, HIST, ac } from './data.js';
import { rgba, clamp, MODEL } from './util.js';
import { t } from './i18n.js';

export let ctx = null;
/* PAL: このウィンドウで使う色。text だけはウィンドウごとに変えられる。warn / crit はテーマ固定 */
export const PAL = { text: '#fff', mute: '#888', line: '#333', bg: '#000', panel: '#000', warn: '#fa0', crit: '#f00' };
export function begin(c, style) {
  ctx = c;
  const th = TH();
  FS.k = ((style && style.fs) || 1) * viewK(); // ウィンドウごとの「文字の大きさ」×画面の広さ
  Object.assign(PAL, {
    text: (style && style.text) || th.text,
    mute: th.mute,
    line: th.line,
    bg: th.bg,
    panel: th.panel,
    warn: th.warn,
    crit: th.crit
  });
}
/* 描く先を一時的に差し替える（色や文字の大きさはそのまま）。前の描く先を返すので、終わったら戻す */
export function swapCtx(c) {
  const p = ctx;
  ctx = c;
  return p;
}

export function txt(s, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(s, x, y);
}
export function fitText(s, font, maxw) {
  ctx.font = font;
  s = String(s);
  if (ctx.measureText(s).width <= maxw) return s;
  while (s.length > 2 && ctx.measureText(s + '…').width > maxw) s = s.slice(0, -1);
  return s + '…';
}
export function glow(color, blur) {
  const g = glowK();
  if (g > 0.01) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur * g;
  }
}
/* 縁取りつきの文字（線や点が重なる場所でも読めるように、背景色で縁を付けてから塗る） */
export function txtH(s, x, y, font, color, align = 'left', halo = 3) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(PAL.bg, 0.85);
  ctx.lineWidth = halo;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
export function noglow() {
  ctx.shadowBlur = 0;
}
export function dot(x, y, r) {
  ctx.beginPath();
  if (TH().node === 'square') ctx.rect(x - r, y - r, r * 2, r * 2);
  else ctx.arc(x, y, r, 0, 7);
  ctx.fill();
}
export function hexagon(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    i ? ctx.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)) : ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  ctx.closePath();
}
/* 番号タグ。M = 実線枠、S = 破線枠、D = 灰色 */
export function tag(id, x, y, kind) {
  const col = kind === 'S' ? MODEL.Opus : kind === 'D' ? TH().mute : ac();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  if (kind === 'S') ctx.setLineDash([3, 2]);
  ctx.strokeRect(x + 0.5, y + 0.5, 20, 12);
  ctx.setLineDash([]);
  txt(id, x + 11, y + 2, F(9, true), col, 'center');
}
/* VIEW.h: 窓の中をホイールで送るとき、見えている高さ（web/core/wm.js の renderScrolled が決める）。
   送る窓は仮の高さで描くので、真ん中に置く一言や、窓に合わせて縮める絵はこちらを使う */
/* 窓の絵の後ろに置く動画。UNDER[id] = { el: video, x, y, w, h（canvas の中の CSS px）, at: 描いた時刻 }。
   ブラウザーが自分で流すので、画面を描く回数（1 秒に 30 回まで）や描く重さに関係なく滑らかに動く。項目はその間、動画の所を透明にしておく。
   SHUTTLE 2 の整備塔の開閉に使う（12-11 作者「かくつき」。canvas に 1 コマずつ描くと、描く拍と動画のコマがずれてかくついた）。
   テーマは DOM にさわらず、要素を渡すだけ。置く・外すのは wm.js */
export const UNDER = {};
export const VIEW = { h: Infinity };
export const viewH = h => Math.min(h, VIEW.h);
export function empty(msg, w, h) {
  txt(fitText(msg, F(10), w - 16), w / 2, viewH(h) / 2 - 6, F(10), PAL.mute, 'center');
}

/* ================= 数値の表示（graph / meter / scope） =================
   o = { val, fmt, unit, arr, min, max, zones, sub }。ウィンドウの本体 (w×h) いっぱいに描く */
export const VIEWS = {
  graph: 'グラフ',
  meter: 'メーター',
  scope: 'オシロ',
  ribbon: 'リボン',
  mirror: '鏡の棒',
  led: 'LED',
  smooth: 'なめらか',
  list: '一覧'
};
/* 2026-11-29 追加（作者の波形の見本画像）。グラフを持つ項目には、これらも右クリックで選べるようにする（registry.js） */
export const WAVE_VIEWS = ['ribbon', 'mirror', 'led', 'smooth'];
export function metric(o, view, w, h, now) {
  const th = TH(),
    col = ac();
  const vals = o.arr.map(p => p.v),
    mx = vals.length ? Math.max(...vals) : 0,
    mn = vals.length ? Math.min(...vals) : 0,
    avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const lo = o.min || 0,
    span = Math.max(1e-9, o.max - lo);
  if (view === 'meter') {
    const r = clamp(Math.min(h - 18, (w - 24) * 0.42), 18, 70),
      cx = 10 + r + 6,
      cy = Math.min(h - 8, 8 + r + 4 + (h - r - 20) / 2),
      f = clamp((o.val - lo) / span, 0, 1);
    ctx.lineWidth = Math.max(3, r / 6);
    ctx.strokeStyle = PAL.line;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI);
    ctx.stroke();
    if (o.zones)
      for (const [a, b, c] of [
        [0.7, 0.9, th.warn],
        [0.9, 1, th.crit]
      ]) {
        ctx.strokeStyle = rgba(c, 0.55);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 6, Math.PI * (1 + a), Math.PI * (1 + b));
        ctx.stroke();
      }
    glow(col, 10);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(3, r / 6);
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, Math.PI * (1 + f));
    ctx.stroke();
    noglow();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1 + i / 10),
        r0 = r - r * 0.28,
        r1 = r - r * (i % 5 ? 0.38 : 0.5);
      ctx.strokeStyle = rgba(PAL.text, i % 5 ? 0.3 : 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + r0 * Math.cos(a), cy + r0 * Math.sin(a));
      ctx.lineTo(cx + r1 * Math.cos(a), cy + r1 * Math.sin(a));
      ctx.stroke();
    }
    const pa = Math.PI * (1 + clamp((mx - lo) / span, 0, 1)); // 60秒の最大値
    ctx.fillStyle = rgba(PAL.text, 0.8);
    ctx.beginPath();
    ctx.arc(cx + (r + 1) * Math.cos(pa), cy + (r + 1) * Math.sin(pa), 2, 0, 7);
    ctx.fill();
    const na = Math.PI * (1 + f);
    glow(col, 8);
    ctx.strokeStyle = rgba(PAL.text, 0.95);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + (r - 4) * Math.cos(na), cy + (r - 4) * Math.sin(na));
    ctx.stroke();
    noglow();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, 7);
    ctx.fill();
    const tx = cx + r + 14,
      tw = w - tx - 6,
      fs = clamp(Math.round(r * 0.6), 14, 28);
    txt(o.fmt(o.val), tx, cy - fs - 14, F(fs, true), PAL.text);
    ctx.font = F(fs, true);
    txt(o.unit, tx + ctx.measureText(o.fmt(o.val)).width + 5, cy - 24, F(10), PAL.mute);
    if (tw > 60) txt(fitText(`min ${o.fmt(mn)}  avg ${o.fmt(avg)}  max ${o.fmt(mx)}`, F(9), tw), tx, cy - 8, F(9), PAL.mute);
    if (o.sub && tw > 40) txt(fitText(t(o.sub), F(9), tw), tx, cy + 4, F(9), PAL.mute);
    return;
  }
  // graph / scope 共通：右上に今の値、左上に補足
  const fs = h >= 70 ? 16 : 13;
  txt(o.fmt(o.val), w - 40, 2, F(fs, true), PAL.text, 'right');
  txt(o.unit, w - 36, fs - 7, F(9), PAL.mute);
  if (o.sub) {
    ctx.font = F(fs, true);
    txt(fitText(t(o.sub), F(9), w - 60 - ctx.measureText(o.fmt(o.val)).width), 4, 5, F(9), PAL.mute);
  }
  const y0 = fs + 6,
    bh = Math.max(8, h - y0 - 2),
    x = 2,
    gw = w - 4;
  const Y = v => y0 + bh - 2 - (bh - 4) * clamp((v - lo) / span, 0, 1);
  if (view === 'scope') {
    const P = 10,
      sweep0 = now - (now % P),
      bx = x + gw * ((now % P) / P);
    ctx.fillStyle = rgba(PAL.bg, 0.6);
    ctx.fillRect(x, y0, gw, bh);
    ctx.strokeStyle = rgba(PAL.text, 0.1);
    ctx.lineWidth = 1;
    ctx.setLineDash([1, 3]);
    for (let i = 1; i < 10; i++) {
      const gx = x + (gw * i) / 10;
      ctx.beginPath();
      ctx.moveTo(gx + 0.5, y0);
      ctx.lineTo(gx + 0.5, y0 + bh);
      ctx.stroke();
    }
    for (let i = 1; i < 4; i++) {
      const gy = y0 + (bh * i) / 4;
      ctx.beginPath();
      ctx.moveTo(x, gy + 0.5);
      ctx.lineTo(x + gw, gy + 0.5);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = rgba(PAL.text, 0.18);
    ctx.strokeRect(x + 0.5, y0 + 0.5, gw - 1, bh);
    const tr = (arr, base, alpha, minX) => {
      ctx.beginPath();
      let st = false;
      for (const p of arr) {
        const px = x + (gw * (p.t - base)) / P;
        if (px < x || px > x + gw || px < minX) {
          st = false;
          continue;
        }
        const py = Y(p.v);
        st ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        st = true;
      }
      ctx.strokeStyle = rgba(D.ACC, alpha);
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };
    tr(
      o.arr.filter(p => p.t >= sweep0 - P && p.t < sweep0),
      sweep0 - P,
      0.25,
      bx + 14
    ); // 前回の掃引（残光）
    glow(col, 10);
    tr(
      o.arr.filter(p => p.t >= sweep0),
      sweep0,
      1,
      -1
    );
    noglow();
    const last = o.arr[o.arr.length - 1];
    if (last) {
      glow(col, 14);
      ctx.fillStyle = rgba(PAL.text, 0.95);
      ctx.beginPath();
      ctx.arc(bx, Y(last.v), 2.5, 0, 7);
      ctx.fill();
      noglow();
    }
    if (bh > 30) txt('1s/div', x + gw - 4, y0 + bh - 11, F(8), rgba(PAL.text, 0.35), 'right');
    return;
  }
  if (WAVE_VIEWS.includes(view)) return waves(o, view, x, y0, gw, bh, Y, lo, span, avg, now, col);
  ctx.strokeStyle = PAL.line;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y0 + 0.5, gw - 1, bh);
  const arr = o.arr;
  if (arr.length < 2) return;
  const X = t => x + gw * (1 - (now - t) / HIST);
  const path = () => {
    ctx.beginPath();
    arr.forEach((p, i) => (i ? ctx.lineTo(X(p.t), Y(p.v)) : ctx.moveTo(X(p.t), Y(p.v))));
  };
  path();
  ctx.lineTo(X(arr[arr.length - 1].t), y0 + bh);
  ctx.lineTo(X(arr[0].t), y0 + bh);
  ctx.closePath();
  ctx.fillStyle = ac(0.1);
  ctx.fill();
  path();
  glow(col, 8);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  noglow();
}

/* 波形の見せ方（すべて直近60秒の実測。横＝時間、右端が今）。
   ribbon＝実際の線＋まわりの細い網（網は飾り。線の形に沿うだけで、値は表さない）、mirror＝上下対称の棒、led＝点を積んだ柱＋60秒の最大の印、smooth＝なめらかな山＋平均の点線 */
function waves(o, view, x, y0, gw, bh, Y, lo, span, avg, now, col) {
  const arr = o.arr;
  if (arr.length < 2) return;
  const frac = v => clamp((v - lo) / span, 0, 1);
  // 時間を n 本に分け、それぞれの区間の最大（区間に点が無いときは前の値）
  const buckets = n => {
    const out = new Array(n).fill(null),
      t0 = now - HIST;
    let j = 0;
    for (let i = 0; i < n; i++) {
      const t1 = t0 + (HIST * (i + 1)) / n;
      let m = null;
      while (j < arr.length && arr[j].t < t1) {
        if (arr[j].t >= t0 + (HIST * i) / n) m = m === null ? arr[j].v : Math.max(m, arr[j].v);
        j++;
      }
      out[i] = m !== null ? m : i ? out[i - 1] : null;
    }
    return out;
  };
  // 横の位置 px での値（前後の点から直線でつなぐ）
  const samples = step => {
    const out = [];
    let j = 0;
    for (let px = 0; px <= gw; px += step) {
      const t = now - HIST * (1 - px / gw);
      while (j < arr.length - 2 && arr[j + 1].t < t) j++;
      const a = arr[j],
        b = arr[j + 1];
      if (t < arr[0].t) continue;
      const q = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1;
      out.push([x + px, a.v + (b.v - a.v) * q]);
    }
    return out;
  };
  if (view === 'mirror' || view === 'led') {
    const bw = view === 'led' ? 5 : 3,
      gap = view === 'led' ? 2 : 2,
      n = Math.max(4, Math.floor(gw / (bw + gap))),
      B = buckets(n),
      ym = y0 + bh / 2;
    if (view === 'mirror') {
      ctx.strokeStyle = rgba(PAL.text, 0.12);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, ym + 0.5);
      ctx.lineTo(x + gw, ym + 0.5);
      ctx.stroke();
    }
    const peak = B.reduce((m, v) => (v === null ? m : Math.max(m, v)), -Infinity);
    B.forEach((v, i) => {
      if (v === null) return;
      const f = frac(v),
        bx = x + gw - (n - i) * (bw + gap) + gap,
        last = i === n - 1;
      if (view === 'mirror') {
        const hh = Math.max(1, f * (bh / 2 - 2));
        ctx.fillStyle = rgba(D.ACC, 0.35 + 0.6 * f);
        if (last) glow(col, 10);
        ctx.fillRect(bx, ym - hh, bw, hh * 2);
        if (last) noglow();
      } else {
        const step = 4,
          k = Math.round((f * (bh - 2)) / step);
        for (let q = 0; q < k; q++) {
          ctx.fillStyle = rgba(D.ACC, 0.25 + (0.75 * (q + 1)) / Math.max(1, (bh - 2) / step));
          ctx.fillRect(bx, y0 + bh - 2 - (q + 1) * step + 1, bw, step - 1);
        }
        if (v === peak && f > 0) {
          ctx.fillStyle = rgba(PAL.text, 0.9);
          ctx.fillRect(bx, y0 + bh - 2 - (k + 1) * step + 1, bw, 2);
        }
      }
    }); // 白い印＝60秒の最大
    return;
  }
  const S = samples(view === 'ribbon' ? 3 : 4);
  if (S.length < 2) return;
  if (view === 'smooth') {
    const curve = () => {
      ctx.beginPath();
      ctx.moveTo(S[0][0], Y(S[0][1]));
      for (let i = 1; i < S.length - 1; i++) {
        const mx = (S[i][0] + S[i + 1][0]) / 2,
          my = (Y(S[i][1]) + Y(S[i + 1][1])) / 2;
        ctx.quadraticCurveTo(S[i][0], Y(S[i][1]), mx, my);
      }
      ctx.lineTo(S[S.length - 1][0], Y(S[S.length - 1][1]));
    };
    curve();
    ctx.lineTo(S[S.length - 1][0], y0 + bh);
    ctx.lineTo(S[0][0], y0 + bh);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y0, 0, y0 + bh);
    g.addColorStop(0, rgba(D.ACC, 0.5));
    g.addColorStop(1, rgba(D.ACC, 0.02));
    ctx.fillStyle = g;
    ctx.fill();
    curve();
    glow(col, 10);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.stroke();
    noglow();
    const ay = Y(avg);
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = rgba(PAL.text, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, ay + 0.5);
    ctx.lineTo(x + gw, ay + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    if (bh > 30) txt('avg', x + 3, ay - 11, F(8), rgba(PAL.text, 0.45));
    return;
  }
  // ribbon：まわりの網（飾り）→ 実際の線
  const L = 6,
    spread = Math.max(1.5, bh / 22),
    lay = j => S.map(([px, v]) => [px, Y(v) + j * spread * (0.6 + 0.4 * Math.sin(px * 0.025 + now * 0.8 + j * 0.5))]);
  const layers = [];
  for (let j = -L; j <= L; j++) if (j) layers.push(lay(j));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y0, gw, bh);
  ctx.clip();
  ctx.lineWidth = 0.7;
  layers.forEach((P, k) => {
    ctx.strokeStyle = rgba(D.ACC, 0.08 + 0.1 * (1 - Math.abs(k - L + 0.5) / L));
    ctx.beginPath();
    P.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
  });
  ctx.strokeStyle = rgba(D.ACC, 0.08);
  ctx.beginPath();
  for (let i = 0; i < S.length; i += 3) {
    ctx.moveTo(layers[0][i][0], layers[0][i][1]);
    ctx.lineTo(layers[layers.length - 1][i][0], layers[layers.length - 1][i][1]);
  }
  ctx.stroke();
  glow(col, 12);
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  S.forEach(([px, v], i) => (i ? ctx.lineTo(px, Y(v)) : ctx.moveTo(px, Y(v))));
  ctx.stroke();
  noglow();
  ctx.restore();
}
