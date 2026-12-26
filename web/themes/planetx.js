/* テーマ「PLANET X」：07＝月夜の山あいの湖。木の生えた浮島が 5 つ、静かに上下に浮かび、手前の水が奥へ流れていく
   （2026-12-06 作者の見本と依頼。「手前、下から三分の一ぐらいまで、手前から奥に流れる水を表現する。サンプル画像を丁寧に切り取って描画する。
   浮島は静かに上下に浮かぶ」。前の絵（紫の川。2026-12-03）は design/planetx/src_v1.webp）。
     見本 design/planetx/src.webp を tools/planetx_cut.py で、浮島 5 つ（isl_a〜e）・水から出ている手前の岩（rocks）・
     文字を消して島を抜いた景色（bg）に分けて使う。
     浮島 1 つ＝CPU の多い上位のプロセス（5 つまで。空いた島から順に入る）。浮く高さと木のきらめき（葉の上で小さな光がキラッと光る数）＝CPU。
       上位に入るとふわりと持ち上がり、外れると下がる。プロセスの入っていない島も、飾りとしてゆっくり上下する。
     水面の光の粒 1 つ＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）。
     水（下から三分の一。揺らぎときらめきが手前から奥へ流れ、奥ほど細かく弱くなる）の速さ＝処理の切り替え/s のふだんとの比（実測）。
     起動＝橙、終了＝赤、端の点＝通信先（線は引かない）。空・月・島・水の絵は飾り。10 は標準のまま、11＝淡い青の帯
     空を飛ぶ未知の鳥の群れと、遠くの水面を走る水しぶき（2026-12-15）は planetx_life.js、手前右の大しぶきは planetx_splash.js、
     浮島を跳ねて渡る虹色の生き物と奥を歩く足の長い生き物（2026-12-18）は planetx_fauna.js。どれも飾り */
import { loadFor } from '../core/themeload.js';
import { CFG } from '../core/config.js';
import { ctx } from '../core/draw.js';
import { C, rgba, off, pal, label, named, kernelRate, fieldFooter, centerReadout, legend, causeSpot, causeDraw } from './kit.js';
import { tokenBars } from './space.js';
import { topPicker, pidSpots, startFits, sideLabels, extraNames, commLines, alarmTint } from './common5.js';
import { stepLife, drawBirds, drawChase } from './planetx_life.js';
import { drawSplash, splashActive, setRocks } from './planetx_splash.js';
import { stepFauna, drawHoppers, drawStrider, drawRockbug } from './planetx_fauna.js';

/* 景色（見本から窓の題と下の文字を切り落とした 1254×1172）の中の、切り抜いた浮島の場所 [x, y, 幅, 高さ]（tools/planetx_cut.py の出力と同じ値） */
const SW = 1254,
  SH = 1172;
const ISL = {
  a: [16, 290, 466, 468],
  b: [437, 552, 148, 175],
  c: [597, 634, 79, 66],
  d: [683, 499, 198, 218],
  e: [901, 436, 357, 329]
};
const ORDER = ['a', 'e', 'd', 'b', 'c']; // プロセスが入る順（大きい島から）
const DRAW = ['c', 'b', 'd', 'e', 'a']; // 描く順（奥から）
const ROCK_Y = 736; // rocks.webp の上の端（景色の px。tools/planetx_cut.py の ROCK_TOP − BOX の上）
const HY = 745; // 水の地平線（景色の px。奥の山のもやと水の境）
const W0 = 770,
  W1 = 850; // 水の揺らぎを W0 から始め、W1 で強さいっぱいに（下から三分の一）
/* 島ごとの上下の周期（秒）と位相。「静かに」：周期は 9〜13 秒、幅は ±3.5px（景色の px） */
const BOB = { a: [11.5, 0.3], b: [9.4, 2.1], c: [8.6, 4.0], d: [10.3, 1.2], e: [12.8, 5.1] };
const BOB_A = 3.5;

const IMG = {};
let imgFail = false;
if (typeof Image !== 'undefined')
  for (const n of ['bg', 'rocks', ...ORDER.map(k => 'isl_' + k)]) {
    const im = new Image();
    im.onload = () => (IMG[n] = im);
    im.onerror = () => (imgFail = true);
    loadFor('planetx', im, new URL(`./planetx/${n}.webp`, import.meta.url).href);
  }
const ready = () => IMG.bg && IMG.rocks && ORDER.every(k => IMG['isl_' + k]);

/* 木の葉のある範囲（景色の座標 [x0, y0, x1, y1]）。この中の色のある葉の画素の上で、きらめきが光る */
const CANOPY = {
  a: [30, 294, 477, 520],
  b: [442, 556, 580, 630],
  c: [601, 638, 671, 660],
  d: [687, 503, 876, 610],
  e: [905, 440, 1160, 620]
};
const LEAFPX = {}; // 島 → 葉の画素の場所（島の絵の中の座標）と色
function leafPts(k) {
  if (LEAFPX[k]) return LEAFPX[k];
  const im = IMG['isl_' + k],
    [bx, by] = ISL[k],
    [x0, y0, x1, y1] = CANOPY[k],
    c = off(im.width, im.height),
    g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, im.width, im.height).data,
    out = [];
  for (let y = Math.max(0, y0 - by); y < Math.min(im.height, y1 - by); y += 2)
    for (let x = Math.max(0, x0 - bx); x < Math.min(im.width, x1 - bx); x += 2) {
      const i = (y * im.width + x) * 4,
        r = d[i],
        gg = d[i + 1],
        b = d[i + 2];
      // 葉（緑・黄緑・赤）で、ある程度明るい所。空と雲は青いか色が無い
      if (d[i + 3] > 220 && Math.max(r, gg) - b > 18 && Math.max(r, gg, b) - Math.min(r, gg, b) > 30 && r + gg + b > 170)
        out.push([x, y, r, gg, b]);
    }
  return (LEAFPX[k] = out);
}

/* 水から出ている岩の場所（粒を岩の上に置かないため）。rocks.webp の不透明度を 4px ごとに読む */
let ROCKMAP = null;
function onRock(x, y) {
  if (!ROCKMAP) {
    const im = IMG.rocks,
      c = off(im.width, im.height),
      g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data,
      w = Math.ceil(im.width / 4),
      h = Math.ceil(im.height / 4),
      m = new Uint8Array(w * h);
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++)
        m[yy * w + xx] = d[(Math.min(im.height - 1, yy * 4) * im.width + Math.min(im.width - 1, xx * 4)) * 4 + 3];
    ROCKMAP = { m, w, h };
  }
  const xx = Math.floor(x / 4),
    yy = Math.floor((y - ROCK_Y) / 4);
  if (xx < 0 || yy < 0 || xx >= ROCKMAP.w || yy >= ROCKMAP.h) return false;
  return ROCKMAP.m[yy * ROCKMAP.w + xx] > 40;
}

/* ---------- 浅瀬と深み（2026-12-18 作者「白い線より奥側は急激に深くなっている。手前と深いところで水面の表現は変わるだろうか」） ----------
   作者が引いた線（景色の (64, 756) → (1220, 1033)。窓の写しを景色に合わせて読んだ）より奥は深み、手前（左下）は浅瀬。
   深み：底が見えず暗い青緑に沈み、線のすぐ奥はいちばん暗い（かけ上がりの落ち込み）。浅瀬：水が薄く、底の砂と石の色（くすんだ黄土）が
   うっすら透ける。境は 30px ほどでなじませる。どちらも飾り（水の揺らぎ・流れの速さの実データには掛けない）。
   景色の大きさで 1 回だけ作る（DEPTH）。描くのは水の帯のあと、手前の岩より前 */
const SHELF = [64, 756, 1220, 1033],
  shelfY = x => SHELF[1] + ((SHELF[3] - SHELF[1]) * (x - SHELF[0])) / (SHELF[2] - SHELF[0]);
let DEPTH = null;
function depthLayer() {
  if (DEPTH) return DEPTH;
  const H = SH - W0,
    c = off(SW, H),
    g = c.getContext('2d'),
    im = g.createImageData(SW, H),
    d = im.data,
    sm = (a, b, v) => {
      const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
      return t * t * (3 - 2 * t);
    },
    cosA = Math.cos(Math.atan2(SHELF[3] - SHELF[1], SHELF[2] - SHELF[0]));
  for (let y = 0; y < H; y++) {
    const sy = W0 + y,
      near = sm(HY + 10, HY + 120, sy); // 地平線のそばは、もやと山の映りを残す
    for (let x = 0; x < SW; x++) {
      const dist = (sy - shelfY(x)) * cosA, // 線からの距離（＋手前＝浅瀬、－奥＝深み）
        i = (y * SW + x) * 4;
      if (dist < 0) {
        const deep = sm(0, 60, -dist) * near,
          lip = Math.exp(-(((-dist - 18) / 16) ** 2)) * near; // 線のすぐ奥の落ち込み
        d[i] = 2;
        d[i + 1] = 10;
        d[i + 2] = 20;
        d[i + 3] = Math.round(255 * Math.min(0.6, 0.36 * deep + 0.26 * lip));
      } else {
        const sh = sm(0, 30, dist);
        d[i] = 84;
        d[i + 1] = 86;
        d[i + 2] = 62;
        d[i + 3] = Math.round(255 * 0.1 * sh);
      }
    }
  }
  g.putImageData(im, 0, 0);
  return (DEPTH = c);
}

/* ---------- 山の向こうの雲の稲光（2026-12-18 作者「この奥の方の雲、山の向こうの雲、ここに稲光、薄く雷が発生している」。
   同じ日に「範囲をもっとふやして、雲の形をしっかり残しながら」） ----------
   景色の雲の塊 3 つ（左の大きな雲・山の上の中ほどの雲・右の雲）の中で、ときどき雲が内側から青白く 1〜3 回またたき、
   ときどき細い稲妻がうっすら走る。またたくたびに光る塊が変わる（ときどき全部）。光るのは雲の明るい所だけで、
   暗い空は光らない（雲の形のまま光る）。浮島より奥なので、景色のすぐあと・浮島より先に描く。飾り（データではない） */
const ZONES = [
  [0, 150, 640, 550], // 左の大きな雲（浮島 a の後ろから右へ）
  [560, 310, 900, 450], // 山の上の中ほどの雲
  [900, 240, 1254, 510] // 右の雲
];
const MOONS = [
  [536, 148, 124],
  [1043, 337, 24],
  [510, 387, 9],
  [743, 468, 9]
]; // 月と小さな星 [x, y, 半径]（景色の px。少し大きめ）。雲ではないので光らせない
const inMoon = (x, y) => MOONS.some(([mx, my, r]) => (x - mx) ** 2 + (y - my) ** 2 < r * r);
const GLOW = [];
function glowLayer(k) {
  if (GLOW[k] || !IMG.bg) return GLOW[k];
  const [x0, y0, x1, y1] = ZONES[k],
    w = x1 - x0,
    h = y1 - y0,
    E = 40, // ふちのぼかしの幅（景色の px）
    c = off(w, h),
    g = c.getContext('2d');
  g.drawImage(IMG.bg, x0, y0, w, h, 0, 0, w, h);
  const src = g.getImageData(0, 0, w, h),
    d = src.data;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const lum = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255,
        t = Math.max(0, Math.min(1, (lum - 0.2) / 0.45)),
        cloud = t * t * (3 - 2 * t), // 雲の明るい所だけ（暗い空は 0）
        ex = Math.min(x0 === 0 ? E : x, x1 >= SW ? E : w - 1 - x) / E, // 絵の端に接する側はぼかさない
        ey = Math.min(y, h - 1 - y) / E,
        edge = Math.min(1, ex, ey);
      d[i] = 196;
      d[i + 1] = 212;
      d[i + 2] = 255;
      d[i + 3] = inMoon(x0 + x, y0 + y) ? 0 : Math.round(255 * cloud * edge * edge);
    }
  g.putImageData(src, 0, 0);
  return (GLOW[k] = c);
}
const storm = { next: 4, pulses: [], bolt: null, hold: null }; // hold: 確かめ用（光り続ける強さ）
function stepStorm(dt) {
  storm.next -= dt;
  if (storm.next <= 0) {
    // 1〜3 回またたく（間は 0.08〜0.3 秒）。強さはそのつど
    let t = 0;
    for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) {
      storm.pulses.push({ t: -t, a: 0.5 + rnd() * 0.5, k: 0.08 + rnd() * 0.12, z: rnd() < 0.2 ? -1 : Math.floor(rnd() * ZONES.length) });
      t += 0.08 + rnd() * 0.22;
    }
    if (rnd() < 0.45) storm.bolt = { t: -rnd() * t, T: 0.35, pts: boltPath() };
    storm.next = 5 + rnd() * 16;
  }
  for (const p of storm.pulses) p.t += dt;
  storm.pulses = storm.pulses.filter(p => p.t < p.k * 6);
  if (storm.bolt && (storm.bolt.t += dt) > storm.bolt.T) storm.bolt = null;
}
/* 細い稲妻：雲の塊の中ほどの上から下へ、折れながら（枝が 1 本出ることも） */
function boltPath() {
  const z = Math.floor(rnd() * ZONES.length),
    [x0, y0, x1, y1] = ZONES[z],
    lines = [],
    end = y1 - 40 - rnd() * 40;
  let x = x0 + 60 + rnd() * (x1 - x0 - 120),
    y = y0 + 50 + rnd() * 50,
    pts = [[x, y]];
  while (y < end) {
    x += (rnd() - 0.5) * 12;
    y += 4 + rnd() * 7;
    pts.push([x, y]);
    if (rnd() < 0.12 && lines.length < 1) {
      const b = [[x, y]];
      let bx = x,
        by = y;
      for (let j = 0; j < 4; j++) b.push([(bx += (rnd() - 0.3) * 10), (by += 3 + rnd() * 5)]);
      lines.push(b);
    }
  }
  lines.unshift(pts);
  return { z, lines };
}
function drawStorm(X, Y, s) {
  if (!glowLayer(0)) return;
  const I = ZONES.map(() => 0);
  for (const p of storm.pulses)
    if (p.t > 0) {
      const v = p.a * (p.t < 0.025 ? p.t / 0.025 : Math.exp(-(p.t - 0.025) / p.k));
      ZONES.forEach((_, k) => (I[k] += p.z < 0 || p.z === k ? v : 0));
    }
  if (storm.hold !== null) {
    I.fill(storm.hold);
    if (!storm.bolt && storm.hold > 0) storm.bolt = { t: 0.03, T: 1e9, pts: boltPath() };
    if (storm.bolt) storm.bolt.t = 0.03;
  }
  const b = storm.bolt;
  if (b && b.t > 0) I[b.pts.z] = Math.max(I[b.pts.z], 0.6); // 稲妻の走る雲は必ず光る
  if (Math.max(...I) < 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ZONES.forEach(([x0, y0, x1, y1], k) => {
    if (I[k] < 0.01) return;
    ctx.globalAlpha = Math.min(1, I[k]) * 0.9;
    ctx.drawImage(glowLayer(k), X(x0), Y(y0), (x1 - x0) * s, (y1 - y0) * s);
  });
  if (b && b.t > 0) {
    // 雲の中なので薄く、ぼかして。その雲の塊の中だけ
    const [x0, y0, x1, y1] = ZONES[b.pts.z];
    ctx.beginPath();
    ctx.rect(X(x0), Y(y0), (x1 - x0) * s, (y1 - y0) * s);
    for (const [mx, my, r] of MOONS) (ctx.moveTo(X(mx + r), Y(my)), ctx.arc(X(mx), Y(my), r * s, 0, Math.PI * 2)); // 月の前には走らせない
    ctx.clip('evenodd');
    const a = 0.65 * (b.t < 0.04 ? 1 : Math.exp(-(b.t - 0.04) / 0.09)) * (0.6 + 0.4 * Math.sin(b.t * 90));
    ctx.globalAlpha = Math.max(0, a);
    ctx.strokeStyle = 'rgb(220,230,255)';
    ctx.shadowColor = 'rgba(190,210,255,0.9)';
    ctx.shadowBlur = 9 * s;
    ctx.lineJoin = 'round';
    b.pts.lines.forEach((pts, j) => {
      ctx.lineWidth = Math.max(0.6, (j ? 0.8 : 1.5) * s);
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke();
    });
  }
  ctx.restore();
}

/* 水の奥行き：地平線から y までの近さ（0 奥 〜 1 手前）と、奥行きの座標 z（遠いほど大きい。波の山が z の増える向き＝奥へ進む） */
const depth = y => Math.max(0, Math.min(1, (y - HY) / (SH - HY)));
const zOf = y => 100 / (y - HY + 6);

/* ---------- 07 ---------- */
const pick = topPicker(5),
  spot = pidSpots(),
  SLOT = new Map(), // pid → { k（島の名前）, e（0〜1 入り具合）, lift（ならした CPU） }
  st = { flow: 1, ph: 0, glint: [], spark: {}, seed: 99 };
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};

function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt);
  if (!ready()) {
    ctx.fillStyle = '#0a0f14';
    ctx.fillRect(0, 0, w, h);
    label(imgFail ? '絵（web/themes/planetx/）を読めません' : '…', w / 2, h / 2, rgba(imgFail ? C.warn : C.hi, 0.6), 12, 'center');
    return;
  }
  setRocks(IMG.rocks, ROCK_Y); // 大しぶき用の岩の奥行きの表（最初の 1 回だけ作る。大しぶきの出だしでつかえないように）
  // 絵を窓いっぱいに（はみ出した端は切る）。景色の座標 → 画面
  const s = Math.max(w / SW, h / SH),
    ox = (w - SW * s) / 2,
    oy = (h - SH * s) / 2,
    X = x => ox + x * s,
    Y = y => oy + y * s;
  ctx.drawImage(IMG.bg, ox, oy, SW * s, SH * s);
  stepStorm(dts);
  drawStorm(X, Y, s); // 山の向こうの雲の稲光（浮島より奥）
  const V = { X, Y, s, w, h };
  stepLife(dts, Math.max(0, -ox / s), Math.min(SW, (w - ox) / s));

  // 流れの速さ＝処理の切り替え/s のふだんとの比（ゆっくり寄せる）
  const want = Math.min(2.6, 0.35 + 0.55 * (kernelRate() || 1));
  st.flow += (want - st.flow) * (1 - Math.exp(-dts / 3));
  st.ph += dts * 1.3 * st.flow;

  // ---- 水（下から三分の一）。景色を細い横の帯に切り、帯ごとに横へずらし、少し上下の行から写す。
  //      ずれの山は奥行きの座標 z の増える向きに進む＝手前から奥へ流れる。手前ほど大きく、奥ほど細かく弱い ----
  const ws = Math.max(0, Math.floor((0 - oy) / s)); // 窓の上で切れている所は描かない
  let sy = Math.max(W0, ws);
  const yEnd = Math.min(SH, Math.ceil((h - oy) / s));
  while (sy < yEnd) {
    const dep = depth(sy),
      bh = 1.5 + 3.5 * dep, // 帯の高さ（手前ほど太い）
      z = zOf(sy),
      p1 = z * 280 - st.ph * 2.2,
      p2 = z * 170 - st.ph * 1.5 + 1.7,
      p3 = sy * 0.9 + st.ph * 0.7, // 横の細かいさざ波（帯ごとにばらつかせる）
      fade = Math.min(1, (sy - W0) / (W1 - W0)),
      amp = fade * (0.4 + 3.2 * dep),
      dx = amp * (Math.sin(p1) + 0.55 * Math.sin(p2) + 0.25 * Math.sin(p3)),
      dyS = amp * 0.7 * Math.cos(p1 * 0.9 + 0.4),
      h0 = Math.min(bh, SH - sy),
      src = Math.max(HY, Math.min(SH - h0, sy + dyS));
    ctx.drawImage(IMG.bg, 0, src, SW, h0, X(dx), Y(sy), SW * s, h0 * s + 0.6);
    sy += bh;
  }
  // 左右の端で帯がずれた分の隙間を、元の絵の端で埋める
  ctx.drawImage(IMG.bg, 0, W0, 5, SH - W0, X(0), Y(W0), 5 * s, (SH - W0) * s);
  ctx.drawImage(IMG.bg, SW - 5, W0, 5, SH - W0, X(SW - 5), Y(W0), 5 * s, (SH - W0) * s);
  // 浅瀬と深み（作者の線より奥は暗く沈み、手前は底の色がうっすら透ける）
  ctx.drawImage(depthLayer(), X(0), Y(W0), SW * s, (SH - W0) * s);

  // 水面のきらめき（細い光の筋。手前で生まれて奥へ流れ、奥ほど小さく遅くなって消える）
  const nG = CFG.particles ? 70 : 24;
  while (st.glint.length < nG) st.glint.push({ z: zOf(SH) + rnd() * 1.2, x: rnd() * SW, l: 0.6 + rnd() * 0.8, b: rnd() });
  if (st.glint.length > nG) st.glint.length = nG;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const zTop = zOf(W0);
  for (const q of st.glint) {
    q.z += dts * 0.05 * st.flow;
    if (q.z > zTop) {
      q.z = zOf(SH) + rnd() * 0.05;
      q.x = rnd() * SW;
    }
    const yy = HY - 6 + 100 / q.z,
      dep = depth(yy),
      x = X(q.x),
      y = Y(yy),
      len = (2 + 16 * dep) * q.l * s,
      a = Math.min(1, (zTop - q.z) / (zTop * 0.35)) * Math.min(1, (yy - W0) / (W1 - W0)) * (0.06 + 0.12 * q.b) * (0.4 + dep);
    if (a <= 0.004 || y > h + 4) continue;
    ctx.strokeStyle = `rgba(214,236,250,${a})`;
    ctx.lineWidth = Math.max(0.5, (0.4 + 1.4 * dep) * s);
    ctx.beginPath();
    ctx.moveTo(x - len, y);
    ctx.quadraticCurveTo(x, y - len * 0.12, x + len, y);
    ctx.stroke();
  }
  ctx.restore();

  // ---- プロセス ----
  const { all, top, topSet } = pick(now),
    byPid = new Map(all.map(p => [p.o.pid, p])),
    at = new Map();
  // 浮島の出入り：上位に入ると空いた島に入って持ち上がり、外れると下がって島を空ける
  for (const p of top)
    if (p && !SLOT.has(p.o.pid)) {
      const used = new Set([...SLOT.values()].map(v => v.k)),
        k = ORDER.find(k => !used.has(k));
      if (k) SLOT.set(p.o.pid, { k, e: 0, lift: 0 });
    }
  const onIsl = {};
  for (const [pid, I] of SLOT) {
    const p = byPid.get(pid),
      up = topSet.has(pid) && p && !p.dead;
    I.e = Math.max(0, Math.min(1, I.e + (up ? dts / 1.5 : -dts / 1.5)));
    if (p) I.lift += (Math.min(1, (+p.o.cpu || 0) / 20) - I.lift) * (1 - Math.exp(-dts / 2));
    if (I.e <= 0 && !up) SLOT.delete(pid);
    else onIsl[I.k] = { p, I };
  }
  // 島ごとの上下のずれ（景色の px）。静かに上下し、プロセスが入っていれば CPU の分だけ高く浮く（±3.5px、CPU で最大 6px 高く）
  const dyIsl = {};
  for (const k of DRAW) {
    const q = onIsl[k],
      [T, ph] = BOB[k],
      e = q ? q.I.e * q.I.e * (3 - 2 * q.I.e) : 0,
      wv = (Math.PI * 2 * now) / T + ph;
    dyIsl[k] = (Math.sin(wv) * 0.8 + Math.sin(wv * 0.43 + ph) * 0.2) * BOB_A - e * (2 + 4 * (q ? q.I.lift : 0));
  }
  stepFauna(dts, dyIsl);

  // 水面の光の粒（ほかのプロセス）。水の上に散らす（岩の上には置かない）
  const kW = Math.round(w) + 'x' + Math.round(h);
  ctx.save();
  for (const p of all) {
    const I = SLOT.get(p.o.pid);
    if (I && I.e > 0.3) continue;
    const [sx, sy2] = spot(p.o.pid, kW, r => {
        let q = [0, 0];
        for (let i = 0; i < 12; i++) {
          const v = Math.pow(r(), 1.5); // 奥（地平線の近く）ほど多く
          q = [8 + r() * (SW - 16), HY + 22 + v * (SH - HY - 32)];
          if (!onRock(q[0], q[1])) break;
        }
        return q;
      }),
      x = X(sx),
      y = Y(sy2) + (1 - p.fade) * 3,
      dep = depth(sy2), // 手前ほど大きい
      rr = Math.max(0.7, (0.5 + 2.4 * Math.sqrt(Math.min(2500, Math.max(0, +p.o.mem || 0)) / 1500)) * (0.35 + dep) * s * 1.4),
      cpu = Math.min(1, (+p.o.cpu || 0) / 10),
      col = p.dead ? C.crit : p.fresh ? C.warn : null,
      a = (col ? 0.95 : 0.3 + 0.65 * cpu) * p.fade;
    if (x < -4 || x > w + 4 || y > h + 4 || y < -4) continue;
    at.set(p.o.pid, [x, y]);
    if (rr > 1.6) {
      const gr = ctx.createRadialGradient(x, y, 0, x, y, rr * 2.6);
      gr.addColorStop(0, rgba(col || [214, 236, 250], a * 0.55));
      gr.addColorStop(1, rgba(col || [214, 236, 250], 0));
      ctx.fillStyle = gr;
      ctx.fillRect(x - rr * 2.6, y - rr * 2.6, rr * 5.2, rr * 5.2);
    }
    ctx.fillStyle = rgba(col || [236, 246, 255], a);
    ctx.beginPath();
    ctx.ellipse(x, y, rr, rr * 0.45, 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();

  // 遠くの水面を走る水しぶき（浮島の根元と手前の岩より奥なので、それらより先に描く）
  drawChase(ctx, V, CFG.particles !== false);

  // 水から出ている手前の岩（揺らさない）
  ctx.drawImage(IMG.rocks, X(0), Y(ROCK_Y), SW * s, IMG.rocks.height * s);
  drawRockbug(ctx, V); // 左下の小石（石に化ける甲虫。ときどき起きて浅い水を歩く）

  drawStrider(ctx, V, true); // 霞の奥をたまに歩く、もう 1 頭の足の長い生き物（どの浮島よりも奥）

  // 浮島（奥から）。静かに上下し、プロセスが入っていれば CPU の分だけ高く浮く
  for (const k of DRAW) {
    const [bx, by, bw, bh] = ISL[k],
      q = onIsl[k],
      e = q ? q.I.e * q.I.e * (3 - 2 * q.I.e) : 0,
      lift = q ? q.I.lift : 0,
      dy = dyIsl[k],
      x = X(bx),
      y = Y(by + dy),
      im = IMG['isl_' + k];
    const col = q && q.p ? (q.p.dead ? C.crit : q.p.fresh ? C.warn : null) : null;
    ctx.save();
    if (col) {
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
    }
    ctx.drawImage(im, x, y, bw * s, bh * s);
    ctx.restore();
    // 木のきらめき：葉の上で小さな光がキラッと僅かに光る。数＝CPU（プロセスのいない島は光らない。飾りをデータのふりにしない）
    const L = leafPts(k),
      sp = st.spark[k] || (st.spark[k] = []);
    if (L.length && CFG.particles !== false) {
      const rate = 7 * lift * e; // 1 秒あたり
      if (rnd() < rate * dts && sp.length < 14)
        sp.push({ i: Math.floor(rnd() * L.length), t: 0, T: 0.5 + rnd() * 0.7, z: 0.7 + rnd() * 0.6 });
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of sp) {
        f.t += dts;
        const [lx, ly, r0, g0, b0] = L[f.i],
          a = Math.sin(Math.PI * Math.min(1, f.t / f.T)) * 0.8,
          px = x + lx * s,
          py = y + ly * s,
          rr = (1.2 + 1.6 * f.z) * Math.max(0.8, s * 1.4),
          tc = `rgba(${((r0 + 255 * 2) / 3) | 0},${((g0 + 255 * 2) / 3) | 0},${((b0 + 255 * 2) / 3) | 0},`;
        ctx.strokeStyle = tc + a + ')';
        ctx.lineWidth = Math.max(0.5, rr * 0.22);
        ctx.beginPath();
        ctx.moveTo(px - rr, py);
        ctx.lineTo(px + rr, py);
        ctx.moveTo(px, py - rr);
        ctx.lineTo(px, py + rr);
        ctx.stroke();
        ctx.fillStyle = tc + a * 0.9 + ')';
        ctx.beginPath();
        ctx.arc(px, py, rr * 0.28, 0, 7);
        ctx.fill();
      }
      ctx.restore();
      st.spark[k] = sp.filter(f => f.t < f.T);
    }
    if (q && q.p && q.I.e > 0.3) at.set(q.p.o.pid, [x + bw * s * 0.5, y + bh * s * 0.5]);
    drawHoppers(ctx, V, k, dyIsl); // この島の上の、跳ねる虹色の生き物
    if (k === 'd') drawBirds(ctx, V, true); // 遠い鳥は奥から 3 番目の浮島 d と 4 番目の e のあいだを飛ぶ（12-18 作者）
    if (k === 'c') {
      // ずっと奥を歩く足の長い生き物（いちばん奥の浮島 c より手前、b より奥）。足元より手前の岩は、その幅だけ描き直す
      const sx = drawStrider(ctx, V);
      if (sx) {
        const x0 = Math.max(0, Math.floor(sx[0])),
          x1 = Math.min(SW, Math.ceil(sx[1])),
          hh = Math.min(IMG.rocks.height, 90);
        if (x1 > x0) ctx.drawImage(IMG.rocks, x0, 0, x1 - x0, hh, X(x0), Y(ROCK_Y), (x1 - x0) * s, hh * s);
      }
    }
  }

  drawBirds(ctx, V, false); // 近い鳥（いちばん手前の浮島 a より手前。少し大きく）

  // 手前右の大しぶき（planetx_splash.js）。浮島より手前。手前の岩とは粒ごとに前後を比べる
  if (splashActive()) drawSplash(ctx, V);

  // ---- 中央の CPU・凡例・札・通信先 ----
  const legItems = [
    '浮島＝CPU の多い上位5',
    '浮く高さ・木のきらめき＝CPU',
    '水面の光の粒＝ほかのプロセス（大きさ＝メモリ）',
    '水の流れ＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙、終了＝赤',
    '絵・鳥・生き物・水しぶきは飾り'
  ];
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    lgB = legend(w, legItems, 16, false),
    rx = Math.max(56 * cs, w * 0.17),
    ry = Math.max(Y(200), 100 * cs, lgB[3] + 40 * cs);
  centerReadout(rx, ry, cs);
  const fits = startFits(w, now, legItems, [rx - 50 * cs, ry - 40 * cs, rx + 50 * cs, ry + 30 * cs]);
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now);
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    w / 2,
    { plate: 'rgba(8,14,20,.6)' }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: '#cfe2ee', lines: false });
  causeDraw(cz);

  alarmTint(w, h, w / 2, Y(HY));
  legend(w, legItems);
  fieldFooter(w, h, now, X(640), Y(HY), Math.min(w, h) * 0.45, E.list.length, '水の流れ');
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#b8d8ec' });
export default { '07': d07, 11: d11 };

/* 確かめ用（ブラウザの開発ツールから。描画には使わない）: 稲光をすぐ起こす */
export const _debugStorm = { now: () => (storm.next = 0), hold: I => ((storm.hold = I === undefined ? null : I), (storm.bolt = null)) };
