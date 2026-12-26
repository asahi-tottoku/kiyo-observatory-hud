/* FLOWER 07：花を 1 輪ずつ別々に揺らす（作者 2026-12-22「触れ合う花も、できる限り独立して揺らす」）。
   絵は tools/flower_sway_cut.py（花と茎を消した背景 sway_bg.webp、1 輪ずつの切り抜き sway.webp、場所 sway_spots.js）。
   花ごとに揺れの速さ・ずれ・幅を変え（小さい花ほど細かく速く）、頭は首を軸に少し傾け、茎は横に少しずつずらした帯で根もとまでしならせる。
   穂とつぼみの枝（plant）は、頭も帯で描き、枝は親（on）の揺れに自分の揺れを足す。 */
import { ctx } from '../core/draw.js';
import { off } from './kit.js';
import { ITEMS } from './flower/sway_spots.js';

const PLANT = new Set(['ear_a', 'ear_b', 'bud_m', 'bud_n', 'bud_o', 'bud_p']),
  BAND = 4; // 茎の帯の高さ（画面の px）
const frac = v => v - Math.floor(v);
const LIST = ITEMS.map((o, i) => {
  const a = frac(i * 0.61803 + 0.13),
    b = frac(i * 0.41421 + 0.37), // 隣どうしで重ならない、決まったばらつき
    plant = PLANT.has(o.n),
    r = plant ? 46 : o.r;
  return {
    ...o,
    plant,
    size: Math.pow(r / 40, 0.5) * (0.85 + 0.35 * b) * (plant ? 1.25 : 1),
    sp: Math.pow(40 / r, 0.35) * (0.8 + 0.45 * a),
    ph: a * 6.283,
    p2: b * 6.283,
    len: Math.max(14, o.root[1] - o.neck[1]),
    d: 0,
    rot: 0,
    w: 0, // いま受けている風（遅れて届き、ゆっくりおさまる）
    shy: (frac(i * 0.7548 + 0.21) - 0.5) * 0.5 // 風の当たりやすさ
  };
});
export const BY = Object.fromEntries(LIST.map(o => [o.n, o]));
for (const o of LIST) o.up = o.on ? BY[o.on] : null;
/* 描く順＝奥（上）から手前（下）へ。ほかの花の前を通る茎（front）は最後 */
export const ORDERED = [...LIST].sort((p, q) => (p.front || 0) - (q.front || 0) || p.c[1] - q.c[1]);

/** 風の吹きぐあい 0〜1。吹いたり止んだりをくり返す（止んでいる間はほとんど 0。同じ間隔にならないよう、周期の合わない波を重ねる） */
export function gust(t, shy = 0) {
  const n = (Math.sin(t * 0.37) + Math.sin(t * 0.231 + 1.3) + 0.7 * Math.sin(t * 0.533 + 4)) / 2.7,
    u = Math.max(0, Math.min(1, (n + 0.12 + shy * 0.5) / 0.5));
  return u * u * (3 - 2 * u);
}
/** 風と CPU で揺れを進める。wind＝風の強さ（処理の切り替え）。吹く・止むは飾りのリズム。lift(name)＝その花のプロセスの CPU（0〜1） */
export function stepSway(now, dt, wind, lift) {
  for (const o of LIST) {
    const L = lift(o.n),
      // 風は左から右、奥から手前へ渡っていく。花ごとに当たり方が違うので、揺れる花の隣で止まっている花もある
      blow = wind * gust(now - o.c[0] * 0.006 - (o.c[1] - 260) * 0.004, o.shy) * 1.35;
    o.w += (blow - o.w) * (1 - Math.exp(-dt / (blow > o.w ? 0.7 : 1.8)));
    const W = o.w;
    o.ph += dt * o.sp * (1.2 + 0.5 * W + 1.4 * L);
    o.p2 += dt * o.sp * (0.71 + 0.2 * W);
    const amp = (0.06 + 2 * W) * o.size + 5 * L; // 止んでいる間は、ほぼ止まる
    o.d = (Math.sin(o.ph) * 0.68 + Math.sin(o.p2 * 1.37) * 0.32) * amp + 0.5 * W * o.size; // 少しだけ風下（右）へ寄る
    o.rot = Math.max(-0.16, Math.min(0.16, (o.d / o.len) * 0.55 + Math.sin(o.p2 * 1.9) * 0.02 * Math.min(2, W + L)));
  }
}
/** その花の、高さ my での横のずれ（野原の px）。根もと 0、首で 1、穂は首より上でもっと */
export function swayAt(o, my) {
  const u = Math.max(0, (o.root[1] - my) / (o.root[1] - o.neck[1])),
    f = Math.pow(o.plant ? Math.min(1.35, u) : Math.min(1, u), 1.4);
  return o.d * f + (o.up ? swayAt(o.up, Math.max(my, o.root[1])) : 0);
}
/** 虫がとまる点の、今の場所（野原の座標） */
export function landAt(o) {
  const [x, y] = o.land,
    c = Math.cos(o.rot),
    s = Math.sin(o.rot),
    dx = x - o.neck[0],
    dy = y - o.neck[1];
  return [o.neck[0] + o.d + dx * c - dy * s, o.neck[1] + dx * s + dy * c];
}
export const LANDS = LIST.filter(o => o.land);

/* 帯で描くぶん（茎と、穂の頭）は、画面の倍率に合わせて先に描いておく（窓の大きさごと。古いものから 4 つまで） */
const CACHE = new Map();
function strips(img, s, ox, oy) {
  const key = [s, ox, oy].map(v => v.toFixed(3)).join();
  let m = CACHE.get(key);
  if (m) return m;
  if (CACHE.size >= 4) CACHE.delete(CACHE.keys().next().value);
  m = new Map();
  const cut = ([ax, ay, x0, y0, x1, y1]) => {
    const px = Math.floor(ox + (x0 - 1) * s),
      py = Math.floor((oy + (y0 - 1) * s) / BAND) * BAND, // 帯の切れ目を画面の目にそろえる（すき間が見えないように）
      c = off(Math.ceil(ox + (x1 + 1) * s) - px, Math.ceil((oy + (y1 + 1) * s - py) / BAND) * BAND),
      w = x1 - x0 + 2,
      h = y1 - y0 + 2;
    c.getContext('2d').drawImage(img, ax - 1, ay - 1, w, h, ox + (x0 - 1) * s - px, oy + (y0 - 1) * s - py, w * s, h * s);
    return { c, px, py };
  };
  for (const o of LIST) m.set(o, { stem: cut(o.stem), head: o.plant ? cut(o.head) : null });
  CACHE.set(key, m);
  return m;
}
function bands(o, q, s, oy) {
  // 止まっている花は 1 回で描く（軽くする）
  if (Math.abs(o.d) + Math.abs(o.up?.d || 0) < 0.12 / s) return ctx.drawImage(q.c, q.px, q.py);
  for (let y = 0; y < q.c.height; y += BAND)
    ctx.drawImage(q.c, 0, y, q.c.width, BAND, q.px + swayAt(o, (q.py + y + BAND / 2 - oy) / s) * s, q.py + y, q.c.width, BAND);
}
/** 花を 1 輪描く */
export function drawFlower(o, img, s, ox, oy, w, h) {
  const b = o.head,
    x0 = ox + Math.min(b[2], o.stem[2]) * s - 20 * s,
    x1 = ox + Math.max(b[4], o.stem[4]) * s + 20 * s;
  if (x1 < 0 || x0 > w || oy + b[3] * s > h + 8 * s || oy + o.root[1] * s < 0) return;
  const q = strips(img, s, ox, oy).get(o);
  bands(o, q.stem, s, oy);
  if (q.head) return bands(o, q.head, s, oy);
  const bw = b[4] - b[2] + 2,
    bh = b[5] - b[3] + 2;
  ctx.save();
  ctx.translate(ox + (o.neck[0] + o.d) * s, oy + o.neck[1] * s);
  ctx.rotate(o.rot);
  ctx.drawImage(img, b[0] - 1, b[1] - 1, bw, bh, (b[2] - 1 - o.neck[0]) * s, (b[3] - 1 - o.neck[1]) * s, bw * s, bh * s);
  ctx.restore();
}
/** 奥行きのある絵の並び：虫 bugs（{ x, y, s, size, draw }）を、重なる花の奥行きを見て間に入れながら、花を全部描く */
export function drawAll(img, bugs, s, ox, oy, w, h) {
  const at = ORDERED.map(() => []),
    last = [];
  for (const b of bugs) {
    const r = b.size * b.s,
      i = ORDERED.findIndex(o => {
        const q = o.head;
        return o.n !== b.on && o.s > b.s * 1.04 && b.x + r > q[2] && b.x - r < q[4] && b.y + r > q[3] && b.y - r < q[5];
      }),
      // とまっている花よりは必ず手前
      min = b.on ? ORDERED.findIndex(o => o.n === b.on) + 1 : 0;
    if (i < 0 || i < min) last.push(b);
    else at[i].push(b);
  }
  const deep = (p, q) => p.s - q.s;
  ORDERED.forEach((o, i) => {
    for (const b of at[i].sort(deep)) b.draw();
    drawFlower(o, img, s, ox, oy, w, h);
  });
  for (const b of last.sort(deep)) b.draw();
}
