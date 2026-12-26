/* JAPAN の 07：丸窓の向こうの庭の鹿威し（2026-12-12 作者「JAPAN の鹿威し」）。
     筧から落ちる水＝ディスクの読み書き（MB/s、実測）。竹筒に CAP MB ぶんたまると、竹筒が倒れて水をこぼし、
     戻って尻が石を打つ（カコン）。水の太さも読み書きの速さで変わる。打つ回数は起動してから数える（count）。
     絵は CC0 の写真（design/japan/shishi/SOURCE.md）を tools/shishi_cut.py で 3 枚に切り分けたもの。
     奥（筧と杭）→ 竹筒（軸のまわりに回す）→ 手前（杭と栓）の順に重ねる。水・しぶき・音の輪は描く（飾りの形だが、動きは実測）。
     場所は庭の奥の苔の岩のあたり。こぼれた水を受ける小さな水たまりから、あふれた水が左手前の池へ落ちる。
     池は 2 つ：左の池（水面が高い。上の石の根元まで）と右の池（低い）。左の池の水は手前の岩の向こう（見えない）を流れて右の池へ入り、
     右の池から奥の小川へ落ちて出ていく。その流れを、浮かぶ紅葉・流れの筋・入り口の波紋で見せる（流れの速さ＝ディスクの読み書き）。
     形と「手前のもの」は tools/shishi_pond_cut.py が view.webp から pond_mask.webp と pond.js に作る。水面の映り込み・明るさ・波紋の形は、
     目の高さと水面の高さから計算する（下の HOR・FOC。カメラは水平に向いている）。散った紅葉はときどき水面に落ちて浮かぶ。
     場所・大きさ・水場の形は 12-12 作者の書き込みと見本から（design/japan/shishi/notes/ の 5・7・8） */
import { loadFor } from '../core/themeload.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { off, rgba } from './kit.js';
import SH from './japan/shishi.js';
import POND from './japan/pond.js';

export const CAP = 32; // 竹筒が倒れるまでの読み書きの量（MB）
const IMG = {};
if (typeof Image !== 'undefined')
  for (const n of ['shishi_back', 'shishi_tube', 'shishi_front', 'pond_mask', 'pond_rim']) {
    // 前の絵で足した岩（rock_c・rock_r・rock_p）は今の絵では使わない
    const im = new Image();
    im.onload = () => {
      IMG[n.replace('shishi_', '')] = im;
      if (n === 'pond_mask') readMask(im);
    };
    loadFor('japan', im, new URL(`./japan/${n}.webp`, import.meta.url).href);
  }
/* 置き場所：view.webp（700×700）の中の px。軸を PV に、枠の 1px を FV px に */
const PV = POND.shishi || [404, 507], // pond.js（tools/shishi_pond_cut.py）が絵に合わせて決める
  FV = 0.13, // 2026-12-13 作者「鹿威しが大きすぎる」→ 右の岩の上に小さめに
  TIP = -0.5, // 倒れたときの角（ラジアン。口が下がる向きが負）
  T_TIP = 0.55,
  T_POUR = 0.75,
  T_BACK = 0.3;
/* 目と水面（view.webp の px）：地平線の高さ HOR と焦点距離 FOC。水面の 1 行 y は、目からの距離が 1/(y − HOR) に比例する。
   水平な輪（波紋・水たまり）の縦横の比は (y − HOR) / FOC、水面の照り返し（フレネル）は見下ろす角から決まる。
   映り込みの鏡の線は tools/shishi_pond_cut.py が pond.js に計算して入れる（池の向こうの木々は奥の縁の 1.5 倍遠く、上の石の前は石の根元） */
export const HOR = 300,
  FOC = 1400;
export const flatK = y => Math.max(0.05, (y - HOR) / FOC); // 水平な円の縦÷横
export function fresnel(y) {
  const u = Math.max(1, y - HOR),
    c = u / Math.hypot(FOC, u); // 見下ろす角の cos
  return 0.02 + 0.98 * (1 - c) ** 5;
}
const POOL_RX = 12; // 水たまりの横の半径（view.webp の px）。縦は flatK で決まる
/* 水場（tools/shishi_pond_cut.py が作る pond.js）。左の池は水面が高く、岩の向こうを流れて右の池へ。右の池は奥の小川へ落ちて出ていく */
const [BX, BY, BW, BH] = POND.box;
const atX = (arr, x) => {
  const i = Math.max(0, Math.min(arr.length - 1.001, (x - BX) / POND.step)),
    j = Math.floor(i);
  return arr[j] + (arr[j + 1] - arr[j]) * (i - j);
};
export const pondBack = x => atX(POND.back, x); // 水面の奥の縁
export const mirAt = x => atX(POND.mir, x); // 映り込みの鏡の線（上の石の前は石の根元、ほかは 1.5 倍遠い木々の根元）
/* 落ち葉の流れる道（折れ線）。len＝長さ、at(s)＝道の始めから s px の点と向き */
function mkPath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1];
  return {
    pts,
    len,
    at(s) {
      s = Math.max(0, Math.min(len, s));
      let i = 1;
      while (i < cum.length - 1 && cum[i] < s) i++;
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        q = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1),
        d = Math.hypot(bx - ax, by - ay) || 1;
      return [ax + (bx - ax) * q, ay + (by - ay) * q, (bx - ax) / d, (by - ay) / d];
    },
    near(x, y) {
      // いちばん近い点の s と、道からの横のずれ（左が負）
      let best = [Infinity, 0, 0];
      for (let s = 0; s <= len; s += 1) {
        const [px, py, dx, dy] = this.at(s),
          dd = Math.hypot(x - px, y - py);
        if (dd < best[0]) best = [dd, s, (x - px) * -dy + (y - py) * dx];
      }
      return best;
    }
  };
}
export const PATHS = { L: mkPath(POND.pathL), R: mkPath(POND.pathR) };
const MAXF = 8, // 水面に浮かぶ紅葉の数の上限
  T_HIDE = 7; // 左の池の出口から右の池の入り口まで、岩の向こうを流れる時間（秒。流れの速さで縮む）
/* 水面が見えている所（pond_mask の濃さ 0〜255。box の中の px）。紅葉はここにだけ落とす */
let MA = null;
function readMask(im) {
  const c = off(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data;
  MA = new Uint8Array(im.width * im.height);
  for (let i = 0; i < MA.length; i++) MA[i] = d[i * 4 + 3];
}
const seen = (x, y) => {
  const i = Math.round(x - BX),
    j = Math.round(y - BY);
  return MA && i >= 0 && j >= 0 && i < BW && j < BH ? MA[j * BW + i] : 0;
};
const st = {
  flowT: 0,
  rip: [],
  fill: 0,
  carry: 0,
  phase: 'fill',
  t: 0,
  ang: 0,
  a0: 0,
  count: 0,
  hitT: -9,
  drops: [],
  splash: [],
  dripT: 0,
  floats: [], // 水面に浮かぶ紅葉（ph2＝'L' 左の池・'hide' 岩の向こう・'R' 右の池、s0＝道の上の位置）
  land: [] // 紅葉が落ちた所の波紋
};

const rot = (p, a) => {
  const x = p[0] - SH.pivot[0],
    y = p[1] - SH.pivot[1],
    c = Math.cos(a),
    s = Math.sin(a);
  return [SH.pivot[0] + x * c - y * s, SH.pivot[1] + x * s + y * c];
};

function step(dt, rate) {
  const inc = (rate * dt) / CAP;
  st.t += dt;
  if (st.phase === 'fill') {
    st.fill += inc;
    st.ang = -0.07 * st.fill * st.fill; // たまるほど、わずかに口が下がる
    if (st.fill >= 1) {
      st.carry = Math.min(0.5, st.fill - 1);
      st.phase = 'tip';
      st.t = 0;
      st.a0 = st.ang;
    }
  } else {
    st.carry = Math.min(0.5, st.carry + inc); // 倒れている間に落ちた水は、次へ少しだけ持ち越す（地面にこぼれる）
    if (st.phase === 'tip') {
      const q = Math.min(1, st.t / T_TIP);
      st.ang = st.a0 + (TIP - st.a0) * q * q * q; // だんだん速く倒れる
      st.fill = 1 - 0.3 * q;
      if (q >= 1) ((st.phase = 'pour'), (st.t = 0));
    } else if (st.phase === 'pour') {
      const q = Math.min(1, st.t / T_POUR);
      st.ang = TIP + 0.025 * Math.sin(st.t * 9) * (1 - q);
      st.fill = 0.7 * (1 - q);
      if (q >= 1) ((st.phase = 'back'), (st.t = 0));
    } else if (st.phase === 'back') {
      const q = Math.min(1, st.t / T_BACK);
      st.ang = TIP * (1 - q * q); // 重い尻に引かれて戻る
      st.fill = 0;
      if (q >= 1) {
        st.phase = 'hit';
        st.t = 0;
        st.count++;
        st.hitT = 0;
      }
    } else if (st.phase === 'hit') {
      st.ang = 0.03 * Math.exp(-st.t * 10) * Math.cos(st.t * 38); // 石に当たって小さく跳ねる
      if (st.t > 0.35) {
        st.phase = 'fill';
        st.t = 0;
        st.fill = st.carry;
        st.carry = 0;
      }
    }
  }
}

/* 落ちる水（画面の px）。p0 から速さ (vx, vy) で出て、重さ g で y＝yEnd まで落ちる道すじ。各点は [x, y, 速さ, 向きx, 向きy] */
function fall(p0, vx, vy, g, yEnd, n = 18) {
  const dy = Math.max(0.5, yEnd - p0[1]),
    T = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * dy))) / g || 0.01,
    pts = [];
  for (let i = 0; i <= n; i++) {
    const t = (T * i) / n,
      wy = vy + g * t,
      s = Math.hypot(vx, wy) || 1;
    pts.push([p0[0] + vx * t, p0[1] + vy * t + 0.5 * g * t * t, s, vx / s, wy / s]);
  }
  return pts;
}

/* 水の帯：流れる量は同じなので、速くなるほど細くなる（太さ ∝ 1/√速さ）。表面を下へ流れるふくらみ（水の柱がくびれて玉になろうとする揺れ）、
   向こうが透ける薄い水色の体、光の来る左上の側の照り、反対の縁の陰、下へ流れる光の粒。swirl＝ふくらみの強さの目安 */
function drawStream(pts, w0, a, now, swirl, brk = 0) {
  const n = pts.length,
    s0 = pts[0][2],
    L = [],
    R = [],
    W = [];
  for (let i = 0; i < n; i++) {
    const [x, y, s, tx, ty] = pts[i],
      u = i / (n - 1),
      bulge = 1 + (0.1 + 0.03 * swirl) * u * (Math.sin(now * 23 - i * 1.6) + 0.5 * Math.sin(now * 37 - i * 2.9)),
      w = ((w0 * Math.sqrt(s0 / s)) / 2) * bulge,
      nx = -ty,
      ny = tx;
    W.push(w);
    L.push([x + nx * w, y + ny * w]);
    R.push([x - nx * w, y - ny * w]);
  }
  const poly = (A, B) => {
    ctx.beginPath();
    ctx.moveTo(...A[0]);
    for (const p of A) ctx.lineTo(...p);
    for (let i = B.length - 1; i >= 0; i--) ctx.lineTo(...B[i]);
    ctx.closePath();
  };
  const line = (f, lw) => {
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 0; i < n; i++) ctx[i ? 'lineTo' : 'moveTo'](...f(i));
    ctx.stroke();
  };
  const mid = (i, q) => [pts[i][0] + (L[i][0] - pts[i][0]) * q, pts[i][1] + (L[i][1] - pts[i][1]) * q];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 体：上は澄んだ柱、下ほど空気を含んで白く薄れる（brk＝ちぎれて玉になる長さの割合）
  const e = pts[n - 1],
    bg = ctx.createLinearGradient(pts[0][0], pts[0][1], e[0], e[1]);
  bg.addColorStop(0, `rgba(176,204,214,${0.5 * a})`);
  bg.addColorStop(Math.max(0.05, 1 - brk), `rgba(200,222,230,${0.46 * a})`);
  bg.addColorStop(1, `rgba(225,238,244,${(brk ? 0.12 : 0.4) * a})`);
  ctx.fillStyle = bg;
  poly(L, R);
  ctx.fill();
  ctx.strokeStyle = `rgba(52,72,78,${0.32 * a})`; // 陰の側の縁
  line(i => R[i], Math.max(0.5, W[0] * 0.28));
  ctx.strokeStyle = `rgba(214,234,240,${0.4 * a})`; // 光の側の縁
  line(i => L[i], Math.max(0.4, W[0] * 0.22));
  // 照り：光の側に寄った細い筋。揺れで明るさがゆらぐ
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = `rgba(150,160,160,${(0.35 + 0.15 * Math.sin(now * 17)) * a})`;
  line(i => mid(i, 0.45), Math.max(0.4, W[0] * 0.45));
  // 光の粒：水といっしょに下へ流れる照り返し
  for (let j = 0; j < 4; j++) {
    const u = (now * 2.4 + j * 0.27 + 0.13 * Math.sin(j * 7.1)) % 1,
      f = u * (n - 1),
      i = Math.min(n - 2, f | 0),
      q = f - i,
      p0 = mid(i, 0.3),
      p1 = mid(i + 1, 0.3),
      r = Math.max(0.5, W[i] * 0.55);
    ctx.fillStyle = `rgba(200,210,205,${0.55 * a * Math.sin(Math.PI * u)})`;
    ctx.beginPath();
    ctx.ellipse(
      p0[0] + (p1[0] - p0[0]) * q,
      p0[1] + (p1[1] - p0[1]) * q,
      r * 0.6,
      r * 1.6,
      Math.atan2(pts[i][4], pts[i][3]) - Math.PI / 2,
      0,
      7
    );
    ctx.fill();
  }
  // 長く落ちる水は、下の方でくびれて玉にちぎれる。玉は道すじに沿って流れ、少し横へ散る
  if (brk > 0) {
    ctx.globalCompositeOperation = 'source-over';
    const m = Math.round(6 + 10 * brk);
    for (let j = 0; j < m; j++) {
      const u = 1 - brk + brk * ((now * 1.7 + j / m + 0.37 * Math.sin(j * 12.9)) % 1),
        f = u * (n - 1),
        i = Math.min(n - 2, f | 0),
        q = f - i,
        side = Math.sin(j * 7.3 + now * 3) * W[i] * (0.4 + 1.6 * (u - 1 + brk)),
        x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * q - pts[i][4] * side,
        y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * q + pts[i][3] * side,
        r = Math.max(0.5, W[i] * (0.5 + 0.35 * Math.sin(j * 3.1)));
      ctx.fillStyle = `rgba(226,240,246,${0.6 * a})`;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.8, r * 1.5, Math.atan2(pts[i][4], pts[i][3]) - Math.PI / 2, 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* 水が当たった所の白い泡（ゆらぐ小さな楕円のかたまり） */
function froth(x, y, r, now, a) {
  if (r < 0.3 || a <= 0) return;
  ctx.save();
  for (let j = 0; j < 4; j++) {
    const ph = now * (9 + j * 3) + j * 1.9,
      rr = r * (0.45 + 0.25 * Math.sin(ph));
    ctx.fillStyle = `rgba(232,244,248,${a * (0.28 - j * 0.05)})`;
    ctx.beginPath();
    ctx.ellipse(x + r * 0.5 * Math.sin(ph * 0.7 + j), y - r * 0.15 * j, rr * 1.3, rr * 0.55, 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

/* vx, vy, vS：view.webp の左上の画面の位置と、view.webp の 1px の画面の px。窓の丸で切ってから呼ぶ */
export function drawShishi(vx, vy, vS, now, dt, particles, vimg) {
  if (!IMG.back || !IMG.tube || !IMG.front) return;
  const S = D.S,
    rate = Math.max(0, (S && S.disk) || 0),
    k = FV * vS,
    ox = vx + PV[0] * vS - SH.pivot[0] * k,
    oy = vy + PV[1] * vS - SH.pivot[1] * k,
    P = p => [ox + p[0] * k, oy + p[1] * k],
    gy = oy + SH.ground * k;
  step(Math.min(0.1, dt), rate);

  // 地面の影（杭と竹筒の下）
  const [gx] = P([SH.pivot[0] - 60, 0]);
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,4,.3)';
  ctx.filter = `blur(${Math.max(1, 10 * k)}px)`;
  ctx.beginPath();
  ctx.ellipse(gx, gy, 190 * k, 22 * k, 0, 0, 7);
  ctx.fill();
  ctx.restore();

  const wide0 = Math.min(1, Math.log10(1 + rate) / 2);
  st.flowK = 0.6 + 0.9 * wide0; // 流れの速さ＝ディスクの読み書き（筧の水と同じ）
  drawPond(vx, vy, vS, vimg, now, Math.min(0.1, dt));
  // こぼれた水を受ける所。岩のくぼみ（pond.js の bowl。くぼみと溜まった水は tools/japan_rocks.py が絵に描いてある）に落ちて波紋が広がる。
  // bowl の無い絵では、口から落ちる所に小さな水たまりを描く
  const BW0 = POND.bowl,
    pc = BW0 ? [vx + BW0[0] * vS, vy + (BW0[1] + BW0[3] * 0.38) * vS] : P([rot(SH.lip, TIP)[0] - 18, SH.ground]),
    prx = BW0 ? BW0[2] * 0.7 * vS : POOL_RX * vS,
    pry = BW0 ? BW0[3] * 0.42 * vS : prx * flatK((pc[1] - vy) / vS),
    gw = BW0 ? pc[1] : gy; // 竹筒からこぼれた水・筧の水が落ちる高さ
  ctx.save();
  if (!BW0) {
    const pg = ctx.createRadialGradient(pc[0], pc[1] - pry * 0.3, 0, pc[0], pc[1], prx);
    pg.addColorStop(0, 'rgba(78,100,100,.7)');
    pg.addColorStop(0.75, 'rgba(26,36,34,.7)');
    pg.addColorStop(1, 'rgba(26,36,34,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(pc[0], pc[1], prx, pry, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,225,232,.12)'; // 水面に映る空の明るみ
    ctx.lineWidth = Math.max(0.5, 0.6 * vS);
    ctx.beginPath();
    ctx.ellipse(pc[0] - prx * 0.15, pc[1] - pry * 0.2, prx * 0.55, pry * 0.35, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  // 波紋（水が落ちた所から広がる）
  ctx.lineWidth = Math.max(0.4, (BW0 ? 0.35 : 0.6) * vS);
  if (st.phase === 'pour' || st.phase === 'tip' || st.phase === 'back') {
    st.ripT = (st.ripT || 0) + dt;
    if (st.ripT > 0.18) {
      st.ripT = 0;
      st.rip.push({ t: 0 });
    }
  }
  for (const r of st.rip) {
    r.t += Math.min(0.1, dt);
    const q = r.t / 1.1;
    ctx.strokeStyle = `rgba(220,240,246,${0.45 * (1 - q)})`;
    ctx.beginPath();
    ctx.ellipse(pc[0], pc[1], prx * (0.15 + 0.85 * q), pry * (0.15 + 0.85 * q), 0, 0, 7);
    ctx.stroke();
  }
  st.rip = st.rip.filter(r => r.t < 1.1);
  // 水たまりから池へ下る水は、竹筒が倒れて水をこぼしたときだけ。こぼし終わって約 1.5 秒で細って止まる
  if (st.phase === 'pour' || (st.phase === 'tip' && st.t > T_TIP * 0.7)) st.ovf = 1;
  else st.ovf = Math.max(0, (st.ovf || 0) - dt / 1.5);
  if (st.ovf > 0.02) {
    // 水たまりからあふれて、左手前の池へ落ちる細い水
    // 岩肌を伝って下るので、下ほど速く細くなる帯にする（道すじは前と同じ曲線）
    const OVX = POND.ovx || 338,
      FL = POND.flow,
      to = FL ? [vx + FL[FL.length - 1][0] * vS, vy + FL[FL.length - 1][1] * vS] : [vx + OVX * vS, vy + (pondBack(OVX) + 3) * vS],
      a0 = [pc[0] - prx * 0.4, pc[1] + pry * 0.6],
      c0 = [pc[0] - prx * 0.6, (pc[1] + to[1]) / 2],
      pts = [];
    // くぼみの左手前の切れ目から、石肌の丸みに沿って池へ（pond.js の flow。絵に描いた濡れた筋と同じ道）
    if (FL)
      FL.forEach((p, i) => {
        const q = FL[Math.min(FL.length - 1, i + 1)],
          o = FL[Math.max(0, i - 1)],
          tx = q[0] - o[0],
          ty = q[1] - o[1],
          tl = Math.hypot(tx, ty) || 1;
        pts.push([vx + p[0] * vS, vy + p[1] * vS, 1 + (2 * i) / (FL.length - 1), tx / tl, ty / tl]);
      });
    else
      for (let i = 0; i <= 16; i++) {
        const u = i / 16,
          x = (1 - u) ** 2 * a0[0] + 2 * u * (1 - u) * c0[0] + u * u * to[0],
          y = (1 - u) ** 2 * a0[1] + 2 * u * (1 - u) * c0[1] + u * u * to[1],
          tx = 2 * (1 - u) * (c0[0] - a0[0]) + 2 * u * (to[0] - c0[0]),
          ty = 2 * (1 - u) * (c0[1] - a0[1]) + 2 * u * (to[1] - c0[1]),
          tl = Math.hypot(tx, ty) || 1;
        pts.push([x, y, 1 + 2 * u, tx / tl, ty / tl]);
      }
    const ov = Math.sqrt(st.ovf);
    drawStream(pts, Math.max(0.6, (1.2 + 2.2 * wide0) * vS * (0.3 + 0.7 * ov)), (0.45 + 0.35 * wide0) * ov, now, 2);
    froth(to[0], to[1], (1 + 1.5 * wide0) * vS * ov, now, (0.35 + 0.3 * wide0) * ov);
  }
  ctx.restore();

  const TONE = 'brightness(0.8) saturate(0.7) contrast(0.92)'; // 竹と杭は庭の暗さになじませる（強すぎた。2026-12-13 作者）
  ctx.filter = TONE;
  ctx.drawImage(IMG.back, ox, oy, SH.w * k, SH.h * k);
  ctx.filter = 'none';

  // 筧の水：竹筒が受けているときは口へ、倒れている間は地面へ。とても少ないときは、しずく
  const sp = P(SH.spout),
    up = st.phase === 'fill' || st.phase === 'hit' || ((st.phase === 'tip' || st.phase === 'back') && st.ang > TIP * 0.4), // 竹筒が上がっている（倒れ始め・戻り終わりも）間は、水は竹筒の口に入るだけ。口が 4 割より下がっている間は地面へ
    to = up ? P(rot(SH.mouth, st.ang)) : [sp[0] + 6 * k, gw - 4 * k],
    wide = Math.min(1, Math.log10(1 + rate) / 2); // 0（止まっている）〜 1（約 100MB/s）
  ctx.save();
  ctx.lineCap = 'round';
  if (rate > 0.15) {
    // 筧の口から放物線で落ちる水の帯。受けるときは竹筒の口に届く速さ、倒れている間は筧の勢いのまま地面へ
    const g = 900 * k,
      v0 = up ? (to[0] - sp[0]) / Math.sqrt((2 * Math.max(1 * k, to[1] - sp[1])) / g) : (25 + 35 * wide) * k,
      pts = fall(sp, v0, 0, g, to[1]),
      w0 = Math.max(1.2, (6 + 10 * wide) * k),
      end = pts[pts.length - 1];
    drawStream(pts, w0, 0.7 + 0.3 * wide, now, 3 + 4 * wide, up ? 0 : 0.4);
    // 当たった所：竹筒の口では白く泡立ち、細かいしぶきが跳ねる。地面では水たまりへしぶき
    froth(end[0], end[1], w0 * (up ? 0.9 : 1.3), now, 0.5 + 0.4 * wide);
    if (particles && Math.random() < 0.25 + 0.6 * wide)
      st.splash.push({
        x: end[0],
        y: end[1],
        vx: (Math.random() - 0.3) * (up ? 50 : 70) * k,
        vy: -(25 + Math.random() * (up ? 45 : 70)) * k,
        g: end[1] + (up ? 2 : 0) * k,
        life: up ? 0.35 : 0.6
      });
  } else if (particles && rate > 0.005) {
    st.dripT += dt * (0.4 + rate * 8);
    if (st.dripT > 1) {
      st.dripT = 0;
      st.drops.push({ x: sp[0], y: sp[1], vx: 8 * k, vy: 0, to: to[1], life: 2 });
    }
  }
  // 倒れて口からこぼれる水
  if (st.phase === 'pour' || (st.phase === 'tip' && st.t > T_TIP * 0.7)) {
    const lp = P(rot(SH.lip, st.ang)),
      pv0 = P(rot(SH.pivot, st.ang)),
      a = st.phase === 'pour' ? 1 - st.t / T_POUR : 0.6,
      dl = Math.hypot(lp[0] - pv0[0], lp[1] - pv0[1]) || 1,
      vo = (30 + 50 * a) * k, // 竹筒の向きに、口からあふれ出る勢い
      pts = fall(lp, (vo * (lp[0] - pv0[0])) / dl, (vo * (lp[1] - pv0[1])) / dl, 900 * k, gw),
      end = pts[pts.length - 1];
    drawStream(pts, Math.max(1.2, 18 * k * (0.35 + 0.65 * a)), 0.85 * Math.min(1, a + 0.3), now, 5, 0.35);
    froth(end[0], end[1], 14 * k * a, now, 0.7 * a);
    if (particles && Math.random() < 0.6)
      st.splash.push({
        x: end[0],
        y: gw,
        vx: (Math.random() - 0.5) * 60 * k,
        vy: -(40 + Math.random() * 60) * k,
        g: gw,
        life: 0.6
      });
  }
  ctx.restore();

  // 竹筒（軸のまわりに回す）
  const pv = P(SH.pivot);
  ctx.save();
  ctx.translate(...pv);
  ctx.rotate(st.ang);
  ctx.filter = TONE;
  ctx.drawImage(IMG.tube, -SH.pivot[0] * k, -SH.pivot[1] * k, SH.w * k, SH.h * k);
  ctx.restore();

  ctx.filter = TONE;
  ctx.drawImage(IMG.front, ox, oy, SH.w * k, SH.h * k);
  ctx.filter = 'none';

  // しずく・しぶき（重さで落ちる）
  ctx.save();
  ctx.fillStyle = 'rgba(215,235,242,.7)';
  for (const d of st.drops) {
    d.vy += 900 * k * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.life -= dt;
    ctx.beginPath();
    ctx.arc(d.x, d.y, Math.max(0.6, 2.2 * k), 0, 7);
    ctx.fill();
  }
  st.drops = st.drops.filter(d => d.life > 0 && d.y < d.to);
  for (const s of st.splash) {
    s.vy += 900 * k * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    ctx.globalAlpha = Math.max(0, s.life / 0.6) * 0.8;
    ctx.beginPath();
    ctx.arc(s.x, Math.min(s.y, s.g), Math.max(0.5, 1.6 * k), 0, 7);
    ctx.fill();
  }
  st.splash = st.splash.filter(s => s.life > 0);
  if (st.splash.length > 60) st.splash.splice(0, st.splash.length - 60);
  // 尻が石を打った音（カコン）：尻のまわりに広がる淡い輪
  if (st.hitT >= 0 && st.hitT < 0.9) {
    st.hitT += dt;
    const tp = P(SH.tail),
      q = st.hitT / 0.9;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = `rgba(255,236,200,${0.55 * (1 - q)})`;
    ctx.lineWidth = Math.max(0.8, 3 * k);
    for (const r0 of [0, 0.25]) {
      const r = (20 + 120 * Math.max(0, q - r0)) * k;
      if (q < r0) continue;
      ctx.beginPath();
      ctx.arc(tp[0], tp[1] - 10 * k, r, -2.4, -0.7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* 錦鯉（飾り。データには結びつけない）：左の池をゆっくり泳ぐ。水の中なので、映り込みと水の暗さの上・空の照り返しの下に描く。
   体は背骨の点の列で、尾へ行くほど大きく左右に振れる。水面に寝た形なので縦はつぶす（遠いほど小さく、つぶれる） */
const KOI_KINDS = [
  { base: [246, 242, 234], spots: [[[214, 52, 30], 3]] }, // 紅白
  { base: [236, 186, 72], spots: [], sheen: 0.5 }, // 黄金
  {
    base: [244, 240, 232],
    spots: [
      [[210, 50, 28], 3],
      [[24, 22, 24], 2]
    ]
  }, // 大正三色
  { base: [238, 122, 42], spots: [[[250, 232, 210], 1]] }, // 緋（橙）
  { base: [240, 238, 230], spots: [[[214, 168, 62], 2]], sheen: 0.35 } // 白に山吹の斑
];
const KOI = [],
  KOI_XMAX = POND.koi ? POND.koi.xmax : 422, // 泳ぐ範囲の右の端（前の絵では左の池だけ）
  KC = POND.koi ? POND.koi.c : [330, 585]; // 池の真ん中（岸に入ってしまったら寄せる先）
const koiWet = (x, y) => x < KOI_XMAX && seen(x, y) > 225;
function koiInit() {
  let sd = 4242;
  const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const kind of KOI_KINDS) {
    let x = KC[0],
      y = KC[1];
    for (let t = 0; t < 600; t++) {
      const tx = BX + r() * (Math.min(BX + BW, KOI_XMAX) - BX),
        ty = BY + r() * BH;
      if (koiWet(tx, ty) && koiWet(tx - 8, ty) && koiWet(tx + 8, ty)) {
        x = tx;
        y = ty;
        break;
      }
    }
    const pat = [];
    for (const [col, n] of kind.spots)
      for (let j = 0; j < n; j++) pat.push([0.12 + r() * 0.62, (r() - 0.5) * 0.12, 0.05 + r() * 0.06, col]);
    KOI.push({
      x,
      y,
      th: r() * 6.283,
      v: 2,
      vt: 3,
      ph: r() * 6.283,
      L: 24 + r() * 8,
      kind,
      pat,
      turn: 0,
      wt: r() * 100,
      nt: 0,
      sw: r() * 6.283,
      gx: x,
      gy: y,
      gt: 0
    });
  }
}
/* 鯉の行き先：池の水のある所を 1 つ選ぶ（奥を選びやすく。奥まで泳いでいくように）。
   右の池（細い水路の向こう。2026-12-14 作者「鯉は右の方の池にも泳いでいくように」）も 4 割ほど選び、
   水路の反対側を選んだときは、まず水路の真ん中（KOI_GATE）を通る */
const KOI_GATE = [482, 552], // 左の池と右の池をつなぐ細い水路の真ん中（view.webp の px。pond_mask の形から）
  KOI_R = [512, Math.min(596, KOI_XMAX - 4)]; // 右の池の左右の端
const koiSide = x => (x > KOI_GATE[0] ? 1 : 0);
function koiGoal(k) {
  const right = KOI_R[1] > KOI_R[0] && Math.random() < 0.4;
  for (let n = 0; n < 60; n++) {
    const x = right ? KOI_R[0] + Math.random() * (KOI_R[1] - KOI_R[0]) : BX + Math.random() * Math.min(BW, KOI_GATE[0] - 20 - BX),
      y = BY + Math.random() * BH;
    if (!right && n < 30 && Math.random() < 0.5 && y > BY + BH * 0.6) continue;
    if (koiWet(x, y) && koiWet(x - 6, y) && koiWet(x + 6, y)) {
      k.gx = x;
      k.gy = y;
      k.via = koiSide(x) !== koiSide(k.x); // 水路の向こう側：先に水路を通る
      k.gt = (25 + 25 * Math.random()) * (k.via ? 1.6 : 1); // この時間で着かなければ、別の所へ
      return;
    }
  }
}
function koiStep(k, dt) {
  k.wt += dt;
  k.nt -= dt;
  k.gt -= dt;
  if (k.nt <= 0) {
    // ときどき速さを変える（ほとんどはゆっくり。たまにすっと進む）
    const h = Math.sin(k.wt * 12.9898 + k.ph * 78.233) * 43758.5453,
      q = h - Math.floor(h);
    k.vt = q < 0.15 ? 9 : q < 0.35 ? 1.2 : 2.5 + 2 * q;
    k.nt = 3 + 5 * q;
  }
  const kp = Math.max(0.3, (k.y - HOR) / 280),
    fk = Math.max(0.5, flatK(k.y)),
    ahead = k.L * 0.7 * kp,
    wet = a => koiWet(k.x + Math.cos(a) * ahead, k.y + Math.sin(a) * ahead * fk);
  // 行き先へ向かいながら、ゆるやかに曲がる（水面の上の向きで比べるので、縦のつぶれを戻す）
  if (k.gt <= 0 || Math.hypot(k.gx - k.x, (k.gy - k.y) / fk) < 12) koiGoal(k);
  // 水路を通る途中：水路の真ん中を過ぎるまでは、そこへ向かう
  if (k.via && koiSide(k.x) === koiSide(k.gx) && Math.abs(k.x - KOI_GATE[0]) > 14) k.via = false;
  const [tx, ty] = k.via ? KOI_GATE : [k.gx, k.gy];
  let da = Math.atan2((ty - k.y) / fk, tx - k.x) - k.th;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  let want = 0.8 * Math.max(-1, Math.min(1, da)) + 0.25 * Math.sin(k.wt * 0.31 + k.ph) + 0.15 * Math.sin(k.wt * 0.77 + 2 * k.ph);
  if (!wet(k.th)) {
    // 岸が近い：水のある向きへ曲がる（右左の近いほうから）
    want = 0;
    for (const d of [0.5, 1, 1.6, 2.3, 3]) {
      const sg = Math.sin(k.ph * 3 + d) > 0 ? 1 : -1;
      if (wet(k.th + sg * d)) {
        want = sg * 2.2;
        break;
      }
      if (wet(k.th - sg * d)) {
        want = -sg * 2.2;
        break;
      }
    }
    if (!want) want = 2.5;
    k.vt = Math.min(k.vt, 2);
  }
  k.turn += (want - k.turn) * (1 - Math.exp(-dt * 2.5));
  k.th += k.turn * dt * (0.4 + 0.12 * k.v);
  k.v += (k.vt - k.v) * (1 - Math.exp(-dt * 1.2));
  // 尾を振る位相は少しずつ足していく（速さで周期が変わっても、尾が跳ねない）。ゆっくり振る
  k.sw += dt * (1.1 + 0.18 * k.v);
  const nx = k.x + Math.cos(k.th) * k.v * kp * dt,
    ny = k.y + Math.sin(k.th) * k.v * kp * fk * dt;
  if (koiWet(nx, ny)) {
    k.x = nx;
    k.y = ny;
  } else if (!koiWet(k.x, k.y)) {
    // 岸に入ってしまったら、池の真ん中へ寄せる
    k.th = Math.atan2((KC[1] - k.y) / fk, KC[0] - k.x);
    k.x += (KC[0] - k.x) * dt * 0.5;
    k.y += (KC[1] - k.y) * dt * 0.5;
  }
}
function drawKoi(c, X, Y, vS, now, dt) {
  if (!MA) return;
  if (!KOI.length) koiInit();
  const d = Math.min(0.1, dt);
  for (const k of KOI) koiStep(k, d);
  KOI.sort((a, b) => a.y - b.y); // 奥から描く
  for (const k of KOI) {
    const kp = (k.y - HOR) / 280,
      fk = Math.max(0.5, flatK(k.y)),
      s = k.L * kp * vS,
      N = 16,
      sw = k.sw,
      amp = 0.04 + 0.015 * Math.min(1, k.v / 6),
      sp = [];
    // 背骨（頭 u=0 → 尾 u=1）。尾ほど大きく振れ、曲がるときは体が弓なりになる
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      sp.push([(0.5 - u) * s, (amp * u * u * Math.sin(sw - u * 3.2) - k.turn * 0.06 * u * u) * s]);
    }
    const wd = u => 0.15 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.04)), 0.7) * (1 - 0.5 * u) * s,
      nrm = i => {
        const a = sp[Math.max(0, i - 1)],
          b = sp[Math.min(N, i + 1)],
          dx = b[0] - a[0],
          dy = b[1] - a[1],
          l = Math.hypot(dx, dy) || 1;
        return [dy / l, -dx / l];
      },
      at = (u, side) => {
        const i = Math.round(u * N),
          [nx, ny] = nrm(i);
        return [sp[i][0] + nx * side * s, sp[i][1] + ny * side * s];
      };
    c.save();
    c.translate(X(k.x), Y(k.y));
    c.scale(1, fk);
    c.rotate(k.th);
    c.globalAlpha = 0.82;
    c.filter = `blur(${(0.22 * vS).toFixed(2)}px)`;
    const [r0, g0, b0] = k.kind.base;
    // 尾びれ（薄く透ける）
    const [tx, ty] = sp[N],
      [px, py] = sp[N - 2],
      ta = Math.atan2(ty - py, tx - px),
      tl = 0.2 * s;
    c.fillStyle = `rgba(${r0},${g0},${b0},.45)`;
    c.beginPath();
    c.moveTo(tx, ty);
    c.quadraticCurveTo(
      tx + Math.cos(ta + 0.5) * tl * 0.7,
      ty + Math.sin(ta + 0.5) * tl * 0.7,
      tx + Math.cos(ta + 0.55) * tl,
      ty + Math.sin(ta + 0.55) * tl
    );
    c.lineTo(tx + Math.cos(ta) * tl * 0.7, ty + Math.sin(ta) * tl * 0.7);
    c.lineTo(tx + Math.cos(ta - 0.55) * tl, ty + Math.sin(ta - 0.55) * tl);
    c.quadraticCurveTo(tx + Math.cos(ta - 0.5) * tl * 0.7, ty + Math.sin(ta - 0.5) * tl * 0.7, tx, ty);
    c.fill();
    // 胸びれ
    for (const sg of [1, -1]) {
      const [fx, fy] = at(0.24, sg * 0.1),
        fl = Math.sin(now * 0.9 + k.ph + sg) * 0.2;
      c.beginPath();
      c.ellipse(fx, fy, 0.08 * s, 0.035 * s, sg * (0.9 + fl), 0, 7);
      c.fill();
    }
    // 体
    const body = new Path2D();
    for (let i = 0; i <= N; i++) {
      const [nx, ny] = nrm(i),
        w = wd(i / N);
      body[i ? 'lineTo' : 'moveTo'](sp[i][0] + nx * w, sp[i][1] + ny * w);
    }
    for (let i = N; i >= 0; i--) {
      const [nx, ny] = nrm(i),
        w = wd(i / N);
      body.lineTo(sp[i][0] - nx * w, sp[i][1] - ny * w);
    }
    body.closePath();
    c.fillStyle = `rgb(${r0},${g0},${b0})`;
    c.fill(body);
    c.save();
    c.clip(body);
    for (const [u, side, rad, [r, g, b]] of k.pat) {
      const [x, y] = at(u, side);
      c.fillStyle = `rgb(${r},${g},${b})`;
      c.beginPath();
      c.ellipse(x, y, rad * 1.4 * s, rad * s, 0, 0, 7);
      c.fill();
    }
    // 背の照り（黄金は強く）と、腹側の陰
    c.lineWidth = 0.05 * s;
    c.strokeStyle = `rgba(255,250,236,${0.18 + (k.kind.sheen || 0)})`;
    c.beginPath();
    for (let i = 1; i < N - 3; i++) c[i > 1 ? 'lineTo' : 'moveTo'](sp[i][0], sp[i][1]);
    c.stroke();
    c.restore();
    c.restore();
  }
}

/* 庭の水場：手前の紅葉と岩の向こうにある、ひと続きの水面（形は pond_mask.webp）。小さな絵（水場の枠ぶん）に
   映り込み → 水の深さ → 光の筋 → 浮かぶ紅葉と波紋 を描いてから、形で切り抜いて重ねる。
   映り込みは x ごとに鏡の線（奥の縁の上に立つ木々の根元）で上の景色を逆さにし、近い所ほど照り返しを弱く（水の底の暗さ）する */
let PC = null, // 毎フレーム描く水場
  PB = null; // 動かない下地（ぼかした映り込み）。大きさか映す景色が変わったときだけ作り直す
function pondBase(vS, vimg, W, H) {
  if (PB && PB.width === W && PB.height === H && PB.vimg === vimg) return PB;
  const raw = off(W, H),
    c = raw.getContext('2d'),
    st4 = POND.step;
  // 映り込み（x を step px ずつ。鏡の線 m で、水面の行 y に景色の行 2m − y を映す）
  for (let i = 0; i * st4 < BW; i++) {
    const x = BX + i * st4,
      m = mirAt(x + st4 / 2),
      s0 = 2 * m - BY - BH; // 映す景色のいちばん上の行
    c.setTransform(1, 0, 0, -1, 0, (2 * m - BY) * vS);
    c.drawImage(vimg, x, s0, st4, BH, i * st4 * vS, s0 * vS, st4 * vS + 0.6, BH * vS);
  }
  // 水面はなめらか（映り込みを少しぼかす。地面の細かい模様と見分けがつく）
  PB = off(W, H);
  PB.vimg = vimg;
  const b = PB.getContext('2d');
  b.filter = `blur(${(0.7 * vS).toFixed(2)}px) saturate(1.15) contrast(1.2) brightness(0.88)`; // 色はまわりの庭になじむ程度に（強めると青く浮いた。2026-12-13 作者）
  b.drawImage(raw, 0, 0);
  return PB;
}
function drawPond(vx, vy, vS, vimg, now, dt) {
  if (!IMG.pond_mask || !vimg) return;
  const W = Math.ceil(BW * vS),
    H = Math.ceil(BH * vS),
    base = pondBase(vS, vimg, W, H);
  if (!PC || PC.width !== W || PC.height !== H) PC = off(W, H);
  const c = PC.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.filter = 'none';
  c.globalCompositeOperation = 'copy';
  c.drawImage(base, 0, 0);
  // 映り込みのゆらぎ：横の帯ごとに少しずらす（さざ波で映った景色が揺れる＝水らしさのいちばんの手がかり）。
  // 遠い所ほど波は細かく、ずれは小さい。速さは流れ（ディスクの読み書き）に合わせる
  const band = Math.max(1, Math.round(vS)),
    fkW = st.flowK || 0.6;
  c.globalCompositeOperation = 'source-over'; // ずらさない絵の上にずらした帯を重ねる（帯の端に透けが出ないように）
  for (let y = 0; y < H; y += band) {
    const vy0 = BY + y / vS,
      u = Math.max(1, vy0 - HOR) / 280,
      dx = (Math.sin((vy0 * 1.9) / u - now * (1.3 + 0.8 * fkW)) * 0.45 + Math.sin((vy0 * 0.7) / u + now * 0.9) * 0.25) * u * vS;
    c.drawImage(base, 0, y, W, band, dx, y, W, band);
  }
  c.globalCompositeOperation = 'source-over';
  // 水の深さ：照り返し（フレネル）の残りは水の底の暗さ。手前（下）ほど暗い
  const g = c.createLinearGradient(0, 0, 0, H);
  for (const q of [0, 0.5, 1]) g.addColorStop(q, `rgba(14,16,10,${Math.min(0.9, 0.98 - 1.15 * fresnel(BY + q * BH)).toFixed(3)})`); // 水の底は苔と土の色
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  drawKoi(
    c,
    x => (x - BX) * vS,
    y => (y - BY) * vS,
    vS,
    now,
    dt
  ); // 錦鯉（水の中）
  // 空の明るみの照り返し（梢のすき間の空。遠い所ほど強い）
  const sk = c.createLinearGradient(0, 0, 0, H);
  for (const q of [0, 0.5, 1]) sk.addColorStop(q, `rgba(196,190,158,${(0.34 * fresnel(BY + q * BH)).toFixed(3)})`); // 梢の明るみは秋の日の色
  c.globalCompositeOperation = 'screen';
  c.fillStyle = sk;
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  // 水面の奥の縁に光の線は引かない（2026-12-13 作者「池の縁を白い線で描かないように」）
  // さざ波の照り：水面のあちこちで小さな光がまたたく（流れが速い＝ディスクの読み書きが多いほど、多く速く）
  const fkG = st.flowK || 0.6;
  for (let j = 0; j < 22; j++) {
    const ph = now * (0.35 + 0.25 * fkG) + j * 0.618,
      cyc = Math.floor(ph),
      q = ph - cyc,
      h = Math.sin((j * 97.1 + cyc * 13.7) * 12.9898) * 43758.5453,
      rx = h - Math.floor(h),
      h2 = Math.sin((j * 41.3 + cyc * 7.1) * 78.233) * 12345.678,
      ry = h2 - Math.floor(h2),
      gx = BX + rx * BW,
      gy = BY + ry * BH;
    if (seen(gx, gy) < 200) continue;
    const a = Math.sin(q * Math.PI) * (0.18 + 0.5 * fresnel(gy)),
      w = 1.6 * ((gy - HOR) / 280) * vS;
    c.strokeStyle = `rgba(242,238,220,${a.toFixed(3)})`;
    c.lineWidth = Math.max(0.4, 0.35 * vS);
    c.beginPath();
    c.moveTo((gx - BX) * vS - w, (gy - BY) * vS);
    c.lineTo((gx - BX) * vS + w, (gy - BY) * vS);
    c.stroke();
  }
  // 光の筋：奥から手前へ同じ距離ずつ並べる（遠いほど細かく詰まって見える）。ゆっくり右へ流れる
  const uB = Math.min(...POND.back) - HOR,
    uF = BY + BH - HOR,
    zB = 1 / uB,
    zF = 1 / uF;
  c.lineWidth = Math.max(0.5, 0.5 * vS);
  for (let j = 0; j < 9; j++) {
    const z = zB + ((zF - zB) * (j + 0.5)) / 9,
      u = 1 / z,
      y = (HOR + u - BY + Math.sin(now * 0.6 + j) * 0.5) * vS,
      len = 0.12 * u * vS,
      sh = (((now * 0.02 * u + j * 53) % (BW * 0.9)) + 0.05 * BW) * vS;
    c.strokeStyle = `rgba(228,226,208,${(0.08 + 0.1 * fresnel(HOR + u)).toFixed(3)})`;
    c.beginPath();
    c.moveTo(sh, y);
    c.lineTo(sh + len, y);
    c.stroke();
  }
  // 流れの筋：道に沿って細い筋がゆっくり進む（左の池は岩の向こうの出口へ、右の池は奥の小川へ）
  const fk0 = st.flowK || 0.6,
    X = x => (x - BX) * vS,
    Y = y => (y - BY) * vS;
  c.lineCap = 'round';
  for (const P of [PATHS.L, PATHS.R]) {
    const gap = 16,
      sh = (now * 3 * fk0) % gap;
    for (let s = sh; s < P.len; s += gap) {
      const [x, y, dx, dy] = P.at(s),
        k = (y - HOR) / 280,
        ln = 5 * k,
        a = 0.22 * Math.min(1, s / 8, (P.len - s) / 8 + 0.3);
      c.strokeStyle = `rgba(228,226,208,${a.toFixed(3)})`;
      c.beginPath();
      c.moveTo(X(x - dx * ln), Y(y - dy * ln));
      c.lineTo(X(x + dx * ln), Y(y + dy * ln));
      c.stroke();
    }
  }
  // 右の池の入り口（岩の向こうから水が入る）：小さな白いすじと、絶えず広がる平たい波紋。池が 1 つ（oneWay）の絵では無い
  if (!POND.oneWay) {
    const [ix, iy] = PATHS.R.at(0);
    st.inT = (st.inT || 0) + dt * fk0;
    if (st.inT > 1.4) {
      st.inT = 0;
      st.land.push({ x: ix + 1, y: iy, t: 0, big: 0.8 });
    }
    c.strokeStyle = `rgba(230,244,248,${(0.25 + 0.2 * fk0).toFixed(3)})`;
    c.lineWidth = Math.max(0.6, 0.8 * vS);
    c.beginPath();
    c.moveTo(X(ix - 5), Y(iy - 3));
    c.quadraticCurveTo(X(ix - 2), Y(iy - 2.5), X(ix), Y(iy));
    c.stroke();
  }
  // 右の池の出口（奥の小川へ落ちる所）：水がそちらへ寄っていく細い V の筋
  const [ox2, oy2] = PATHS.R.at(PATHS.R.len);
  c.lineWidth = Math.max(0.5, 0.45 * vS);
  for (let k = 0; k < 3; k++) {
    const q = (now * 0.25 * fk0 + k / 3) % 1,
      d = 14 * (1 - q);
    c.strokeStyle = `rgba(220,240,246,${(0.25 * q).toFixed(3)})`;
    c.beginPath();
    c.moveTo(X(ox2 - d), Y(oy2 - d * 0.18));
    c.lineTo(X(ox2 - d * 0.35), Y(oy2));
    c.lineTo(X(ox2 - d), Y(oy2 + d * 0.18));
    c.stroke();
  }
  // 浮かぶ紅葉：左の池の道 → 岩の向こう（見えない） → 右の池の道 → 奥の小川へ落ちて消える
  for (const f of st.floats) {
    f.t += dt;
    f.rot += f.spin * dt * (f.ph2 === 'R' && f.s0 > PATHS.R.len - 8 ? 3 : 1);
    if (f.ph2 === 'drift') {
      // 近い道の少し先へ、ゆっくり寄っていく。前が岸なら少し向きを変えて回り込む（だめならその場で待つ）
      const P = PATHS[f.pk];
      if (!f.nt || f.t > f.nt) {
        [, f.s0] = P.near(f.x, f.y);
        f.nt = f.t + 1.5;
      }
      const [tx, ty] = P.at(f.s0 + 10),
        dx = tx - f.x,
        dy = ty - f.y,
        d = Math.hypot(dx, dy) || 1,
        v = (0.5 + 0.5 * f.sp) * fk0 * Math.max(0.3, (f.y - HOR) / 280) * dt;
      for (const a of [0, 0.6, -0.6, 1.2, -1.2]) {
        const ca = Math.cos(a),
          sa = Math.sin(a),
          nx = f.x + ((dx * ca - dy * sa) / d) * v,
          ny = f.y + ((dx * sa + dy * ca) / d) * v;
        if (seen(nx, ny) >= 160) {
          f.x = nx;
          f.y = ny;
          break;
        }
      }
      if (d < 5) {
        const [, s1, off] = P.near(f.x, f.y);
        Object.assign(f, { ph2: f.pk, s0: s1, off: Math.max(-8, Math.min(8, off)) });
      }
      continue;
    }
    if (f.ph2 === 'hide') {
      f.hide -= dt * fk0;
      if (f.hide <= 0) {
        f.ph2 = 'R';
        f.s0 = 0;
        f.off *= 0.5;
        const [x, y] = PATHS.R.at(0);
        st.land.push({ x, y, t: 0, big: 1 });
      }
      continue;
    }
    const P = PATHS[f.ph2],
      [, y0] = P.at(f.s0),
      v = (1.6 + 1.2 * f.sp) * fk0 * ((y0 - HOR) / 280) * (f.ph2 === 'R' && !POND.oneWay ? 3 : 1); // 近いほど速く見える（px/秒）。右の池は狭く流れが速いので、早めに右の小川へ出ていく
    f.s0 += v * dt;
    f.off *= Math.exp(-dt / 20); // 流れの真ん中へ少しずつ寄る
    if (f.s0 >= P.len) {
      if (f.ph2 === 'L' && POND.oneWay) {
        f.ph2 = 'R'; // 池が 1 つの絵：隠れずにそのまま右の端への道へ
        f.s0 = 0;
      } else if (f.ph2 === 'L') {
        f.ph2 = 'hide';
        f.hide = T_HIDE * (0.8 + 0.4 * f.sp);
      } else f.gone = (f.gone || 0) + dt; // 小川へ落ちる
    }
  }
  st.floats = st.floats.filter(f => !(f.gone > 1.2) && f.t < 240);
  c.lineWidth = Math.max(0.5, 0.45 * vS);
  for (const r of st.land) {
    r.t += dt;
    const q = r.t / 1.4,
      rx = (2 + 14 * q) * (r.big || 1) * ((r.y - HOR) / 280) * vS;
    c.strokeStyle = `rgba(220,240,246,${(0.4 * (1 - q)).toFixed(3)})`;
    c.beginPath();
    c.ellipse(X(r.x), Y(r.y), rx, rx * flatK(r.y), 0, 0, 7);
    c.stroke();
  }
  st.land = st.land.filter(r => r.t < 1.4);
  for (const f of st.floats) {
    if (f.ph2 === 'hide') continue;
    const dr = f.ph2 === 'drift',
      [px, py, dx, dy] = dr ? [f.x, f.y, 1, 0] : PATHS[f.ph2].at(f.s0),
      o = dr ? 0 : f.off,
      fx = px - dy * o + (f.gone ? dx * 6 * f.gone : 0),
      fy = py + dx * o + (f.gone ? 4 * f.gone * f.gone : 0), // 小川へ落ちるときは少し沈んで消える
      a = Math.min(1, f.t / 0.5, (240 - f.t) / 10) * (f.gone ? Math.max(0, 1 - f.gone / 1.2) : 1), // 長く浮かんだ葉は沈んで消える
      fk = Math.max(0.4, flatK(fy)), // 水面に寝ている葉（つぶれて見える。葉は少し反っている）
      s = f.s * ((fy - HOR) / 300) * vS, // 遠いほど小さい
      bob = Math.sin(now * 1.3 + f.ph) * 0.3 * vS;
    c.save();
    c.translate(X(fx), Y(fy) + bob);
    c.scale(1, fk);
    leaf(0, s * 0.25, s, f.rot, f.fl, [12, 10, 8], a * 0.35, c); // 水に落ちる影
    leaf(0, 0, s, f.rot, f.fl, f.col, a, c);
    c.restore();
  }
  // 形で切り抜く（手前の紅葉・岩の所は抜けている）
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(IMG.pond_mask, 0, 0, W, H);
  ctx.drawImage(PC, vx + BX * vS, vy + BY * vS, BW * vS, BH * vS);
  // 水際の石は濡れて暗い（石と石の間に入った水の輪郭が石に沿って見える。pond_rim.webp）
  if (IMG.pond_rim) {
    ctx.globalAlpha = 0.3;
    ctx.drawImage(IMG.pond_rim, vx + BX * vS, vy + BY * vS, BW * vS, BH * vS);
    ctx.globalAlpha = 1;
  }
}

/* 散った紅葉が水面に落ちる（japan.js が呼ぶ）。x, y は view.webp の px。水面の見えている所なら浮かべて true を返す */
export function dropLeaf(x, y, col, s, fl) {
  if (st.floats.length >= MAXF) return false;
  if (seen(x, y) < 160) {
    // 着いた所が手前の葉や岩の上なら、近くの水面が見えている所を探す（落ちる途中の揺れで少しずれるため）
    let best = null;
    for (let dy = -12; dy <= 12 && !best; dy += 2)
      for (let dx = 0; dx <= 30 && !best; dx += 3)
        for (const sx of [1, -1]) if (!best && seen(x + sx * dx, y + dy) >= 160) best = [x + sx * dx, y + dy];
    if (!best) return false;
    [x, y] = best;
  }
  const nL = PATHS.L.near(x, y),
    nR = PATHS.R.near(x, y),
    [dd, s0, off] = nL[0] <= nR[0] ? nL : nR;
  st.floats.push({
    // 道から離れた所に落ちた葉は、しばらくその場に浮かんで、ゆっくり流れの道へ寄っていく（'drift'）
    ph2: dd > 6 ? 'drift' : nL[0] <= nR[0] ? 'L' : 'R',
    pk: nL[0] <= nR[0] ? 'L' : 'R',
    x,
    y,
    s0,
    off: Math.max(-8, Math.min(8, off)),
    col,
    s,
    fl,
    rot: Math.random() * 6.28,
    spin: (Math.random() - 0.5) * 0.25,
    t: 0.5, // 落ちてきた葉の続きなので、はじめから見えている（0.5 秒の現れはとばす）
    ph: Math.random() * 6.28,
    sp: Math.random()
  });
  st.land.push({ x, y, t: 0 });
  return true;
}
/* しずくが水面に落ちた輪（春・夏。japan.js が呼ぶ）。x, y は view.webp の px */
export function dropRing(x, y) {
  st.land.push({ x, y, t: 0, big: 1 });
}
/* 水面の見えている所で、紅葉が落ちる所（view.webp の px）を 1 つ選ぶ（池のどこでも。12-12 作者「池のどこかにランダムで」） */
export function pondSpot(r) {
  for (let n = 0; n < 80; n++) {
    const px = BX + r() * BW,
      py = BY + r() * BH;
    if (seen(px, py) > 200) return [px, py];
  }
  return null; // 水面が見えている所が見つからない（絵をまだ読めていない）
}

/* 紅葉の葉 1 枚（掌の形の 7 つの裂け目。大きさ s）。c を渡せばその絵に描く */
export function leaf(x, y, s, rot, flip, col, a, c = ctx) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(flip, 1);
  c.fillStyle = rgba(col, a);
  c.beginPath();
  const lobes = [-1.35, -0.85, -0.42, 0, 0.42, 0.85, 1.35],
    len = [0.55, 0.8, 0.95, 1, 0.95, 0.8, 0.55];
  c.moveTo(0, s * 0.15);
  lobes.forEach((an, i) => {
    const a0 = an - Math.PI / 2,
      l = len[i] * s;
    c.lineTo(Math.cos(a0 - 0.16) * s * 0.32, Math.sin(a0 - 0.16) * s * 0.32);
    c.lineTo(Math.cos(a0) * l, Math.sin(a0) * l);
    c.lineTo(Math.cos(a0 + 0.16) * s * 0.32, Math.sin(a0 + 0.16) * s * 0.32);
  });
  c.closePath();
  c.fill();
  // 柄
  c.strokeStyle = rgba(col, a * 0.8);
  c.lineWidth = Math.max(0.6, s * 0.06);
  c.beginPath();
  c.moveTo(0, s * 0.1);
  c.lineTo(0, s * 0.55);
  c.stroke();
  c.restore();
}
