/* グリッドの配置計算（Grafana 方式）。重なりは許さず、ぶつかったものは下へ押し出し、すき間は上へ詰める。
   item = { i, x, y, w, h, m? }（単位はグリッド） */
export const COLS = 24;
export const ROWS = 36; // 1画面に収める行数（行の高さは画面の高さから決める）

export const collides = (a, b) => a !== b && a.i !== b.i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/* 全体を詰め直す。movedId を渡すと、その項目を「ぶつかった相手より先」に並べる（入れ替わりが起きる） */
export function compact(items, movedId) {
  for (const it of items) {
    it.w = Math.max(1, Math.min(COLS, it.w));
    it.x = Math.max(0, Math.min(COLS - it.w, it.x));
    it.y = Math.max(0, it.y);
  }
  const moved = items.find(it => it.i === movedId);
  const key = new Map(items.map(it => [it.i, it.y]));
  if (moved) {
    let k = moved.y - 0.5;
    for (const o of items) if (collides(moved, o) && moved.y <= o.y + o.h / 2) k = Math.min(k, o.y - 0.5);
    key.set(moved.i, k);
  }
  const sorted = items.slice().sort((a, b) => key.get(a.i) - key.get(b.i) || a.x - b.x);
  const placed = [];
  for (const it of sorted) {
    while (it.y > 0 && !placed.some(p => collides({ ...it, y: it.y - 1 }, p))) it.y--; // 上へ詰める
    let c;
    while ((c = placed.find(p => collides(it, p)))) it.y = c.y + c.h; // 重なれば下へ
    placed.push(it);
  }
  return items;
}

/* 空いている場所（w×h）を、上から順に探す。maxRows を超えるなら null */
export function findSpot(items, w, h, maxRows) {
  for (let y = 0; y + h <= maxRows; y++)
    for (let x = 0; x + w <= COLS; x++) {
      const c = { i: '__probe', x, y, w, h };
      if (!items.some(p => collides(c, p))) return { x, y };
    }
  return null;
}
export const bottom = items => items.reduce((m, it) => Math.max(m, it.y + it.h), 0);
