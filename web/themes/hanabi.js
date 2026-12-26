/* テーマ「HANABI」：07＝闇夜の線香花火（2026-12-04 作者の写真と依頼。「線香花火の静けさ。画像を切り取り、線香花火の動きを生成して。重くなりすぎないように」）。
     写真 design/hanabi/src.png から tools/hanabi_cut.py で火の玉と紐だけを切り抜き（web/themes/hanabi/ball.webp）、火花は動きとして描く。
     火花（しだれ柳のように飛び出してから垂れて落ち、途中でパサパサと小さく弾け、先端は何本にも枝分かれして消える。2026-12-04 作者「シダレヤナギのようにパサパサと落ちるように。火花を増やして」）：
       ・6 つの向き＝CPU の多い上位6のプロセス。その向きにはじける回数＝そのプロセスの CPU（実測）。
       ・向きの決まっていない小さな火花の回数＝PC 全体の CPU（実測）。
       ・離れたところで何段にも枝分かれして咲く火花の回数＝PC 全体の CPU（実測。2026-12-04 作者の写真）。花火全体は奥に小さく（前の半分）。
     火の玉のまわりに漂う、ほのかな火の粉 1 つ＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）。
     火の玉のゆらぎ（明るさのちらつき）の速さ＝処理の切り替え/s のふだんとの比（実測）。起動＝橙の輪、終了＝赤の輪（火花が橙なので輪で見分ける）、端の点＝通信先（線は引かない）。
     火の玉・紐・揺れは飾り。10 は標準のまま、11＝淡い橙の帯。
     重くしないため：火花はぼかしを使わず細い線だけで描き、明るさ 8 段ごとにまとめて線を引く。同時に描く枝は 30000 本まで（粒子を減らす設定では 900 本） */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { CFG, FS } from '../core/config.js';
import { ctx } from '../core/draw.js';
import { D } from '../core/data.js';
import {
  C,
  rgba,
  off,
  pal,
  label,
  named,
  kernelRate,
  fieldFooter,
  launchBox,
  centerReadout,
  legend,
  causeSpot,
  causeDraw,
  remoteBox
} from './kit.js';
import { tokenBars } from './space.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint } from './common5.js';

/* 切り抜いた絵（写真 475×448 の中の範囲 [左, 上, 右, 下]。tools/hanabi_cut.py の BOX と同じ値）と、その中の火の玉の真ん中 */
const BOX = { ball: [229, 0, 258, 238] };
const BALL = [243, 221];

let IMG = null,
  imgFail = false;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => (IMG = im);
  im.onerror = () => (imgFail = true);
  loadFor('hanabi', im, new URL('./hanabi/ball.webp', import.meta.url).href);
}

// 光のにじみ（やわらかい橙の玉）。一度だけ作って使い回す（毎回グラデーションを作らない）
let GLOW = null;
function glowImg() {
  if (GLOW) return GLOW;
  const c = off(128, 128),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,170,80,1)');
  gr.addColorStop(0.25, 'rgba(255,120,40,.35)');
  gr.addColorStop(0.6, 'rgba(200,70,20,.08)');
  gr.addColorStop(1, 'rgba(160,50,10,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return (GLOW = c);
}

const pick = topPicker(6),
  spot = pidSpots(),
  st = { sp: [], ash: [], life: 0, thick: 1, spd: 1, acc: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], flick: 0, seed: 7 },
  SLOT = new Map(); // pid → 向きの番号（0〜5。空いた向きから順に入る）
/* 落ちる（2026-12-09 作者「たまに花火が落ちる。落ちるボタンを作る。落ちたら最初から始まる」。飾り）。
   一本ごとに DROP_P の確かさで、牡丹〜柳のどこかで火の玉が紐から落ちる。落ちたら FALL_T 秒の闇のあと、次の一本が蕾から始まる */
const DROP_P = 0.2,
  DROP_FROM = 12, // 一生の頭からの秒（牡丹が始まって少したってから）
  DROP_SPAN = 32, // 柳の終わりまで
  FALL_T = 2.4;
export const act07 = {
  label: () => (st.fall ? '落ちています' : '● 落とす'),
  title: '線香花火の火の玉を落とす（落ちたら最初の蕾から始まる）',
  busy: () => !!st.fall,
  at: remoteBox,
  run: () => {
    st.fallReq = true;
  }
};
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
// 6 つの向き（真上は紐なので避ける。斜め上・横・斜め下・下に散らす）
const DIRS = [-0.45, 0.35, 1.05, 1.75, 2.6, 3.55].map(a => a - Math.PI / 2 + 0.2);

/* 火花を1つ作る（しだれ柳）：火の玉から a の向きへ速さ v0 で飛び出し、空気に止められながら重さで垂れて落ちる。
   落ちる途中で、ところどころパサッと小さく弾ける（細かい枝 2〜3 本）。
   枝は [始まりの時刻, 伸びる時間, x0, y0, x1, y1, 弾けた枝か, 冷めて消えるまでの時間, 明るさ]（火の玉の真ん中から、R を 1 とした長さ） */
const GAP = 0.03; // 2026-12-08 作者「火の玉の正面と裏側で火花が散らないのでかさねてもいい」。火花を火の玉に重ねて出す。もとは 0.2。 火花が出る所と火の玉の真ん中の間（R を 1 とした長さ。火の玉の半径は約 0.056。2026-12-04 作者「わずかに間を開けて」）
const STEP = 0.035;
function spark(a, v0, dur, big) {
  const segs = [];
  let x = Math.cos(a) * GAP, // 火の玉から少し間をあけたところから飛び出す
    y = Math.sin(a) * GAP,
    vx = Math.cos(a) * v0,
    vy = Math.sin(a) * v0;
  const drag = Math.exp(-2.4 * STEP);
  for (let t = 0; t < dur; t += STEP) {
    vx *= drag;
    vy = vy * drag + 1.33 * STEP; // 重さで垂れる（落ちる高さは前の 3 分の 2。2026-12-04 作者）
    const nx = x + vx * STEP,
      ny = y + vy * STEP,
      wt = 1 - 0.65 * (t / dur); // 落ちるほど暗く
    segs.push([t, STEP, x, y, nx, ny, 0, 0.35, wt]);
    if (t > 0.08 && rnd() < (big ? 0.16 : 0.1)) {
      const n = 2 + Math.floor(rnd() * 2); // パサッ
      for (let i = 0; i < n; i++) {
        const ang = rnd() * Math.PI * 2,
          len = 0.02 + rnd() * 0.05;
        segs.push([t, 0.04, nx, ny, nx + Math.cos(ang) * len, ny + Math.sin(ang) * len, 1, 0.12, wt]);
      }
    }
    x = nx;
    y = ny;
  }
  // 先端：いくつにも枝分かれして消える
  twig(segs, x, y, Math.atan2(vy, vx), big ? 0.1 : 0.06, dur, 0, big ? 3 : 2, 1.8, 0.35);
  return done(segs);
}
// 枝分かれ：先へ伸びながら、2〜3 本ずつに分かれていく（gen が max になったら止まる。spread＝分かれる角度の広さ）
function twig(segs, px, py, ang, len, t, gen, max, spread, w0) {
  const T = 0.03 + len * 0.5,
    ex = px + Math.cos(ang) * len,
    ey = py + Math.sin(ang) * len;
  segs.push([t, T, px, py, ex, ey, 1, 0.18, w0 + 0.5 * (1 - gen / max)]);
  if (gen >= max) return;
  const n = gen ? 2 + Math.floor(rnd() * 2) : 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++)
    twig(segs, ex, ey, ang + (rnd() - 0.5) * spread, len * (0.45 + rnd() * 0.3), t + T * 0.85, gen + 1, max, spread, w0);
}
function done(segs) {
  let end = 0;
  for (const g of segs) end = Math.max(end, g[0] + g[1]);
  return { segs, end: end + 0.4, t: 0, hot: 0.75 + rnd() * 0.25 };
}
/* 離れたところで咲く火花（2026-12-04 作者の写真「離れた位置に枝分かれをたくさんしている火花も」）：
   火の玉から細く暗い筋で遠くへ飛び、その先でまわりじゅうへ何段にも枝分かれして弾ける */
function burst(a) {
  const segs = [],
    d = 0.7 + rnd() * 0.6,
    T = 0.12 + d * 0.1,
    x = Math.cos(a) * d,
    y = Math.sin(a) * d + 0.12 * d * d; // 少し垂れる
  segs.push([0, T, Math.cos(a) * GAP, Math.sin(a) * GAP, x, y, 0, 0.2, 0.45]);
  // 松葉は星形にそろわない：向きも長さもばらばらに、何段にも枝分かれして、少し下へ垂れる（design/hanabi/ref/3.webp）
  const n = 5 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const ang = rnd() * Math.PI * 2 + 0.25 * Math.sin(rnd() * 6);
    twig(
      segs,
      x,
      y,
      ang + (Math.cos(ang) > 0 ? 0.25 : -0.25) * rnd(),
      0.06 + rnd() * 0.16,
      T + rnd() * 0.08,
      0,
      2 + (rnd() < 0.4 ? 1 : 0),
      1.7,
      0.6
    );
  }
  for (const g of segs) g[7] = 0.4; // 咲いた形が少し残ってから冷める
  return done(segs);
}
/* 牡丹：火の玉のすぐそばで、パチッと一つずつ小さく弾ける（遠くへは飛ばない） */
function botan(a) {
  const segs = [],
    d = GAP + 0.05 + rnd() * 0.18,
    x = Math.cos(a) * d,
    y = Math.sin(a) * d;
  segs.push([0, 0.05, Math.cos(a) * GAP, Math.sin(a) * GAP, x, y, 0, 0.12, 0.5]);
  const n = 4 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) twig(segs, x, y, rnd() * Math.PI * 2, 0.05 + rnd() * 0.06, 0.05, 1, 2, 1.1, 0.55);
  return done(segs);
}
/* 散り菊：細い筋が一本だけ、すっと飛んで垂れて消える（弾けも枝分かれもしない） */
function chiri(a) {
  const segs = [];
  let x = Math.cos(a) * GAP,
    y = Math.sin(a) * GAP,
    vx = Math.cos(a) * 1.4,
    vy = Math.sin(a) * 1.4;
  for (let t = 0; t < 0.7; t += STEP) {
    vx *= 0.94;
    vy = vy * 0.94 + 2 * STEP;
    const nx = x + vx * STEP,
      ny = y + vy * STEP;
    segs.push([t, STEP, x, y, nx, ny, 0, 0.45, 1.3 - t]);
    x = nx;
    y = ny;
  }
  return done(segs);
}

/* 一生の段取り（飾り。2026-12-08 作者の依頼「蕾から始まる。グラグラ揺れる。次第に火花が広がり始め、松葉のようになり、静かに火を落としていく」）。
   参考は design/hanabi/ref/（動画と写真。Git には入れない）。はじめて描いたところから蕾が始まり（テーマを替えて戻ると続きから）、約 1 分で一巡して、また次の一本に火が付く。
   火花の回数は今までどおり CPU（実測）で、段取りはそれに掛ける重さだけを変える（散り菊・蕾のあいだは CPU が高くても少ない）。
   [名前, 長さ(秒), 上位6の火花, 小さな火花, 離れて咲く松葉, 牡丹, 散り菊] */
const LIFE = [
  ['蕾', 9, 0, 0, 0, 0, 0],
  ['牡丹', 10, 0.15, 0.25, 0, 1, 0],
  ['松葉', 20, 1.8, 1.8, 4, 0.3, 0], // 松葉の火花は多めに（2026-12-08 作者「松葉の火花を増やして」）
  ['柳', 7, 0.6, 0.5, 0.1, 0, 0],
  ['散り菊', 10, 0, 0, 0, 0, 1],
  ['消える', 4, 0, 0, 0, 0, 0],
  ['闇', 2, 0, 0, 0, 0, 0]
];
export const LIFE_T = LIFE.reduce((n, L) => n + L[1], 0);
// 経った秒 → { n: 名前, p: その段の進み 0〜1, w: [上位6, 小, 松葉, 牡丹, 散り菊] }。段の境目は 1.5 秒かけてつなぐ
export function lifePhase(t) {
  let u = ((t % LIFE_T) + LIFE_T) % LIFE_T;
  for (let i = 0; i < LIFE.length; i++) {
    const L = LIFE[i];
    if (u < L[1] || i === LIFE.length - 1) {
      const N = LIFE[(i + 1) % LIFE.length],
        // 蕾は最後まで火花を出さない（つなぎは次の段の頭で行う）。2026-12-08 確かめ役の指摘
        b = L[0] === '蕾' ? 0 : Math.max(0, Math.min(1, (u - (L[1] - 1.5)) / 1.5)),
        p = Math.min(1, u / L[1]),
        // 牡丹は次第に増え、散り菊は次第に衰える（km＝その段の進み p のときの掛け率）
        km = (n, q) => (n === '牡丹' ? 0.15 + 0.85 * q : n === '散り菊' ? 1 - 0.8 * q : 1),
        k = km(L[0], p),
        k0 = km(N[0], 0);
      return { n: L[0], p, w: [2, 3, 4, 5, 6].map(j => L[j] * k * (1 - b) + N[j] * k0 * b) };
    }
    u -= L[1];
  }
}

// 火の粉の大きさ（メモリ）。上位6の輪の大きさにも使う
const dotR = (p, S) => Math.max(0.6, 0.5 + 1.6 * Math.sqrt(Math.min(2500, Math.max(0, +p.o.mem || 0)) / 1500)) * Math.max(0.8, S / 700);
// 起動・終了は輪で示す（火花そのものが橙なので、色だけでは見分けにくい）。'lighter' の中で呼ぶ
function ring(x, y, rr, col, a) {
  ctx.strokeStyle = rgba(col, a);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, rr * 3 + 3, 0, 7);
  ctx.stroke();
}

function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt);
  // 闇夜（ほんの少しだけ、下がにじむ黒）
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#020101');
  bg.addColorStop(1, '#050302');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  if (!IMG) {
    label(imgFail ? '絵（web/themes/hanabi/）を読めません' : '…', w / 2, h / 2, rgba(imgFail ? C.warn : C.hi, 0.6), 12, 'center');
    return;
  }
  // 一生の段取り（飾り）。蕾で火の玉がふくらんで煮え、最後は赤くなって静かに消える
  // 落ちる：一本ごとに落ちるかと時刻を決める。落ちているあいだは一生を進めず、落ち終わったら最初から
  const lifeN = Math.floor(st.life / LIFE_T);
  if (lifeN !== st.lifeN) {
    st.lifeN = lifeN;
    st.dropAt = rnd() < DROP_P ? DROP_FROM + rnd() * DROP_SPAN : -1;
  }
  if (!st.fall && st.ballAt && (st.fallReq || (st.dropAt >= 0 && st.life - lifeN * LIFE_T >= st.dropAt)))
    st.fall = { t: 0, x: st.ballAt[0], y: st.ballAt[1], vx: st.ballAt[2] };
  st.fallReq = false;
  if (st.fall && (st.fall.t += dts) > FALL_T) Object.assign(st, { fall: null, life: 0, lifeN: -1, sp: [], ash: [] });
  if (!st.fall) st.life += dts;
  const L = lifePhase(st.life),
    cpu = D.S ? Math.min(100, +D.disp.cpu || 0) : 0,
    // 蕾：火花を出さず、火の玉がふくらみながらグツグツ煮える（大きさが細かく波打つ。2026-12-08 作者「グラグラ煮えたように」）
    boil = L.n === '蕾' ? 1 + 0.09 * Math.sin(now * 9.1) * Math.sin(now * 3.7 + 1) + 0.05 * Math.sin(now * 17.3) : 1,
    grow = (L.n === '蕾' ? 0.45 + 0.75 * (1 - (1 - L.p) * (1 - L.p)) : L.n === '闇' ? 0 : L.n === '消える' ? 1.2 - 0.3 * L.p : 1.2) * boil,
    // 最後は赤い火の玉が静かに消える（落とさない。2026-12-08 作者）
    dim = L.n === '散り菊' ? 1 - 0.3 * L.p : L.n === '消える' ? 0.7 * (1 - L.p) * (1 - L.p) : L.n === '闇' ? 0 : 1,
    red = L.n === '散り菊' ? 0.4 * L.p : L.n === '消える' ? 0.4 + 0.6 * L.p : 0,
    // グラグラ：蕾がいちばん大きく、火花が広がると落ち着く。揺れの大きさ＝PC 全体の CPU（実測）
    [wT, wS, wM, wB, wC] = st.fall ? [0, 0, 0, 0, 0] : L.w, // 落ちたら火花はもう出ない
    wob = (L.n === '蕾' ? 1 : L.n === '牡丹' ? 0.6 : 0.3) * (0.6 + 0.8 * (cpu / 100));
  // 2026-12-08 作者「火花が弱くなるごとに球から放たれた火が少し太くなる。流線形の細い感じ。松葉の時はスピード上げてOK」
  st.thick = L.n === '柳' ? 1.7 : L.n === '散り菊' ? 2.2 + 0.8 * L.p : 1;
  st.spd = L.n === '松葉' ? 1.6 : 1;
  const S = Math.min(w, h),
    R = S * 0.135, // 火花の届く長さ（いちばん長い枝）。花火はさらに奥に（前の半分の大きさ。2026-12-04 作者）
    s = ((S * 0.0075) / 9) * Math.max(0.01, grow), // 写真の 1px → 画面（火の玉の半径が窓の 0.75% ほど。蕾のあいだはふくらんでいく）
    sway = Math.sin(now * 0.55) * 0.018 + Math.sin(now * 0.21 + 1) * 0.01 + wob * 0.006 * Math.sin(now * 2.3), // 紐の揺れ（飾り）
    bx0 = w * 0.5,
    by0 = (h * 2) / 3, // 火の玉は上から 3 分の 2 の高さ（2026-12-04 作者）
    bx = bx0 + Math.sin(sway) * by0 + wob * S * 0.004 * (Math.sin(now * 5.3) + 0.6 * Math.sin(now * 8.9 + 2)),
    by = by0 - (1 - Math.cos(sway)) * by0 + wob * S * 0.002 * Math.sin(now * 6.7 + 1);
  // 落ちているあいだ：火の玉（fx, fy）は放物線で落ち、出ていた火花（ox, oy から）はその場で消えていく。紐は残る
  const F = st.fall,
    g = S * 1.6,
    ox = F ? F.x : bx,
    oy = F ? F.y : by,
    fx = F ? F.x + F.vx * F.t : bx,
    fy = F ? F.y + 0.5 * g * F.t * F.t : by;
  if (!F) st.ballAt = [bx, by, Math.cos(now * 0.55) * 0.55 * 0.018 * by0 * 0.6]; // 落ちる瞬間の横の速さ（紐の揺れ）

  // 火の玉のゆらぎ＝処理の切り替え/s のふだんとの比
  st.flick += dts * (3 + 5 * Math.min(2.5, kernelRate() || 1));
  const fl = 0.86 + 0.08 * Math.sin(st.flick * 1.7) + 0.06 * Math.sin(st.flick * 4.3 + 1);

  // ---- プロセス ----
  const { all, top, topSet } = pick(now),
    byPid = new Map(all.map(p => [p.o.pid, p])),
    at = new Map();
  for (const pid of [...SLOT.keys()]) if (!topSet.has(pid) || !byPid.has(pid)) SLOT.delete(pid);
  for (const p of top)
    if (p && !SLOT.has(p.o.pid)) {
      const used = new Set(SLOT.values()),
        k = [0, 1, 2, 3, 4, 5].find(k => !used.has(k));
      if (k !== undefined) SLOT.set(p.o.pid, k);
    }

  // 火花を生む：上位6はそれぞれの向きに（回数＝その CPU）、ほかは向きを決めずに（回数＝PC 全体の CPU）
  // 上限は重さを守るための安全弁。ふだんの負荷で効くと「回数＝CPU」が読めなくなるので、CPU 100% でも届かない数にする（2026-12-05 確かめ役の指摘）。
  // 測った枝の数（窓 704×671、上位6が 40/20/12/8/5/4%）：全体 CPU 50%＝約 8900、100%＝約 12100。その約 1.5 倍で 18000（上限なしの CPU 100% でも 07 を 1 回描くのは平均 4.6ms）
  // 2026-12-08 松葉を増やしたので、松葉のピーク（確かめ役のシミュレーション：CPU 100% で約 23300）より上の 30000 にした（check_themes の headless で描画エラーなし。上限に届いたときの実機の重さは未計測）
  const MAX = CFG.particles === false ? 900 : 30000,
    live = st.sp.reduce((n, f) => n + f.segs.length, 0);
  const emit = (i, rate, fn) => {
    st.acc[i] += rate * dts;
    if (!rate) st.acc[i] = 0;
    while (st.acc[i] >= 1) {
      st.acc[i] -= 1;
      if (live < MAX) {
        const f = fn();
        f.spd = st.spd; // 松葉は速く
        f.th = f.th || st.thick; // 弱まるほど、玉から放たれる火が太い
        st.sp.push(f);
      }
    }
  };
  for (const [pid, k] of SLOT) {
    const p = byPid.get(pid);
    if (p.dead) continue; // 終わったプロセスは火花を出さない（向きは消えるまで空けておき、そこに赤の輪を出す）
    const c = Math.min(100, +p.o.cpu || 0);
    // 1 秒に 2〜30 回。平方根でならし、CPU 19% で頭打ちにせず 100% まで違いが見えるようにする
    emit(k, (2 + 28 * Math.sqrt(c / 100)) * wT, () => {
      const f = spark(DIRS[k] + (rnd() - 0.5) * 0.4, 1.5 + rnd() * 0.8, 0.8 + rnd() * 0.5, true);
      f.k = k;
      return f;
    });
  }
  emit(6, (12 + cpu * 0.3) * wS, () => spark(-Math.PI / 2 + (rnd() - 0.5) * Math.PI * 1.7, 0.25 + rnd() * 1.05, 0.4 + rnd() * 0.3, false)); // 遅いもの＝正面や裏へ飛ぶ火花（短く見える）
  // 離れて咲く火花（松葉）の回数＝PC 全体の CPU（1 秒に 1.5〜6 回）
  emit(7, (1.5 + cpu * 0.045) * wM * 1.6, () => burst(-Math.PI / 2 + 0.5 + rnd() * (Math.PI * 2 - 1)));
  // 牡丹（パチッ、パチッと一つずつ）・散り菊（一本ずつ落ちる）の回数も PC 全体の CPU
  emit(8, (2 + cpu * 0.04) * wB, () => botan(rnd() * Math.PI * 2));
  emit(9, (1.2 + cpu * 0.02) * wC, () => chiri(Math.PI / 2 + (rnd() - 0.5) * 2.4));

  // 火の粉（ほかのプロセス）：火の玉のまわりにほのかに漂う
  const kW = Math.round(w) + 'x' + Math.round(h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gi = glowImg();
  for (const p of all) {
    if (SLOT.has(p.o.pid)) continue;
    const [u, v] = spot(p.o.pid, kW, r => {
        const a = r() * Math.PI * 2,
          d = 0.45 + Math.sqrt(r()) * 0.75;
        return [Math.cos(a) * d, Math.sin(a) * d * 0.8 + 0.12];
      }),
      x = bx0 + u * R + Math.sin(now * 0.3 + u * 9) * 3,
      y = by0 + v * R + Math.sin(now * 0.23 + v * 7) * 3,
      c = Math.min(1, (+p.o.cpu || 0) / 10),
      col = p.dead ? C.crit : p.fresh ? C.warn : null,
      rr = dotR(p, S),
      a = (col ? 0.9 : 0.12 + 0.5 * c) * p.fade * (0.75 + 0.25 * Math.sin(now * 1.3 + u * 20));
    if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
    at.set(p.o.pid, [x, y]);
    ctx.globalAlpha = a * 0.5;
    ctx.drawImage(gi, x - rr * 4, y - rr * 4, rr * 8, rr * 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgba(col || [255, 206, 160], a);
    ctx.beginPath();
    ctx.arc(x, y, rr * 0.6, 0, 7);
    ctx.fill();
    if (col) ring(x, y, rr, col, a);
  }

  // 火の玉のまわりの光（ちらつく）
  const gr = S * 0.0375 * fl * Math.max(0.3, grow) * (0.4 + 0.6 * dim);
  ctx.globalAlpha = 0.55 * fl * dim;
  ctx.drawImage(gi, fx - gr, fy - gr, gr * 2, gr * 2);
  ctx.globalAlpha = 0.14 * dim;
  ctx.drawImage(gi, fx - gr * 2, fy - gr * 2, gr * 4, gr * 4);
  if (F) {
    // 落ちる火の玉の尾（1/20 秒ぶんの光の筋）
    ctx.globalAlpha = 0.5 * dim;
    ctx.strokeStyle = 'rgba(255,150,60,1)';
    ctx.lineWidth = Math.max(1, gr * 0.25);
    ctx.beginPath();
    ctx.moveTo(fx - F.vx * 0.05, fy - g * F.t * 0.05);
    ctx.lineTo(fx, fy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 紐（写真の紐より上は細い線で窓の上まで）と火の玉（写真）
  const [x0, y0, x1, y1] = BOX.ball,
    byS = by,
    topY = byS - (BALL[1] - y0) * (s / Math.max(0.01, grow)) * 1.2;
  ctx.globalCompositeOperation = 'source-over';
  // 紐の上 3 分の 2 は闇に溶けて見えない（2026-12-04 作者）。下へ行くほど浮かび上がる（火の玉の上はもう少しはっきり）
  const sg = ctx.createLinearGradient(0, 0, 0, byS);
  sg.addColorStop(0, 'rgba(70,30,26,0)');
  sg.addColorStop(0.55, 'rgba(70,30,26,0)');
  sg.addColorStop(0.75, 'rgba(110,50,36,.85)');
  ctx.strokeStyle = sg;
  ctx.lineWidth = Math.max(1, 2.2 * s);
  ctx.beginPath();
  ctx.moveTo(bx0, 0);
  ctx.lineTo(bx + (bx0 - bx) * ((byS - topY) / byS), topY);
  ctx.stroke();
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(-sway);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, 0.8 + 0.25 * fl) * dim;
  if (dim > 0.01) {
    // 紐の写真は火の玉の大きさで変えず、火の玉の部分（下の 14px）だけをふくらませる。落ちるあいだは火の玉だけ
    const cut = BALL[1] - 14 - y0,
      s1 = (s / Math.max(0.01, grow)) * 1.2;
    ctx.drawImage(IMG, 0, 0, x1 - x0, cut, (x0 - BALL[0]) * s1, (y0 - BALL[1]) * s1 + 14 * (s1 - s), (x1 - x0) * s1, cut * s1);
    if (F) {
      ctx.restore();
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(-sway);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, 0.8 + 0.25 * fl) * dim;
    }
    ctx.drawImage(IMG, 0, cut, x1 - x0, y1 - y0 - cut, (x0 - BALL[0]) * s, -14 * s, (x1 - x0) * s, (y1 - y0 - cut) * s);
  }
  ctx.restore();
  // 衰えるほど赤く（火の玉を赤い膜で覆う）
  if (red > 0 && dim > 0.01) {
    ctx.fillStyle = `rgba(150,22,8,${(red * 0.75 * Math.min(1, dim * 2)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 9 * s, 0, 7);
    ctx.fill();
  }

  // 火花：走る先が明るく（白に近い黄）、通ったあとは橙に冷めて消える。軽くするため、明るさを 8 段に分けて段ごとにまとめて線を引く
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const lw = Math.max(0.6, S / 1300), // 奥にあるので細め
    lines = [[], [], [], [], [], [], [], []],
    heads = [];
  const thick = [];
  for (const f of st.sp) {
    f.t += dts * (f.spd || 1);
    for (const [t0, T, ax, ay, ex, ey, gen, fd, wt] of f.segs) {
      const a = f.t - t0;
      if (a <= 0) continue;
      const q = Math.min(1, a / T),
        cool = Math.max(0, (a - T) / fd);
      if (cool >= 1) continue;
      const al = f.hot * (1 - cool) * wt * (gen ? 1 : 0.8),
        lv = Math.min(7, (al * 8) | 0);
      if (al < 0.04) continue;
      const hx = ox + (ax + (ex - ax) * q) * R,
        hy = oy + (ay + (ey - ay) * q) * R;
      if (f.th > 1 && !gen) thick.push(ox + ax * R, oy + ay * R, hx, hy, al, f.th * (1 - cool * 0.7));
      else lines[lv].push(ox + ax * R, oy + ay * R, hx, hy);
      if (q < 1 && !gen) heads.push(hx, hy, al);
    }
    if (f.t >= f.end && st.ash.length < 60 && rnd() < 0.3) {
      const last = f.segs[f.segs.length - 1];
      st.ash.push({ x: ox + last[4] * R, y: oy + last[5] * R, vy: 0, t: 0, T: 0.8 + rnd() * 1.2 });
    }
  }
  ctx.lineWidth = lw;
  lines.forEach((L, lv) => {
    if (!L.length) return;
    const k = lv / 7; // 明るい段ほど黄色く、暗い段ほど橙
    ctx.strokeStyle = `rgba(255,${(120 + 95 * k) | 0},${(40 + 90 * k) | 0},${((lv + 0.5) / 8).toFixed(3)})`;
    ctx.beginPath();
    for (let i = 0; i < L.length; i += 4) {
      ctx.moveTo(L[i], L[i + 1]);
      ctx.lineTo(L[i + 2], L[i + 3]);
    }
    ctx.stroke();
  });
  // 太い火：流線形（走る先が太く明るく、尾へ向かって細る。冷めた所ほど細い）
  for (let i = 0; i < thick.length; i += 6) {
    ctx.strokeStyle = `rgba(255,${(150 + 70 * thick[i + 4]) | 0},80,${Math.min(1, thick[i + 4] * 0.9).toFixed(3)})`;
    ctx.lineWidth = lw * thick[i + 5];
    ctx.beginPath();
    ctx.moveTo(thick[i], thick[i + 1]);
    ctx.lineTo(thick[i + 2], thick[i + 3]);
    ctx.stroke();
  }
  ctx.lineWidth = lw;
  for (let i = 0; i < heads.length; i += 3) {
    ctx.fillStyle = `rgba(255,232,180,${heads[i + 2].toFixed(3)})`;
    ctx.fillRect(heads[i] - lw, heads[i + 1] - lw, lw * 2, lw * 2);
  }
  st.sp = st.sp.filter(f => f.t < f.end);
  // 灰の粒：ゆっくり落ちながら、闇に消える
  for (const p of st.ash) {
    p.t += dts;
    p.vy += dts * S * 0.06;
    p.y += p.vy * dts;
    const a = 0.5 * (1 - p.t / p.T);
    ctx.fillStyle = `rgba(255,140,60,${Math.max(0, a)})`;
    ctx.fillRect(p.x - lw * 0.5, p.y - lw * 0.5, lw, lw);
  }
  st.ash = st.ash.filter(p => p.t < p.T);

  // 上位6の札の場所：その向きの火花の先。起動・終了の輪も、火の粉と同じ見た目でそこに出す
  const rings = []; // 上位6の輪の場所（あとで札を置く前に場所を取る）
  for (const [pid, k] of SLOT) {
    const p = byPid.get(pid),
      x = bx + Math.cos(DIRS[k]) * R * 0.85,
      y = by + Math.sin(DIRS[k]) * R * 0.85,
      col = p.dead ? C.crit : p.fresh ? C.warn : null;
    at.set(pid, [x, y]);
    if (col) {
      const r = dotR(p, S);
      ring(x, y, r, col, 0.9 * p.fade * (0.75 + 0.25 * Math.sin(now * 1.3 + k * 3)));
      rings.push([x, y, r * 3 + 4, pid]);
    }
  }
  ctx.restore();

  // ---- 中央の CPU・凡例・札・通信先 ----
  const legItems = [
    '火花の向き6つ＝CPU の多い上位6（はじける回数＝その CPU）',
    '小さな火花・離れて咲く火花＝PC 全体の CPU',
    '火の粉＝ほかのプロセス（大きさ＝メモリ）',
    '火の玉のゆらぎ＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙の輪、終了＝赤の輪',
    '揺れの大きさ＝PC 全体の CPU',
    tr('火の玉・紐・一生の段取りは飾り（いま＝{n}）', { n: tr(F ? '落ちる' : L.n) })
  ];
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    lgB = legend(w, legItems, 16, false),
    rx = Math.max(56 * cs, w * 0.17),
    ry = Math.max(100 * cs, lgB[3] + 40 * cs);
  centerReadout(rx, ry, cs);
  // 起動の知らせ（▲ LAUNCH）は CPU の数字の下に出す（左上の既定の場所だと数字に重なる。2026-12-05 確かめ役の指摘）
  // 背の低い窓では窓の下（REMOTE の行）にはみ出さないよう、知らせの 2 行が入る所まで上げる（2026-12-05 /code-review）
  const launch = [10, Math.min(ry + 30 * cs + 6 + 15 * FS.k, h - 26 - 18 - 11 * FS.k)];
  const fits = startFits(w, now, legItems, [rx - 50 * cs, ry - 40 * cs, rx + 50 * cs, ry + 30 * cs]);
  const lbx = launchBox(now, launch);
  if (lbx) fits.blockBox(...lbx);
  // 原因が上位6で起動・終了の輪が付いているときは、原因の輪と札をその輪の外に出す（[x, y, 半径] で渡す）
  const ringR = new Map(rings.map(([, , r, pid]) => [pid, r]));
  const cz = causeSpot(fits, all, pid => (at.has(pid) && ringR.has(pid) ? [...at.get(pid), ringR.get(pid)] : at.get(pid)), w, now, {
    launch
  });
  // 上位6の起動・終了の輪に名前の札を重ねない（原因の札のあとに取る。先に取ると、原因の札が文字のある側へ逃げて ▲ LAUNCH などに重なる）
  for (const [x, y, r] of rings) fits.blockBox(x - r, y - r, x + r, y + r);
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    w / 2,
    { plate: 'rgba(8,4,2,.6)' }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: '#ffc890', lines: false });
  causeDraw(cz);

  alarmTint(w, h, bx, by);
  legend(w, legItems);
  fieldFooter(w, h, now, bx, by, R, E.list.length, '火の玉のゆらぎ', { launch });
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#ffb27a' });
export default { '07': d07, 11: d11 };
