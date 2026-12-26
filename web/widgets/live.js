/* 13 LIVE 60s（実測）・15 ティッカー（飾り。データのふりをさせない） */
import { F, FS, TH } from '../core/config.js';
import { D, HIST, ac } from '../core/data.js';
import { ctx, PAL, txt, txtH, fitText, glow, noglow, tag } from '../core/draw.js';
import { rgba } from '../core/util.js';

/* 起動の名前を置く段を決める。items は古い順の { key, x, w }、rowOf は前に決めた段の控え。
   一度決めた段は、重ならないかぎり変えない（流れている途中で名前が上下に飛ばないように）。
   どの段にも入らない名前は -1（縦の印だけ描く） */
export function nameRows(items, rows, rowOf, gap = 5) {
  const used = Array.from({ length: rows }, () => []),
    out = items.map(() => -1),
    free = (r, a) => r < rows && used[r].every(b => a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x),
    put = (i, r) => {
      used[r].push(items[i]);
      rowOf.set(items[i].key, r);
      out[i] = r;
    };
  items.forEach((a, i) => {
    const r = rowOf.get(a.key);
    if (r !== undefined && free(r, a)) put(i, r);
  });
  items.forEach((a, i) => {
    if (out[i] >= 0) return;
    for (let r = 0; r < rows; r++) if (free(r, a)) return put(i, r);
  });
  return out;
}
const rowOf = new WeakMap(); // 起動の知らせ → 段

export default [
  {
    id: '13',
    title: 'LIVE 60s',
    sub: '実測 · CPU（実線）/ MEM（薄線）/ 起動',
    kind: 'M',
    fps: 20,
    min: { w: 4, h: 3 },
    def: { w: 8, h: 7 },
    render(w, h, now) {
      const x0 = 4,
        x1 = w - 4,
        y0 = 4,
        y1 = h - 14,
        X = t => x0 + (x1 - x0) * (1 - (now - t) / HIST);
      for (let s = 0; s <= HIST; s += 10) {
        ctx.strokeStyle = PAL.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(now - s) + 0.5, y0);
        ctx.lineTo(X(now - s) + 0.5, y1);
        ctx.stroke();
        txt(s ? `-${s}s` : 'now', X(now - s), y1 + 2, F(8), PAL.mute, s === 0 ? 'right' : s === HIST ? 'left' : 'center');
      }
      for (const [v, c] of [
        [70, PAL.warn],
        [90, PAL.crit]
      ]) {
        const y = y1 - ((y1 - y0) * v) / 100;
        ctx.strokeStyle = rgba(c, 0.25);
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const line = (arr, col, lw) => {
        if (arr.length < 2) return;
        ctx.beginPath();
        arr.forEach((p, i) => {
          const x = X(p.t),
            y = y1 - ((y1 - y0) * p.v) / 100;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
      };
      line(D.hist.memp, rgba(PAL.text, 0.3), 1);
      glow(ac(), 8);
      line(D.hist.cpu, ac(), 1.8);
      noglow();
      ctx.lineWidth = 1;
      for (const m of D.spawnMarks) {
        ctx.strokeStyle = rgba(PAL.warn, 0.35);
        ctx.beginPath();
        ctx.moveTo(X(m.t) + 0.5, y1 - 8);
        ctx.lineTo(X(m.t) + 0.5, y1);
        ctx.stroke();
      }
      for (const b of D.bursts) {
        ctx.strokeStyle = PAL.warn;
        ctx.beginPath();
        ctx.moveTo(X(b.t) + 0.5, y0);
        ctx.lineTo(X(b.t) + 0.5, y1);
        ctx.stroke();
      }
      // 名前は線の右どなり。右の端では窓の中に収め、続けて起動したときは段をずらす
      const names = D.bursts.map(b => {
          const s = fitText(b.name, F(9), w * 0.45),
            tw = ctx.measureText(s).width;
          return { key: b, s, x: Math.min(X(b.t) + 3, x1 - tw), w: tw };
        }),
        rowH = 11 * FS.k,
        rows = Math.max(1, Math.min(5, Math.floor(((y1 - y0) * 0.6) / rowH)));
      nameRows(names, rows, rowOf).forEach((r, i) => {
        if (r >= 0) txtH(names[i].s, names[i].x, y0 + r * rowH, F(9), PAL.warn);
      });
    }
  },
  {
    id: '15',
    title: 'TICKER',
    sub: '飾り · データではない',
    kind: 'D',
    fps: 30,
    min: { w: 4, h: 1 },
    def: { w: 24, h: 1 },
    bare: true,
    render(w, h, now) {
      tag('15', 2, Math.max(0, h / 2 - 7), 'D');
      const s =
        '   ·   DECORATIVE TICKER — NOT DATA   ·   SOLID = MEASURED   ·   DASHED = SELF-REPORTED   ·   M KEY / LEFT EDGE = MENU   ·   RIGHT-CLICK A WINDOW TO STYLE IT   ·   KIYO // OBSERVATORY';
      ctx.save();
      ctx.beginPath();
      ctx.rect(30, 0, w - 30, h);
      ctx.clip();
      ctx.font = F(10);
      const tw = ctx.measureText(s).width,
        off = (now * 40) % tw;
      for (let k = 0; k < Math.ceil(w / tw) + 2; k++) txt(s, 30 - off + k * tw, Math.max(0, h / 2 - 6), F(10), rgba(TH().mute, 0.45));
      ctx.restore();
    }
  }
];
