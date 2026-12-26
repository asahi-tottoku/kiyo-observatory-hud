/* 大時計と小さな文字盤の 10（ORBIT）と、真鍮の帯の 11（TOKENS）。STEAM CLOCK と CLOCKWORK が使う。
   10＝司令役の大時計と子の小さな文字盤（針＝その作業の進み。自己申告なので縁は破線）。絵は使わない */
import { t as tr } from '../core/i18n.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol } from '../core/util.js';
import { C, rgba, rng, off, sized, pal, label, agents, placer, textBox, liveElapsed, SD } from './kit.js';
import { tokenBars } from './space.js';
import { agentTag, agentTagBox, connectors, handoff, ctrlAround } from './common5.js';

export const BRASS = '#e9d9a6';
export const IVORY = '#f3ead2';

/* 下地：夜の塔の街（尖ったアーチの影・遠くの窓の光・ステンドグラスの床）。大きさが変わったときだけ作る */
export function hall(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0b1424');
  bg.addColorStop(0.55, '#0a0f1a');
  bg.addColorStop(1, '#07090f');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = r() * w,
      y = r() * h * 0.6;
    g.fillStyle = `rgba(143,240,234,${0.03 + r() * 0.08})`;
    g.fillRect(x, y, 1 + r() * 2, 4 + r() * 14);
  } // 遠くの塔の窓
  g.strokeStyle = 'rgba(120,104,70,.3)';
  g.lineWidth = 0.8;
  for (let i = 0; i < 5; i++) {
    const x = ((i + 0.5) / 5) * w,
      aw = (w / 5) * 0.42,
      top = h * (0.08 + r() * 0.08),
      base = h * 0.78; // 尖ったアーチ
    g.beginPath();
    g.moveTo(x - aw, base);
    g.lineTo(x - aw, top + aw * 1.2);
    g.quadraticCurveTo(x - aw, top, x, top - aw * 0.3);
    g.quadraticCurveTo(x + aw, top, x + aw, top + aw * 1.2);
    g.lineTo(x + aw, base);
    g.stroke();
  }
  g.fillStyle = 'rgba(255,241,200,.5)';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI,
      x = w / 2 + Math.cos(a) * w * 0.48,
      y = h * 0.22 - Math.sin(a) * h * 0.14;
    g.globalAlpha = 0.25 + r() * 0.4;
    g.fillRect(x, y, 2, 2);
  } // 弧に並ぶ灯り
  g.globalAlpha = 1;
  const fy = h * 0.8;
  g.save();
  g.beginPath();
  g.rect(0, fy, w, h - fy);
  g.clip(); // ステンドグラスの床（飾り）
  const tones = ['56,110,120', '40,70,110', '120,110,80', '80,60,110', '30,90,90'];
  for (let y = fy; y < h; y += 14)
    for (let x = -20; x < w + 20; x += 26) {
      g.fillStyle = `rgba(${tones[Math.floor(r() * tones.length)]},${0.08 + r() * 0.14})`;
      g.fillRect(x + ((y / 14) % 2) * 13, y, 24, 12);
    }
  g.restore();
  return c;
}
/* 文字盤。hands＝[[角度, 長さ比, 太さ]]、dashed＝自己申告の縁 */
export function dial(x, y, r, hands, rim, dashed, a = 1) {
  ctx.save();
  const f = ctx.createRadialGradient(x, y - r * 0.2, 0, x, y, r);
  f.addColorStop(0, rgba(IVORY, 0.92 * a));
  f.addColorStop(1, rgba('#b9ad8e', 0.85 * a));
  ctx.fillStyle = f;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  if (dashed) ctx.setLineDash([4, 3]);
  ctx.strokeStyle = rgba(rim, 0.95);
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.shadowColor = rgba(rim, 1);
  ctx.shadowBlur = 6;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(60,48,30,.45)';
  ctx.lineWidth = 0.5;
  [0.95, 0.62, 0.3].forEach(f => {
    if (r > 30) {
      ctx.beginPath();
      ctx.arc(x, y, r * f, 0, 7);
      ctx.stroke();
    }
  }); // 文字盤の細い輪（飾り）
  ctx.strokeStyle = 'rgba(30,24,14,.85)';
  for (let i = 0; i < 60; i++) {
    if (r < 30 && i % 5) continue;
    const q = (i / 60) * Math.PI * 2,
      l = i % 5 ? r * 0.05 : r * 0.12;
    ctx.lineWidth = i % 5 ? 0.45 : Math.max(0.8, r * 0.014);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(q) * r * 0.9, y + Math.sin(q) * r * 0.9);
    ctx.lineTo(x + Math.cos(q) * (r * 0.9 - l), y + Math.sin(q) * (r * 0.9 - l));
    ctx.stroke();
  }
  if (r > 60) {
    ctx.fillStyle = 'rgba(30,24,14,.85)';
    ctx.font = `${Math.round(r * 0.13)}px 'Times New Roman', serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => {
      const q = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(t, x + Math.cos(q) * r * 0.7, y + Math.sin(q) * r * 0.7);
    });
  }
  for (const [ang, l, wd, col] of hands) {
    ctx.strokeStyle = col || 'rgba(20,16,10,.95)';
    ctx.lineWidth = wd;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(ang) * r * l, y - Math.cos(ang) * r * l);
    ctx.stroke();
  }
  ctx.fillStyle = '#1a140c';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2, r * 0.05), 0, 7);
  ctx.fill();
  ctx.restore();
}

/* ---------- 10 大時計と小さな文字盤（自己申告） ---------- */
export function d10(w, h, now) {
  pal();
  const A = agents(),
    k = Math.max(0.35, Math.min(w / 420, h / 480)),
    cx = w / 2;
  ctx.drawImage(
    sized('cw-10', w, h, () => hall(w, h, 13)),
    0,
    0,
    w,
    h
  );
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    R0 = Math.max(18, 46 * k),
    oy = 30 + R0 + 10 * k,
    oc = A.sess ? mcol(A.orch) : '#8a80a8';
  // 子の文字盤を下に並べる（列は窓の幅で決める）
  const cellW = Math.max(120, 150 * k),
    cols = Math.max(1, Math.floor((w - 2 * mg) / cellW)),
    r = Math.max(10, 15 * k),
    rowH = Math.max(34, 44 * k),
    y0 = oy + R0 + 34 * k;
  const rows = Math.max(1, Math.floor((h - y0 - 10) / rowH)),
    cap = rows * cols,
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  const pos = new Map([[A.orch, [cx, oy]]]),
    tagW = cellW - 2 * r - 20,
    tagX = x => x + r + 6 + (cellW - 2 * r - 16) / 2,
    oName = A.sess ? A.orch : 'NO SESSION LOG';
  shown.forEach((a, i) => {
    const c = i % cols,
      rI = Math.floor(i / cols);
    pos.set(a.m, [mg + ((c + 0.5) * (w - 2 * mg)) / cols - cellW / 2 + r + 6, y0 + rI * rowH + r]);
  });
  // 文字盤・子の名前・司令役の名前の場所を先に押さえる（線がそこを横切らない道を選ぶ）
  fits.blockBox(cx - R0 - 2, oy - R0 - 2, cx + R0 + 2, oy + R0 + 2);
  fits.blockBox(...textBox(oName, cx - (R0 + 10), oy + 4, 12, 'right', true));
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - r - 2, y - r - 2, x + r + 2, y + r + 2);
    fits.blockBox(...agentTagBox(a, tagX(x), y, tagW, x));
  });
  const from = [cx, oy + R0],
    ctl = ctrlAround(fits, from, 'cw', null, [w, h]),
    end = a => {
      const p = pos.get(a.m);
      return p ? [p[0], p[1] - r] : null;
    };
  shown.forEach(a => {
    if (a.s === 'run') return; // 作業中の子へは下の handoff()（渡す・返すの玉が走る）
    const p = end(a),
      q = ctl(a, p);
    ctx.save();
    ctx.setLineDash(SD([2, 4]));
    ctx.strokeStyle = rgba(BRASS, 0.25);
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.quadraticCurveTo(q[0], q[1], p[0], p[1]);
    ctx.stroke();
    ctx.restore();
  });
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 作業中の子へ、大時計から光る伝動の線（渡す・返すの玉が走る）
  handoff(A, from, end, now, mcol, { list: shown, ctrl: ctl });
  // 司令役の大時計（自己申告なので縁は破線）。針＝見本・過去の会話は再生の位置（1 周＝全体）。
  // 動いている会話は終わりが分からないので、進みの割合（いつも 1 周）の代わりに会話の経過時間（実測）をストップウォッチのように示す
  // （短い針＝分・1 時間で 1 周、長い細い針＝秒・1 分で 1 周）
  const pulse = A.orchBusy ? 1 + 0.05 * Math.sin(now * 6) : 1,
    T = Math.PI * 2,
    el = A.sess && A.sess.live ? liveElapsed(A.sess, A.rt) : null,
    hands =
      el === null
        ? [[(A.dur ? A.rt / A.dur : 0) * T, 0.8, Math.max(1.5, R0 * 0.05)]]
        : [
            [((el / 3600) % 1) * T, 0.55, Math.max(1.5, R0 * 0.05)],
            [((el / 60) % 1) * T, 0.85, Math.max(1, R0 * 0.022)]
          ];
  dial(cx, oy, R0 * pulse, hands, oc, !D.real, A.sess ? 1 : 0.5);
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。状態の文字は出さない。2026-12-01 作者の指示）
  label(oName, cx - (R0 + 10), oy + 4, A.sess ? oc : rgba(C.hi, 0.6), 12, 'right', true);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    dial(x, y, r, [[a.p * Math.PI * 2, 0.8, 1.5, rgba(col, 1)]], col, !D.real, a.s === 'idle' ? 0.45 : 1);
    agentTag(a, tagX(x), y, tagW, 20, mcol(a.m), now, 0, x);
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}

export const d11 = (w, h) => tokenBars(w, h, { spikes: false, col: BRASS });
