/* テーマ「蛍」（FIREFLY）：07＝森の中の小さな池のほとりから、蛍を静かに眺める（2026-11-30 夜 作者。見本 design/firefly_pond.html 案3）。
     蛍 1 匹＝1 プロセス。近さ＝メモリ（多いほど手前）、明るさと明滅の速さ＝CPU、名前の札＝CPU の多い上位8、
     波紋とさざ波＝処理の切り替え/s のふだんとの比、起動＝橙の蛍、終了＝赤くなって消える、端の点＝通信先（線は引かない）。
     景色（森・月・霧・池・睡蓮・草）は飾り。2026-12-05 作者「サンプル画像の景色を切り取り忠実に再現。手前のホタルの形は再現しなくて良い。
     ホタルの存在感は光だけが点滅」で、景色を見本の写真（design/firefly/src.png を tools/firefly_cut.py で切り抜いた web/themes/firefly/bg.webp）に替えた。
     2026-12-06 作者「この画像を切り抜いて使用して。正確に描写。もう少し月明かりを落として蛍が映える暗さに」で見本を新しい絵（1254px）に替え、切り抜くときに暗くした。
     蛍は光だけ。近いほど写真の下（足もと）・大きく、遠いほど向こう岸の水際と森の中・小さく、水の上の蛍は水面に映る。
   10＝池の上の蛍の群れ（中心の大きな光＝司令役、まわり＝サブエージェント。自己申告なので輪と札は破線）。11＝蛍色の帯 */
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
  label,
  named,
  kernelRate,
  fieldFooter,
  agents,
  centerReadout,
  legend,
  placer,
  drift,
  SD,
  arcSpan,
  ellipseSkip,
  causeSpot,
  causeDraw
} from './kit.js';
import { tokenBars } from './space.js';
import { daylight, grade, tintScene, calm } from './daylight.js';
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
  subAvoid,
  connectors,
  handoff
} from './common5.js';

const FF = [190, 255, 120], // 蛍の光
  CORE = [245, 255, 220],
  MOON = [175, 198, 208],
  LINE = '#d8f5b0';
function noise1(seed) {
  const r = rng(seed),
    P = new Float32Array(512);
  for (let i = 0; i < 512; i++) P[i] = r();
  return x => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return P[i & 511] * (1 - u) + P[(i + 1) & 511] * u;
  };
}
const nR = noise1(55),
  nX = noise1(71),
  nY = noise1(93);
/* 蛍の光り方（2026-12-05 作者「もっとゆっくり。ふわりと光ってふわりと消える」）。
   1 回の明滅＝1/hz 秒。前の 55% でゆっくり灯って消え（sin² なので点き始めと消え際がなめらか）、残りは暗く休む */
function glow(now, hz, ph) {
  const q = (now * hz + ph / 6.283) % 1,
    L = 0.55;
  return q < L ? Math.pow(Math.sin((Math.PI * q) / L), 2) : 0;
}

/* ---------- 07 森の池の蛍 ---------- */
/* 景色は見本の写真（tools/firefly_cut.py が札・線・蛍の光・手前の蛍の形を消して切り抜く。web/themes/firefly/bg.webp、SW×SH）。
   写真の中の場所（px）: 向こう岸の水際（霧の線）、手前の岸。蛍は光だけを描いて明滅させる（形は描かない。2026-12-05 作者） */
const SW = 1206,
  SH = 1112,
  U = 1.49, // 写真の 1px の大きさ（前の見本 809px 幅を 1 とした比。動きの幅・波紋の大きさを見た目でそろえる）
  SHORE = 660, // 向こう岸の水際（霧の線）の高さ
  NEAR = 1080, // 手前の岸の足もとの高さ（いちばん近い蛍の下）
  WATER_END = 1065, // 水面の下の端（その下は手前の岸）
  POND = { far: [210, 1206], near: [360, 1090] }; // 水面の左右（向こう岸／手前。手前ほど左右の草が張り出す）
let BG = null,
  SKY = null; // 空の所だけの型（景色の時刻で、残照・明け方の白みを空にだけ載せる）
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => {
    BG = im;
    SKY = skyMask(im);
  };
  loadFor('firefly', im, new URL('./firefly/bg.webp', import.meta.url).href);
}
/* 空の型（写真の半分の大きさ）。紺色で、上のほうにある所だけ。木の葉（緑）と月（白）は入らない */
function skyMask(im) {
  try {
    const q = 2,
      w = Math.round(SW / q),
      h = Math.round(SH / q),
      c = off(w, h),
      g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h),
      p = d.data,
      yEnd = (SHORE * 0.62) / q;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          b = p[i + 2],
          k = Math.max(0, Math.min(1, (b - Math.max(p[i], p[i + 1]) - 3) / 12)) * Math.max(0, Math.min(1, (yEnd - y) / (yEnd * 0.25)));
        p[i] = p[i + 1] = p[i + 2] = 255;
        p[i + 3] = Math.round(255 * k);
      }
    g.putImageData(d, 0, 0);
    const m = off(w, h),
      mg = m.getContext('2d');
    mg.filter = 'blur(1.5px)'; // 葉の縁を柔らかく
    mg.drawImage(c, 0, 0);
    return { m, t: off(w, h), key: '' };
  } catch {
    return null;
  }
}
/* 景色の時刻（蛍のテーマは夜の景色が本体。2026-12-14 作者）。夕方は残照、夜更けは暗く、明け方は空が白む。
   昼は日の入り・日の出の色で止める（蛍は 1 匹 1 プロセスなので、時刻で数も明るさも変えない）。
   a＝空に載せる光の濃さ、top・hor＝空の上と下の色、mul＝景色全体に掛ける色（夜更けに暗く） */
const FW = [255, 255, 255],
  FF_PM = [
    [-40, { a: 0, top: [40, 50, 100], hor: [80, 70, 120], mul: [200, 200, 214] }],
    [-20, { a: 0, top: [40, 50, 100], hor: [80, 70, 120], mul: FW }],
    [-12, { a: 0.16, top: [40, 50, 100], hor: [80, 70, 120], mul: FW }],
    [-6, { a: 0.45, top: [50, 62, 120], hor: [150, 95, 120], mul: FW }],
    [0, { a: 0.6, top: [70, 85, 150], hor: [220, 120, 90], mul: FW }]
  ],
  FF_AM = [
    [-40, { a: 0, top: [40, 52, 95], hor: [90, 100, 130], mul: [200, 200, 214] }],
    [-20, { a: 0, top: [40, 52, 95], hor: [90, 100, 130], mul: FW }],
    [-12, { a: 0.18, top: [40, 52, 95], hor: [90, 100, 130], mul: FW }],
    [-6, { a: 0.4, top: [60, 75, 125], hor: [170, 160, 170], mul: FW }],
    [0, { a: 0.55, top: [90, 110, 160], hor: [235, 190, 160], mul: FW }]
  ];
function skyTime(G) {
  const L = daylight(),
    v = grade(L.am ? FF_AM : FF_PM, L.alt),
    { s } = G;
  tintScene(ctx, G.ox, G.oy, SW * s, SH * s, { mul: v.mul });
  const a = v.a * (0.4 + 0.6 * calm()); // 注意・危険のあいだは残照を弱める
  if (!SKY || a < 0.01) return;
  const { m, t } = SKY,
    rgb = c => `rgb(${c.map(Math.round).join(',')})`,
    key = rgb(v.top) + rgb(v.hor);
  if (key !== SKY.key) {
    // 色が変わったときだけ作り直す（10 秒に 1 回ほど）
    SKY.key = key;
    t.width = m.width;
    t.height = m.height;
    const g = t.getContext('2d'),
      gr = g.createLinearGradient(0, 0, 0, (SHORE * 0.62) / 2);
    gr.addColorStop(0, rgb(v.top));
    gr.addColorStop(1, rgb(v.hor));
    g.fillStyle = gr;
    g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(m, 0, 0);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(t, G.ox, G.oy, SW * s, SH * s);
  ctx.restore();
}
/* 写真を窓いっぱいに（はみ出す所は切る。池の真ん中を窓の真ん中寄りに） */
function fit(w, h) {
  const s = Math.max(w / SW, h / SH),
    ox = Math.min(0, Math.max(w - SW * s, w / 2 - (SW / 2) * s)),
    oy = Math.min(0, Math.max(h - SH * s, h * 0.58 - SHORE * s));
  return { s, ox, oy, P: (x, y) => [ox + x * s, oy + y * s] };
}
/* 奥行き d（0＝足もと、1＝向こう岸）の水面・地面の高さ（写真の px）。遠いほど水際へ詰まる */
const groundY = d => SHORE + (NEAR - SHORE) * Math.pow(1 - d, 1.7);
const onWater = (x, d) => {
  const y = groundY(d),
    f = (y - SHORE) / (NEAR - SHORE);
  return (
    y > SHORE + 2 &&
    y < WATER_END &&
    x > POND.far[0] + (POND.near[0] - POND.far[0]) * f &&
    x < POND.far[1] + (POND.near[1] - POND.far[1]) * f
  );
};
const pick = topPicker(8),
  spot = pidSpots(),
  st = { d: new Map(), rip: [], ripT: 0, seed: 9 };
const rnd = () => {
  st.seed = (st.seed * 16807) % 2147483647;
  return st.seed / 2147483647;
};
/* 蛍 1 匹の光（2026-12-06 作者「もっとリアルに。明るい部分から繊細なグラデーションで徐々に暗くなる」）。
   光の形は 1 回だけ画素ごとに計算した絵（芯は同日「もう少し強く」で 1.5 倍・1.5 倍の広さに）（色ごとに覚える）を、明るさ a で重ねる。芯は白に近い黄、そこから黄緑へ、
   明るさは芯（ガウス）＋レンズのにじみ（距離の 2 乗でゆるやかに落ちる）＋夜霧の広い暈の和で、端で 0 へなめらかに閉じる。
   8bit の段（帯）が見えないよう、ごく小さな揺らぎ（ディザ）を足す */
const GLOW_R = 10, // 光の届く半径＝芯の半径の何倍か（2026-12-06「周りの光をもう少し小さく」で 18→13→10）
  GLOW_N = 192,
  SPARK_N = 32,
  glowSpr = new Map();
const toRgb = col => (typeof col === 'string' ? (col.startsWith('#') ? hex2(col) : FF) : col); // 注意・危険の色は '#rrggbb' のことがある
/* 光の絵の色は 16 段ごとに丸める（異常時は基本色が少しずつ移るので、そのままだと毎フレーム絵を作り直してしまう。2026-12-07） */
const GLOW_Q = 16,
  qRgb = col => toRgb(col).map(v => Math.min(255, Math.round(v / GLOW_Q) * GLOW_Q));
const keep = (key, c) => {
  if (glowSpr.size >= 96) glowSpr.delete(glowSpr.keys().next().value); // いっぱいなら一番古い絵だけ捨てる
  glowSpr.set(key, c);
  return c;
};
/* 光の絵を 1 回だけ画素ごとに作る（f(t)＝半径の割合 t での [色, 明るさ]。8bit の段が見えないようディザを足す） */
function paint(n, f) {
  const c = off(n, n),
    g = c.getContext('2d'),
    img = g.createImageData(n, n),
    px = img.data,
    h = n / 2;
  let seed = 7;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const t = Math.hypot(x + 0.5 - h, y + 0.5 - h) / h,
        i = (y * n + x) * 4;
      if (t >= 1) continue;
      const [cc, I] = f(t);
      seed = (seed * 16807) % 2147483647;
      px[i] = cc[0];
      px[i + 1] = cc[1];
      px[i + 2] = cc[2];
      px[i + 3] = Math.max(0, Math.min(255, Math.round(I * 255 + (seed / 2147483647 - 0.5))));
    }
  g.putImageData(img, 0, 0);
  return c;
}
/* 光のにじみ（芯＝黄緑のガウス＋レンズのにじみ＋夜霧の暈）。芯は飽和させない（真ん中の明るい点が見えるように） */
function glowSprite(col) {
  col = qRgb(col);
  const key = 'g' + col.join(',');
  let c = glowSpr.get(key);
  if (c || typeof document === 'undefined') return c || null;
  const k = 1 / GLOW_R, // 芯の半径（t の単位）
    outer = mix(col, [110, 190, 120], 0.35); // 外の暈は少し青みの緑（夜霧に溶ける色）
  c = paint(GLOW_N, t => {
    const hot = 0.4 * Math.exp(-Math.pow(t / (k * 0.9), 2)),
      lens = 0.45 / Math.pow(1 + Math.pow(t / (k * 2.1), 2), 0.85),
      haze = 0.13 * Math.exp(-Math.pow(t / 0.5, 2)),
      u = Math.min(1, t / (k * 2.6)),
      m = u * u * (3 - 2 * u);
    return [
      mix(mix(CORE, col, 0.55 + 0.45 * m), outer, Math.min(1, t * 1.4) * 0.7),
      Math.min(1, (hot + lens + haze) * Math.pow(1 - t * t, 2))
    ];
  });
  return keep(key, c);
}
/* 真ん中のわずかな明るい点（2026-12-06 作者「中心の光は少し小さく、その中心にもっと鮮やかなわずかな明るい点」）。にじみの上に足す */
function sparkSprite(col) {
  col = qRgb(col);
  const key = 's' + col.join(',');
  let c = glowSpr.get(key);
  if (c || typeof document === 'undefined') return c || null;
  const cc = mix(col, [255, 255, 150], 0.75);
  c = paint(SPARK_N, t => [cc, Math.exp(-Math.pow(t / 0.42, 2))]);
  return keep(key, c);
}
function fly(x, y, core, a, col) {
  if (a < 0.01) return;
  const spr = glowSprite(col),
    sp = sparkSprite(col);
  if (!spr) return;
  const R = core * GLOW_R,
    r = Math.max(1.2, core * 0.9);
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(spr, x - R, y - R, R * 2, R * 2);
  ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}
function d07(w, h, now, dt) {
  pal();
  const dts = Math.min(0.1, dt),
    G = fit(w, h),
    { s, P } = G;
  const kr = kernelRate(),
    { all, top, topSet } = pick(now),
    aq = Math.max(0, Math.min(1, (D.level - 0.3) / 0.5)),
    mixK = aq * aq * (3 - 2 * aq),
    base = mix(FF, C.base, (Math.round(mixK * 8) / 8) * 0.6); // 異常時（光の絵を作り直す回数を抑えるため 8 段に丸める）は蛍の色が注意・危険の色へ寄る（起動の橙と紛れないよう、寄せきらない）
  ctx.fillStyle = '#03090b';
  ctx.fillRect(0, 0, w, h);
  if (BG) {
    ctx.drawImage(BG, G.ox, G.oy, SW * s, SH * s);
    skyTime(G);
  } else label('景色を読み込んでいます', w / 2, h / 2, rgba(C.hi, 0.55), 10, 'center');
  // 蛍の場所。横・高さ・明滅の位相は PID で決まり、近さ＝メモリ（多いほど手前。約 8 秒でならす）
  const kW = 'ff' + SW,
    home = r => [r(), r(), r() * 6.283, 0.6 + r() * 0.8, r()];
  const list = [],
    yTop = (h / 3 - G.oy) / s, // 飛ぶ高さの上の限り＝窓の下から 3 分の 2（写真の px）
    causeName = D.causes && D.causes[0] && D.causes[0].proc; // 警告の原因の蛍は必ず出す（輪を付けるため）
  for (const p of all) {
    // 蛍の数は半分に（2026-12-05 作者）。名前付きの上位8・起動・終了の蛍は必ず出し、ほかは PID で半分を選ぶ
    if (hash('ffn' + p.o.pid) < 0.5 && !topSet.has(p.o.pid) && p.o.name !== causeName && !p.fresh && !p.dead) continue;
    const [u, hv, ph, sp, zr] = spot(p.o.pid, kW, home),
      dt0 = Math.min(1, Math.pow(1 - Math.min(1, Math.sqrt(Math.max(0, p.o.mem) / 900)), 1.2) * (0.75 + zr * 0.5)),
      d0 = st.d.get(p.o.pid) ?? dt0,
      d = d0 + (dt0 - d0) * (1 - Math.exp(-dts / 8));
    st.d.set(p.o.pid, d);
    // ふらふらとゆっくり飛ぶ（2026-12-05 作者「直線的ではなく」）。行き先はなめらかな乱れ（ノイズ）で気ままに変わり、
    // その上に小さなよろめきを重ねる。速さは個体ごと。近いほど大きく動いて見える
    const t = now * 0.05 * sp,
      k0 = ph * 40,
      nearK = 1 - d,
      wx = ((nX(t + k0) - 0.5) * 100 + (nX(t * 4.1 + k0 + 200) - 0.5) * 9) * U,
      wy = ((nY(t * 1.3 + k0) - 0.5) * 44 + (nY(t * 4.7 + k0 + 300) - 0.5) * 7) * U,
      x = u * SW + wx * (0.3 + nearK),
      gy = groundY(d),
      wat = onWater(x, d),
      // 高さ（0＝水面・地面、1＝窓の下から 3 分の 2）。好きな高さは個体ごと、そこからゆっくり上へも下へも飛ぶ（2026-12-05 作者）
      alt = Math.max(0, Math.min(1, 0.05 + hv * 0.7 + (nY(t * 0.8 + k0 + 500) - 0.5) * 0.8)),
      y = Math.min(gy - 2, gy - alt * Math.max(0, gy - yTop) - (4 * U + wy) * (0.3 + nearK));
    list.push({ p, x, y, gy, d, wat, ph, alt });
  }
  for (const pid of st.d.keys()) if (!D.nodes.has(pid)) st.d.delete(pid);
  list.sort((a, b) => b.d - a.d);
  // 波紋＝処理の切り替え（ふだんとの比で、生まれる数が増える）。水面の上だけ
  if (CFG.particles) {
    st.ripT += dts * 0.6 * Math.min(4, kr);
    while (st.ripT > 1) {
      st.ripT -= 1;
      if (st.rip.length < 12) {
        const d = rnd() * 0.85,
          x = rnd() * SW;
        if (onWater(x, d)) st.rip.push({ x, d, t: 0, r: 0.6 + rnd() * 1.4 });
      }
    }
    ctx.save();
    ctx.lineWidth = 1;
    for (const r of st.rip) {
      r.t += dts / 6;
      const [sx, sy] = P(r.x, groundY(r.d)),
        sz = (6 + 46 * (1 - r.d) * (1 - r.d)) * U * s * r.r;
      for (let k = 0; k < 3; k++) {
        const q = r.t - k * 0.12;
        if (q <= 0 || q >= 1) continue;
        const rr = sz * (0.2 + q * 1.6);
        ctx.strokeStyle = rgba(MOON, 0.16 * (1 - q) * (1 - k * 0.3));
        ctx.beginPath();
        ctx.ellipse(sx, sy, rr, rr * (0.12 + 0.18 * (1 - r.d)), 0, 0, 7);
        ctx.stroke();
      }
    }
    ctx.restore();
    st.rip = st.rip.filter(r => r.t < 1.3);
  }
  // 蛍＝光だけ（明るさと明滅の速さ＝CPU）。水の上の蛍は水面に映る（さざ波で縦に伸びて揺れる）
  const at = new Map(),
    k1 = Math.max(0.85, Math.sqrt(s * U));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of list) {
    const { p, d } = f;
    if (p.fade <= 0) continue;
    const [sx, sy] = P(f.x, f.y);
    if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
    const cpu = p.o.cpu,
      hz = 0.07 + 0.28 * Math.min(1, cpu / 20), // 明滅の速さ（回/秒）＝CPU。暇な蛍は約 14 秒、忙しい蛍は約 3 秒に 1 回
      on = glow(now, hz, f.ph),
      fog = 1 - 0.55 * d,
      core = (0.9 + 3.4 * (1 - d) * (1 - d)) * k1,
      col = p.dead ? C.crit : p.fresh ? C.warn : base,
      a = (0.08 + 0.92 * on) * (0.45 + 0.55 * Math.min(1, cpu / 8)) * fog * p.fade * (p.fresh ? 1.4 : 1);
    fly(sx, sy, core, Math.min(1, a), col);
    at.set(p.o.pid, [sx, sy]);
    if (f.wat && f.alt < 0.3) {
      // 水面に映る（低く飛ぶ蛍だけ。高いほど薄く）
      const [rx, ry] = P(f.x, f.gy + Math.min(60 * U, (f.gy - f.y) * 0.9)),
        ra = 1 - f.alt / 0.3,
        wob = Math.min(2.5, 0.6 + kr * 0.5);
      for (let k = 0; k < 5; k++) {
        const ww = core * (1.6 + k * 0.9),
          yy = ry + (k - 2) * core * 1.2;
        ctx.fillStyle = rgba(col, Math.min(1, a) * 0.3 * ra * (1 - k / 5));
        ctx.fillRect(rx - ww / 2 + (nR(yy * 0.2 + now * 0.8) - 0.5) * core * 3 * wob, yy, ww, Math.max(0.8, core * 0.45));
      }
    }
  }
  ctx.restore();
  // 中央の CPU・凡例・札・通信先
  const legItems = [
    '蛍＝1匹 1プロセス（半分だけ。名前付きは全部。近さ＝メモリ：多いほど手前）',
    '明るさと明滅の速さ＝CPU',
    '名前付き＝CPU の多い上位8',
    '波紋とさざ波＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙、終了＝赤',
    '森・月・霧・池・睡蓮・草は飾り（AI の絵）',
    '空の残照・明け方の白み・夜更けの暗さ＝今の時刻（飾り）'
  ];
  const cs = Math.max(0.55, Math.min(1, Math.min(w / 900, h / 840) * 1.1)),
    cx = w / 2,
    cy = Math.max(h * 0.14, legend(w, legItems, 16, false)[3] + 32 * cs);
  centerReadout(cx, cy, cs);
  const fits = startFits(w, now, legItems, [cx - 50 * cs, cy - 40 * cs, cx + 50 * cs, cy + 30 * cs]);
  const cz = causeSpot(fits, all, pid => at.get(pid), w, now); // 原因の札の場所を先に取る（名前の札と重ねない）
  const lv = sideLabels(
    fits,
    top.filter(p => p && at.has(p.o.pid)).map(p => ({ p, at: at.get(p.o.pid) })),
    w,
    h,
    cx,
    { plate: 'rgba(2,8,8,.55)' }
  );
  const where = pid => at.get(pid) || null;
  if (lv === 'many') extraNames(fits, all, topSet, where, named);
  const E = commLines(w, h, where, fits, { col: LINE, lines: false }); // 線は引かず端の点と名前だけ（2026-11-30 作者「線が多すぎる。GROTTO ぐらいに」）
  causeDraw(cz);

  alarmTint(w, h, cx, h * 0.5);
  legend(w, legItems);
  fieldFooter(w, h, now, cx, P(0, SHORE)[1], 400 * s, E.list.length, '波紋');
}
/* ---------- 10 池の上の蛍の群れ（自己申告） ---------- */
function bg10(w, h) {
  const c = off(w, h),
    g = c.getContext('2d'),
    r = rng(17),
    hz = h * 0.58;
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#03070b');
  gr.addColorStop(0.58, '#0c171a');
  gr.addColorStop(1, '#020607');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  // 向こうの森のシルエット（飾り）
  g.fillStyle = '#050c0e';
  g.beginPath();
  g.moveTo(0, hz);
  for (let x = 0; x <= w; x += 6) g.lineTo(x, hz - (0.05 + 0.08 * r()) * h * (0.6 + 0.4 * Math.sin(x * 0.01)));
  g.lineTo(w, hz);
  g.fill();
  for (let i = 0; i < (w * h) / 5000; i++) {
    g.fillStyle = `rgba(220,235,255,${r() * 0.18})`;
    g.fillRect(r() * w, r() * hz * 0.6, 1, 1);
  }
  return c;
}
function d10(w, h, now) {
  pal();
  const A = agents(),
    cx = w / 2,
    cy = h / 2 + 6,
    R = Math.min(w * 0.36, h * 0.6),
    RY = Math.min(h * 0.3, R * 0.85), // 群れの輪の縦の半径。下の余白が空きすぎないよう、窓の高さに合わせる
    oc = A.sess ? mcol(A.orch) : '#8094a8',
    oa = A.sess ? 1 : 0.45;
  ctx.drawImage(
    sized('ff-10', w, h, () => bg10(w, h)),
    0,
    0,
    w,
    h
  );
  // 蛍らしく、司令役も子もふわふわ飛ぶ（司令役は小さく、子は大きく。線と名札もいっしょに動く）
  const od = drift(A.orch, now, R * 0.06, 0.8),
    ox = cx + od[0],
    oy = cy + od[1];
  const fits = placer(),
    pos = new Map([[A.orch, [ox, oy]]]);
  const cap = Math.max(1, Math.min(12, Math.floor((R * 5) / 70))),
    shown = A.subs.slice(0, A.subs.length > cap ? cap - 1 : cap),
    more = A.subs.length - shown.length;
  shown.forEach((a, i) => {
    const an = -Math.PI / 2 + (i / Math.max(1, shown.length)) * 6.283;
    const [dx, dy] = drift(a.m, now, R * 0.16, 1.1);
    pos.set(a.m, [cx + Math.cos(an) * R + dx, cy + Math.sin(an) * RY + dy, an, dx, dy]);
  });
  // 子と司令役の名前のいまの場所は、コネクタの線が避ける
  orchAvoid(A, ox, oy + Math.max(3, R * 0.05) + 16, fits, { c: [ox, oy] });
  shown.forEach(a => subAvoid(a, pos.get(a.m)[0], pos.get(a.m)[1], 12, ox, fits, [ox, oy]));
  connectors(A, w, h, m => pos.get(m), fits, now, mcol);
  // 作業中の子へ、司令役の蛍からゆらぐ光の道（渡す・返すの玉が走る）
  handoff(A, [ox, oy], a => pos.get(a.m) || null, now, mcol, {
    list: shown,
    a: 0.55,
    w: 1.1,
    ctrl: (a, p) => [(ox + p[0]) / 2 + Math.sin(now * 0.7 + hash(a.m) * 6) * R * 0.08, (oy + p[1]) / 2 - R * 0.08],
    fits
  });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = A.orchBusy ? 0.7 + 0.3 * Math.sin(now * 0.9) : 0.6; // 司令役もゆっくり息をするように
  fly(ox, oy, Math.max(3, R * 0.05), pulse * oa, mix(FF, C.base, 0.3), false);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : FF,
      on = a.s === 'run' ? 0.35 + 0.65 * glow(now, 0.3, hash(a.m) * 9) : a.s === 'idle' ? 0.25 : 0.6;
    fly(x, y, 2.4, on, col, false);
  });
  ctx.restore();
  shown.forEach(a => {
    const [x, y] = pos.get(a.m),
      col = a.s === 'fail' ? C.crit : mcol(a.m),
      al = a.s === 'idle' ? 0.45 : 1;
    ctx.save();
    ctx.setLineDash(SD([3, 3]));
    ctx.strokeStyle = rgba(col, 0.8 * al);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, 6.283);
    ctx.stroke(); // 点線の輪＝自己申告
    ctx.setLineDash(SD([2, 3])); // 進みも出どころで実線／破線
    ctx.strokeStyle = rgba(col, 0.9 * al);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 11, ...arcSpan(a));
    ctx.stroke();
    ctx.restore(); // 外の弧＝作業の進み
  });
  // 名前は NEON の ORBIT と同じ書式（公式の書き方の太字だけ。光の点のすぐ下に。状態の文字・札は出さない。2026-12-01 作者の指示）
  // 線（光の道・コネクタの線）が貫くときは、蛍のまわりの空いている所へ（線は fits に登録してある）
  fits.blockBox(ox - 8, oy - 8, ox + 8, oy + 8);
  shown.forEach(a => {
    const [x, y] = pos.get(a.m);
    fits.blockBox(x - 12, y - 12, x + 12, y + 12);
  });
  const ob = orchName(A, ox, oy + Math.max(3, R * 0.05) + 16, oc, { fits, w, h, c: [ox, oy], defer: true });
  fits.blockBox(ob[0] - 4, ob[1] - 2, ob[2] + 4, ob[3] + 2);
  const nbs = shown.map(a => {
    const [x, y] = pos.get(a.m);
    return subName(a, x, y, 12, ox, w, h, fits, mcol(a.m), now, [ox, oy], true); // 名前は蛍のすぐ外側に、文字だけ
  });
  // 群れの輪（自己申告なので破線）。名前の場所を決めてから、名前のまわりだけ抜いて描く（輪の線を文字にかけない。
  // 線として登録して名前に避けさせると、漂う子の名前が行ったり来たりするため）
  ctx.save();
  ctx.setLineDash(SD([6, 5]));
  ctx.strokeStyle = rgba(C.base, 0.35 * oa);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ellipseSkip(cx, cy, R, RY, [ob, ...nbs], 3);
  ctx.stroke();
  ctx.restore();
  ob.draw();
  nbs.forEach(b => b.draw());
  if (more > 0) label(tr('ほか {n}', { n: more }), w - 8, h - 8, rgba(C.hi, 0.6), 10, 'right');
}
const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#bfff78' });
export default { '07': d07, 10: d10, 11: d11 };
