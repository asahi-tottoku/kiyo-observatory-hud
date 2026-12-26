/* 10 ORBIT の子（FAIRY の妖精・ABYSS の小クラゲ・VOYAGER の小さな探査機）を、左ボタンでつかんでドラッグで動かす（2026-12-01 作者の要望）。
   テーマの d10 は、毎フレームのはじめに orbitFrame(w, h) を呼び、子の位置を orbitAt() で決める。orbitAt は描いた位置を当たり判定に覚えておく。
   位置はテーマごと・モデル名ごとに、窓の幅・高さに対する割合（0〜1）で CFG.orbitPos に残す。ダブルクリックでその子を自動の位置へ戻す。
   当たり判定は、描いたときの canvas の変換（devicePixelRatio・統合ウィンドウのずらし）を覚えて、マウスの位置をその座標へ戻して調べる */
import { CFG, save } from './config.js';
import { ctx } from './draw.js';

const REC = new WeakMap(); // canvas → { t, inv, w, h, theme, hits: [{ m, x, y, r }] }
let cur = null, // いま描いている窓の記録
  held = null; // つかんでいる子 { cv, theme, m, x, y, ox, oy, moved }

const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const store = th => {
  if (!CFG.orbitPos || typeof CFG.orbitPos !== 'object') CFG.orbitPos = {};
  return CFG.orbitPos[th] && typeof CFG.orbitPos[th] === 'object' ? CFG.orbitPos[th] : (CFG.orbitPos[th] = {});
};

/* d10 のはじめに呼ぶ。この canvas の当たり判定を作り直す */
export function orbitFrame(w, h) {
  const cv = ctx && ctx.canvas;
  cur = null;
  if (!cv || typeof ctx.getTransform !== 'function') return;
  let inv;
  try {
    inv = ctx.getTransform().inverse();
  } catch (_) {
    return;
  }
  cur = { t: performance.now(), inv, w, h, theme: CFG.theme, hits: [] };
  REC.set(cv, cur);
}

/* 子の位置を決める。(bx, by)＝自動の並びの位置、(dx, dy)＝漂う飾りのずれ（つかんでいる間は足さない）。
   つかんでいればマウスの位置、覚えた位置があればそこ、無ければ自動の位置。窓の外へは出さない */
export function orbitAt(m, bx, by, r, dx = 0, dy = 0) {
  let p = [bx + dx, by + dy];
  if (cur) {
    const { w, h, theme } = cur,
      mx = Math.min(r + 2, w / 2),
      my = Math.min(r + 2, h / 2),
      inX = x => clampN(x, mx, w - mx),
      inY = y => clampN(y, my, h - my);
    const sv = (CFG.orbitPos && CFG.orbitPos[theme] && CFG.orbitPos[theme][m]) || null;
    if (held && held.cv === ctx.canvas && held.theme === theme && held.m === m && held.moved) p = [inX(held.x * w), inY(held.y * h)];
    else if (Array.isArray(sv) && isFinite(sv[0]) && isFinite(sv[1])) p = [inX(sv[0] * w + dx), inY(sv[1] * h + dy)]; // 漂うずれを足してから窓の中へ（端に置いた子がはみ出さない）
    cur.hits.push({ m, x: p[0], y: p[1], r: Math.max(14, r + 6) });
  }
  return p;
}

/* マウスの位置（画面の座標）を、その canvas に最後に描いたときの座標へ直す */
function local(cv, e) {
  const rec = REC.get(cv);
  if (!rec || performance.now() - rec.t > 1500 || rec.theme !== CFG.theme) return null; // 別のテーマに替わった・描いていない窓は相手にしない
  const b = cv.getBoundingClientRect();
  if (b.width < 1 || b.height < 1) return null;
  const q = rec.inv.transformPoint(new DOMPoint(((e.clientX - b.left) * cv.width) / b.width, ((e.clientY - b.top) * cv.height) / b.height));
  return { rec, x: q.x, y: q.y };
}
function hitAt(cv, e) {
  const L = local(cv, e);
  if (!L) return null;
  let best = null,
    bd = Infinity;
  for (const s of L.rec.hits) {
    const d = Math.hypot(L.x - s.x, L.y - s.y);
    if (d <= s.r && d < bd) {
      bd = d;
      best = s;
    }
  }
  return best && { ...L, hit: best };
}
const isWinCanvas = t => t instanceof HTMLCanvasElement && t.closest && t.closest('.win');

function down(e) {
  if (e.button !== 0 || held || !isWinCanvas(e.target)) return;
  const cv = e.target,
    H = hitAt(cv, e);
  if (!H) return; // 子の上でなければ今までどおり
  e.preventDefault();
  held = {
    cv,
    theme: H.rec.theme,
    m: H.hit.m,
    ox: H.hit.x - H.x,
    oy: H.hit.y - H.y,
    sx: e.clientX,
    sy: e.clientY,
    moved: false,
    x: 0,
    y: 0
  };
  try {
    cv.setPointerCapture(e.pointerId);
  } catch (_) {}
  cv.style.cursor = 'grabbing';
}
function move(e) {
  const t = e.target;
  if (held) {
    if (!held.moved && Math.hypot(e.clientX - held.sx, e.clientY - held.sy) < 3) return; // ダブルクリックの小さなぶれでは動かさない
    const L = local(held.cv, e);
    if (!L) return;
    held.moved = true;
    held.x = clampN((L.x + held.ox) / L.rec.w, 0, 1);
    held.y = clampN((L.y + held.oy) / L.rec.h, 0, 1);
    held.cv.style.cursor = 'grabbing';
    return;
  }
  if (!isWinCanvas(t)) return;
  const hc = t.dataset.hoverTheme === CFG.theme ? t.dataset.hoverCursor || '' : ''; // テーマが指先を出しているならそれを残す（出したテーマのときだけ）
  const want = REC.has(t) && e.buttons === 0 && hitAt(t, e) ? 'grab' : hc;
  if (t.style.cursor !== want) t.style.cursor = want;
}
function up(e) {
  if (!held) return;
  const h = held;
  held = null;
  try {
    h.cv.releasePointerCapture(e.pointerId);
  } catch (_) {}
  h.cv.style.cursor = '';
  if (!h.moved || e.type === 'pointercancel') return;
  const rec = REC.get(h.cv),
    s = rec && rec.hits.find(q => q.m === h.m);
  // 端で止めた位置（描いた位置）を割合で残す
  store(h.theme)[h.m] = s && rec.w > 0 && rec.h > 0 ? [s.x / rec.w, s.y / rec.h] : [h.x, h.y];
  save();
}
function dbl(e) {
  if (!isWinCanvas(e.target)) return;
  const H = hitAt(e.target, e);
  if (!H) return;
  e.preventDefault();
  const st = store(H.rec.theme);
  if (H.hit.m in st) {
    delete st[H.hit.m];
    save();
  }
}

if (typeof document !== 'undefined' && typeof HTMLCanvasElement !== 'undefined') {
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('pointermove', move, true);
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('dblclick', dbl, true);
}
