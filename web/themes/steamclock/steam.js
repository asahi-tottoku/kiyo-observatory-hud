// 蒸気時計（3D モデルを、右へ 34°回り込み 16°見上げた平行投影で写したもの。土台は描かず、足もとは闇に溶ける）。座標は 1600×1200 の「絵の画素」
// 平らな部品は、正面の絵のまま持ち、奥行き d の面に置いて行列で描く。平行投影なので、奥の物も小さくならない（f はとても大きい数、vp / f が奥行き 1 あたりの画面のずれ）
// gyro.js（約 680KB と WebGL2 の準備）は、このテーマを初めて描くときに読む。読めるまでは線の絵。model/ の元は先頭で import している
let gyro3d = () => false, gyroAt = null;
export const loadGyro = () => (gyroAt ||= import('./gyro.js').then(m => { gyro3d = m.gyro3d; }, () => { setTimeout(() => (gyroAt = null), 3000); }));
export const STEAM = {"w": 1600, "h": 1200, "A": [[0.58074, 0.0], [-0.10897, 0.67224]], "vp": [39082.71, 16192.28], "f": 100000.0, "o": [1152, 792, -89], "c": [735.0, 648.0], "sprites": {"gear_b": {"d": 107.0, "box": [1161.0, 792.0, 1479.0, 1110.0], "piv": [1320.75, 951.0]}, "gear_s": {"d": -60.0, "box": [1335.0, 834.0, 1476.0, 975.0], "piv": [1404.75, 904.5]}, "gear_r": {"d": -119.0, "box": [1407.0, 708.0, 1572.0, 876.0], "piv": [1489.5, 792.0]}, "date": {"d": -128.0, "box": [879.0, 738.0, 1203.0, 1071.0], "piv": [1152.0, 792.0]}, "moon": {"d": -134.0, "box": [1095.0, 372.0, 1212.0, 489.0], "piv": [1151.625, 537.0]}, "hour": {"d": -183.0, "box": [972.0, 666.0, 1182.0, 822.0], "piv": [1152.0, 792.0]}, "minute": {"d": -205.0, "box": [1122.0, 594.0, 1494.0, 822.0], "piv": [1152.0, 792.0]}}, "covers": {"cv_b": [758.67, 591.33, 301.33, 353.33], "cv_l": [0, 0, 8, 8], "cv_w": [262.0, 600.0, 138.0, 576.67], "cv_s": [806.0, 598.67, 174.0, 176.67], "cv_r": [880.67, 499.33, 137.33, 200.67], "cv_t": [382.67, 240.0, 674.0, 792.0], "cv_h": [668.0, 606.0, 39.33, 44.67], "cv_m": [668.0, 606.0, 39.33, 44.67], "sky": [620.67, 356.67, 190.67, 123.33]}, "vents": [[1102.4, 245.4], [1167.2, 266.7], [1280.8, 328.3]], "lamps": [[408.4, 457.8, 62], [1001.3, 946.6, 86]], "rope": {"d": -46, "x": [399, 454.5], "top": [482, 534], "bottom": 770}, "drop": [-90, 262], "pose": {"minute": 60, "hour": 305, "day": 24, "dayStep": -2.3333333333333335, "moonAge": 14.8, "moonStep": 6.0953743220165935}, "gears": {"gear_r": [919.3, 606.4], "gear_s": [893.1, 700.8], "gear_b": [909.3, 768.0]}, "radius": {"gear_r": 80, "gear_s": 68, "gear_b": 156}, "depth": {"min": -370, "step": 3.5, "none": 255}, "gyro": {"c": [1152, 1105, -90], "axis": [0.8192, -0.5736], "ratio": 5, "lugs": [[-110, 114, -60], [110, 114, -60], [-136, -77, 16]]}, "weight": [268, 688, 126, 248]};
export const STEAM_IMAGES = ['scene', 'depth', 'sky', ...Object.keys(STEAM.sprites), ...Object.keys(STEAM.covers), 'weight', 'lift_back', 'lift_front', 'keeper0', 'keeper1', 'gyro_depth'];
/* 奥の面ほど、画面では vp の向きへずれる */
const near1 = d => STEAM.f / (STEAM.f + d - STEAM.o[2]);
/* 正面の絵の画素 (bx, by) と奥行き d（奥が＋）から、画面の絵の画素へ */
export function toScreen(bx, by, d) {
  const { A, o, c, vp } = STEAM, x = bx - o[0], y = by - o[1], s = near1(d);
  return [c[0] + vp[0] + (A[0][0] * x + A[0][1] * y - vp[0]) * s, c[1] + vp[1] + (A[1][0] * x + A[1][1] * y - vp[1]) * s];
}
function onPlane(g, d) { const { A } = STEAM, s = near1(d), [tx, ty] = toScreen(0, 0, d); g.transform(A[0][0] * s, A[1][0] * s, A[0][1] * s, A[1][1] * s, tx, ty); }
/* カメラの向き。SC＝倍率、LEVEL＝画面で水平になる床の上の向き [x, d]、UP＝縦の倍率 */
const SC = Math.hypot(STEAM.A[0][0], STEAM.vp[0] / STEAM.f), LEVEL = [STEAM.A[0][0] / SC, STEAM.vp[0] / STEAM.f / SC], UP = STEAM.A[1][1];
/* 歯車 n の面に、半径 R（正面の絵の画素）の輪の道筋を作る。この後 stroke する */
export function gearRing(g, n, R = STEAM.radius[n] * 1.04) { const s = STEAM.sprites[n]; g.save(); onPlane(g, s.d); g.beginPath(); g.arc(s.piv[0], s.piv[1], R, 0, Math.PI * 2); g.restore(); }
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
const copies = new WeakMap();
function copy(im) { // 部品ごとに 1 回だけ作る写し。side＝厚みの側面、shade＝ぼかした影
  let c = copies.get(im); if (c) return c;
  const side = mk(im.width, im.height), q = side.getContext('2d'); q.drawImage(im, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(16,11,7,.62)'; q.fillRect(0, 0, side.width, side.height);
  const n = 6, pad = 6, shade = mk(im.width / n + pad * 2, im.height / n + pad * 2), t = shade.getContext('2d'), tmp = mk(shade.width, shade.height), u = tmp.getContext('2d'); // 小さく描いて広げると、ぼける
  u.imageSmoothingQuality = 'high'; u.drawImage(im, pad, pad, im.width / n, im.height / n); u.globalCompositeOperation = 'source-in'; u.fillStyle = '#060403'; u.fillRect(0, 0, tmp.width, tmp.height);
  t.globalAlpha = 1 / 9; t.globalCompositeOperation = 'lighter'; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) t.drawImage(tmp, x, y);
  c = { side, shade, n, pad }; copies.set(im, c); return c;
}
/* o.thick＝厚み（奥へ）、o.cast＝影が落ちる面までの距離、o.dark＝影の濃さ */
function put(g, I, n, deg = 0, o = {}) {
  const s = STEAM.sprites[n], b = s.box, p = s.piv || [0, 0], w = b[2] - b[0], h = b[3] - b[1], im = I[n], one = (pic, d, ox = 0, oy = 0, e = 0) => { g.save(); onPlane(g, d); g.translate(p[0] + ox, p[1] + (o.dy || 0) + oy); if (deg) g.rotate((deg * Math.PI) / 180); g.drawImage(pic, b[0] - p[0] - e * w, b[1] - p[1] - e * h, w * (1 + 2 * e), h * (1 + 2 * e)); g.restore(); };
  if (o.cast) { // 光は左上の手前から
    const c = copy(im), z = o.cast, ex = (c.pad * c.n) / im.width, ey = (c.pad * c.n) / im.height;
    g.save(); g.globalAlpha = o.dark ?? 0.6; onPlane(g, s.d + z); g.translate(p[0] + z * 0.62, p[1] + (o.dy || 0) + z * 0.78); if (deg) g.rotate((deg * Math.PI) / 180); g.drawImage(c.shade, b[0] - p[0] - ex * w, b[1] - p[1] - ey * h, w * (1 + 2 * ex), h * (1 + 2 * ey)); g.restore();
  }
  for (let t = o.thick || 0; t > 0; t -= 3) one(copy(im).side, s.d + t);
  one(im, s.d);
}
const cover = (g, I, n) => g.drawImage(I[n], ...STEAM.covers[n]);
let moonC;
/* 時計の全部。g は 1600×1200 の座標に合わせておく。s＝{h, m, day, age, gb, gs, gr, cage, bal, drop} */
export function drawSteam(g, I, s, world) { // world を渡すと、昇降機と奥の人を、おもりの後ろに描く
  const S = STEAM, P = S.pose;
  g.drawImage(I.scene, 0, 0, S.w, S.h);
  put(g, I, 'gear_b', s.gb, { thick: 18, cast: 40 }); cover(g, I, 'cv_b');
  put(g, I, 'gear_s', s.gs, { thick: 18, cast: 46 }); cover(g, I, 'cv_s');
  put(g, I, 'gear_r', s.gr, { thick: 12, cast: 50 }); cover(g, I, 'cv_r');
  const [sx, sy, sw, sh] = S.covers.sky, k = 1.5; moonC = moonC || mk(sw * k, sh * k); const q = moonC.getContext('2d'); // 月は窓の形で切り抜く
  q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, moonC.width, moonC.height); q.setTransform(k, 0, 0, k, -sx * k, -sy * k);
  for (const a of [0, 180]) put(q, I, 'moon', (s.age - P.moonAge) * P.moonStep + a);
  q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in'; q.drawImage(I.sky, 0, 0, moonC.width, moonC.height); g.drawImage(moonC, sx, sy, sw, sh);
  if (world) { drawFar(g, I, world); cover(g, I, 'cv_l'); }
  g.save(); onPlane(g, S.rope.d); g.strokeStyle = '#4b4034'; g.lineWidth = 2.6; S.rope.x.forEach((x, i) => { g.beginPath(); g.moveTo(x, S.rope.top[i]); g.lineTo(x, S.rope.bottom + s.drop); g.stroke(); }); g.restore();
  { const [x, y, w, h] = S.weight; g.drawImage(I.weight, x, y + s.drop * UP, w, h); } cover(g, I, 'cv_w'); // おもりは丸いので、画面に写した絵のまま上下させる
  put(g, I, 'date', (s.day - P.day) * P.dayStep, { thick: 3, cast: 12 }); cover(g, I, 'cv_t');
  if (!gyro3d(g, S, I.gyro_depth, s.cage, s.bal)) drawGyro(g, s.cage, s.bal); // 3D が使えない画面では、線で描く
  put(g, I, 'hour', (s.h % 12) * 30 - P.hour, { thick: 7, cast: 46 }); cover(g, I, 'cv_h'); put(g, I, 'minute', s.m * 6 - P.minute, { thick: 7, cast: 60 }); cover(g, I, 'cv_m');
}
/* ---------- 2 軸のトゥールビヨン（ふだんは gyro.js が 3D モデルの形で描く。ここは、それが使えないときの代わり） ----------
   外のかごは斜めの軸 u のまわりを縦に、内のかごは外のかごに直交する軸 v のまわりを回る。
   v の端の小歯車が、u と同心の固定の輪歯車の上を転がるので、内は外の ratio 倍で回る。てんぷは内のかごの中で往復する。
   絵ではなく、骨組みの座標を毎回計算し、奥の物から順に描く */
const MET = { steel: [184, 172, 150], gold: [212, 162, 76], dark: [104, 88, 72], blue: [74, 112, 176] };
function drawGyro(g, cage, bal) {
  const G = STEAM.gyro, C = G.c, rad = Math.PI / 180, list = [], cos = Math.cos, sin = Math.sin;
  const mix = (a, b, p, q) => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
  const u = [G.axis[0], G.axis[1], 0], w0 = [-G.axis[1], G.axis[0], 0], z = [0, 0, 1]; // 動かない向き
  const t1 = cage * rad, v = mix(w0, z, cos(t1), sin(t1)), n1 = mix(w0, z, -sin(t1), cos(t1)); // 外のかご
  const t2 = cage * G.ratio * rad, p = mix(u, n1, cos(t2), sin(t2)), q = mix(u, n1, -sin(t2), cos(t2)); // 内のかご
  const tb = bal * rad, b1 = mix(v, q, cos(tb), sin(tb)), b2 = mix(v, q, -sin(tb), cos(tb)); // てんぷ
  const cb = STEAM.A[1][1] / SC, sb = Math.sqrt(1 - cb * cb), F = [-LEVEL[1] * cb, -sb, LEVEL[0] * cb], Lx = -0.5, Ly = -0.62, Ld = -0.6;
  const at3 = (a, b, c, i, j, k) => [C[0] + a[0] * i + b[0] * j + c[0] * k, C[1] + a[1] * i + b[1] * j + c[1] * k, C[2] + a[2] * i + b[2] * j + c[2] * k];
  const far = P => P[0] * F[0] + P[1] * F[1] + P[2] * F[2];
  const tube = (P, w, col, up = 0) => { // 折れ線の棒
    const a = P[0], b = P[P.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], dd = b[2] - a[2], L = Math.hypot(dx, dy, dd) || 1, c = (dx * Lx + dy * Ly + dd * Ld) / L, m = P[P.length >> 1];
    // 上と手前を向く側ほど明るい。奥へ回った所は暗く沈む
    const depth = (far(m) - far(C)) / 95, lit = (0.34 + 0.66 * Math.sqrt(Math.max(0, 1 - c * c))) * (0.80 - 0.30 * depth);
    list.push({ z: far(m) - up, P: P.map(o => toScreen(...o)), w: w * SC, col, lit });
  };
  const ring = (a, b, c, R, k, w, col, n = 24, o = {}) => { // a-b の面の輪。c の向きへ k だけずらす
    for (let i = 0; i < n; i++) { const P = []; for (let j = 0; j <= 3; j++) { const A = ((i + j / 3) / n) * 2 * Math.PI + (o.turn || 0); P.push(at3(a, b, c, R * cos(A), R * sin(A), k)); } tube(P, w, col); }
    if (o.teeth) for (let i = 0; i < o.teeth; i++) { const A = (i / o.teeth) * 2 * Math.PI + (o.turn || 0), x = cos(A), y = sin(A), e = o.face || 0; tube([at3(a, b, c, R * x, R * y, k), at3(a, b, c, (R + (e ? 0 : o.tooth)) * x, (R + (e ? 0 : o.tooth)) * y, k + e)], o.tw || 2.2, col, -0.5); }
  };
  const bar = (a, b, c, A, B, w, col) => { for (let i = 0; i < 4; i++) { const e = s => A.map((x, j) => x + (B[j] - x) * s); tube([at3(a, b, c, ...e(i / 4)), at3(a, b, c, ...e((i + 1) / 4))], w, col); } };
  // 後ろに落ちる影
  const [sx, sy] = toScreen(C[0] + 34, C[1] + 40, C[2] + 70), sh = g.createRadialGradient(sx, sy, 20 * SC, sx, sy, 125 * SC); sh.addColorStop(0, 'rgba(5,3,2,.62)'); sh.addColorStop(0.7, 'rgba(5,3,2,.42)'); sh.addColorStop(1, 'rgba(5,3,2,0)'); g.fillStyle = sh; g.fillRect(sx - 95, sy - 95, 190, 190);
  // 動かない物：受けの輪、支え、固定の輪歯車、かさ歯車の軸
  ring(u, w0, z, 108, 0, 9, 'dark', 32); for (const [a, b, d] of G.lugs) tube([at3([1, 0, 0], [0, 1, 0], z, (a * 108) / Math.hypot(a, b), (b * 108) / Math.hypot(a, b), 0), at3([1, 0, 0], [0, 1, 0], z, a, b, d)], 8, 'dark');
  ring(w0, z, u, 97, -23, 6, 'gold', 28, { teeth: 75, face: 4.5, tw: 2 });
  bar(u, w0, z, [118, 0, 20], [118, 0, 120], 7, 'dark'); ring(u, w0, z, 15, 20, 5, 'gold', 8, { teeth: 16, tooth: 5, turn: -t1, tw: 3 });
  // 外のかご：u-v の面の輪、軸、かさ歯車
  ring(u, v, n1, 87, 0, 8.5, 'steel', 28); ring(v, n1, u, 87, 0, 4.4, 'steel', 24);
  bar(u, v, n1, [87, 0, 0], [108, 0, 0], 7, 'steel'); bar(u, v, n1, [-87, 0, 0], [-108, 0, 0], 7, 'steel'); ring(v, n1, u, 15, 98, 5, 'gold', 8, { teeth: 16, tooth: 5, tw: 3 });
  // 内のかごの軸と、固定の輪歯車の上を転がる小歯車
  bar(u, v, n1, [0, 72, 0], [0, 96, 0], 5, 'steel'); bar(u, v, n1, [0, -72, 0], [0, -87, 0], 5, 'steel'); ring(p, q, v, 14, 95, 4.5, 'gold', 8, { teeth: 15, tooth: 5, tw: 2.6 }); bar(p, q, v, [-14, 0, 95], [14, 0, 95], 3.5, 'gold'); bar(p, q, v, [0, -14, 95], [0, 14, 95], 3.5, 'gold');
  // 内のかご：輪 1 つと、てんぷを受ける橋
  ring(v, p, q, 73, 0, 7, 'steel', 26); for (const e of [-34, 34]) bar(v, p, q, [-64, e, 0], [64, e, 0], 4.5, 'steel');
  bar(v, p, q, [0, -40, 0], [0, 40, 0], 4.5, 'steel');
  // がんぎ車とアンクル
  ring(v, q, p, 13, -24, 3, 'gold', 8, { teeth: 15, tooth: 5, turn: Math.floor(bal / 206 + cage / 6) * 0.42, tw: 1.8 }); bar(v, p, q, [38, -34, 0], [38, -20, 0], 3, 'steel'); bar(v, p, q, [30, -24, 0], [8, -24, 4 * Math.sign(bal)], 3, 'steel');
  // てんぷとひげぜんまい
  ring(b1, b2, p, 54, 0, 8, 'gold', 24); for (let i = 0; i < 3; i++) { const A = (i * 2 * Math.PI) / 3; bar(b1, b2, p, [0, 0, 0], [54 * cos(A), 54 * sin(A), 0], 4.5, 'gold'); }
  for (let i = 0; i < 9; i++) { const A = ((i + 0.5) * 2 * Math.PI) / 9; tube([at3(b1, b2, p, 56 * cos(A), 56 * sin(A), 0), at3(b1, b2, p, 61 * cos(A), 61 * sin(A), 0)], 5, 'gold'); }
  for (let i = 0; i < 26; i++) { const P = []; for (let j = 0; j <= 3; j++) { const f = (i + j / 3) / 26, A = f * 4.5 * 2 * Math.PI + tb * (1 - f), R = 6 + 24 * f; P.push(at3(v, q, p, R * cos(A), R * sin(A), 13)); } tube(P, 1.9, 'blue'); }
  // 奥から順に。縁の暗い線、地の色、光の筋
  list.sort((a, b) => b.z - a.z); g.save(); g.lineJoin = 'round';
  for (const { P, w, col, lit } of list) {
    const m = MET[col], c = (k, a = 1) => `rgba(${m.map(x => Math.min(255, Math.round(x * k))).join()},${a})`, n = P.length - 1, ext = (A, B, e) => { const L = Math.hypot(A[0] - B[0], A[1] - B[1]) || 1; return [A[0] + ((A[0] - B[0]) / L) * e, A[1] + ((A[1] - B[1]) / L) * e]; }, line = (dx, dy, e = 0) => { // 端を少し延ばして、隣とすき間なくつなぐ
      const s = e ? ext(P[0], P[1], e) : P[0], t = e ? ext(P[n], P[n - 1], e) : P[n]; g.beginPath(); g.moveTo(s[0] + dx, s[1] + dy); for (let i = 1; i < n; i++) g.lineTo(P[i][0] + dx, P[i][1] + dy); g.lineTo(t[0] + dx, t[1] + dy); g.stroke(); };
    g.lineCap = 'butt'; g.strokeStyle = 'rgba(12,8,5,.85)'; g.lineWidth = w + 1.3; line(0.25, 0.35);
    g.strokeStyle = c(lit * 0.72); g.lineWidth = w; line(0, 0, 0.7);
    if (w > 1.6) { g.strokeStyle = c(lit * 1.25, 0.9); g.lineWidth = w * 0.42; line(-w * 0.14, -w * 0.2, 0.7); }
  }
  const [hx, hy] = toScreen(...at3(v, p, q, 0, 0, 0)); if (far(at3(v, p, q, 0, 0, 0)) < 1e9) { g.fillStyle = '#8a2f3c'; g.beginPath(); g.arc(hx, hy, 2.1, 0, 7); g.fill(); }
  g.restore();
}
/* ---------- 空気：背景の靄、灯り、埃、下の闇 ---------- */
export function drawBack(g, x, y, w, h) { // 窓いっぱいに。時計の前に描く
  const q = g.createRadialGradient(x + w * 0.52, y - h * 0.05, 0, x + w * 0.52, y - h * 0.05, Math.hypot(w, h) * 0.82);
  q.addColorStop(0, '#403729'); q.addColorStop(0.35, '#312818'); q.addColorStop(0.7, '#1c140a'); q.addColorStop(1, '#0d0904'); g.fillStyle = q; g.fillRect(x, y, w, h);
}
export function drawAir(g, x, y, w, h, t, o = {}) { // 時計の後に描く。t＝秒、o.dust＝埃の速さ（処理の切り替えの比）
  g.save(); g.globalCompositeOperation = 'lighter';
  STEAM.lamps.forEach(([lx, ly, r], i) => { const f = 0.88 + 0.07 * Math.sin(t * 1.7 + i * 2) + 0.05 * Math.sin(t * 4.3 + i), q = g.createRadialGradient(lx, ly, 0, lx, ly, r * 3.6); q.addColorStop(0, `rgba(255,176,84,${0.30 * f})`); q.addColorStop(0.3, `rgba(200,120,46,${0.13 * f})`); q.addColorStop(1, 'rgba(120,66,20,0)'); g.fillStyle = q; g.fillRect(lx - r * 3.6, ly - r * 3.6, r * 7.2, r * 7.2); });
  g.restore();
  const q = g.createLinearGradient(0, STEAM.h * 0.84, 0, STEAM.h); q.addColorStop(0, 'rgba(13,9,4,0)'); q.addColorStop(1, 'rgba(13,9,4,.80)'); g.fillStyle = q; g.fillRect(x, y, w, h);
  if (o.dust === false) return; // 粒子を切ったとき
  const v = (o.dust ?? 1) * 5; g.fillStyle = '#e6d6b0';
  for (let i = 0; i < 70; i++) { const a = i * 137.508, px = x + (((a * 7.31 + t * v * (0.4 + (i % 5) * 0.2)) % w) + w) % w, py = y + (((a * 3.77 - t * v * (0.3 + (i % 7) * 0.12)) % h) + h) % h; g.globalAlpha = 0.10 + 0.28 * Math.abs(Math.sin(t * 0.3 + i)); g.fillRect(px, py, 1.6, 1.6); }
  g.globalAlpha = 1;
}
export function drawPuffs(g, list) { for (const p of list) { const o = p.o * Math.min(1, p.a * 3) * (1 - p.a / p.life), c = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r); c.addColorStop(0, `rgba(205,194,172,${o})`); c.addColorStop(1, 'rgba(205,194,172,0)'); g.fillStyle = c; g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); } }
/* ---------- 歩く 2 人（飾り） ---------- */
export const WALK = {
  cell: [300, 340], cols: 8, foot: [70, 159], sheets: 2, walk: [0, 16], look: [16, 8], climb: [24, 16], stride: 82.5, rung: 44.4, lamp: [[106.0, 87.7], [106.1, 88.1], [105.3, 87.7], [103.9, 87.0], [102.5, 86.5], [101.6, 86.6], [101.6, 87.5], [102.1, 88.8], [102.8, 89.8], [103.2, 90.0], [103.1, 89.2], [102.7, 87.8], [102.5, 86.5], [102.9, 85.8], [103.8, 86.1], [105.1, 86.9], [101.1, 85.9], [99.8, 84.7], [99.2, 80.7], [99.1, 72.4], [98.5, 62.2], [97.9, 52.6], [97.7, 45.6], [97.8, 42.9], [89.0, 88.7], [90.0, 88.7], [90.7, 88.6], [90.9, 88.7], [90.7, 88.7], [90.0, 88.7], [89.1, 88.7], [87.9, 88.7], [86.7, 88.7], [85.7, 88.7], [85.0, 88.6], [84.8, 88.7], [85.0, 88.7], [85.6, 88.7], [86.6, 88.7], [87.8, 88.7]],
  // 階：足の高さ y、歩く線の奥行き d、歩ける範囲 x（正面の絵の画素）
  floors: {"base": {"y": 1471, "d": -303, "k": 0, "x": [330, 1770]}, "left": {"y": 444, "x": [478.7, 594.9], "d": -122.8, "k": 0.67299}, "tower": {"y": 148, "x": [766.2, 811.0], "d": 143.5, "k": 0.67299}, "low": {"y": 751, "x": [1921.9, 1989.1], "d": 99.9, "k": 0.67299}, "high": {"y": 552, "x": [1921.9, 1981.6], "d": 99.9, "k": 0.67299}, "front": {"y": 1419, "x": [1650.9, 1782.0], "d": -293.7, "k": 0.67299}},
  links: [ // pa・pb＝それぞれの階で乗り降りする所、ya＝梯子の下の端（闇の中）
    {"kind": "lift", "a": "base", "b": "left", "x": 375.0, "d": -192.6, "pa": [437.2, -150.7], "pb": [453.8, -139.5]},
    {"kind": "ladder", "a": "base", "b": "tower", "pa": [742.7, 178.4], "pb": [742.7, 178.4]},
    {"kind": "ladder", "a": "base", "b": "low", "pa": [1996.4, 134.3], "pb": [1996.4, 134.3], "via": [1770, -303]},
    {"kind": "ladder", "a": "low", "b": "high", "pa": [1932.5, 94.9], "pb": [1932.5, 94.9]},
    {"kind": "ladder", "a": "base", "b": "front", "pa": [1671.6, -324.4], "pb": [1671.6, -324.4], "ya": 1560}
  ],
  lift: { speed: 105 }
};
const rnd = (a, b) => a + Math.random() * (b - a); let kid = 0;
const floorY = (f, d) => (f === 'base' && d > -288 ? 1457 : WALK.floors[f].y), at = (l, f) => (f === l.a ? l.pa : l.pb), other = (l, f) => (l.a === f ? l.b : l.a);
/* 歩く線は、画面で水平になる向きに引いてある（x と d が一緒に変わる）。梯子とは、画面で同じ場所になる点で乗り換える */
const lineD = (F, x) => F.d + (F.k || 0) * (x - F.x[0]);
function gate(l, f) { // 階 f で梯子 l に乗る所。x＝歩く線の上の場所、y＝梯子の上での高さ
  const F = WALK.floors[f], p = at(l, f); if (f === 'base') return { x: p[0], d: p[1], y: l.ya || 1457 };
  const k = STEAM.vp[0] / STEAM.f, a = STEAM.A[0][0], x = (a * p[0] + k * (p[1] - F.d + F.k * F.x[0])) / (a + k * F.k), d = lineD(F, x);
  return { x, d, y: F.y + (toScreen(x, F.y, d)[1] - toScreen(p[0], F.y, p[1])[1]) / UP };
}
function born(men) { const f = kid % 2 ? 'left' : 'low', F = WALK.floors[f]; let sheet = 0; while (sheet < WALK.sheets - 1 && men.some(m => m.sheet === sheet)) sheet++; const x = rnd(...F.x); return { id: kid++, sheet, floor: f, x, y: F.y, d: lineD(F, x), dir: 1, s: rnd(0, 80), t: 0, v: rnd(0.86, 1.14), do: 'look', hold: rnd(0.3, 3), pose: 'walk', link: null, path: [] }; }
export function newWorld(n = 2) { const men = []; while (men.length < n) men.push(born(men)); return { men, lift: { y: 444, user: null }, puffs: [] }; }
function choose(k, home) {
  const F = WALK.floors[k.floor], ls = WALK.links.filter(l => l.a === k.floor || l.b === k.floor), r = Math.random(), was = k.link;
  k.link = null; k.path = [];
  if (home) { const x = Math.max(F.x[0], Math.min(k.x, F.x[1])); if (Math.abs(k.x - x) > 1 || k.floor === 'base') k.path.push([x, lineD(F, x)]); if (was && was.via && k.floor === 'base') k.path.push(was.via); }
  else if (r < 0.25 && k.floor !== 'base') { k.do = 'look'; k.t = 0; k.hold = rnd(2, 6); if (Math.random() < 0.4) k.dir *= -1; return; }
  k.do = 'go';
  if (!home && r < (k.floor === 'base' ? 1 : 0.5)) { const l = (k.link = ls[Math.floor(Math.random() * ls.length)]), p = at(l, k.floor); if (l.via && k.floor === 'base') k.path.push(l.via); if (l.kind === 'ladder' && k.floor !== 'base') { const q = gate(l, k.floor); k.path.push([q.x, q.d]); } else if (k.floor === 'base') k.path.push([p[0], F.d], p); else k.path.push(p); }
  else if (!home) { const w = F.x[1] - F.x[0], s = Math.min(w, rnd(90, 620)); const x = Math.max(F.x[0], Math.min(F.x[1], k.x + (Math.random() < 0.5 ? -s : s))); k.path.push([x, lineD(F, x)]); }
}
function walk(k, p, sp, dt) { // 床の上を (x, d) へまっすぐ
  const dx = p[0] - k.x, dd = p[1] - k.d, L = Math.hypot(dx, dd), c = sp * dt; k.pose = 'walk';
  if (L <= c) { k.x = p[0]; k.d = p[1]; return true; }
  const sx = toScreen(p[0], k.y, p[1])[0] - toScreen(k.x, k.y, k.d)[0]; if (Math.abs(sx) > 1) k.dir = Math.sign(sx); k.x += (dx / L) * c; k.d += (dd / L) * c; k.s += c; return false;
}
export function stepWorld(w, dt, o = {}) {
  const n = o.n ?? w.men.length, base = o.speed ?? 55, F = WALK.floors, L = w.lift; let want = null;
  while (w.men.length < n) w.men.push(born(w.men));
  if (w.men.length > n) { const i = w.men.findIndex(k => k.do === 'go' || k.do === 'look'); if (i >= 0) w.men.splice(i, 1); }
  for (const k of w.men) {
    k.t += dt; const l = k.link, sp = base * k.v * (k.floor === 'base' && k.do === 'go' ? 6 : 1);
    if (k.do === 'look') { k.pose = 'look'; if (k.t > k.hold) choose(k); }
    else if (k.do === 'go') { if (k.path.length) { if (walk(k, k.path[0], sp, dt)) k.path.shift(); k.y = floorY(k.floor, k.d); } else if (l) { k.do = 'wait'; k.t = 0; } else if (k.floor !== 'base' && Math.random() < 0.5) { k.do = 'look'; k.t = 0; k.hold = rnd(1.5, 5); } else choose(k); }
    else if (k.do === 'wait') {
      k.pose = 'stand';
      if (l.kind === 'lift') { if (L.user === null) L.user = k.id; if (L.user === k.id) { want = k.floor === 'base' ? 1457 : F.left.y; if (L.y === want) k.do = 'board'; } else if (k.t > 25) choose(k, true); }
      else if (!(l.kind === 'ladder' && w.men.some(m => m !== k && m.link === l && m.do === 'move'))) { const p = at(l, k.floor); k.y = gate(l, k.floor).y; k.x = p[0]; k.d = p[1]; k.do = 'move'; k.next = other(l, k.floor); } else if (k.t > 15) choose(k, true);
    } else if (k.do === 'board') { want = L.y; k.y = L.y; if (walk(k, [l.x, l.d], sp, dt)) { k.do = 'ride'; k.next = other(l, k.floor); k.dir = 1; } }
    else if (k.do === 'ride') { k.pose = 'stand'; want = k.next === 'base' ? 1457 : F.left.y; if (L.y === want) { k.floor = k.next; k.do = 'leave'; } }
    else if (k.do === 'leave') { want = L.y; if (walk(k, at(l, k.floor), sp, dt)) { L.user = null; choose(k, true); } }
    else if (k.do === 'move') {
      const ya = gate(l, l.a).y, g1 = gate(l, k.next), ty = g1.y;
      const s = ty - k.y, c = sp * 0.8 * dt; k.pose = 'climb'; k.c = (ya - k.y) / WALK.rung;
      if (Math.abs(s) > c) k.y += Math.sign(s) * c;
      else { k.floor = k.next; k.y = ty; if (k.floor !== 'base') { k.x = g1.x; k.d = g1.d; k.y = F[k.floor].y; } choose(k, true); }
    }
  }
  const mv = want === null ? 0 : want - L.y, c = WALK.lift.speed * dt; L.y = Math.abs(mv) <= c ? (want ?? L.y) : L.y + Math.sign(mv) * c;
  for (const k of w.men) if (k.do === 'ride') k.y = L.y;
  if (Math.abs(mv) > 1 && Math.random() < dt * (mv < 0 ? 16 : 7)) { const [x, y] = toScreen(WALK.links[0].x, 1340, WALK.links[0].d); w.puffs.push({ x: x + rnd(-14, 14), y, a: 0, life: 2.4, o: 0.16, r: rnd(4, 8), v: rnd(10, 30), d: rnd(-24, 20) }); }
  w.puffs = w.puffs.filter(p => (p.a += dt) < p.life); for (const p of w.puffs) { p.y -= p.v * dt; p.x += p.d * dt; p.r += 11 * dt; }
}
let near, manC;
function depthMap(I) { if (!near) { const c = mk(STEAM.w, STEAM.h), q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(I.depth, 0, 0); const a = q.getImageData(0, 0, c.width, c.height).data; near = new Uint8Array(c.width * c.height); for (let i = 0; i < near.length; i++) near[i] = a[i * 4]; } return near; }
/* 足もとは闇。低い所にいる人ほど薄くなり、地面では見えない */
function seen(k) { if (k.floor === 'front' && k.do !== 'move') return 1; const l = k.link, b = k.do === 'move' && l && l.ya ? l.ya : 1440; return k.floor === 'base' && !['move', 'board', 'ride', 'leave'].includes(k.do) ? 0 : Math.max(0, Math.min(1, (b - k.y) / 200)); }
function drawMan(g, I, k) {
  const vis = seen(k); if (vis < 0.01) return;
  const K = WALK, [cw, ch] = K.cell; let i;
  if (k.pose === 'climb') i = K.climb[0] + (Math.floor((((k.c % 1) + 1) % 1) * K.climb[1]) % K.climb[1]);
  else if (k.pose === 'walk') i = Math.floor(((k.s / K.stride) % 1) * K.walk[1]) % K.walk[1];
  else if (k.pose === 'stand') i = K.look[0] + 1;
  else { const u = Math.max(0, Math.min(k.t / 0.8, (k.hold - k.t) / 0.8, 1)); i = K.look[0] + Math.min(K.look[1] - 1, 1 + Math.floor(u * (K.look[1] - 1))); }
  const flip = k.pose === 'climb' ? 1 : k.dir, W = 150, H = 160, R = 2, [fx, fy] = toScreen(k.x, k.y, k.d), x0 = Math.round(fx - W / 2), y0 = Math.round(fy - H + 18), lx = (K.lamp[i][0] - K.foot[0]) * flip, ly = K.lamp[i][1] - K.foot[1], gx = fx + lx * SC, gy = fy + ly * UP;
  const map = depthMap(I), S = STEAM, hid = (x, y) => x >= 0 && y >= 0 && x < S.w && y < S.h && map[y * S.w + x] < (k.d + ((x - fx) / SC) * LEVEL[1] - 7 - S.depth.min) / S.depth.step;
  const fl = 0.92 + 0.08 * Math.sin(k.t * 7.3 + k.id) * Math.sin(k.t * 3.1), glow = (r, a0) => { const a = a0 * vis, q = g.createRadialGradient(gx, gy, 0, gx, gy, r); q.addColorStop(0, `rgba(255,170,80,${a * fl})`); q.addColorStop(0.35, `rgba(220,120,45,${a * 0.38 * fl})`); q.addColorStop(1, 'rgba(160,70,20,0)'); g.fillStyle = q; g.fillRect(gx - r, gy - r, r * 2, r * 2); };
  const lit = !hid(Math.round(gx), Math.round(gy));
  g.save(); g.globalCompositeOperation = 'lighter'; glow(95, lit ? 0.17 : 0.06); g.restore();
  manC = manC || mk(W * R, H * R); const c = manC.getContext('2d', { willReadFrequently: true }); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W * R, H * R);
  c.setTransform(R, 0, 0, R, -x0 * R, -y0 * R); c.translate(fx, fy); c.scale(SC * flip, UP);
  if (k.pose !== 'climb') { c.save(); c.scale(1, 0.16); const q = c.createRadialGradient(0, 0, 0, 0, 0, 40); q.addColorStop(0, 'rgba(0,0,0,.6)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(-40, -40, 80, 80); c.restore(); }
  c.drawImage(I['keeper' + k.sheet], (i % K.cols) * cw, Math.floor(i / K.cols) * ch, cw, ch, -K.foot[0], -K.foot[1], cw / 2, ch / 2);
  const im = c.getImageData(0, 0, W * R, H * R), a = im.data; let cut = false; // 手前にある物（手すり、管、柱）に隠れる所を消す
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (hid(x0 + x, y0 + y)) { cut = true; for (let v = 0; v < R; v++) for (let u = 0; u < R; u++) a[((y * R + v) * W * R + x * R + u) * 4 + 3] = 0; }
  if (cut) c.putImageData(im, 0, 0);
  g.globalAlpha = vis; g.drawImage(manC, x0, y0, W, H); g.globalAlpha = 1;
  if (lit) { g.save(); g.globalCompositeOperation = 'lighter'; glow(24, 0.5); g.restore(); }
}
/* 昇降機と、おもりより奥にいる人。drawSteam の中から呼ぶ */
function drawFar(g, I, w) {
  const L = w.lift, car = k => ['board', 'ride', 'leave'].includes(k.do), T = WALK.links[0], lv = Math.max(0, Math.min(1, (1440 - L.y) / 200)), pic = (n, d, ox, oy) => { g.save(); g.globalAlpha = lv; onPlane(g, d); g.drawImage(I[n], T.x + ox, L.y + oy); g.restore(); };
  const men = [...w.men].sort((a, b) => b.d - a.d); // 奥の人から
  for (const k of men) if (!car(k) && k.d > T.d) drawMan(g, I, k);
  g.save(); onPlane(g, T.d); const q = g.createLinearGradient(T.x - 4, 0, T.x + 4, 0); q.addColorStop(0, '#2a241e'); q.addColorStop(0.35, '#9d917d'); q.addColorStop(1, '#201a15'); g.fillStyle = q; for (let y = L.y + 6; y < 1440; y += 14) { g.globalAlpha = lv * Math.min(1, (1440 - y) / 210); g.fillRect(T.x - 4, y, 8, 14); } g.restore();
  pic('lift_back', T.d + 10, -27, -148); for (const k of men) if (car(k)) drawMan(g, I, k); pic('lift_front', T.d - 10, -34, -160);
  for (const k of men) if (!car(k) && k.d <= T.d && k.d > STEAM.rope.d) drawMan(g, I, k);
  drawPuffs(g, w.puffs);
}
/* 手前にいる人。drawSteam の後に呼ぶ */
export function drawWorld(g, I, w) { for (const k of [...w.men].sort((a, b) => b.d - a.d)) if (k.d <= STEAM.rope.d && !['board', 'ride', 'leave'].includes(k.do)) drawMan(g, I, k); }
