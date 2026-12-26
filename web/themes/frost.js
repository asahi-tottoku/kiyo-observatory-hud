/* テーマ「霜の結晶」（FROST）。2026-12-06 作者「この画像を採用。精密に切り取り、精密に描写して。時折枝から雪がふわふわと落ちてくる。
   樹の高さ、空の高さ、奥行きを意識して」で、07 を霧氷の白樺の林を真下から見上げる写真（design/frost/src.webp）に替えた
   （前の「凍える夜の木の窓と霜」は Git の記録に残っている）。
     07＝霧氷のきらめき 1 つ＝1 プロセス（枝先に。手前の枝ほどメモリが多い。またたきの明るさと速さ＝CPU）、名前付き＝CPU の多い上位8、
     枝からこぼれる雪＝処理の切り替え/s のふだんとの比、枝から落ちる雪の塊と雪煙＝終了（そのきらめきが赤く消える）、起動＝橙のきらめき、
     端の水色の点＝通信先（線は引かない）、空の奥（消失点）に PC 全体の CPU。白樺の林と空は飾り（写真。データではない）。
     左上の枝と右の幹のシマエナガも飾り（晴れの間だけいて、曇り始めると飛び去る。frost_birds.js）。
   10＝大きな六花＝司令役、腕の先の小さな雪の結晶＝サブエージェント（自己申告なので縁と線は破線）。
   11＝霜の帯（水色）。
   きらめきは異常時に注意・危険の色へ寄る。橙は起動と注意、赤は終了の消えぎわと危険だけに使い、飾りには使わない */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { CFG } from '../core/config.js';
import { D } from '../core/data.js';
import { ctx } from '../core/draw.js';
import { mcol, hash, mix, hex2 } from '../core/util.js';
import {
  C,
  rgba,
  rng,
  off,
  sized,
  pal,
  glowDot,
  label,
  textBox,
  legend,
  named,
  kernelRate,
  fieldFooter,
  agents,
  placer,
  centerReadout,
  SD,
  arcSpan,
  causeSpot,
  causeDraw,
  remoteBox
} from './kit.js';
import { tokenBars } from './space.js';
import TIPDATA from './frost/tips.js';
import { drawBirds, birdTakeoffs } from './frost_birds.js';
import { drawNight } from './frost_night.js';
import { dayGrade, tintScene, daylight, timeButtons, previewKey } from './daylight.js';
import { moonState } from './moon_astro.js';
import { moonDisc } from './moon.js';
import {
  topPicker,
  pidSpots,
  startFits,
  sideLabels,
  extraNames,
  commLines,
  alarmTint,
  orchName,
  orchAvoid,
  subName,
  connectors,
  plate,
  handoff
} from './common5.js';

const PLATE = 'rgba(3,8,20,.72)';

const CYAN = '#9fe8ff',
  TAU = Math.PI * 2;

/* 下地：夜明け前の空が透ける窓ガラスと、縁の薄い霜（どちらも飾り）。大きさが変わったときだけ作る */
function pane(w, h, seed) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(seed);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#02060f');
  bg.addColorStop(0.55, '#050c1d');
  bg.addColorStop(0.85, '#0c1430');
  bg.addColorStop(1, '#16193a');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // 夜明けの薄明かり（藤色）
  const dg = g.createRadialGradient(w * 0.5, h * 1.15, 0, w * 0.5, h * 1.15, Math.max(w, h) * 0.8);
  dg.addColorStop(0, 'rgba(170,160,240,.16)');
  dg.addColorStop(0.5, 'rgba(110,140,220,.06)');
  dg.addColorStop(1, 'rgba(110,140,220,0)');
  g.fillStyle = dg;
  g.fillRect(0, 0, w, h);
  // 遠い星
  for (let i = 0; i < (w * h) / 5000; i++) {
    g.fillStyle = `rgba(220,235,255,${0.04 + r() * 0.11})`; // 雪（データ）と紛れないよう薄く
    g.fillRect(r() * w, r() * h * 0.7, 1, 1);
  }
  // 縁の薄い霜：細い針を縁の近くほど多く、隅ではさらに濃く
  g.lineCap = 'round';
  const n = Math.round((w + h) * 2.2),
    D0 = Math.min(w, h) * 0.22;
  for (let i = 0; i < n; i++) {
    let x, y, f;
    if (r() < 0.45) {
      const cx0 = r() < 0.5 ? 0 : w,
        cy0 = r() < 0.5 ? 0 : h,
        rad = Math.pow(r(), 1.8) * D0 * 1.3,
        th = r() * TAU;
      x = cx0 + Math.abs(Math.cos(th)) * rad * (cx0 ? -1 : 1);
      y = cy0 + Math.abs(Math.sin(th)) * rad * (cy0 ? -1 : 1);
      f = 1 - rad / (D0 * 1.3);
    } else {
      const side = Math.floor(r() * 4),
        d = Math.pow(r(), 2.2) * D0,
        u = r();
      x = side < 2 ? u * w : side === 2 ? d : w - d;
      y = side === 0 ? d : side === 1 ? h - d : u * h;
      f = 1 - d / D0;
    }
    const a = r() * TAU,
      l = 2 + r() * 9;
    g.strokeStyle = `rgba(200,230,255,${0.12 + 0.18 * f})`;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  // 窓枠の内側の細い光
  g.strokeStyle = 'rgba(190,220,255,.12)';
  g.lineWidth = 1;
  g.strokeRect(3.5, 3.5, w - 7, h - 7);
  return c;
}
/* 六花（6 本の腕に小枝）。dashed なら破線（自己申告） */
function flake(x, y, R, col, a, rot = 0, dashed = false, lw = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalCompositeOperation = 'lighter';
  if (dashed) ctx.setLineDash([Math.max(2, R * 0.08), Math.max(2, R * 0.06)]);
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const b = (i * Math.PI) / 3,
      c = Math.cos(b),
      s = Math.sin(b);
    ctx.moveTo(0, 0);
    ctx.lineTo(c * R, s * R);
    if (R > 6)
      for (const [f, l] of [
        [0.42, 0.3],
        [0.68, 0.2]
      ])
        for (const k of [-1, 1]) {
          const bb = b + (k * Math.PI) / 3;
          ctx.moveTo(c * R * f, s * R * f);
          ctx.lineTo(c * R * f + Math.cos(bb) * R * l, s * R * f + Math.sin(bb) * R * l);
        }
  }
  ctx.strokeStyle = rgba(col, 0.18 * a);
  ctx.lineWidth = 3 * lw;
  ctx.stroke();
  ctx.strokeStyle = rgba(col, 0.85 * a);
  ctx.lineWidth = lw;
  ctx.stroke();
  if (R > 10) {
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const b = (i * Math.PI) / 3 + Math.PI / 6,
        hr = R * 0.2;
      i ? ctx.lineTo(Math.cos(b) * hr, Math.sin(b) * hr) : ctx.moveTo(Math.cos(b) * hr, Math.sin(b) * hr);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/* ---------- 07 霧氷の林を見上げる ---------- */
/* 景色は見本の写真（design/frost/src.webp を tools/frost_cut.py がそのまま web/themes/frost/bg.webp に。SW×SH）。
   tips.js（tools/frost_cut.py が書く）は、雪の白い枝が空の青に接する所（枝先）と、見上げた先の消失点 VP（幹が向かう空の奥）。
   奥行きの考え方：空を真上に見上げているので、消失点に近い枝ほど木の高い所（遠い）、写真の縁に近いほど低く手前。
   枝から落ちた雪は、消失点を背にして外へ、近づくほど大きく速く見える（高さ Z の所から下りてくるのを写真へ映す。画面の位置＝VP＋横の位置÷Z） */
const SW = 1351,
  SH = 1164,
  VP = [668, 452];
let BG = null;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => (BG = im);
  loadFor('frost', im, new URL('./frost/bg.webp', import.meta.url).href);
}
const TIPS = TIPDATA.tips.slice().sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]), // 枝先すべて（雪がこぼれる所）。遠い（空の高い所）から近いへ
  OPEN = TIPS.filter(t => t[3] >= 0.5); // そのうち開けた空に面した枝先（プロセスのきらめきを置く所）
/* 写真を窓いっぱいに（はみ出す所は切る。消失点を窓の真ん中・やや上へ寄せる） */
function fit(w, h) {
  const s = Math.max(w / SW, h / SH),
    ox = Math.min(0, Math.max(w - SW * s, w / 2 - VP[0] * s)),
    oy = Math.min(0, Math.max(h - SH * s, h * 0.45 - VP[1] * s));
  return { s, ox, oy, w, h, P: (x, y) => [ox + x * s, oy + y * s] };
}
const tipZ = r => 0.9 + 2.4 * Math.pow(1 - r, 1.4); // 枝先の高さ（消失点に近いほど高い。いちばん手前の枝を 1 前後に）
// エゾリスと巣穴の透過素材。左上から順に、伸び・縮み・見回し・巣穴。
let squirrelAtlas = null;
if (typeof createImageBitmap === 'function') {
  const bytes = Uint8Array.from(
    atob(
      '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'
    ),
    c => c.charCodeAt(0)
  );
  createImageBitmap(new Blob([bytes], { type: 'image/webp' })).then(
    image => (squirrelAtlas = image),
    () => {}
  );
}

let squirrelClimber = null,
  squirrelFace = null;
if (typeof createImageBitmap === 'function') {
  const loadSprite = (data, set) =>
    createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'image/webp' })).then(set, () => {});
  loadSprite(
    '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',
    image => (squirrelClimber = image)
  );
  loadSprite(
    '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',
    image => (squirrelFace = image)
  );
}

const squirrel = { phase: 'den', u: 0, goal: 0, wait: 8, stride: 0, downhill: false };
const squirrelWait = (min, max) => min + Math.random() * (max - min);

function drawSquirrel(G, dt, snowing) {
  if (!squirrelAtlas || !squirrelClimber || !squirrelFace || !BG) return;
  const q = squirrel,
    { s, P } = G;
  const [denX, denY] = P(773, 1030);
  ctx.drawImage(squirrelAtlas, 112, 112, 112, 112, denX - 30 * s, denY - 31 * s, 60 * s, 62 * s);

  if (snowing) {
    if (q.phase === 'den' || q.phase === 'peek' || q.phase === 'away') {
      q.phase = 'den';
      q.u = 0;
      q.goal = 0;
      q.wait = 9;
      return;
    }
    q.phase = 'return';
    q.goal = 0;
    q.wait = 0; // 雪がやんだら、幹の途中で止まらずそのまま巣穴へ
  }

  const previous = q.u;
  if (q.wait > 0 && !snowing) q.wait -= dt;
  else {
    const distance = q.goal - q.u;
    const step = dt * (snowing ? 1.6 : 0.47);
    q.u += Math.sign(distance) * Math.min(step, Math.abs(distance));
    if (q.u === q.goal) {
      switch (q.phase) {
        case 'den':
          q.phase = 'peek';
          q.wait = squirrelWait(8, 15);
          break;
        case 'peek':
          if (Math.random() < 0.45) {
            q.phase = 'den';
            q.wait = squirrelWait(22, 42);
          } else {
            q.phase = 'climb';
            q.goal = squirrelWait(0.58, 0.97);
          }
          break;
        case 'climb':
          q.phase = 'look';
          q.wait = squirrelWait(6, 12);
          break;
        case 'look':
          q.phase = Math.random() < 0.3 ? 'leave' : 'return';
          q.goal = q.phase === 'leave' ? -1.4 : 0;
          break;
        case 'leave':
          q.phase = 'away';
          q.wait = squirrelWait(3, 9);
          break;
        case 'away':
          q.phase = 'return';
          q.goal = 0;
          break;
        case 'return':
          q.phase = 'den';
          q.wait = squirrelWait(22, 42);
          break;
      }
    }
  }

  if (q.phase === 'den' || q.phase === 'away') return;
  if (q.phase === 'peek') {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(denX - 2 * s, denY - 5 * s, 12 * s, 13 * s, -0.25, 0, TAU);
    ctx.clip();
    ctx.drawImage(squirrelFace, denX - 16 * s, denY - 21 * s, 30 * s, 30 * s);
    ctx.restore();
    return;
  }
  const moving = q.u !== previous;
  if (moving) q.downhill = q.u < previous;
  q.stride += Math.abs(q.u - previous) * 8;
  const [x, y] = P(773 - 62 * q.u, 1030 - 145 * q.u);
  const length = (76 - 18 * q.u) * s;
  const width = length * 0.5;
  ctx.save();
  if (q.phase === 'return' || q.phase === 'climb') ctx.globalAlpha *= Math.min(1, Math.abs(q.u) * 12);
  ctx.translate(x, y);
  const strideSway = moving ? Math.sin(q.stride * Math.PI) * 0.025 : 0;
  ctx.rotate(Math.atan2(-145, -62) + Math.PI / 2 + (q.downhill ? Math.PI : 0) + strideSway);
  ctx.drawImage(squirrelClimber, -width / 2, -length / 2, width, length);
  ctx.restore();
}
/* やわらかな光の点（1 回だけ作る）。霧氷のきらめきと、手前のぼけた雪に使う */
let SPR = null;
function softDot() {
  if (SPR || typeof document === 'undefined') return SPR;
  const n = 64,
    c = off(n, n),
    g = c.getContext('2d'),
    gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.18, 'rgba(255,255,255,.75)');
  gr.addColorStop(0.45, 'rgba(255,255,255,.22)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, n, n);
  return (SPR = c);
}
/* 霧氷のきらめき 1 つ（十字の光の筋＋芯）。色は '#rrggbb' か [r, g, b] */
function glint(x, y, R, col, a) {
  if (a < 0.02) return;
  const spr = softDot();
  ctx.globalAlpha = Math.min(1, a);
  if (spr) {
    ctx.drawImage(spr, x - R * 1.6, y - R * 1.6, R * 3.2, R * 3.2);
  }
  const L = R * 3.2;
  for (const [dx, dy] of [
    [1, 0],
    [0, 1]
  ]) {
    const gr = ctx.createLinearGradient(x - dx * L, y - dy * L, x + dx * L, y + dy * L);
    gr.addColorStop(0, rgba(col, 0));
    gr.addColorStop(0.5, rgba(col, 0.9));
    gr.addColorStop(1, rgba(col, 0));
    ctx.strokeStyle = gr;
    ctx.lineWidth = Math.max(0.7, R * 0.22);
    ctx.beginPath();
    ctx.moveTo(x - dx * L, y - dy * L);
    ctx.lineTo(x + dx * L, y + dy * L);
    ctx.stroke();
  }
  ctx.fillStyle = rgba(col, 1);
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.6, R * 0.32), 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}
const pick = topPicker(8),
  spot = pidSpots(),
  st = { q: new Map(), snow: [], puffs: [], fallT: 0, skyT: 0, storm: 0, clumps: [], clumpT: -9, gone: new Set(), seed: 3 };
/* 綿のような雪（2026-12-07 作者「ただのまるではなく、やわらかい綿のよう」）。
   やわらかな小さな玉を 6〜9 個ずらして重ね、縁がふわっと不揃いなかたまりにする。下の右側にうすい青の陰。形の違う 6 枚を 1 回だけ作る */
let WATA = null;
function wataSprites() {
  if (WATA || typeof document === 'undefined') return WATA;
  let sd = 11;
  const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  WATA = [];
  for (let k = 0; k < 6; k++) {
    const n = 64,
      c = off(n, n);
    if (!c) return (WATA = null);
    const g = c.getContext('2d'),
      m = 6 + Math.floor(r() * 4);
    for (let i = 0; i < m; i++) {
      const a = r() * TAU,
        d = i === 0 ? 0 : 4 + r() * 9,
        x = n / 2 + Math.cos(a) * d,
        y = n / 2 + Math.sin(a) * d * 0.85,
        R = (i === 0 ? 13 : 7 + r() * 7) * 1.0,
        gr = g.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, 'rgba(255,255,255,.85)');
      gr.addColorStop(0.55, 'rgba(255,255,255,.55)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, R, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-atop'; // 下の右に陰（白い雪の上でも形が分かるように）
    const sh = g.createLinearGradient(n * 0.3, n * 0.3, n * 0.8, n * 0.85);
    sh.addColorStop(0, 'rgba(120,150,200,0)');
    sh.addColorStop(1, 'rgba(110,140,195,.55)');
    g.fillStyle = sh;
    g.fillRect(0, 0, n, n);
    WATA.push(c);
  }
  return WATA;
}
/* 雪を降らせる見本（07 のボタン）。重くなったとき（注意・危険）と同じ空と雪を 30 秒だけ */
const DEMO_S = 30;
let demoUntil = -1;
const clock = () => (typeof performance !== 'undefined' ? performance.now() / 1000 : 0);
/* 夜空の月（2026-12-14 作者「Frost にも月の画像」）。今夜の月の満ち欠け（MOON と同じ計算と NASA の月の地図）を、枝のすき間の空に。
   日が沈んでから（日の高さ −4°→−10°）浮かび、月が沈んでいるときは出さない（夜のボタンでは満月）。曇ると隠れる。飾り */
const MOON_AT = [745, 300], // 写真の px（枝のすき間の青い空）
  MOON_R = 24;
let MD = { t: -1e9, ms: null, key: '', c: null };
function nightMoon(G, cloud) {
  const L = daylight(),
    k = Math.max(0, Math.min(1, (-4 - L.alt) / 6)) * (1 - cloud);
  if (k < 0.01) return;
  const t = Date.now();
  if (t - MD.t > 60000 || !MD.ms) MD = { ...MD, t, ms: moonState(new Date(), 35.68, 139.69) };
  const demo = previewKey() === 'night',
    mo = demo ? { ...MD.ms, inc: 0, limb: 0, alt: 1, fraction: 1 } : MD.ms;
  if (mo.alt < 0) return;
  const R = Math.max(6, Math.round(MOON_R * G.s)),
    key = R + ':' + mo.inc.toFixed(2) + ':' + mo.limb.toFixed(2);
  if (key !== MD.key || !MD.c) {
    const c = moonDisc(R, mo);
    if (!c) return;
    MD.key = key;
    MD.c = c;
  }
  const [x, y] = G.P(MOON_AT[0], MOON_AT[1]),
    lit = 0.25 + 0.75 * (mo.fraction ?? (1 + Math.cos(mo.inc)) / 2);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const gr = ctx.createRadialGradient(x, y, R * 0.8, x, y, R * 7);
  gr.addColorStop(0, `rgba(200,215,255,${(0.35 * k * lit).toFixed(3)})`);
  gr.addColorStop(1, 'rgba(200,215,255,0)');
  ctx.fillStyle = gr;
  ctx.fillRect(x - R * 7, y - R * 7, R * 14, R * 14);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = k;
  ctx.drawImage(MD.c, x - R, y - R, 2 * R, 2 * R);
  ctx.restore();
}

export const [actDay, actDusk, actNight] = timeButtons(remoteBox, 'frost');

export const act07 = {
  label: () => (clock() < demoUntil ? '雪が降っています' : '❄ 雪を降らせる'),
  title: '重くなったときの空と雪を、見本として 30 秒だけ見せる',
  cls: 'cool',
  busy: () => clock() < demoUntil,
  at: remoteBox,
  run: () => {
    demoUntil = clock() + DEMO_S;
  }
};
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
/* 枝先 (tx, ty) から雪を 1 ひら落とす。big＝塊のときの大きめのひら */
function drop(tx, ty, r, big, powder) {
  const Z = tipZ(r) * (1 + (rnd() - 0.5) * 0.06);
  st.snow.push({
    X: (tx - VP[0]) * Z,
    Y: (ty - VP[1]) * Z,
    Z,
    vz: (powder ? 0.05 : 0.08) + rnd() * (powder ? 0.04 : 0.07), // 下りる速さ（ふわふわ。粉雪ほどゆっくり）
    sz: (big ? 1.6 : 0.9) * (0.7 + rnd() * 0.6) * (powder ? 0.55 : 1),
    ph: rnd() * 6.283,
    sw: 6 + rnd() * 10,
    t: 0
  });
}
function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt || 0),
    G = fit(w, h),
    { s, P } = G,
    k1 = Math.max(0.8, Math.sqrt(s * 1.6));
  const kr = kernelRate(),
    { all, top, topSet } = pick(now),
    aq = Math.max(0, Math.min(1, (D.level - 0.3) / 0.5)),
    base = mix(hex2(CYAN), typeof C.base === 'string' ? hex2(C.base) : C.base, 0.35 + aq * aq * (3 - 2 * aq) * 0.5); // 氷の水色に基本色を少し。異常時は注意・危険の色へ寄る（白い雪にまぎれないよう、白にはしない）
  ctx.fillStyle = '#2a5fae';
  ctx.fillRect(0, 0, w, h);
  if (BG) ctx.drawImage(BG, G.ox, G.oy, SW * s, SH * s);
  else label('景色を読み込んでいます', w / 2, h / 2, rgba(C.hi, 0.7), 10, 'center');
  // 重いとき（注意・危険。D.level 1 で満ちる）は空が曇って暗くなり、雪が降る。見本のボタンでも同じ。3 秒ほどかけて移る
  const demo = now < demoUntil,
    stormT = Math.max(demo ? 1 : 0, Math.min(1, Math.max(0, D.level)));
  st.storm += (stormT - st.storm) * (1 - Math.exp(-dts / 3));
  const sv = st.storm * st.storm * (3 - 2 * st.storm);
  const skySnow = sv > 0.02;
  // エゾリスはシマエナガと同じく、空が曇り始めたら巣穴へ戻る（12-14 前は重さ 8.5% で戻り、このPCではほとんど出て来られなかった）
  drawSquirrel(G, dts, stormT > 0.25 || sv > 0.06);
  // シマエナガ。晴れの間だけ枝や幹にいて、曇り始めると飛び去る。2 羽目は起動の知らせで来る。曇りの色が上からかかるよう、空より先に描く
  drawBirds(G, now, dts, sv, stormT, daylight().alt < -3); // 日の高さ −3° より下（夕方の終わり〜夜明け前）は、ねぐらへ帰る
  // 夜はエゾモモンガ（frost_night.js）。シマエナガと入れ替わりに、日の高さ −3° より下だけ出る
  drawNight(G, now, dts, sv, stormT, daylight().alt < -3);
  for (const b of birdTakeoffs())
    // 飛び立った枝から、粉雪がぱらっとこぼれる
    if (CFG.particles) for (let i = 0; i < 9; i++) drop(b.x + (rnd() - 0.5) * 14, b.y + 2 + rnd() * 4, b.r, false, true);
  // 景色の時刻（朝・昼・夕方・宵。今の東京の日の高さ。飾り）。写真とシマエナガだけに掛け、きらめき（データ）には掛けない
  if (BG) {
    tintScene(ctx, G.ox, G.oy, SW * s, SH * s, dayGrade());
    nightMoon(G, sv);
  }
  if (sv > 0.004) {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation'; // 青空の色を抜いて曇り空に
    ctx.globalAlpha = 0.75 * sv;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    const [vx0, vy0] = P(VP[0], VP[1]),
      gr = ctx.createRadialGradient(vx0, vy0, 0, vx0, vy0, Math.hypot(w, h) * 0.7); // 空の奥ほど厚い雲で暗い
    gr.addColorStop(0, `rgba(38,44,58,${(0.62 * sv).toFixed(3)})`);
    gr.addColorStop(1, `rgba(20,26,38,${(0.38 * sv).toFixed(3)})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  const at = new Map(),
    nt = TIPS.length,
    no = OPEN.length;
  // 霧氷のきらめき 1 つ＝1 プロセス。枝先のどこかは PID で決まり、近さ（写真の縁に近いほど手前）＝メモリ
  const list = [],
    causeName = D.causes && D.causes[0] && D.causes[0].proc;
  if (no) {
    for (const p of all) {
      // 数は半分に（名前付きの上位8・起動・終了・原因は必ず出す）
      if (hash('frn' + p.o.pid) < 0.5 && !topSet.has(p.o.pid) && p.o.name !== causeName && !p.fresh && !p.dead) continue;
      const [j, ph] = spot(p.o.pid, 'fr' + no, r => [r(), r() * 6.283]),
        qT = Math.max(0, Math.min(1, 0.15 + 0.7 * Math.min(1, Math.sqrt(Math.max(0, p.o.mem) / 900)) + (j - 0.5) * 0.3));
      let q = st.q.get(p.o.pid);
      if (q == null || Math.abs(q - qT) > 0.15) st.q.set(p.o.pid, (q = qT)); // メモリが大きく変わったときだけ枝を移る（ちらつかせない）
      const T = OPEN[Math.max(0, Math.min(no - 1, Math.floor(q * (no - 1) + (j - 0.5) * 16)))]; // 端では止める（反対の端へ回り込ませない）
      list.push({ p, T, ph });
    }
    for (const pid of st.q.keys()) if (!D.nodes.has(pid)) st.q.delete(pid);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of list) {
    const { p, T } = f;
    if (p.fade <= 0) continue;
    const [sx, sy] = P(T[0], T[1]);
    if (sx < -10 || sx > w + 10 || sy < -10 || sy > h + 10) continue;
    const cpu = p.o.cpu,
      hz = 0.08 + 0.35 * Math.min(1, cpu / 20), // またたきの速さ＝CPU
      tw = Math.pow(0.5 + 0.5 * Math.sin(now * hz * 6.283 + f.ph), 3),
      R = (1.7 + 2.6 * T[2]) * k1 * (topSet.has(p.o.pid) ? 1.45 : 1),
      col = p.dead ? C.crit : p.fresh ? C.warn : base,
      a = (0.35 + 0.65 * tw) * (0.55 + 0.45 * Math.min(1, cpu / 8)) * p.fade * (p.fresh ? 1.4 : 1);
    glint(sx, sy, R, col, a);
    at.set(p.o.pid, [sx, sy]);
  }
  ctx.restore();
  // 枝から落ちる雪の塊＝終了したプロセス（その枝のきらめきが赤く消える）。続けて終わっても、1.2 秒に 1 つずつ。
  // 待ちが 4 つを超えたら、最後に待っている塊にまとめて大きくする（終了の印は消さない）
  for (const f of list)
    if (f.p.dead && !st.gone.has(f.p.o.pid)) {
      st.gone.add(f.p.o.pid);
      if (st.clumps.length < 4) st.clumps.push({ T: f.T, m: f.p.o.mem, c: 1 });
      else {
        const L = st.clumps[st.clumps.length - 1];
        L.m += Math.max(0, f.p.o.mem);
        L.c++;
      }
    }
  if (st.gone.size > 600) for (const pid of st.gone) if (!D.nodes.has(pid)) st.gone.delete(pid);
  if (st.clumps.length && (now - st.clumpT > 1.2 || now < st.clumpT)) {
    const { T, m, c } = st.clumps.shift(),
      n = Math.min(26 + 8 * Math.min(4, c - 1), 10 + 4 * (c - 1) + Math.floor(Math.sqrt(Math.max(0, m)) / 3)); // まとめた数だけ大きく
    st.clumpT = now;
    for (let i = 0; i < n; i++) drop(T[0] + (rnd() - 0.5) * 18, T[1] + (rnd() - 0.5) * 10, T[2], true, false);
    for (let i = 0; i < n; i++) drop(T[0] + (rnd() - 0.5) * 30, T[1] + (rnd() - 0.5) * 16, T[2], false, true);
    st.puffs.push({ T, t: 0 });
  }
  // 舞う雪＝処理の切り替え/s のふだんとの比（多いほど、枝先からこぼれるひらが増える）
  if (CFG.particles && nt) {
    st.fallT += dts * 2 * Math.min(4, kr);
    while (st.fallT > 1) {
      st.fallT -= 1;
      const T = TIPS[Math.floor(rnd() * nt)];
      drop(T[0], T[1], T[2], false, false);
    }
  }
  // 空から降る雪（重いとき・見本）。空の奥（高い所）から現れて、近づくほど大きく外へ。危険ではもっと多い
  if (skySnow) {
    st.skyT += dts * (45 * sv + 35 * Math.min(1, Math.max(0, D.level - 1)) + (demo ? 15 : 0));
    while (st.skyT > 1) {
      st.skyT -= 1;
      const Z = 1.1 + rnd() * 2.4,
        u = (rnd() - 0.5) * SW * 0.95,
        v = (rnd() - 0.5) * SH * 0.95;
      st.snow.push({
        X: u * Z,
        Y: v * Z,
        Z,
        vz: 0.12 + rnd() * 0.12,
        sz: 1.3 + rnd() * 1.5,
        ph: rnd() * 6.283,
        sw: 4 + rnd() * 8,
        t: 0,
        sky: true
      });
    }
  }
  if (st.snow.length > 900) st.snow.splice(0, st.snow.length - 900);
  // 塊が落ちた所に、雪煙がふわっと広がって消える
  ctx.save();
  const spr = softDot();
  for (const pf of st.puffs) {
    pf.t += dts / 1.6;
    const [x, y] = P(pf.T[0], pf.T[1]),
      R = (6 + 26 * pf.t) * k1 * (0.6 + pf.T[2]);
    if (spr) {
      ctx.globalAlpha = 0.7 * (1 - pf.t) * Math.min(1, pf.t * 6);
      ctx.drawImage(spr, x - R, y + R * 0.3 * pf.t - R, R * 2, R * 2);
    }
  }
  ctx.restore();
  st.puffs = st.puffs.filter(pf => pf.t < 1);
  // 雪のひら：高さ Z から下りてくる。画面の位置＝消失点＋横の位置÷Z。近いほど大きく、手前はぼける
  ctx.save();
  for (const f of st.snow) {
    f.t += dts;
    f.Z -= f.vz * dts * (0.6 + 0.4 * Math.min(1, f.Z));
    f.X += Math.sin(now * 0.7 + f.ph) * f.sw * f.Z * dts + 2.5 * f.Z * dts; // 横にゆらゆら（と、わずかな風）
    f.Y += Math.cos(now * 0.5 + f.ph * 1.3) * f.sw * 0.5 * f.Z * dts;
    if (f.Z < 0.32) continue;
    const [x, y] = P(VP[0] + f.X / f.Z, VP[1] + f.Y / f.Z),
      R = (f.sz * k1 * 1.7) / Math.pow(f.Z, 0.85),
      a = Math.min(1, f.t / 0.8) * Math.min(1, (f.Z - 0.32) / 0.25) * (0.55 + 0.45 * Math.min(1, 1.2 / f.Z));
    if (x < -40 || x > w + 40 || y < -40 || y > h + 40) {
      f.Z = 0;
      continue;
    }
    const W = wataSprites(),
      rr = Math.max(0.7, R);
    if (W && rr > 1.1) {
      // 綿のようなかたまり（形はひらごとに決まり、ゆっくり回る）。手前ほど大きくやわらかい
      const img = W[Math.floor(f.ph * 0.955) % W.length],
        D2 = rr * (R > 2.6 ? 3.4 : 2.8);
      ctx.globalAlpha = a * 0.25; // ごく薄い影（白い雪の上でも見えるように）
      ctx.fillStyle = '#4a6a9a';
      ctx.beginPath();
      ctx.arc(x + rr * 0.2, y + rr * 0.25, rr * 1.15, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = a * Math.min(1, 0.55 + R * 0.2);
      const ang = f.ph + f.t * 0.4;
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.drawImage(img, -D2 / 2, -D2 / 2, D2, D2);
      ctx.rotate(-ang);
      ctx.translate(-x, -y);
    } else {
      ctx.globalAlpha = a * Math.min(1, 0.35 + R) * 0.3; // ごく薄い影（白い雪の上でも見えるように）
      ctx.fillStyle = '#4a6a9a';
      ctx.beginPath();
      ctx.arc(x + rr * 0.25, y + rr * 0.3, rr * 1.2, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = a * Math.min(1, 0.45 + R);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  st.snow = st.snow.filter(f => f.Z >= 0.32);
  // 中央の CPU（消失点＝空の奥）・凡例・札・通信先
  const legItems = [
    '霧氷のきらめき＝1つ 1プロセス（半分だけ。名前付きは全部。手前の枝ほどメモリが多い）',
    'またたきの明るさと速さ＝CPU',
    // 動物の行は前のほうに置く（凡例は 3 行までなので、狭い窓でも「飾り」の断りが切れないように）
    ...(daylight().alt < -3
      ? ['巣穴から顔を出すモモンガ＝起動の知らせ（夜、巣穴にいる間）', '白樺の林と空、モモンガの動きは飾り']
      : ['訪ねて来るシマエナガ＝起動の知らせ（晴れの間。去って 25 秒は来ない）', '白樺の林と空、いつもいるシマエナガは飾り']),
    '名前付き＝CPU の多い上位8',
    '枝からこぼれる雪＝処理の切り替え',
    '枝から落ちる雪の塊＝終了（その光が赤く消える）',
    '起動＝橙のきらめき',
    '重いとき（注意・危険）は空が曇って雪が降る（ボタンで見本）',
    '端の水色の点＝通信先',
    '景色の明るさと色＝今の時刻（東京の日の高さ。飾り）'
  ];
  const cs = Math.max(0.6, Math.min(1.05, Math.min(w / 900, h / 840) * 1.1)),
    [vx, vy] = P(VP[0], VP[1]),
    cx = Math.max(60, Math.min(w - 60, vx)),
    cy = Math.max(legend(w, legItems, 16, false)[3] + 40 * cs, Math.min(h - 60, vy));
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  const rb = textBox('REMOTE 00', 10, h - 10, 10);
  fits.blockBox(rb[0], rb[1] - 4, rb[2] + 120, rb[3] + 4); // 右隣の「雪を降らせる」のボタンの場所も
  fits.blockBox(w - 380, h - 22, w, h);
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now); // 原因の札の場所を先に取る（名前の札と重ねない）
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    cx,
    { plate: PLATE }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: CYAN, lines: false, plate: PLATE }); // 線は引かず端の点と名前だけ
  if (cz && cz.tx) plate(textBox(cz.tx, cz.lx, cz.ly, 11, 'center', true), PLATE); // 白い雪の上でも原因の札（赤）が読めるように
  causeDraw(cz);
  alarmTint(w, h, cx, cy);
  plate(legend(w, legItems, 16, false), PLATE); // 明るい写真の上でも凡例が読めるように
  legend(w, legItems);
  // 下の端の文字（REMOTE・舞う雪）の下に薄い暗い帯（白い雪の写真の上でも読めるように）
  const fg = ctx.createLinearGradient(0, h - 26, 0, h);
  fg.addColorStop(0, 'rgba(3,8,20,0)');
  fg.addColorStop(0.35, 'rgba(3,8,20,.6)');
  fg.addColorStop(1, 'rgba(3,8,20,.72)');
  ctx.fillStyle = fg;
  ctx.fillRect(0, h - 26, w, 26);
  fieldFooter(w, h, now, cx, cy, 400 * s, E.list.length, '舞う雪');
}

/* ---------- 10 六花（自己申告） ---------- */
function d10(w, h, now) {
  pal();
  const A = agents(),
    cx = w / 2,
    cy = h / 2 + 4;
  if (BG) {
    // 07 と同じ霧氷の林の写真を、名前が読めるよう暗く沈めて敷く（飾り）
    const G = fit(w, h);
    ctx.drawImage(BG, G.ox, G.oy, SW * G.s, SH * G.s);
    ctx.fillStyle = 'rgba(4,12,32,.66)';
    ctx.fillRect(0, 0, w, h);
  } else
    ctx.drawImage(
      sized('fr-10', w, h, () => pane(w, h, 23)),
      0,
      0,
      w,
      h
    );
  const mg = A.conns.length && w > 330 ? 76 : 10,
    fits = placer(),
    cap = 12,
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length,
    tagW = Math.max(84, Math.min(140, w * 0.22)),
    room = Math.min(w / 2 - mg - 22, h / 2 - 40),
    Ra = Math.max(30, w < 480 ? room : Math.min(room, Math.max(w / 2 - mg - tagW - 30, room * 0.7))), // 狭い窓では札を上下に回すので、輪を大きく
    R0 = Ra * 0.5,
    r = Math.max(8, Math.min(18, Ra * 0.15)),
    oc = A.sess ? mcol(A.orch) : '#8a90b8',
    n = Math.max(6, shown.length);
  // サブエージェントの場所＝腕の先（6 人までは腕を間引いて均等に。それより多いときは等しい間隔の角度に並べる）
  const pos = new Map([[A.orch, [cx, cy]]]);
  shown.forEach((a, i) => {
    const b = n === 6 ? (Math.round((i * 6) / Math.max(1, shown.length)) * TAU) / 6 : (i * TAU) / n - Math.PI / 2;
    pos.set(a.m, [cx + Math.cos(b) * Ra, cy + Math.sin(b) * Ra]);
  });
  // 六花の場所を先に押さえる（コネクタの線がそこを横切らない道を選び、名前が印に重ならないように）
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - r - 6, y - r - 6, x + r + 6, y + r + 6);
  });
  fits.blockBox(cx - R0, cy - R0, cx + R0, cy + R0);
  orchAvoid(A, cx, cy + R0 + 14, fits);
  connectors(A, w, h, mm => pos.get(mm), fits, now, mcol);
  // 中心から子への線（破線）。作業中だけ光が流れる
  ctx.save();
  ctx.setLineDash(SD([3, 5]));
  shown.forEach(a => {
    if (a.s === 'run') return; // 作業中の子へは下の handoff()（渡す・返すの玉が走る）
    const [x, y] = pos.get(a.m);
    ctx.strokeStyle = rgba(C.base, 0.28);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
    fits.line(
      [
        [cx, cy],
        [x, y]
      ],
      0.8
    ); // 名前がこの線の上に乗らないように
  });
  ctx.restore();
  handoff(A, [cx, cy], a => pos.get(a.m) || null, now, mcol, { list: shown, w: 1.2, fits });
  // 司令役＝大きな六花（縁は破線）。腕の先が子の場所なので回さず、作業中は明るさがゆっくり脈打つ
  flake(cx, cy, R0, oc, A.sess ? (A.orchBusy ? 0.8 + 0.2 * Math.sin(now * 2) : 0.7) : 0.45, 0, !D.real, 1.3);
  glowDot(cx, cy, 3 + (A.orchBusy ? 1.5 * Math.sin(now * 3) : 0), oc, A.sess ? 0.9 : 0.4);
  // 子＝小さな雪の結晶。作業中は外に進みの弧（破線）
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m);
    flake(x, y, r, col, a.s === 'idle' ? 0.4 : 1, a.s === 'run' ? now * 0.3 : 0, !D.real, 1);
    if (a.s === 'run') {
      ctx.save();
      ctx.setLineDash(SD([2, 3]));
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r + 5, ...arcSpan(a, -Math.PI / 2, 0.02));
      ctx.stroke();
      ctx.restore();
    }
  });
  // 司令役の名前（NEON と同じ書式）：六花のすぐ下 → すぐ上 → 右 → 左 → 輪の下 → 輪の上 のうち、線・印・札にかからない所へ
  // （線は fits に登録してある。前の所が空いているうちは動かさない）
  orchName(A, cx, cy + R0 + 14, oc, {
    fits,
    w,
    h,
    cands: [
      [cx, cy + R0 + 14, 'center'],
      [cx, cy - R0 - 6, 'center'],
      [cx + R0 + 4, cy + 4, 'left'],
      [cx - R0 - 4, cy + 4, 'right'],
      [cx + R0 * 0.75, cy + R0 * 0.75 + 12, 'left'],
      [cx - R0 * 0.75, cy + R0 * 0.75 + 12, 'right'],
      [cx, cy + Ra + r + 18, 'center'],
      [cx, cy - Ra - r - 10, 'center']
    ]
  });
  // 子の名前：印のすぐそばに、文字だけ
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    subName(a, x, y, r + 8, cx, w, h, fits, mcol(a.m), now); // 進みの弧（r＋5）と印の場所取り（r＋6）の外に
  });
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: CYAN });
export default { '07': d07, 10: d10, 11: d11 };
