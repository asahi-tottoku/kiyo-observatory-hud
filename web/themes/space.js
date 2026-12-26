/* テーマ「宇宙」：07 は hubble.js、10＝星雲の中の星座、11＝光の帯 */
import { t as tr } from '../core/i18n.js';
import { FS } from '../core/config.js';
import { ctx } from '../core/draw.js';
import { mcol } from '../core/util.js';
import { tokens } from '../widgets/agent.js';
import { subName, subAvoid, handoff } from './common5.js';
import {
  C,
  pal,
  rgba,
  rng,
  gauss,
  off,
  sized,
  glowDot,
  spikes,
  label,
  agents,
  placer,
  textBox,
  SD,
  pickSpot,
  stickyPick,
  quadPts
} from './kit.js';

/* ---------- 重い下地 ---------- */
function nebulaTex(w, h, seed, cols, opt = {}) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed);
  g.fillStyle = '#02030a';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter';
  const centers = Array.from({ length: opt.clusters || 4 }, () => [r() * w, r() * h]),
    sc = Math.min(w, h) / 790;
  for (let i = 0; i < (opt.blobs || 160); i++) {
    const [ax, ay] = centers[i % centers.length],
      x = ax + gauss(r) * w * 0.25,
      y = ay + gauss(r) * h * 0.2,
      rad = (30 + r() * 170) * Math.max(sc, 0.5),
      col = cols[Math.floor(r() * cols.length)];
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, rgba(col, (0.03 + r() * 0.06) * (opt.alpha || 1)));
    gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < (w * h) / 500; i++) {
    const a = r();
    g.fillStyle = `rgba(225,235,255,${a * a * 0.9})`;
    g.fillRect(r() * w, r() * h, a > 0.96 ? 1.6 : 0.9, a > 0.96 ? 1.6 : 0.9);
  }
  for (let i = 0; i < (opt.galaxies ?? 7); i++) {
    const x = r() * w,
      y = r() * h,
      s = 4 + r() * 9;
    g.save();
    g.translate(x, y);
    g.rotate(r() * 3);
    g.scale(1, 0.3 + r() * 0.4);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, s);
    gr.addColorStop(0, 'rgba(255,240,220,.7)');
    gr.addColorStop(0.3, 'rgba(200,190,255,.25)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, s, 0, 7);
    g.fill();
    g.restore();
  }
  for (let i = 0; i < (opt.bright ?? 6); i++) {
    const x = r() * w,
      y = r() * h,
      gr = g.createRadialGradient(x, y, 0, x, y, 6);
    gr.addColorStop(0, 'rgba(223,234,255,.9)');
    gr.addColorStop(1, 'rgba(223,234,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, 6, 0, 7);
    g.fill();
    spikes(x, y, 10 + r() * 14, '#dfeaff', 0.7, g);
  }
  return c;
}

/* ---------- 10 星座（自己申告。線はすべて破線） ---------- */
function d10(w, h, now) {
  pal();
  ctx.drawImage(
    sized('sp-neb10', w, h, () =>
      nebulaTex(w, h, 31, ['#6a2ca8', '#1f6fb0', '#b0306f'], { clusters: 3, blobs: 110, galaxies: 3, bright: 3, alpha: 0.6 })
    ),
    0,
    0,
    w,
    h
  );
  const A = agents(),
    cx = w / 2,
    cy = h / 2 + 8,
    k = Math.max(0.5, Math.min(w, h) / 440);
  const r1 = Math.min(w * 0.3, h * 0.3),
    r2 = Math.min(w * 0.4, h * 0.4),
    cr = Math.min(w / 2 - 30, h / 2 - 26);
  const pos = {};
  A.subs.forEach((a, i) => {
    const ang = (i / Math.max(1, A.subs.length)) * 6.283 - 1.3 + now / 20,
      rr = i % 2 ? r2 : r1;
    pos[a.m] = [cx + Math.cos(ang) * rr * 1.1, cy + Math.sin(ang) * rr * 0.85];
  });
  pos[A.orch] = [cx, cy];
  // 札の置き場所の帳面。線（コネクタへの線・指令の線）も登録して、名前が線の上に乗らないようにする
  const fits = placer(),
    inWin = b => b[0] >= 1 && b[1] >= 1 && b[2] <= w - 1 && b[3] <= h - 1;
  /* 司令役の名前を先に決める（指令の線＝中心から子への直線・星座の形の線・星の場所を避ける）。コネクタへの線は、そのあとで名前を避ける道を選ぶ。
     （先に線を引いてから名前の場所を探すと、小さい窓ではどの候補にも線がかかり、コネクタへの線が名前をかすめることがあった） */
  A.subs.forEach(a => fits.line([[cx, cy], pos[a.m]], 1.3)); // 指令の線（作業中の子は handoff() の線。どちらも中心から子への直線）
  const rk = Math.min(1.2, k),
    od = 6 * k + 2;
  fits.blockBox(cx - od, cy - od, cx + od, cy + od);
  A.subs.forEach(a => {
    const [x, y] = pos[a.m],
      d = (a.s === 'run' ? 4.5 : 3.2) * rk + 2; // 子の星（下の dots と同じ大きさ）
    fits.blockBox(x - d, y - d, x + d, y + d);
  });
  const poly = placer(); // 星座の形の線（司令役の名前だけが避ける。子の名前は星のすぐそばに置くので数えない）
  if (A.subs.length > 2) poly.line([...A.subs.map(a => pos[a.m]), pos[A.subs[0].m]], 1);
  // 司令役の名前の場所：一等星のすぐ下 → 上 → 右 → 左 → 斜め → 少し離れた所（前の所が空いているうちは動かさない）
  const oName = A.sess ? A.orch : 'NO SESSION LOG',
    oCands = [
      [cx, cy + 24, 'center'],
      [cx, cy - 14, 'center'],
      [cx + 14, cy + 4, 'left'],
      [cx - 14, cy + 4, 'right'],
      [cx + 10, cy + 22, 'left'],
      [cx - 10, cy + 22, 'right'],
      [cx + 10, cy - 12, 'left'],
      [cx - 10, cy - 12, 'right'],
      [cx, cy + 38, 'center'],
      [cx, cy - 28, 'center'],
      [cx + 24, cy + 4, 'left'],
      [cx - 24, cy + 4, 'right'],
      [cx, cy + 52, 'center'],
      [cx, cy - 42, 'center']
    ],
    oBox = c => textBox(oName, c[0], c[1], 12, c[2], true),
    s12 = 12 * FS.k;
  // 指令の線が何本も集まる小さい窓のため、一等星のまわりの輪の上（半径 18〜40px・30°ごと）も候補に足す（線と線のあいだのどこかが空く）。
  // 外の銀河（コネクタ。半径 cr）とその線には近づけない
  for (const rr of [18, 24, 31, 40].filter(v => v * 1.2 + 40 < cr))
    for (let j = 0; j < 12; j++) {
      const an = (j / 12) * Math.PI * 2,
        px = cx + Math.cos(an) * rr * 1.2,
        py = cy + Math.sin(an) * rr;
      oCands.push([px, py + s12 * 0.35, Math.cos(an) > 0.35 ? 'left' : Math.cos(an) < -0.35 ? 'right' : 'center']);
    }
  // ふつうの候補（はじめの 14）に星座の形の線（飾り）も避けられる所があればそこへ、無ければ星座の線は気にせず、指令の線・星だけを避ける
  const both = (x0, y0, x1, y1, pad) => fits.free(x0, y0, x1, y1, pad) && poly.free(x0, y0, x1, y1, pad),
    anyBoth = oCands.slice(0, 14).some(c => {
      const b = oBox(c);
      return b[0] >= 1 && b[1] >= 1 && b[2] <= w - 1 && b[3] <= h - 1 && both(...b);
    }),
    oView = {
      free: anyBoth ? both : fits.free,
      overlap: (x0, y0, x1, y1) => fits.overlap(x0, y0, x1, y1) + poly.overlap(x0, y0, x1, y1) * 0.05
    },
    oAt = oCands[pickSpot('orch', oCands, oBox, oView, w, h)],
    oB = oBox(oAt);
  fits.blockBox(...oB);
  const oKeep = placer(); // コネクタへの線が避ける所（司令役の名前。少し広めに。子の名前のいまの場所も）
  oKeep.blockBox(oB[0] - 3, oB[1] - 3, oB[2] + 3, oB[3] + 3);
  A.subs.forEach(a => subAvoid(a, ...pos[a.m], (a.s === 'run' ? 4.5 : 3.2) * rk + 4, cx, oKeep, [cx, cy]));
  // コネクタ＝遠い銀河（使われている間だけ明るい。使ったことがあれば薄く点る）。名前の札は、あとでまとめて置く
  A.conns.forEach((c, i) => {
    const ang = -2.4 + (i / Math.max(1, A.conns.length)) * 6.283,
      x = cx + Math.cos(ang) * cr,
      y = cy + Math.sin(ang) * cr * 0.92;
    c.x = x;
    c.y = y;
    const gk = Math.max(4, 6 * k);
    fits.blockBox(x - gk, y - gk, x + gk, y + gk); // 銀河の芯（コネクタの印）に子の名前を重ねない
    if (c.on && pos[c.on]) {
      // 子からコネクタへの線：まっすぐ → 左右へふくらませる の順に、司令役の名前を横切らない道（前の道が空いているうちは変えない）
      const p = pos[c.on],
        dx = x - p[0],
        dy = y - p[1],
        L = Math.hypot(dx, dy) || 1,
        qs = [0, 24, -24, 48, -48, 80, -80, 120, -120].map(o => [(p[0] + x) / 2 - (dy / L) * o * 2, (p[1] + y) / 2 + (dx / L) * o * 2]),
        paths = qs.map(q => quadPts(p, q, [x, y], 16)),
        j = stickyPick('spc:' + c.id, qs.length, n => Math.round(oKeep.crosses(paths[n]) * 10));
      ctx.save();
      ctx.setLineDash(SD([2, 5]));
      ctx.lineDashOffset = -now * 12;
      ctx.strokeStyle = rgba(mcol(c.on), 0.7);
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.quadraticCurveTo(qs[j][0], qs[j][1], x, y);
      ctx.stroke();
      ctx.restore();
      fits.line(paths[j]);
    }
    const lit = c.on ? 1 : c.used ? 0.55 : 0.2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.6);
    ctx.scale(1, 0.4);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 16 * k);
    gr.addColorStop(0, `rgba(255,240,220,${0.9 * lit})`);
    gr.addColorStop(0.35, rgba(c.on ? mcol(c.on) : C.acc, 0.4 * lit));
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, 16 * k, 0, 7);
    ctx.fill();
    ctx.restore();
  });
  ctx.save();
  ctx.setLineDash(SD([3, 6]));
  ctx.strokeStyle = rgba(C.base, 0.25);
  [r1, r2].forEach(rr => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rr * 1.1, rr * 0.85, 0, 0, 7);
    ctx.stroke(); // 飾り: 軌道の輪
  });
  ctx.restore();
  // 指令の線（破線）と、星座の形
  ctx.save();
  ctx.setLineDash(SD([5, 5]));
  ctx.lineDashOffset = -now * 20;
  ctx.lineWidth = 1.3;
  ctx.globalCompositeOperation = 'lighter';
  A.subs.forEach(a => {
    if (a.s === 'run') return; // 作業中の子への線は handoff()（渡す・返すの玉が走る）
    const [x, y] = pos[a.m],
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    ctx.strokeStyle = rgba(col, a.s === 'idle' ? 0.12 : 0.3);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
    fits.line([
      [cx, cy],
      [x, y]
    ]);
  });
  if (A.subs.length > 2) {
    ctx.strokeStyle = rgba(C.base, 0.18);
    ctx.beginPath();
    A.subs.forEach((a, i) => (i ? ctx.lineTo(...pos[a.m]) : ctx.moveTo(...pos[a.m])));
    ctx.closePath();
    ctx.stroke(); // 飾り: 星座の線
  }
  ctx.restore();
  handoff(A, [cx, cy], a => pos[a.m], now, mcol, { w: 1.3, fits });
  // 司令役（Opus など）＝一等星。指令中・まとめ中は脈打つ
  const pulse = A.orchBusy ? 0.75 + 0.25 * Math.sin(now * 6) : A.sess ? 0.7 : 0.35,
    hr = 60 * k * pulse,
    oc = A.sess ? mcol(A.orch) : '#8a90a8';
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, hr);
  halo.addColorStop(0, 'rgba(255,240,210,.45)');
  halo.addColorStop(1, 'rgba(255,200,150,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, hr, 0, 7);
  ctx.fill();
  glowDot(cx, cy, 6 * k, '#fff3d6', A.sess ? 1 : 0.35);
  spikes(cx, cy, 50 * k * pulse, '#fff3d6');
  spikes(cx, cy, 22 * k, oc, 0.6);
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。状態の文字は出さない。2026-12-01 作者の指示）
  const dots = A.subs.map(a => {
    const [x, y] = pos[a.m],
      fail = a.s === 'fail',
      col = fail ? C.crit : a.s === 'run' ? '#e6f3ff' : mcol(a.m),
      kk = fail ? 0.5 + 0.5 * Math.sin(now * 7) : a.s === 'idle' ? 0.35 : 1,
      dr = (a.s === 'run' ? 4.5 : 3.2) * rk;
    glowDot(x, y, dr, col, kk);
    spikes(x, y, (a.s === 'run' ? 22 : 12) * rk, mcol(a.m), kk * 0.8);
    return { a, x, y, col, kk, dr };
  });
  // 司令役の名前（場所は上で決めてある。子の星・線に重ならない）
  label(oName, oAt[0], oAt[1], A.sess ? oc : rgba(C.hi, 0.6), 12, oAt[2], true);
  // 使われているコネクタの名前 → サブエージェントの名前 → 使われていないコネクタの名前の順に置く
  // コネクタの名前：銀河の下 → 上 → 右 → 左 のうち空いている所へ（線が横切っても隠さず、いちばん重ならない所に出す）
  const connLabel = c => {
    const cands = [
        [c.x, c.y + 18, 'center'],
        [c.x, c.y - 10, 'center'],
        [c.x + 14, c.y + 4, 'left'],
        [c.x - 14, c.y + 4, 'right']
      ],
      bx = q => textBox(c.label, q[0], q[1], 10, q[2]),
      q = cands[pickSpot('cl:' + c.id, cands, bx, fits, w, h)];
    if (!inWin(bx(q))) return;
    fits.blockBox(...bx(q));
    label(c.label, q[0], q[1], c.on ? rgba(mcol(c.on), 1) : rgba(C.hi, c.used ? 0.75 : 0.4), 10, q[2]);
  };
  A.conns.filter(c => c.on).forEach(connLabel);
  dots.forEach(t => subName(t.a, t.x, t.y, t.dr + 4, cx, w, h, fits, mcol(t.a.m), now, [cx, cy])); // 名前は星のすぐ外側に、文字だけ
  A.conns.filter(c => !c.on).forEach(connLabel);
}

/* ---------- 11 トークン（光の帯。枠は破線＝自己申告） ---------- */
export function tokenBars(w, h, tip) {
  pal();
  const { who, tot } = tokens();
  if (!who.length) {
    label('ログなし', 4, 14, rgba(C.hi, 0.5), 10);
    return;
  }
  // 入りきらないときは、最後の行に「ほか n」と数を出す（黙って消さない）。1行しか入らないときは、その行の右端に出す
  const gap = Math.max(14, Math.min(22, (h - 4) / who.length)),
    rows = Math.max(1, Math.floor((h - 16) / gap) + 1);
  const nShow = who.length > rows ? Math.max(1, rows - 1) : who.length,
    more = who.length - nShow,
    inline = more > 0 && nShow >= rows,
    vx = w - 4 - (inline ? 44 : 0);
  const tmax = Math.max(5, ...Object.values(tot)) * 1.2,
    x0 = 64,
    bw = Math.max(10, w - x0 - 52 - (inline ? 44 : 0));
  if (more)
    label(
      tr('ほか {n}', { n: more }),
      inline ? w - 4 : 4,
      inline ? 13 : 4 + nShow * gap + 9,
      rgba(C.hi, 0.6),
      10,
      inline ? 'right' : 'left'
    );
  who.slice(0, nShow).forEach((m, i) => {
    const y = 4 + i * gap;
    const f = tot[m] / tmax,
      col = mcol(m);
    label(m, 4, y + 9, col, 11);
    ctx.save();
    ctx.setLineDash(SD([2, 3])); // 量の尺: 会話記録は実線、自己申告は破線
    ctx.strokeStyle = rgba(C.base, 0.35);
    ctx.strokeRect(x0 + 0.5, y + 0.5, bw, 9);
    ctx.setLineDash([]);
    for (let q = 1; q < 10; q++) {
      ctx.fillStyle = rgba(C.base, 0.25);
      ctx.fillRect(x0 + (bw * q) / 10, y + 10, 1, 3);
    }
    const g = ctx.createLinearGradient(x0, 0, x0 + Math.max(1, bw * f), 0);
    g.addColorStop(0, rgba(col, 0.15));
    g.addColorStop(1, tip.col || col);
    ctx.fillStyle = g;
    ctx.fillRect(x0 + 2, y + 2, Math.max(0, bw * f - 2), 6);
    ctx.restore();
    if (f > 0) {
      glowDot(x0 + bw * f, y + 5, 2.2, '#ffffff', 0.9);
      if (tip.spikes) spikes(x0 + bw * f, y + 5, 9, '#ffffff', 0.7);
    }
    label(tot[m].toFixed(1) + 'k', vx, y + 9, C.hi, 11, 'right');
  });
}
const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#bcd6ff' });

export default { 10: d10, 11: d11 };
