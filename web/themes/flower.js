/* テーマ「花」（FLOWER）：作者の見本画像（design/flower/、2026-12-04）を tools/flower_cut.py で切り分けて使う。
   07＝昼の野原（meadow.webp）。手前の大きなコスモス 6 輪＝CPU の多い上位6のプロセス（空いた花から順に入る）。
       花は風で揺れ、プロセスの入った花は CPU の分だけ大きく揺れる。風の強さ（花の揺れ）＝処理の切り替え/s のふだんとの比（実測）。
       花は 80 輪を 1 輪ずつ切り抜き、触れ合う花も別々に揺らす（flower_sway.js、絵は tools/flower_sway_cut.py）。プロセスの入らない花・穂は風だけで揺れる飾り。
       光の粒＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）。起動＝橙、終了＝赤、端の点＝通信先。
       手前のデイジーにとまるモンシロチョウは飾り（作者の写真を tools/flower_butterfly_cut.py で回して切り抜いた絵。羽をゆっくり開け閉めする）。
       同じ絵を、飛ぶチョウ 2 匹にも使う（飾り。drawWhite）。
       ミツバチ・モンシロチョウ 2 匹・アゲハ・クマバチ・赤とんぼ・ベニシジミ・オオスカシバ・キイトトンボは、手前から奥までを気ままに飛び、近くの花にとまって蜜を吸う（飾り。大きさは遠近の式で決める。flower_fly.js）。
       左の茎を登って、先で飛び立つ（ときどき下りる）テントウムシ 1 匹（飾り。ladybug）。
       地平線の近くの土の道を行き来する幌馬車（飾り。flower_wagon.js。道・馬車の絵と遠近は tools/flower_wagon_cut.py）。
       下の「虫」のボタンで名前を出し、選ぶとその虫の図鑑の札を空の所に出す（飾り。flower_zukan.js。どこにいるかは見た人が探す）。
   10＝野原の ORBIT（orbit.webp）。司令役＝真ん中の黄色いコスモス、子＝モデルごとの花（Fable・Opus S・Sonnet・Haiku）。
       子の花は見本の絵と同じ場所に、その子がいるときだけ咲く。名前は見本と同じクリーム色の札。
       札の枠は自己申告なら破線、会話記録（実測）なら実線（設計原則1）。作業中は枠がモデルの色で光り、下の細い線が作業の進み。
   11＝桃色の帯。野原と花の絵は飾り（データのふりをさせない） */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { D } from '../core/data.js';
import { ctx, swapCtx } from '../core/draw.js';
import { mcol } from '../core/util.js';
import { orbitFrame, orbitAt } from '../core/orbitdrag.js';
import {
  C,
  rgba,
  pal,
  label,
  legend,
  named,
  kernelRate,
  fieldFooter,
  centerReadout,
  agents,
  placer,
  fnt,
  off,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { wagon } from './flower_wagon.js';
import { drawZukan } from './flower_zukan.js';
import { makeFlier, stepFlier, sendTo, toWorld } from './flower_fly.js';
import { BY, LANDS, ORDERED, stepSway, swayAt, landAt, drawAll } from './flower_sway.js';
import {
  topPicker,
  pidSpots,
  startFits,
  sideLabels,
  extraNames,
  commLines,
  alarmTint,
  connectors,
  handoff,
  ctrlAround
} from './common5.js';

const PINK = '#ffb6e6';

const IMG = {};
const BAD = new Set();
if (typeof Image !== 'undefined')
  for (const n of [
    'sway_bg',
    'sway',
    'orbit',
    'bf_wing',
    'bf_body',
    'bee_parts',
    'bee_wing',
    'bee_front',
    'bee_rear',
    'ladybug',
    'swallowtail',
    'carpenter',
    'dragonfly',
    'copper',
    'damsel',
    'hawkmoth',
    'road_grass',
    'wagon',
    'wagon_walk',
    'kid_opus',
    'kid_fable',
    'kid_opus_s',
    'kid_sonnet',
    'kid_haiku'
  ]) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => BAD.add(n);
    loadFor('flower', im, new URL(`./flower/${n}.webp`, import.meta.url).href);
  }
function notReady(w, h, ...n) {
  ctx.fillStyle = '#1b1430';
  ctx.fillRect(0, 0, w, h);
  const bad = n.some(k => BAD.has(k));
  label(bad ? '絵（web/themes/flower/）を読めません' : '…', w / 2, h / 2, rgba(bad ? C.warn : C.hi, 0.6), 12, 'center');
}
/* 上の端を少し暗くする（凡例・CPU の文字を明るい空の上でも読めるように） */
function topShade(w, hh, a = 0.42) {
  const g = ctx.createLinearGradient(0, 0, 0, hh);
  g.addColorStop(0, `rgba(16,8,34,${a})`);
  g.addColorStop(1, 'rgba(16,8,34,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, hh);
}
const PLATE = 'rgba(24,14,44,.68)'; // 名前・通信先の下敷き（下を通る虫や草花が文字と混ざらない濃さ）

/* ---------- 07 野原 ---------- */
const MW = 772,
  MH = 675;
/* プロセスが入る花（野原の座標）: [頭の x, 頭の y, 花の半径, 揺れる花の名前（flower_sway.js）] */
const SWAY = [
  [185, 450, 46, 'cos0'],
  [262, 397, 40, 'cos1'],
  [57, 400, 36, 'cos2'],
  [45, 555, 36, 'cos3'],
  [265, 610, 38, 'cos4'],
  [420, 482, 28, 'cos5']
];
/* 花にとまるチョウ（写真 design/flower/butterfly_src2.png を回して置き直した座標。羽の丸い写真、作者 12-07）。crop・axis は tools/flower_butterfly_cut.py の CROP・AXIS と同じ値
   axis＝体の軸（羽はこの線に向かって縮めて、開いたように見せる）、foot＝とまる足の先。野原の PERCH に K 倍で置く */
const BF = { crop: [84, 14, 392, 322], axis: [132, 214, 262, 286], foot: [128, 290] };
const PERCH = [497, 573],
  PERCH_ON = 'dai_a',
  BFK = 0.088; // 新しい写真は羽が一回り大きいので、前の 0.1 と同じ見た目の大きさに
const BF_LEGS = [
  [104, 220, 90, 246, 84, 266],
  [120, 228, 124, 262, 128, 290],
  [136, 236, 150, 266, 160, 288]
];
const BF_ANT = [
  [100, 186, 66, 170, 30, 160],
  [98, 190, 52, 189, 6, 192]
];
/* 羽の開き 0〜1：開く 2 秒・開いたまま 2.5 秒・閉じる 2 秒・閉じたまま 3.5 秒（ゆっくり） */
function bfOpen(t) {
  const u = (t % 10) / 10,
    e = x => x * x * (3 - 2 * x);
  if (u < 0.2) return e(u / 0.2);
  if (u < 0.45) return 1;
  if (u < 0.65) return 1 - e((u - 0.45) / 0.2);
  return 0;
}
/* チョウの頭は少し短く描く（作者 12-07。とまっているチョウも飛ぶチョウも）：
   頭と胸の境 HEAD_X より前を HEAD_K 倍に縮め、触角は ANT_K 倍の長さにする（写真の座標で描く前提） */
const HEAD_X = 124,
  HEAD_K = 0.7,
  ANT_K = 0.65;
const headX = x => (x < HEAD_X ? HEAD_X - (HEAD_X - x) * HEAD_K : x);
function bfBody() {
  const [c0, c1, c2, c3] = BF.crop,
    I = IMG.bf_body,
    bs = I.width / (c2 - c0),
    hw = HEAD_X - c0;
  ctx.drawImage(I, 0, 0, hw * bs, I.height, HEAD_X - hw * HEAD_K, c1, hw * HEAD_K, c3 - c1);
  ctx.drawImage(I, hw * bs, 0, I.width - hw * bs, I.height, HEAD_X, c1, c2 - HEAD_X, c3 - c1);
}
function perchBF(X, Y, s, now) {
  if (!IMG.bf_wing || !IMG.bf_body) return;
  const [c0, c1, c2, c3] = BF.crop,
    k = BFK * s,
    lw = Math.max(1.8, 0.7 / k); // 写真の px。画面で 0.7px より細くしない
  ctx.save();
  ctx.translate(X(PERCH[0] + BY[PERCH_ON].d), Y(PERCH[1])); // 花と一緒に揺れる
  ctx.scale(k, k);
  ctx.translate(-BF.foot[0], -BF.foot[1]);
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.93;
  // 脚と触角（細いので線で描く。写真のチョウの脚は白く、触角は灰色で先が少し濃い）
  ctx.strokeStyle = 'rgba(226,230,222,.8)';
  ctx.lineWidth = lw;
  for (const [a, b, c, d, e, f] of BF_LEGS) {
    ctx.beginPath();
    ctx.moveTo(headX(a), b); // 前脚の付け根は頭の縮みに合わせる
    ctx.quadraticCurveTo(c, d, e, f);
    ctx.stroke();
  }
  bfBody(); // 頭は少し短く（飛ぶチョウと同じ。作者 12-07）
  ctx.strokeStyle = 'rgba(150,152,144,.75)';
  ctx.fillStyle = 'rgba(118,112,100,.8)';
  BF_ANT.forEach(([a0, b, c0_, d0, e0, f0], i) => {
    const tw = Math.sin(now * 0.7 + i * 2) * 2, // 触角の先がほんの少し動く
      a = headX(a0),
      c = a + (headX(c0_) - a) * ANT_K,
      d = b + (d0 - b) * ANT_K,
      e = a + (headX(e0) - a) * ANT_K,
      f = b + (f0 - b) * ANT_K;
    ctx.beginPath();
    ctx.moveTo(a, b);
    ctx.quadraticCurveTo(c, d, e + tw, f - tw);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(e + tw, f - tw, lw * 1.6, lw * 1.1, Math.atan2(f - b, e - a), 0, 6.283);
    ctx.fill();
  });
  // 羽：体の軸に向かって縮める（閉じた 1 → 開いた 0.48）。開くと光を受けて少し明るい
  const o = bfOpen(now),
    [ax, ay, bx, by] = BF.axis,
    ang = Math.atan2(by - ay, bx - ax);
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.scale(1, 1 - 0.52 * o);
  ctx.rotate(-ang);
  ctx.translate(-ax, -ay);
  ctx.drawImage(IMG.bf_wing, c0, c1, c2 - c0, c3 - c1);
  if (o > 0.01) {
    ctx.globalAlpha = 0.93 * 0.18 * o;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(IMG.bf_wing, c0, c1, c2 - c0, c3 - c1);
  }
  ctx.restore();
}
/* ---------- 飛ぶ虫（飾り） ----------
   ミツバチ・モンシロチョウ 2 匹・アゲハ・クマバチ・赤とんぼ・ベニシジミ・オオスカシバ・キイトトンボは、野原の手前から奥までを気ままに飛び、近くの花にとまって長く蜜を吸い、ときどき窓の外へ出ていく（作者 2026-12-22）。
   同じときに野原にいるのは CROWD 匹まで。
   通り道・大きさ（s＝左の大きなコスモスの所で 1、奥ほど小さい）は flower_fly.js、とまる花は揺れる花（flower_sway.js の LANDS）。1 輪に 1 匹。 */
const FLIER = {
  bee: { speed: 105, tau: 0.3, jit: 0.35, fly: [4, 10], perch: [16, 34], hover: [0.3, 0.9], pause: [0.35, 0.8], s: [0.3, 1.1] },
  white: { speed: 62, tau: 0.28, jit: 0.75, fly: [7, 15], perch: [10, 24], s: [0.32, 1] },
  swallow: { speed: 62, tau: 0.45, jit: 0.6, fly: [6, 13], perch: [14, 32], s: [0.3, 1] },
  carpenter: { speed: 135, tau: 0.25, jit: 0.15, fly: [4, 11], perch: [9, 20], hover: [0.6, 2.4], s: [0.3, 1.05] },
  dragon: { speed: 125, tau: 0.32, jit: 0.12, fly: [6, 14], perch: [14, 30], hover: [0.5, 1.8], s: [0.3, 1.05] },
  copper: { speed: 72, tau: 0.22, jit: 0.8, fly: [5, 11], perch: [12, 28], s: [0.32, 1] },
  moth: { speed: 140, tau: 0.25, jit: 0.15, fly: [4, 10], perch: [9, 18], hover: [0.4, 1.6], s: [0.3, 1.05] },
  damsel: { speed: 48, tau: 0.35, jit: 0.3, fly: [7, 14], perch: [16, 34], hover: [0.4, 1.2], s: [0.32, 1] }
};
const FL = {
  moth: makeFlier('moth', FLIER.moth),
  damsel: makeFlier('damsel', FLIER.damsel),
  dragon: makeFlier('dragon', FLIER.dragon),
  // 初めは上の 3 匹だけ。残りはあとから窓の外から来る
  bee: makeFlier('bee', FLIER.bee, Math.random, 5 + Math.random() * 20),
  copper: makeFlier('copper', FLIER.copper, Math.random, 5 + Math.random() * 20),
  white0: makeFlier('white0', FLIER.white, Math.random, 12 + Math.random() * 20),
  white1: makeFlier('white1', FLIER.white, Math.random, 25 + Math.random() * 30),
  swallow: makeFlier('swallow', FLIER.swallow, Math.random, 8 + Math.random() * 15),
  carpenter: makeFlier('carpenter', FLIER.carpenter, Math.random, 20 + Math.random() * 30)
};
const CROWD = 3; // 飛ぶ虫（FL の 9 匹）を、同じときに野原へ出すのはここまで（ごちゃごちゃさせない）
const spotBusy = (n, me) => n === PERCH_ON || Object.values(FL).some(f => f !== me && f.spot === n); // デイジーの 1 輪は、とまっているチョウの席
/* ---------- 虫のなじませ（作者 2026-12-23。どの虫も同じやり方） ----------
   虫を小さな下書き（SOFT）に描いてから、まとめて 1 回で野原に重ねる：
   ・野原の光の色をほんの少し重ね、奥ほどかすませる（空気の遠近）　・濃淡と鮮やかさを野原に合わせて落とす
   ・ふちをごく弱くぼかして、切り抜きの線を立たせない　・飛んでいる間の、小さな上下のゆれ
   大きさは、どの虫も f.s（奥行き）で決める。tone＝その虫の [濃淡, 鮮やかさ, 明るさ]、R＝描く範囲（画面の px）、(cx, cy)＝その真ん中 */
let SOFT = null;
function soft(f, tone, R, cx, cy, bob, draw) {
  const dpr = Math.abs(ctx.getTransform().a) || 1,
    n = Math.ceil(R * 2 * dpr);
  if (!SOFT || SOFT.width < n) SOFT = off(n, n);
  const g = SOFT.getContext('2d'),
    q = Math.max(0, Math.min(1, (1 - f.s) / 0.7)); // 0＝手前、1＝いちばん奥
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, n, n);
  g.setTransform(dpr, 0, 0, dpr, (R - cx) * dpr, (R - cy) * dpr);
  g.imageSmoothingQuality = 'high';
  const back = swapCtx(g);
  try {
    draw();
  } finally {
    swapCtx(back);
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(226,218,186,${(0.07 + 0.17 * q).toFixed(3)})`;
  g.fillRect(0, 0, n, n);
  g.restore();
  const [c, sat, br] = tone;
  ctx.save();
  ctx.filter = `contrast(${(c - 0.03 - 0.08 * q).toFixed(2)}) saturate(${(sat - 0.04 - 0.08 * q).toFixed(2)}) brightness(${br.toFixed(2)}) blur(${((0.3 + 0.25 * q) * dpr).toFixed(2)}px)`;
  ctx.drawImage(SOFT, 0, 0, n, n, cx - R, cy - R + bob, n / dpr, n / dpr);
  ctx.restore();
}
/* 飛んでいる間の、小さな上下のゆれ（野原の px × 奥行き）。とまると静まる */
function airBob(f, dt) {
  f.air = (f.air || 0) + ((f.mode === 'perch' ? 0 : 1) - (f.air || 0)) * (1 - Math.exp(-dt / 0.25));
  return f.air * (Math.sin(f.clock * 2.6 + f.ph[0]) * 0.8 + Math.sin(f.clock * 6.1 + f.ph[1]) * 0.45) * f.s;
}
/* チョウは、羽を打ち下ろすたびに体が少し持ち上がる（u＝羽ばたきの角度、size＝体の半分の大きさ） */
const flapLift = (u, size) => -Math.sin(u) * size * 0.1;
const lean = (f, m) => Math.max(-m, Math.min(m, Math.atan2(f.vy, Math.abs(f.vx) + 6 * f.s)));

/* モンシロチョウの飛び方（調べたこと）: 羽ばたきは 1 秒に約 12 回（実測 11.8 回、PMC2575472）で、ほとんど休まず羽ばたき、
   ときどき一瞬だけ羽を止めて滑る。羽を打ち下ろすたびに体が持ち上がり、振り上げで沈むので、小刻みに上下に弾みながら進む。
   画面は 30 コマ/秒なので 12 回だと羽が止まって見える。見た目の羽ばたきは 1 秒に約 7.5 回（4 コマで 1 往復）にした。
   とまると羽を閉じ、ゆっくり開け閉めする。大きさは、デイジーにとまっているチョウと同じ遠近（BFK）。頭は少し短く描く。 */
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)),
  WHITE_K = BFK / 0.9,
  FLY_C = [197, 250]; // 体の真ん中（写真の座標。体の軸の真ん中）
function drawWhite(f, dt, X, Y, s) {
  if (!IMG.bf_wing || !IMG.bf_body) return;
  const [c0, c1, c2, c3] = BF.crop,
    [ax, ay, bx, by] = BF.axis,
    axAng = Math.atan2(by - ay, bx - ax),
    k = WHITE_K * f.s * s,
    R = Math.random,
    sit = f.mode === 'perch';
  f.sit = Math.max(0, Math.min(1, (f.sit || 0) + (sit ? dt : -dt) / 0.35)); // 着くと羽を閉じ、飛び立つと開く
  if (f.glide > 0) f.glide -= dt;
  else if (R() < dt * 0.3) f.glide = 0.15 + R() * 0.35;
  const gl = f.glide > 0;
  if (!gl) f.beat = (f.beat || 0) + dt * 6.283 * 7.5;
  // 羽：cos で 1＝上に閉じる、-1＝下へ打ち下ろす。打ち下ろす間に体が持ち上がる
  let wy = 0.22 + 0.78 * (gl ? 0.55 : Math.cos(f.beat));
  wy += (1 - 0.5 * bfOpen(f.clock) - wy) * f.sit;
  ctx.save();
  // とまるときは脚の先（FLY_C の下 40px）を花に合わせる
  ctx.translate(X(f.x), Y(f.y) - 40 * k * f.sit + (gl ? 0 : flapLift(f.beat, 18) * f.s * s * (1 - f.sit)));
  ctx.rotate(lean(f, 0.35) * f.face * 0.6 * (1 - f.sit));
  ctx.scale(-f.face * k, k); // 写真のチョウは左向き
  ctx.translate(-FLY_C[0], -FLY_C[1]);
  ctx.globalAlpha = 0.95;
  bfBody(); // 頭は少し短く
  ctx.strokeStyle = 'rgba(150,152,144,.7)';
  ctx.lineWidth = Math.max(2, 0.6 / k);
  ctx.lineCap = 'round';
  for (const [a, bb, c, d, e, g] of BF_ANT) {
    const a2 = headX(a);
    ctx.beginPath();
    ctx.moveTo(a2, bb);
    ctx.quadraticCurveTo(a2 + (headX(c) - a2) * ANT_K, bb + (d - bb) * ANT_K, a2 + (headX(e) - a2) * ANT_K, bb + (g - bb) * ANT_K);
    ctx.stroke();
  }
  ctx.translate(ax, ay);
  ctx.rotate(axAng);
  ctx.scale(1, Math.abs(wy) < 0.06 ? 0.06 * Math.sign(wy || 1) : wy);
  ctx.rotate(-axAng);
  ctx.translate(-ax, -ay);
  ctx.drawImage(IMG.bf_wing, c0, c1, c2 - c0, c3 - c1);
  ctx.restore();
}

/* ---------- ミツバチ ----------
   飛ぶ姿勢（調べたこと。作者 2026-12-22）: 速く飛ぶほど体は水平に近づき、遅いほど頭が上がって腹が下がる（Sci. Rep. 3, 2614）。
   水平な所へ降りるときは、すぐ上（約 1.6cm）でいったん止まり、体は約 14 度、触角を上げ、後ろ脚から着く（J. Exp. Biol. 213, 262）。
   羽ばたきは 1 秒に約 230 回・振れ幅約 90 度（PNAS 102, 18213）で、目には前後に広がるぼけた扇に見える。
   絵はとまっている 1 枚を、頭と胸・腹・脚に分けたもの（tools/flower_bee_parts.py）。体の角度・腹の曲がり・脚の向きを、速さと場面で連続に変える。
   脚の向き（飛ぶときは畳み、後ろ脚は腹の下へ流す）は飛ぶ写真でよく見る形に合わせた。奥や手前へまっすぐ飛ぶときだけ、後ろ姿・正面の絵に替える。 */
const BEE_K = 0.25, // s＝1 のときの、野原の px / 部品の絵の px
  BEE_CELL = [95, 104],
  BEE_HIP = [53, 42], // 胸と腹の境（体はここを軸に回す）
  BEE_FOOT = [28, 58], // 花にとまる点
  BEE_WING = [46, 22], // 羽の付け根
  // 部品の番号: 軸 [x, y]、絵の中での向き°（右＝0、下＝90）
  BEE_LEGS = [
    { i: 3, at: [29, 39], a: 142 }, // 奥の脚
    { i: 2, at: [30, 32], a: 154 }, // 前脚
    { i: 4, at: [41, 45], a: 135 }, // 中脚
    { i: 5, at: [51, 48], a: 100 } // 後ろ脚
  ],
  // 場面ごとの姿勢（度）。body＝頭の上がり、tail＝腹の下がり、legs＝BEE_LEGS の順の向き、fold＝脚の長さの割合、wing＝0 たたむ〜1 羽ばたく、lean＝羽の振れる面の前への傾き
  BEE_POSE = {
    sit: { body: 36, tail: 65, legs: [142, 154, 135, 100], fold: 1, wing: 0, lean: 0 }, // 元の絵のまま
    sip: { body: 17, tail: 52, legs: [138, 148, 132, 98], fold: 1, wing: 0, lean: 0 }, // 頭を花芯へ入れる
    slow: { body: 30, tail: 44, legs: [96, 104, 84, 68], fold: 0.82, wing: 1, lean: 2 }, // 空中で止まる
    fast: { body: 5, tail: 8, legs: [58, 66, 42, 24], fold: 0.68, wing: 1, lean: 24 }, // 速く飛ぶ
    down: { body: 14, tail: 27, legs: [120, 132, 112, 97], fold: 1, wing: 1, lean: 0 } // 降りる直前
  };
const RAD = Math.PI / 180;
const ease = t => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
const mixPose = (p, q, u) => ({
  body: p.body + (q.body - p.body) * u,
  tail: p.tail + (q.tail - p.tail) * u,
  legs: p.legs.map((v, i) => v + (q.legs[i] - v) * u),
  fold: p.fold + (q.fold - p.fold) * u,
  wing: p.wing + (q.wing - p.wing) * u,
  lean: p.lean + (q.lean - p.lean) * u
});
/* 羽ばたく羽。前後 90 度の振れを、薄い羽を何枚も重ねたぼけで見せる。far＝向こう側の羽 */
function beeWings(P, spin, far) {
  const [rx, ry] = BEE_WING,
    im = IMG.bee_wing;
  ctx.save();
  ctx.translate(rx, ry);
  ctx.rotate((36 - P.body) * RAD - P.lean * RAD); // 体が傾いても、振れる面はほぼ水平（速いほど前へ傾く）
  for (let i = 0; i < 6; i++) {
    const a = ((((i + spin) / 6) % 1) * 2 - 1) * 48 * RAD + 10 * RAD, // 少し後ろ寄り
      sx = Math.sin(a),
      up = far ? -0.42 : -0.3;
    ctx.save();
    // 羽の長さの向き → (sx, 上へ少し)、羽の幅の向き → ほぼ縦
    ctx.transform(sx, up * Math.cos(a), 0.22, 0.62, 0, 0);
    ctx.rotate(-23 * RAD);
    ctx.globalAlpha = P.wing * (far ? 0.26 : 0.42);
    ctx.drawImage(im, -rx, -ry, BEE_CELL[0], BEE_CELL[1]);
    ctx.restore();
  }
  ctx.restore();
}
function drawBeeSide(P, spin, flap) {
  const im = IMG.bee_parts,
    [cw, ch] = BEE_CELL,
    [hx, hy] = BEE_HIP,
    part = (i, x, y) => ctx.drawImage(im, i * cw, 0, cw, ch, x, y, cw, ch),
    fr = (P.body - 36) * RAD; // 元の絵の胸は 36 度上がっている（左向き）
  const front = fn => {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(fr);
    ctx.translate(-hx, -hy);
    fn();
    ctx.restore();
  };
  const leg = n => {
    const g = BEE_LEGS[n];
    ctx.save();
    ctx.translate(...g.at);
    ctx.rotate((P.legs[n] - g.a) * RAD - fr); // 脚の向きは体の傾きに関係なく決める
    ctx.scale(P.fold, P.fold);
    part(g.i, -g.at[0], -g.at[1]);
    ctx.restore();
  };
  ctx.globalAlpha = 0.95;
  front(() => {
    if (P.wing > 0.02) beeWings(P, spin + 0.5, true);
    ctx.globalAlpha = 0.95;
    leg(0);
    leg(3);
  });
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate((P.tail - 65) * RAD);
  part(1, -hx, -hy);
  ctx.restore();
  front(() => {
    leg(2);
    leg(1);
    part(0, 0, 0);
    if (P.wing < 0.98) {
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - P.wing);
      ctx.translate(...BEE_WING);
      ctx.rotate(flap * 0.38 + (P.tail - 65) * RAD * 0.5 - fr * 0.5);
      ctx.translate(-BEE_WING[0], -BEE_WING[1]);
      ctx.drawImage(IMG.bee_wing, 0, 0, cw, ch);
      ctx.restore();
    }
    if (P.wing > 0.02) beeWings(P, spin, false);
  });
}
/* 正面・後ろ姿。どちらも体が水平に近いので、前後の長さは縮めて描く。羽は左右へ広がるぼけ */
function drawBeeEnd(rear, spin, alpha) {
  ctx.save();
  ctx.translate(12, -8); // 真横の絵の体の真ん中に合わせる
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(5, -12);
      ctx.rotate((-0.62 + 0.62 * (((i + spin) / 4) % 1)) * 1);
      ctx.scale(0.95, 0.55);
      ctx.rotate(-23 * RAD);
      ctx.globalAlpha = alpha * 0.42;
      ctx.drawImage(IMG.bee_wing, -BEE_WING[0], -BEE_WING[1], BEE_CELL[0], BEE_CELL[1]);
      ctx.restore();
    }
  ctx.globalAlpha = alpha * 0.95;
  if (rear) ctx.drawImage(IMG.bee_rear, -27, -21, 54, 40);
  else ctx.drawImage(IMG.bee_front, -27, -27, 54, 56);
  ctx.restore();
}
function drawBee(f, dt, X, Y, s) {
  if (!IMG.bee_parts || !IMG.bee_wing || !IMG.bee_front || !IMG.bee_rear) return;
  const R = Math.random,
    k = BEE_K * f.s * s,
    speed = Math.hypot(...f.v) / f.spec.speed;
  let want,
    flap = 0,
    roll = 0,
    wx = 0,
    turn = false;
  if (f.mode === 'perch') {
    if (f.t < dt * 1.5 || f.sip === undefined) Object.assign(f, { sip: 0.8, wx: 0, wt: 0, gulp: 4 }); // 着いてひと呼吸してから
    f.sip -= dt;
    if (f.sip < -f.gulp) {
      // ひと口（4〜9 秒）ゆっくり吸ったら、花芯の上を少し歩いて次の所へ
      f.sip = 0.8 + R() * 1.4;
      f.gulp = 4 + R() * 5;
      f.wt = (R() - 0.5) * 22;
      if (Math.abs(f.wt - f.wx) > 3) f.face = f.wt > f.wx ? 1 : -1;
    }
    f.wx += Math.max(-13 * dt, Math.min(13 * dt, f.wt - f.wx));
    wx = f.wx;
    const dip = ease(-f.sip / 0.5) * (1 - ease((-f.sip - f.gulp + 0.5) / 0.5)); // 頭を下げて、吸って、上げる
    want = mixPose(BEE_POSE.sit, BEE_POSE.sip, dip);
    want.tail += dip * Math.sin(f.t * 5) * 2.5; // 吸うあいだ、腹が小さく伸び縮みする
    flap = 0.1 * Math.max(0, Math.sin(f.t * 0.9) - 0.6) * Math.sin(f.t * 40); // ときどき羽をふるわせる
  } else {
    want = mixPose(BEE_POSE.slow, BEE_POSE.fast, ease((speed - 0.15) / 0.75));
    if (f.mode === 'land') want = mixPose(want, BEE_POSE.down, ease((70 - f.near) / 45));
    const [vx, vy, vz] = f.v,
      z = Math.abs(vz) / (Math.hypot(vx, vy, vz) + 10);
    // 奥や手前へまっすぐ速く動くときは、後ろ姿か正面に（降りる前には真横へ戻す）
    if (f.turned ? z < 0.6 || vz > 0 !== f.rear : z > 0.86) f.turned = !f.turned;
    if (f.mode === 'land' && f.near < 80) f.turned = false;
    if (f.turned && !f.wide) f.rear = vz > 0;
    turn = f.turned && vz > 0 === f.rear;
    roll = Math.max(-0.16, Math.min(0.16, f.vy / (f.spec.speed * f.s) / 3)) * f.face; // 上り下りで少し傾く
  }
  f.pose = f.pose ? mixPose(f.pose, want, 1 - Math.exp(-dt / 0.14)) : want;
  f.wide = Math.max(0, Math.min(1, (f.wide || 0) + (turn ? dt : -dt) / 0.18));
  f.spin = ((f.spin || 0) + 0.37 + R() * 0.3) % 1; // 羽のぼけの濃い所が、毎コマ少しずれる
  f.side = (f.side ?? f.face) + (f.face - (f.side ?? f.face)) * (1 - Math.exp(-dt / 0.07)); // 向きを変えるときは、くるりと回る
  const w = ease(f.wide),
    sx = Math.abs(f.side) < 0.3 ? 0.3 * Math.sign(f.side || 1) : f.side;
  ctx.save();
  ctx.translate(X(f.x) + wx * k, Y(f.y));
  ctx.rotate(roll);
  ctx.scale(-sx * k, k); // 元の絵は左向き
  if (w < 1) {
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(-BEE_FOOT[0], -BEE_FOOT[1]);
    if (w > 0) (ctx.translate(BEE_HIP[0] * w, 0), ctx.scale(1 - w, 1)); // 体の向きが奥へ回るにつれて、横幅が縮む
    drawBeeSide(f.pose, f.spin, flap);
    ctx.restore();
  }
  ctx.scale(1 / Math.abs(sx), 1); // 向きを変える途中でも、正面・後ろ姿はつぶさない
  if (w > 0.35) drawBeeEnd(f.rear, f.spin, ease((w - 0.35) / 0.4));
  ctx.restore();
}

/* ---------- 左の茎を登るテントウムシ（飾り。作者 12-20） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/ladybug_src.webp）から作る 12 コマ（4 列×3 行）。
   1 段目＝歩く、2 段目＝前の羽（さや）を開く、3 段目＝飛ぶ。どのコマも頭は右上（LB.head の向き）。
   作者が丸で示した 4 本の茎（穂 2 本・つぼみの茎 2 本）の 1 本を選び、根もとから先まで登る。
   先で少し止まり、6 割は羽を開いて飛び立ち、手前や奥を気ままに飛んで（flower_fly.js）空に溶ける。残りは向きを変えて下りて草に消える。
   画面に出すのは 1 匹だけ。いなくなってから 20〜45 秒あける。茎は風で揺れるので（flower_sway.js）、同じだけずらして描く。 */
const LB = { cell: 96, k: 0.17, head: -0.84, c: [46, 47], fly: [50, 38], scMax: 1.6 }; // k＝野原の px / 絵の px。c・fly＝歩く・飛ぶコマの体の真ん中
// 茎の道（野原の座標。根もと → 先）。作者の丸（12-20）の 4 本。絵の茎の暗い線を 4px ごとに拾った点
const STEMS = [
  [
    [12, 326],
    [16, 314],
    [20, 302],
    [24, 290],
    [28, 282],
    [32, 274],
    [35, 266],
    [37, 254],
    [41, 246],
    [46, 240]
  ],
  [
    [36, 330],
    [39, 322],
    [43, 314],
    [49, 308],
    [55, 302],
    [60, 297],
    [67, 293],
    [78, 290]
  ],
  [
    [72, 351],
    [78, 343],
    [81, 333],
    [83, 321],
    [87, 311],
    [89, 301],
    [92, 292]
  ],
  [
    [144, 384],
    [147, 376],
    [151, 368],
    [156, 360],
    [161, 352],
    [167, 344],
    [173, 340],
    [180, 337],
    [185, 336]
  ]
].map(pts => {
  // 角が立たないよう Catmull-Rom でなめらかにして、長さ 0.5px ごとの点に
  const P = i => pts[Math.max(0, Math.min(pts.length - 1, i))],
    dense = [];
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < 12; j++) {
      const t = j / 12,
        [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)],
        f = k =>
          0.5 *
          (2 * b[k] +
            (-a[k] + c[k]) * t +
            (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
            (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t * t * t);
      dense.push([f(0), f(1)]);
    }
  dense.push(pts[pts.length - 1]);
  const L = [0];
  for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  return { dense, L, len: L[L.length - 1] };
});
function stemAt(S, u) {
  const { dense, L } = S;
  let i = 1;
  while (i < L.length - 1 && L[i] < u) i++;
  const a = dense[i - 1],
    b = dense[i],
    t = Math.max(0, Math.min(1, (u - L[i - 1]) / (L[i] - L[i - 1] || 1)));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
}
const STEM_OF = ['ear_a', 'ear_b', 'bud_o', 'bud_p'].map(n => BY[n]); // STEMS の茎の、揺れる絵
const BUG_S = 0.9, // 茎にいるときの奥行きの大きさ
  BUG_FLY = { speed: 95, tau: 0.35, jit: 0.45, fly: [99, 99], perch: [1, 1], s: [0.3, BUG_S * LB.scMax] };
const bug = { mode: 'wait', wait: 5 + Math.random() * 5 };
function bugStart(i) {
  i ??= Math.floor(Math.random() * STEMS.length);
  for (let n = 1; n < STEMS.length && (FL.dragon.spot === TIPS[i].n || FL.damsel.spot === 'st:' + STEM_OF[i].n); n++)
    i = (i + 1) % STEMS.length; // トンボが先にいる茎は登らない
  const S = STEMS[i];
  Object.assign(bug, { mode: 'climb', S, u: 0, t: 0, go: 1.5 + Math.random() * 2, a: 0, walked: 0, sc: 1 }); // sc＝前に飛んだときの大きさを戻す（残ると茎を登る虫が大きく描かれていた。12-21）
  // 左右の向き（頭の向きに近いほう）は登り始めに 1 度だけ決める
  const [, , ang] = stemAt(S, S.len / 2);
  bug.mir = Math.abs(angDiff(ang, LB.head)) <= Math.abs(angDiff(ang, Math.PI - LB.head)) ? 1 : -1;
}
function drawBug(fr, x, y, ang, mir, alpha, k) {
  const [ax, ay] = fr >= 8 ? LB.fly : LB.c,
    head = mir > 0 ? LB.head : Math.PI - LB.head;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angDiff(ang, head));
  ctx.scale(mir * k, k);
  ctx.globalAlpha = alpha;
  ctx.drawImage(IMG.ladybug, (fr % 4) * LB.cell, Math.floor(fr / 4) * LB.cell, LB.cell, LB.cell, -ax, -ay, LB.cell, LB.cell);
  ctx.restore();
}
function ladybug(s, dt, X, Y, env) {
  if (!IMG.ladybug) return;
  const R = Math.random;
  if (bug.mode === 'wait') {
    bug.wait -= dt;
    if (bug.wait <= 0) bugStart();
    return;
  }
  bug.t += dt;
  const S = bug.S;
  let fr = 0,
    walking = false;
  if (bug.mode === 'climb' || bug.mode === 'down') {
    // 歩いては止まる（1.5〜3.5 秒歩いて 0.4〜1.8 秒止まる）
    bug.go -= dt;
    if (bug.go <= 0 && bug.rest === undefined) bug.rest = 0.4 + R() * 1.4;
    if (bug.go <= 0 && (bug.rest -= dt) <= 0) {
      bug.go = 1.5 + R() * 2;
      bug.rest = undefined;
    }
    walking = bug.go > 0;
    const v = walking ? 3.2 : 0; // 野原の px/秒
    bug.u += (bug.mode === 'climb' ? 1 : -1) * v * dt;
    bug.walked += v * dt;
    bug.a = Math.min(1, bug.a + dt / 1.5); // 草から出てくる
    if (bug.mode === 'climb' && bug.u >= S.len) {
      bug.u = S.len;
      Object.assign(bug, { mode: 'top', t: 0, stay: 1.5 + R() * 2.5 });
    } else if (bug.mode === 'down') {
      if (bug.u < S.len * 0.35) bug.a = Math.max(0, Math.min(bug.a, bug.u / (S.len * 0.35))); // 下りながら草に消える
      if (bug.u <= 0 || bug.a <= 0) Object.assign(bug, { mode: 'wait', wait: 20 + R() * 25 });
    }
    fr = walking ? Math.floor(bug.walked / 0.7) % 4 : 0;
  } else if (bug.mode === 'top' && bug.t >= bug.stay) {
    if (R() < 0.6) Object.assign(bug, { mode: 'open', t: 0 });
    else {
      Object.assign(bug, { mode: 'down', t: 0, go: 1 + R() });
      const [, , ang] = stemAt(S, S.len / 2),
        back = ang + Math.PI;
      bug.mir = Math.abs(angDiff(back, LB.head)) <= Math.abs(angDiff(back, Math.PI - LB.head)) ? 1 : -1;
    }
  }
  if (bug.mode === 'wait') return;
  const [mx, my, tang] = stemAt(S, bug.u),
    k = LB.k * s;
  const nx = mx + swayAt(STEM_OF[STEMS.indexOf(S)], my),
    x = X(nx),
    y = Y(my);
  let ang = bug.mode === 'down' ? tang + Math.PI : tang;
  if (bug.mode === 'open') {
    fr = 4 + Math.min(3, Math.floor(bug.t / 0.18)); // さやを開いて、下の羽を出す
    if (bug.t >= 0.9) {
      bugFly(nx, my);
    }
  }
  if (bug.mode === 'fly') {
    // 手前や奥へ気ままに飛び、しばらくして空に溶ける
    const f = bug.f;
    f.spec.speed = 20 + 75 * Math.min(1, bug.t / 1.6); // ゆっくり浮いてから速く
    stepFlier(f, dt, env);
    bug.sc = f.s / BUG_S;
    bug.dir += angDiff(Math.atan2(f.vy, f.vx), bug.dir) * (1 - Math.exp(-dt / 0.25));
    bug.mir = Math.cos(bug.dir) >= 0 ? 1 : -1;
    bug.a = Math.max(0, Math.min(1, (bug.stay - bug.t) / 1.5));
    if (bug.a <= 0) {
      Object.assign(bug, { mode: 'wait', wait: 20 + R() * 25, sc: 1 });
      return;
    }
    fr = 8 + (Math.floor(bug.t * 24) % 4);
    return { x: f.x, y: f.y, s: f.s, size: 9, draw: () => drawBug(fr, X(f.x), Y(f.y), bug.dir, bug.mir, 0.95 * bug.a, k * bug.sc) };
  }
  return { x: nx, y: my, s: 9, size: 1, draw: () => drawBug(fr, x, y, ang, bug.mir, 0.95 * bug.a, k) }; // 茎を歩く間は、いちばん手前
}
function bugFly(x, y) {
  const f = makeFlier('bug', { ...BUG_FLY });
  Object.assign(f, { p: toWorld(x, y, BUG_S), v: [0, -20, 0], x, y, s: BUG_S });
  Object.assign(bug, { mode: 'fly', t: 0, f, sc: 1, dir: -1.2, stay: 7 + Math.random() * 7 });
}

/* ---------- アゲハチョウ（飾り。作者 12-20、手前と奥を飛ぶのは 12-22） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/swallowtail_src.webp）から作る 12 コマ（右向き。羽の開き方がいろいろ）。
   ひらひらと飛び回り、ときどき花にとまって蜜を吸う。とまっている間は羽をたたみ、ときどきゆっくり開いて閉じる。 */
const SW = {
  cell: 128,
  k: 0.43, // s＝1 のときの、野原の px / 絵の px
  // コマごとの胸の場所（絵の px）。コマで体の位置がずれているので、これでそろえる
  c: [
    [90, 90],
    [90, 82],
    [90, 76],
    [85, 67],
    [90, 63],
    [89, 70],
    [80, 57],
    [81, 56],
    [84, 61],
    [87, 67],
    [88, 76],
    [82, 82]
  ],
  foot: [2, 17] // 胸から脚の先まで
};
const SW_FLAP = [2, 5, 6, 4, 3, 7, 4, 8, 5], // 羽ばたき 1 回（上 → 開く → 水平 → 打ち下ろし → 戻る）
  SW_OPEN = [0, 11, 10, 1, 9, 2]; // とまっているときの開き（たたむ → 大きく開く）
function drawSwallow(f, dt, X, Y, s) {
  if (!IMG.swallowtail) return;
  const R = Math.random,
    k = SW.k * f.s * s;
  let fr,
    tilt = 0,
    bob = 0,
    foot = 0;
  if (f.mode === 'perch') {
    // 蜜を吸う：ほとんどたたんだまま、ときどきゆっくり開いて閉じる
    if (f.t < dt * 1.5) Object.assign(f, { open: 0.3, opT: 1.5, want: 0 });
    f.opT -= dt;
    if (f.opT <= 0) {
      f.opT = 2.5 + R() * 4;
      f.want = R() < 0.55 ? 0.4 + R() * 0.6 : 0;
    }
    f.open += (f.want - f.open) * (1 - Math.exp(-dt / 0.6));
    fr = SW_OPEN[Math.round(f.open * (SW_OPEN.length - 1))];
    bob = Math.sin(f.t * 2.2) * 0.7; // 口を伸ばして、ほんの少し上下
    foot = 1;
  } else {
    // ときどき羽を開いたまま滑る
    if (f.glide > 0) f.glide -= dt;
    else if (f.mode === 'fly' && R() < dt * 0.25) f.glide = 0.3 + R() * 0.5;
    const gl = f.glide > 0;
    if (!gl) f.beat = (f.beat || 0) + dt * 3.2; // 1 秒に約 3 回（アゲハはモンシロチョウよりゆったり）
    const u = (f.beat || 0) % 1;
    fr = gl ? 8 : SW_FLAP[Math.floor(u * SW_FLAP.length)];
    bob = gl ? 0 : flapLift(u * 6.283, 22);
    tilt = lean(f, 0.3) * 0.5;
  }
  f.foot = (f.foot || 0) + (foot - (f.foot || 0)) * (1 - Math.exp(-dt / 0.12)); // とまるときは脚の先を花に
  const [ax, ay] = SW.c[fr];
  ctx.save();
  ctx.translate(X(f.x) - SW.foot[0] * k * f.face * f.foot, Y(f.y) + bob * f.s * s - SW.foot[1] * k * f.foot);
  ctx.rotate(tilt * f.face);
  ctx.scale(f.face * k, k);
  ctx.globalAlpha = 0.95;
  ctx.drawImage(IMG.swallowtail, (fr % 4) * SW.cell, Math.floor(fr / 4) * SW.cell, SW.cell, SW.cell, -ax, -ay, SW.cell, SW.cell);
  ctx.restore();
}

/* ---------- クマバチ（飾り。作者 12-20、手前と奥を飛ぶのは 12-22） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/carpenter_src.webp）から作る 12 コマ（右向き）。
   1 段目＝とまっている（0・1 は羽をたたむ、2・3 は飛び立つ前に羽を上げる）、2・3 段目＝飛ぶ（羽の位置がいろいろ）。
   クマバチらしく、すっと飛んでは空中で止まり（ホバリング。ときどき向きを変える）、また次の場所へ。ときどき花にとまって蜜を吸う。
   羽ばたきは速すぎて見えないので、毎コマ羽のコマを選び直す。 */
const CB = {
  cell: 96,
  k: 0.31, // s＝1 のときの、野原の px / 絵の px
  // コマごとの胸の場所（絵の px）
  c: [
    [63, 53],
    [64, 53],
    [58, 50],
    [59, 45],
    [63, 41],
    [61, 37],
    [61, 37],
    [59, 34],
    [63, 38],
    [64, 41],
    [58, 41],
    [59, 38]
  ],
  foot: 25 // 胸から脚の先まで（とまっているコマ）
};
const CB_BUZZ = [4, 6, 9, 7, 10, 9, 6, 5, 8, 11]; // 飛ぶコマ（羽の上 → 下 → 上）
function drawCarpenter(f, dt, X, Y, s) {
  if (!IMG.carpenter) return;
  const R = Math.random,
    k = CB.k * f.s * s;
  let fr, tilt;
  if (f.mode === 'perch') {
    // 蜜を吸う：羽はたたんだまま（ときどき少し動かす）。飛ぶ前に羽を上げる
    fr = f.t > f.dur - 0.35 ? (f.t > f.dur - 0.17 ? 3 : 2) : Math.floor(f.t / 1.7) % 5 === 4 ? 1 : 0;
    tilt = Math.sin(f.t * 1.9) * 0.05;
  } else {
    if (f.mode === 'hover' && R() < dt * 0.5) f.face = -f.face; // 止まっている間、ときどき向きを変える
    fr = CB_BUZZ[(f.buzz = ((f.buzz || 0) + 1 + Math.floor(R() * 3)) % CB_BUZZ.length)];
    tilt = Math.min(1, Math.abs(f.vx) / (f.spec.speed * f.s)) * 0.2; // 速く飛ぶほど前のめり
  }
  f.foot = (f.foot || 0) + ((f.mode === 'perch' ? 1 : 0) - (f.foot || 0)) * (1 - Math.exp(-dt / 0.12));
  const [ax, ay] = CB.c[fr];
  ctx.save();
  ctx.translate(X(f.x), Y(f.y) - CB.foot * k * f.foot);
  ctx.rotate(tilt * f.face);
  ctx.scale(f.face * k, k);
  ctx.globalAlpha = 0.95;
  ctx.drawImage(IMG.carpenter, (fr % 4) * CB.cell, Math.floor(fr / 4) * CB.cell, CB.cell, CB.cell, -ax, -ay, CB.cell, CB.cell);
  ctx.restore();
}

/* ---------- 赤とんぼ（飾り。作者 12-23） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/dragonfly_fly_src.webp・dragonfly_src.webp）から作る 5 コマ（右向き。0〜3＝飛ぶ、4＝とまる）。
   すっと飛んでは空中で止まり、草の穂・つぼみの先（左の 4 本の茎。テントウムシが登る茎と同じ）か、背の高い花の先にとまる。
   とまる絵の脚は斜めの葉をつかむ形なので、茎の先では、その茎の傾きに脚の並びを合わせて体ごと回す。 */
const DF = {
  cell: 160,
  k: 0.3, // s＝1 のときの、野原の px / 絵の px（目から尾の先まで 127px → 約 38px）
  c: [104, 88], // 胸の場所（どのコマも同じ。絵の px）
  foot: [133, 121], // とまるコマの、脚の並びの真ん中
  grip: -0.66 // とまるコマの、脚の並び（つかむ葉）の傾き
};
const DF_FLAP = [0, 3, 2, 1, 2, 3];
const TIPS = STEMS.map((S, i) => ({ n: 'tip' + i, on: STEM_OF[i], at: stemAt(S, S.len - 5) }));
const DF_SEAT = /^(cos|scab|umb|yar|lav)/; // 茎の先のほかに、とまる花
/* 赤とんぼのとまる所（今の場所。view＝見えている野原） */
function dragonSpots(view, spots) {
  const tips = TIPS.map(q => ({ n: q.n, x: q.at[0] + swayAt(q.on, q.at[1]), y: q.at[1], s: BUG_S }));
  return [...tips.filter(q => q.x > view[0] + 38 && q.y > view[1] + 20), ...spots.filter(q => DF_SEAT.test(q.n))];
}
/* その茎にテントウムシがいるか */
const bugOn = n => {
  if (!bug.S || ['wait', 'fly'].includes(bug.mode)) return false;
  const i = STEMS.indexOf(bug.S);
  return n === TIPS[i].n || n === 'st:' + STEM_OF[i].n;
};
/* 降りるときは、花に近づくにつれて、体の基準を胸から脚の先へ移す（0〜1） */
const footing = (f, dt) =>
  (f.foot =
    (f.foot || 0) + ((f.mode === 'perch' || (f.mode === 'land' && f.near < 12) ? 1 : 0) - (f.foot || 0)) * (1 - Math.exp(-dt / 0.12)));
function drawDragon(f, dt, X, Y, s) {
  if (!IMG.dragonfly) return;
  const R = Math.random,
    k = DF.k * f.s * s,
    sit = f.mode === 'perch';
  let fr = 4,
    rot;
  if (sit) {
    const tip = TIPS.find(q => q.n === f.spot);
    if (tip) f.face = 1; // 4 本とも先が右を向くので、頭を先のほうへ
    rot = (tip ? tip.at[2] - DF.grip : 0.2) + Math.sin(f.t * 1.3) * 0.012;
  } else {
    // 羽ばたいては、羽を止めてすべる
    if (f.glide > 0) f.glide -= dt;
    else if (f.mode === 'fly' && R() < dt * 0.7) f.glide = 0.3 + R() * 0.7;
    if (!(f.glide > 0)) f.beat = (f.beat || 0) + dt * 26;
    fr = f.glide > 0 ? 3 : DF_FLAP[Math.floor(f.beat || 0) % DF_FLAP.length];
    if (f.mode === 'hover' && R() < dt * 0.4) f.face = -f.face;
    rot = lean(f, 0.35) * 0.5;
  }
  const [ax, ay] = sit ? DF.foot : DF.c,
    e = footing(f, dt) * (sit ? 0 : k);
  ctx.save();
  ctx.translate(X(f.x) - (DF.foot[0] - DF.c[0]) * e * f.face, Y(f.y) - (DF.foot[1] - DF.c[1]) * e);
  ctx.rotate(rot * f.face);
  ctx.scale(f.face * k, k);
  ctx.globalAlpha = 0.96;
  ctx.drawImage(IMG.dragonfly, fr * DF.cell, 0, DF.cell, DF.cell, -ax, -ay, DF.cell, DF.cell);
  ctx.restore();
}

/* ---------- ベニシジミ（飾り。作者 12-23） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/copper_src.webp）から作る 7 コマ（右向き。0〜3＝飛ぶ、4＝羽を閉じてとまる、5＝半分開く、6＝上から見て全開）。
   小さな羽を細かく打って、ちらちらと飛ぶ。とまると、羽を閉じたり半分開いたり。3 回に 1 回は、羽をいっぱいに広げて日なたぼっこ。 */
const CP = {
  cell: 128,
  k: 0.25, // s＝1 のときの、野原の px / 絵の px
  c: [63, 66], // 飛ぶコマの胸
  // とまる 3 コマの、花に着く点
  foot: [
    [63, 85],
    [63, 85],
    [64, 84]
  ]
};
const CP_FLAP = [0, 3, 2, 1, 2, 3];
function drawCopper(f, dt, X, Y, s) {
  if (!IMG.copper) return;
  const R = Math.random,
    k = CP.k * f.s * s,
    sit = f.mode === 'perch';
  let fr,
    bob = 0,
    rot,
    at = CP.c;
  if (sit) {
    if (f.sat !== f.spot) Object.assign(f, { sat: f.spot, bask: R() < 0.33, half: false, opT: 1 + R() * 2 });
    if ((f.opT -= dt) <= 0) Object.assign(f, { half: !f.half, opT: f.half ? 2 + R() * 4 : 0.6 + R() * 2.4 });
    fr = f.bask ? 6 : f.half ? 5 : 4;
    at = CP.foot[fr - 4];
    rot = Math.sin(f.t * 1.7) * 0.02;
  } else {
    f.sat = null;
    if (f.glide > 0) f.glide -= dt;
    else if (f.mode === 'fly' && R() < dt * 0.3) f.glide = 0.12 + R() * 0.25;
    if (!(f.glide > 0)) f.beat = (f.beat || 0) + dt * 6; // 見た目の羽ばたきは 1 秒に 6 回（モンシロチョウと同じく、本物より遅く）
    const u = (f.beat || 0) % 1;
    fr = CP_FLAP[Math.floor(u * CP_FLAP.length)];
    bob = flapLift(u * 6.283, 13);
    rot = lean(f, 0.35) * 0.5;
  }
  const e = footing(f, dt) * (sit ? 0 : k);
  ctx.save();
  ctx.translate(X(f.x), Y(f.y) + bob * f.s * s - (CP.foot[0][1] - CP.c[1]) * e);
  ctx.rotate(rot * f.face);
  ctx.scale(f.face * k, k);
  ctx.globalAlpha = 0.96;
  ctx.drawImage(IMG.copper, fr * CP.cell, 0, CP.cell, CP.cell, -at[0], -at[1], CP.cell, CP.cell);
  ctx.restore();
}

/* ---------- キイトトンボ（飾り。作者 12-23） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/damsel_fly_src.webp・damsel_src.webp）から作る 7 コマ（右向き。0〜5＝飛ぶ、6＝茎につかまる）。
   草のあいだを低くゆっくり飛び、花にはとまらず、花や穂の茎に横からつかまる（羽は閉じる）。茎の傾きに合わせて体ごと回す。 */
const DM = {
  cell: 160,
  k: 0.29, // s＝1 のときの、野原の px / 絵の px（目から尾の先まで 117px → 約 34px）
  c: [112, 80], // 飛ぶコマの胸
  foot: [140, 47], // つかまるコマの、脚の先の真ん中
  grip: -1.337 // つかまるコマの、茎の傾き
};
const DM_FLAP = [0, 3, 4, 5, 1, 2, 2, 1, 5, 4];
/* つかまる茎: 首から根もとまでが 30px より長い花（首の少し下）と、左の 4 本の茎（根もとから 7 割の所） */
const DM_SEATS = [
  ...ORDERED.filter(o => !o.plant && o.root[1] - o.neck[1] >= 30 && o.s >= 0.45).map(o => {
    const at = [0, 1].map(i => o.neck[i] + (o.root[i] - o.neck[i]) * 0.35);
    return { n: 'st:' + o.n, o, at, a: Math.atan2(o.neck[1] - o.root[1], o.neck[0] - o.root[0]), s: o.s };
  }),
  ...STEMS.map((S, i) => {
    const [x, y, a] = stemAt(S, S.len * 0.7);
    return { n: 'st:' + STEM_OF[i].n, o: STEM_OF[i], at: [x, y], a, s: BUG_S };
  })
];
function damselSpots(view) {
  return DM_SEATS.map(q => ({ n: q.n, x: q.at[0] + swayAt(q.o, q.at[1]), y: q.at[1], s: q.s })).filter(
    q => q.x > view[0] + 24 && q.x < view[2] - 24 && q.y > view[1] + 24 && q.y < view[3] - 24
  );
}
function drawDamsel(f, dt, X, Y, s) {
  if (!IMG.damsel) return;
  const k = DM.k * f.s * s,
    sit = f.mode === 'perch';
  let fr = 6,
    rot;
  if (sit) {
    const q = DM_SEATS.find(q => q.n === f.spot),
      a = q ? q.a : DM.grip;
    rot = Math.max(-0.95, Math.min(0.95, (f.face > 0 ? a : -Math.PI - a) - DM.grip)) + Math.sin(f.t * 1.1) * 0.012;
  } else {
    f.beat = (f.beat || 0) + dt * (f.mode === 'hover' ? 30 : 36);
    fr = DM_FLAP[Math.floor(f.beat) % DM_FLAP.length];
    rot = lean(f, 0.3) * 0.4;
  }
  const [ax, ay] = sit ? DM.foot : DM.c,
    e = footing(f, dt) * (sit ? 0 : k);
  ctx.save();
  ctx.translate(X(f.x) - (DM.foot[0] - DM.c[0]) * e * f.face, Y(f.y) - (DM.foot[1] - DM.c[1]) * e);
  ctx.rotate(rot * f.face);
  ctx.scale(f.face * k, k);
  ctx.globalAlpha = 0.96;
  ctx.drawImage(IMG.damsel, fr * DM.cell, 0, DM.cell, DM.cell, -ax, -ay, DM.cell, DM.cell);
  ctx.restore();
}

/* ---------- オオスカシバ（飾り。作者 12-23） ----------
   絵は tools/flower_insect_cut.py が見本（design/flower/hawkmoth_src.webp）から作る 4 コマ（右向き。どれも飛ぶ。口は消してある）。
   花にはとまらない。花の斜め上に浮かんだまま、長い口をのばして蜜を吸う（口はここで線で描く）。羽ばたきは速すぎて見えないので、毎コマ羽のコマを選び直す。 */
const HM = {
  cell: 152,
  k: 0.28, // s＝1 のときの、野原の px / 絵の px
  c: [76, 89], // 胸
  mouth: [116, 76], // 口の付け根
  away: [-9, -11] // 蜜を吸うとき、口の付け根が花の真ん中からどれだけ離れるか（右向き。野原の px）
};
const HM_BUZZ = [0, 2, 3, 1];
function drawMoth(f, dt, X, Y, s) {
  if (!IMG.hawkmoth) return;
  const k = HM.k * f.s * s,
    u = f.s * s,
    sip = f.mode === 'perch' || (f.mode === 'land' && f.near < 14);
  f.sip = (f.sip || 0) + ((sip ? 1 : 0) - (f.sip || 0)) * (1 - Math.exp(-dt / 0.3)); // 1＝花の前で口をのばしている
  if (f.mode === 'hover' && Math.random() < dt * 0.5) f.face = -f.face;
  const fr = HM_BUZZ[(f.buzz = ((f.buzz || 0) + 1 + Math.floor(Math.random() * 2)) % 4)],
    e = f.sip,
    t = f.clock,
    // 花の前でも、体は小さく揺れ続ける（口の先は花から離れない）
    dx = ((HM.away[0] + Math.sin(t * 1.7) * 1.1) * u + (HM.c[0] - HM.mouth[0]) * k) * e * f.face,
    dy = ((HM.away[1] + Math.sin(t * 2.9) * 0.9) * u + (HM.c[1] - HM.mouth[1]) * k) * e,
    x = X(f.x) + dx,
    y = Y(f.y) + dy,
    rot = lean(f, 0.3) * 0.4 * (1 - e);
  if (e > 0.05) {
    const mx = x + (HM.mouth[0] - HM.c[0]) * k * f.face,
      my = y + (HM.mouth[1] - HM.c[1]) * k,
      tx = mx + (X(f.x) - mx) * e,
      ty = my + (Y(f.y) - my) * e;
    ctx.save();
    ctx.strokeStyle = 'rgba(58,44,30,.9)';
    ctx.lineWidth = Math.max(0.7, 0.55 * u);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.quadraticCurveTo(mx + (tx - mx) * 0.75, my + (ty - my) * 0.15, tx, ty);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot * f.face);
  ctx.scale(f.face * k, k);
  ctx.globalAlpha = 0.96;
  ctx.drawImage(IMG.hawkmoth, fr * HM.cell, 0, HM.cell, HM.cell, -HM.c[0], -HM.c[1], HM.cell, HM.cell);
  ctx.restore();
}
/* [描く関数, s＝1 のときの体の半分の大きさ（野原の px。どの花の後ろを通るかと、描く範囲を決めるのに使う）, なじませの tone] */
const DRAWN = {
  bee: [drawBee, 14, [0.86, 0.84, 1.08]],
  white0: [drawWhite, 18, [0.92, 0.92, 1.05]],
  white1: [drawWhite, 18, [0.92, 0.92, 1.05]],
  swallow: [drawSwallow, 28, [0.88, 1.06, 1.08]], // 黒い筋が目立ちすぎないよう淡く、黄色は残す
  carpenter: [drawCarpenter, 15, [0.88, 0.94, 1.08]],
  dragon: [drawDragon, 22, [0.92, 0.96, 1.06]],
  copper: [drawCopper, 13, [0.9, 0.94, 1.06]],
  damsel: [drawDamsel, 20, [0.94, 0.98, 1.08]],
  moth: [drawMoth, 20, [0.95, 1.08, 1.14]] // 体の緑と赤い帯が灰色に沈まないよう、鮮やかさは残す
};

if (typeof window !== 'undefined')
  window._debugInsect = {
    bug: i => bugStart(i), // テントウムシをすぐ i 番の茎に
    top: () => bug.S && Object.assign(bug, { u: bug.S.len - 1 }), // 先の近くへ
    fly: () => {
      bug.S ||= STEMS[0];
      bugFly(150, 330);
    }, // テントウムシをすぐ飛ばす
    go: (who, n) => sendTo(FL[who], BY[n]), // 虫（bee・white0・white1・swallow・carpenter・dragon・copper・moth）を花 n（cos0・dai_f など）へ
    tip: i => sendTo(FL.dragon, TIPS[i]), // 赤とんぼを左の茎の先 i（0〜3）へ
    stem: n => sendTo(FL.damsel, { n: 'st:' + n }), // キイトトンボを花・穂 n の茎へ
    put: (who, x, y, s) => Object.assign(FL[who], { p: toWorld(x, y, s), v: [0, 0, 0], mode: 'fly', t: 0, spot: null, goal: null }), // その場所・大きさに置く
    state: () => ({
      bug: [bug.mode, bug.sc],
      ...Object.fromEntries(Object.entries(FL).map(([n, f]) => [n, [f.mode, f.spot, Math.round(f.x), Math.round(f.y), +f.s.toFixed(2)]]))
    })
  };

const ORDER = [0, 1, 4, 2, 3, 5]; // プロセスが入る順（大きい花から）

const pick = topPicker(6),
  spot = pidSpots(),
  SLOT = new Map(), // pid → { k（花の番号）, e（0〜1 入り具合）, lift（ならした CPU） }
  st = { wind: 1 };

function d07(w, h, now, dt) {
  pal();
  const BG = IMG.sway_bg;
  if (!BG || !IMG.sway) return notReady(w, h, 'sway_bg', 'sway');
  const dts = Math.min(0.1, dt);
  // 絵を窓いっぱいに（はみ出した端は切る）。下の野原を多めに残すよう、縦は下寄せ
  const s = Math.max(w / MW, h / MH),
    ox = (w - MW * s) / 2,
    oy = Math.min(0, (h - MH * s) * 0.8),
    X = x => ox + x * s,
    Y = y => oy + y * s;
  ctx.drawImage(BG, ox, oy, MW * s, MH * s);
  wagon(IMG.wagon, IMG.wagon_walk, IMG.road_grass, w, h, s, dts, X, Y); // 奥の道を行き来する幌馬車（飾り）

  // 風＝処理の切り替え/s のふだんとの比（ゆっくり寄せる）
  const kr = kernelRate() || 1,
    want = Math.min(2.4, 0.3 + 0.6 * kr);
  st.wind += (want - st.wind) * (1 - Math.exp(-dts / 3));

  // ---- プロセスを花に入れる（上位に入ると空いた花へ、外れると花を空ける） ----
  const { all, top, topSet } = pick(now),
    byPid = new Map(all.map(p => [p.o.pid, p])),
    at = new Map();
  for (const p of top)
    if (p && !SLOT.has(p.o.pid)) {
      const used = new Set([...SLOT.values()].map(v => v.k)),
        k = ORDER.find(k => !used.has(k));
      if (k !== undefined) SLOT.set(p.o.pid, { k, e: 0, lift: 0 });
    }
  const onF = {};
  for (const [pid, I] of SLOT) {
    const p = byPid.get(pid),
      up = topSet.has(pid) && p && !p.dead;
    I.e = Math.max(0, Math.min(1, I.e + (up ? dts / 1.5 : -dts / 1.5)));
    if (p) I.lift += (Math.min(1, (+p.o.cpu || 0) / 25) - I.lift) * (1 - Math.exp(-dts / 2));
    if (I.e <= 0 && !up) SLOT.delete(pid);
    else onF[I.k] = { p, I };
  }

  // ---- 花を 1 輪ずつ揺らし、虫を奥行きの順に間へ入れて描く ----
  const liftOf = {};
  for (const k in onF) liftOf[SWAY[k][3]] = onF[k].I.lift * onF[k].I.e;
  stepSway(now, dts, st.wind, n => liftOf[n] || 0);
  for (const k in onF) {
    // プロセスの場所（花が窓の外に出ても、札と輪が消えないよう窓の中へ寄せる）
    const { p, I } = onF[k],
      [hx, hy, , n] = SWAY[k];
    if (p && I.e > 0.3) at.set(p.o.pid, [Math.max(8, Math.min(w - 8, X(hx + BY[n].d))), Math.max(8, Math.min(h - 8, Y(hy)))]);
  }
  const view = [Math.max(0, -ox / s), Math.max(0, -oy / s), Math.min(MW, (w - ox) / s), Math.min(MH, (h - oy) / s)], // 見えている野原
    spots = LANDS.map(o => {
      const [x, y] = landAt(o);
      return { n: o.n, x, y, s: o.s };
    }).filter(q => q.x > view[0] + 8 && q.x < view[2] - 8 && q.y > view[1] + 8 && q.y < view[3] - 8),
    seats = { dragon: dragonSpots(view, spots), damsel: damselSpots(view) }, // トンボは、花のほかに茎にもとまる
    under = q => !!q && !!st.fits && !st.fits.free(X(q.x) - 9, Y(q.y) - 9, X(q.x) + 9, Y(q.y) + 9), // 札・ボタン・原因の輪の下（前のコマの場所で見る）
    env = {
      view,
      spots,
      busy: (n, me) => spotBusy(n, me) || bugOn(n) || under((seats[me.name] || spots).find(q => q.n === n)),
      crowd: Object.values(FL).filter(f => f.mode !== 'away').length,
      most: CROWD
    },
    bugs = [];
  for (const n in FL) {
    const f = stepFlier(FL[n], dts, seats[n] ? { ...env, spots: seats[n] } : env),
      [draw, size, tone] = DRAWN[n],
      bob = airBob(f, dts) * s;
    env.crowd = Object.values(FL).filter(q => q.mode !== 'away').length;
    if (f.mode === 'away') continue; // 窓の外
    bugs.push({
      x: f.x,
      y: f.y,
      s: f.s,
      size,
      on: f.mode === 'perch' ? f.spot : null,
      draw: () => soft(f, tone, size * 2.3 * f.s * s + 6, X(f.x), Y(f.y), bob, () => draw(f, dts, X, Y, s))
    });
  }
  const lb = ladybug(s, dts, X, Y, env); // 左の茎を登るテントウムシ
  if (lb) {
    const at = { s: BUG_S * bug.sc },
      d = lb.draw,
      bob = bug.mode === 'fly' ? airBob(bug.f, dts) * s : 0; // 茎を歩く間はゆれない
    bugs.push({ ...lb, draw: () => soft(at, [0.86, 0.86, 1.04], 16 * bug.sc * s + 4, X(lb.x), Y(lb.y), bob, d) });
  }
  // デイジーにとまるチョウ（飾り）
  const pb = BY[PERCH_ON],
    px = PERCH[0] + pb.d;
  bugs.push({
    x: px,
    y: PERCH[1] - 12,
    s: pb.s,
    size: 18,
    on: PERCH_ON,
    draw: () => soft({ s: 0.9 }, [0.86, 0.87, 1.09], 36 * s, X(px), Y(PERCH[1] - 10), 0, () => perchBF(X, Y, s, now))
  });
  drawAll(IMG.sway, bugs, s, ox, oy, w, h);
  // ---- 光の粒（ほかのプロセス）。野原の上に散らし、風で少しゆれる ----
  const kW = Math.round(w) + 'x' + Math.round(h);
  ctx.save();
  for (const p of all) {
    const I = SLOT.get(p.o.pid);
    if (I && I.e > 0.3) continue;
    const [sx, sy, sp0] = spot(p.o.pid, kW, r => {
        const v = Math.pow(r(), 1.3); // 奥（地平線の近く）ほど多く
        return [10 + r() * (MW - 20), 322 + v * (MH - 334), r() * 6.283];
      }),
      x = X(sx) + Math.sin(now * 0.8 + sp0) * st.wind * 1.5,
      y = Y(sy) + (1 - p.fade) * 3,
      dep = (sy - 310) / (MH - 310),
      rr = Math.max(0.8, (0.6 + 2.2 * Math.sqrt(Math.min(2500, Math.max(0, +p.o.mem || 0)) / 1500)) * (0.5 + dep) * s),
      cpu = Math.min(1, (+p.o.cpu || 0) / 10),
      col = p.dead ? C.crit : p.fresh ? C.warn : null,
      a = (col ? 0.95 : 0.34 + 0.6 * cpu) * p.fade;
    if (x < -4 || x > w + 4 || y < -4 || y > h + 4) continue;
    at.set(p.o.pid, [x, y]);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, rr * 2.4);
    gr.addColorStop(0, rgba(col || '#fff7df', a));
    gr.addColorStop(0.45, rgba(col || '#f8ecc4', a * 0.5));
    gr.addColorStop(1, rgba(col || '#f8ecc4', 0));
    ctx.fillStyle = gr;
    ctx.fillRect(x - rr * 2.4, y - rr * 2.4, rr * 4.8, rr * 4.8);
  }
  ctx.restore();

  // 広い雲の影が野原を横切る。地平線から下だけに、端をぼかした影を重ねる
  const shadeX = X(((now * 22) % (MW + 630)) - 315),
    shade = ctx.createRadialGradient(shadeX, Y(585), 0, shadeX, Y(585), 275 * s);
  shade.addColorStop(0, 'rgba(45,55,76,0.18)');
  shade.addColorStop(0.55, 'rgba(45,55,76,0.12)');
  shade.addColorStop(1, 'rgba(45,55,76,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, Math.max(0, Y(310)), w, h);

  // プロセスの入った花の印（細い輪。起動＝橙、終了＝赤）
  ctx.save();
  for (const k in onF) {
    const { p, I } = onF[k];
    if (!p || I.e <= 0.05) continue;
    const [hx, hy, r, n] = SWAY[k],
      col = p.dead ? C.crit : p.fresh ? C.warn : '#ffffff';
    ctx.setLineDash([]); // 実測なので実線（設計原則1）
    ctx.beginPath();
    ctx.arc(X(hx + BY[n].d), Y(hy), r * 1.15 * s, 0, 6.283);
    // 明るい花や雲の上でも輪がとぎれて見えないよう、下に暗い線を淡く敷く
    ctx.strokeStyle = `rgba(40,26,62,${0.26 * I.e})`;
    ctx.lineWidth = p.dead || p.fresh ? 4.2 : 3.4;
    ctx.stroke();
    ctx.strokeStyle = rgba(col, (p.dead || p.fresh ? 0.95 : 0.78) * I.e);
    ctx.lineWidth = p.dead || p.fresh ? 2.2 : 1.6;
    ctx.stroke();
  }
  ctx.restore();

  // ---- CPU・凡例・札・通信先（ここから上には、絵を描かない） ----
  topShade(w, Math.min(h * 0.3, 150));
  const legItems = [
    '揺れる大きな花＝CPU の多い上位6（揺れの大きさ＝CPU）',
    '光の粒＝ほかのプロセス（大きさ＝メモリ）',
    '風（花の揺れ）＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙、終了＝赤',
    '絵は飾り'
  ];
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    lgB = legend(w, legItems, 16, false),
    rx = w * 0.72,
    ry = Math.max(Y(170), 100 * cs, lgB[3] + 40 * cs);
  ctx.save();
  const sh = ctx.createRadialGradient(rx, ry, 0, rx, ry, 70 * cs);
  sh.addColorStop(0, 'rgba(24,12,48,.38)');
  sh.addColorStop(1, 'rgba(24,12,48,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(rx - 70 * cs, ry - 70 * cs, 140 * cs, 140 * cs);
  ctx.restore();
  centerReadout(rx, ry, cs);
  const fits = startFits(w, now, legItems, [rx - 50 * cs, ry - 40 * cs, rx + 50 * cs, ry + 30 * cs]);
  if (ctx.canvas.actBox) fits.blockBox(...ctx.canvas.actBox); // 下の虫の名前のボタンには、札を重ねない
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now);
  // 描く順: 通信の線 → プロセスの札 → 通信先の札 → 原因の輪と札 → 下の読み（線が文字の上を通らない）
  const where = pid => at.get(pid) || null,
    comm = { col: '#eaf4ff', plate: PLATE, gap: 4, line: [0.32, 0.8], under: 'rgba(40,26,62,.05)' },
    E = commLines(w, h, where, fits, { ...comm, lines: 'only' });
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    w / 2,
    { plate: PLATE, dot: true }
  );
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  commLines(w, h, where, fits, { ...comm, lines: false, E });
  st.fits = fits; // 次のコマで、札の下になる花に虫がとまらないように
  causeDraw(cz, { plate: 'rgba(24,14,44,.62)', under: 'rgba(30,16,44,.4)' });
  alarmTint(w, h, w / 2, h * 0.6);
  legend(w, legItems);
  fieldFooter(w, h, now, X(SWAY[0][0]), Y(SWAY[0][1]), Math.min(w, h) * 0.45, E.list.length, '風', { plate: 'rgba(24,14,44,.42)' });
  drawZukan(ctx, w, h, dts, lgB[3] + 10, [rx - 60 * cs, ry - 50 * cs, rx + 60 * cs, ry + 40 * cs]); // 虫の図鑑の札（飾り。下の名前のボタンで開く）
}

/* ---------- 10 野原の ORBIT ---------- */
const OW = 967,
  OH = 625;
/* 切り抜いた花の場所 [x, y, 幅, 高さ]（orbit.webp の座標。tools/flower_cut.py の出力と同じ値）、頭の中心、札の中心（見本の札の場所） */
const KID = {
  opus: { r: [330, 263, 279, 362], hd: [469, 366], lb: [472, 500], hr: 110 },
  fable: { r: [208, 125, 133, 210], hd: [295, 176], lb: [325, 238], hr: 30 },
  opus_s: { r: [625, 134, 86, 165], hd: [664, 178], lb: [667, 236], hr: 26 },
  sonnet: { r: [722, 213, 189, 260], hd: [795, 278], lb: [826, 389], hr: 55 },
  haiku: { r: [85, 286, 115, 177], hd: [147, 328], lb: [144, 418], hr: 27 }
};
// 子のモデル名 → 花。1 語目で選ぶ（「Opus S」は Opus の子）。知らないモデルや、同じ花の 2 人目は空いている花へ
const kidKey = m => {
  const s = String(m);
  if (/^Opus\b/.test(s)) return 'opus_s';
  return { haiku: 'haiku', sonnet: 'sonnet', fable: 'fable' }[s.split(' ')[0].toLowerCase()] || null;
};
const KIDS = ['sonnet', 'haiku', 'fable', 'opus_s'];

/* 見本と同じクリーム色の札。枠は自己申告なら破線、会話記録（実測）なら実線。作業中は枠がモデルの色で光り、下の細い線が作業の進み */
function plateBox(t, sub, x, y, k) {
  ctx.save();
  ctx.font = fnt(12.5 * k, true);
  let tw = ctx.measureText(t).width;
  if (sub) {
    ctx.font = fnt(10 * k, true);
    tw += 5 * k + ctx.measureText(sub).width;
  }
  ctx.restore();
  const pw = tw + 20 * k,
    ph = 23 * k;
  return [x - pw / 2, y - ph / 2, x + pw / 2, y + ph / 2];
}
function namePlate(t, sub, x, y, k, st0) {
  const b = plateBox(t, sub, x, y, k),
    { col, state, dim, p, now } = st0,
    run = state === 'run',
    fail = state === 'fail',
    kk = fail ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(now * 7)) : 1;
  ctx.save();
  ctx.globalAlpha = dim;
  ctx.beginPath();
  ctx.roundRect(b[0], b[1], b[2] - b[0], b[3] - b[1], 6 * k);
  ctx.fillStyle = 'rgba(250,244,222,.86)';
  ctx.shadowColor = run ? rgba(col, 0.9) : 'rgba(60,50,30,.25)';
  ctx.shadowBlur = run ? 12 + 4 * Math.sin(now * 3) : 6;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.setLineDash(D.real ? [] : [4, 3]); // 自己申告は破線、会話記録（実測）は実線
  ctx.strokeStyle = fail ? rgba(C.crit, kk) : run ? rgba(col, 0.95) : 'rgba(120,108,80,.45)';
  ctx.lineWidth = run || fail ? 2 : 1;
  ctx.stroke();
  ctx.setLineDash([]);
  // 文字
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = fnt(12.5 * k, true);
  const tw = ctx.measureText(t).width;
  let x0 = b[0] + 10 * k;
  ctx.fillStyle = fail ? rgba(C.crit, kk) : '#3a3247';
  ctx.fillText(t, x0, y + 0.5);
  if (sub) {
    ctx.font = fnt(10 * k, true);
    ctx.fillStyle = '#5a5066';
    ctx.fillText(sub, x0 + tw + 5 * k, y + 1);
  }
  // 作業の進み（終わりの分からない作業は一定の長さに小さな脈だけ。伸び縮みを進みに見せない）
  if (run && p !== null) {
    ctx.fillStyle = rgba(col, 0.9);
    ctx.fillRect(b[0] + 6 * k, b[3] - 3.5 * k, (b[2] - b[0] - 12 * k) * p, 2 * k);
  }
  ctx.restore();
  return b;
}

function d10(w, h, now) {
  pal();
  orbitFrame(w, h);
  if (!IMG.orbit) return notReady(w, h, 'orbit');
  const A = agents(),
    s = Math.max(w / OW, h / OH),
    ox = (w - OW * s) / 2,
    oy = (h - OH * s) / 2,
    X = x => ox + x * s,
    Y = y => oy + y * s,
    k = Math.max(0.8, Math.min(1.25, s * 1.1));
  ctx.drawImage(IMG.orbit, ox, oy, OW * s, OH * s);
  // 子を花に割り当てる（見本の絵と同じ場所）。入りきらない子は「ほか n」
  const used = new Set(),
    shown = [];
  for (const a of A.subs) {
    let key = kidKey(a.m);
    if (!key || used.has(key)) key = KIDS.find(q => !used.has(q));
    if (!key) continue;
    used.add(key);
    shown.push([a, key]);
  }
  const more = A.subs.length - shown.length,
    inWin = (x, y, m) => [Math.max(m, Math.min(w - m, x)), Math.max(m, Math.min(h - m, y))];
  // 子の場所：頭の中心（窓の外に出る花は中へ寄せる）。ドラッグで動かせる（orbitAt）
  const pos = new Map(),
    shift = new Map();
  const O = KID.opus,
    oHead = [X(O.hd[0]), Y(O.hd[1])];
  pos.set(A.orch, oHead);
  for (const [a, key] of shown) {
    const K = KID[key],
      [bx, by] = inWin(X(K.hd[0]), Y(K.hd[1]), K.hr * s + 6),
      p = orbitAt(a.m, bx, by, K.hr * s);
    pos.set(a.m, p);
    shift.set(a.m, [p[0] - X(K.hd[0]), p[1] - Y(K.hd[1])]);
  }
  // 札と花の頭の場所を先に押さえる（線はそこを横切らない道を選ぶ）
  const fits = placer(),
    oT = A.sess ? A.orch : 'NO SESSION LOG',
    oSub = A.sess ? tr('司令役') : '',
    oLb = [X(O.lb[0]), Math.min(h - 14 * k, Y(O.lb[1]))];
  fits.blockBox(...plateBox(oT, oSub, ...oLb, k));
  fits.blockBox(oHead[0] - O.hr * s * 0.6, oHead[1] - O.hr * s * 0.5, oHead[0] + O.hr * s * 0.6, oHead[1] + O.hr * s * 0.5);
  const lbAt = new Map();
  for (const [a, key] of shown) {
    const K = KID[key],
      [dx, dy] = shift.get(a.m),
      l = inWin(X(K.lb[0]) + dx, Y(K.lb[1]) + dy, 40 * k),
      p = pos.get(a.m);
    lbAt.set(a.m, l);
    fits.blockBox(...plateBox(a.m, '', ...l, k));
    fits.blockBox(p[0] - K.hr * s * 0.7, p[1] - K.hr * s * 0.7, p[0] + K.hr * s * 0.7, p[1] + K.hr * s * 0.7);
  }
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 作業中の子へ、司令役から渡す・返すの光の筋（本当の会話は実線、自己申告は破線。common5 の handoff）
  const sh = shown.map(([a]) => a);
  handoff(A, oHead, a => pos.get(a.m) || null, now, mcol, {
    list: sh,
    w: 1.8,
    a: 0.9,
    ctrl: ctrlAround(fits, oHead, 'fl', (a, p) => [(oHead[0] + p[0]) / 2, Math.min(oHead[1], p[1]) - 20 * s], [w, h])
  });
  // 司令役の花（絵と同じ場所に重ねる。忙しいときだけ、ほんの少しふくらむ）
  if (IMG.kid_opus) {
    const [rx0, ry0, rw, rh] = O.r,
      busy = A.orchBusy ? 1 + 0.015 * (1 + Math.sin(now * 4)) : 1,
      cxh = X(O.hd[0]),
      cyh = Y(O.hd[1]);
    ctx.save();
    ctx.translate(cxh, cyh);
    ctx.scale(busy, busy);
    ctx.drawImage(IMG.kid_opus, X(rx0) - cxh, Y(ry0) - cyh, rw * s, rh * s);
    ctx.restore();
  }
  // 子の花（いるときだけ咲く。待機中は薄く）
  for (const [a, key] of shown) {
    const K = KID[key],
      I = IMG['kid_' + key],
      [dx, dy] = shift.get(a.m);
    if (!I) continue;
    ctx.save();
    ctx.globalAlpha = a.s === 'idle' ? 0.55 : 1;
    const sw = Math.sin(now * 0.9 + K.hd[0]) * 1.2 * s; // ほんの少し風に揺れる（飾り）
    ctx.drawImage(I, X(K.r[0]) + dx + sw, Y(K.r[1]) + dy, K.r[2] * s, K.r[3] * s);
    ctx.restore();
  }
  // 端のコネクタの名前を明るい空・野原の上でも読めるように、左右の端を少し暗く（花の絵の上から。下に敷くと、寄せた花のふちが明るく浮く）
  if (A.conns.length) {
    for (const [x0, x1] of [
      [0, 90],
      [w, w - 90]
    ]) {
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      g.addColorStop(0, 'rgba(16,8,34,.42)');
      g.addColorStop(1, 'rgba(16,8,34,0)');
      ctx.fillStyle = g;
      ctx.fillRect(Math.min(x0, x1), 0, 90, h);
    }
  }
  // コネクタの名前を、暗くした端の上にもう一度（場所と色は common5 の connectors と同じ）
  A.conns.forEach((c, i) => {
    const left = i % 2 === 0,
      n2 = Math.ceil(A.conns.length / 2),
      y = 26 + ((Math.floor(i / 2) + 0.5) * (h - 52)) / Math.max(1, n2);
    label(c.label, left ? 6 : w - 6, y - 6, c.on ? rgba(mcol(c.on), 1) : rgba(C.hi, c.used ? 0.85 : 0.6), 10, left ? 'left' : 'right');
  });
  // 札
  const oc = A.sess ? mcol(A.orch) : '#8a80a8';
  namePlate(oT, oSub, ...oLb, k, { col: oc, state: A.orchBusy ? 'run' : 'idle', dim: A.sess ? 1 : 0.7, p: null, now });
  for (const [a] of shown) {
    const p = a.s === 'run' ? (a.open ? 0.7 + 0.03 * Math.sin(now * 4) : Math.max(0.03, a.p)) : null;
    namePlate(a.m, '', ...lbAt.get(a.m), k, {
      col: a.s === 'fail' ? C.crit : mcol(a.m),
      state: a.s,
      dim: a.s === 'idle' ? 0.6 : a.s === 'done' ? 0.85 : 1,
      p,
      now
    });
  }
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.8), 10, 'right');
  if ([...BAD].some(n => n.startsWith('kid_')))
    label('絵を読めません（observatory を起動し直してください）', w / 2, 44, C.warn, 11, 'center', true);
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: PINK });
export default { '07': d07, 10: d10, 11: d11 };
