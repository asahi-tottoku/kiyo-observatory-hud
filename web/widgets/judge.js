/* 39・40（段階1: 判断のための項目）。39 取り残し（推定）、40 長い期間の推移（history/ から） */
import { F, FS } from '../core/config.js';
import { D, ac } from '../core/data.js';
import { ctx, PAL, txt, fitText, empty, VIEWS } from '../core/draw.js';
import { clamp, rgba } from '../core/util.js';
import { viewOf } from './registry.js';
import { t } from '../core/i18n.js';

const dur = s =>
  s >= 86400
    ? `${Math.floor(s / 86400)}d${Math.floor((s % 86400) / 3600)}h`
    : s >= 3600
      ? `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`
      : `${Math.max(0, Math.floor(s / 60))}m`;

/* ---------- 40 の推移：/history を 30 秒ごと（表示の期間を変えたらすぐ）読む ---------- */
Object.assign(VIEWS, { h6: '6時間', h24: '24時間', d7: '7日' });
const HOURS = { h6: 6, h24: 24, d7: 168 };
const HC = { v: null, data: null, t: 0, busy: false };
function history(v) {
  const now = performance.now() / 1000;
  if (!HC.busy && (HC.v !== v || now - HC.t > 30)) {
    HC.busy = true;
    HC.t = now;
    const want = v;
    fetch(`/history?h=${HOURS[v]}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        HC.v = want;
        HC.data = d;
      })
      .catch(() => {})
      .finally(() => {
        HC.busy = false;
      });
  }
  return HC.v === v ? HC.data : null;
}
const PCOL = ['#8ab4ff', '#c9a2ff', '#5ee6a8', '#e8f1ff', '#7fd4ff']; // プロセスの線（橙・赤は注意・危険の色なので使わない）

function line(rows, key, x0, y0, w, h, t0, t1, vmax, col, width = 1.5) {
  ctx.strokeStyle = col;
  ctx.lineWidth = width;
  ctx.beginPath();
  let on = false,
    lastT = null;
  for (const r of rows) {
    const v = typeof key === 'function' ? key(r) : r[key];
    if (v == null || (lastT != null && r.t - lastT > 600)) {
      on = false;
    } // 10分以上の切れ目（PC が止まっていた等）はつながない
    lastT = r.t;
    if (v == null) continue;
    const x = x0 + (w * (r.t - t0)) / Math.max(1, t1 - t0),
      y = y0 + h - h * clamp(v / vmax, 0, 1);
    on ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    on = true;
  }
  ctx.stroke();
}

export default [
  /* 39 取り残し（推定） */
  {
    id: '39',
    title: 'STALE',
    sub: '実測から推定 · 親が消えた／動かずメモリだけ',
    kind: 'M',
    min: { w: 4, h: 3 },
    def: { w: 8, h: 6 },
    fps: 2,
    render(w, h) {
      const s = D.S && D.S.stale;
      if (!s) return empty(t('取得中…'), w, h);
      const c = s.cfg || {},
        rows = s.rows || [];
      const no = rows.filter(r => r.orphan).length,
        st = rows.filter(r => r.still).length;
      txt(
        fitText(t('親が消えた {a} · 動かずメモリだけ {b}   ※推定（止める操作はしない）', { a: no, b: st }), F(9), w - 4),
        2,
        0,
        F(9),
        PAL.mute
      );
      let y = 15;
      if (s.watch < (c.idle_min || 30) * 60) {
        txt(
          fitText(
            t('「動かず」の判定は見張りを始めて {m} 分後から（あと {r}）', {
              m: c.idle_min || 30,
              r: dur((c.idle_min || 30) * 60 - s.watch)
            }),
            F(9),
            w - 4
          ),
          2,
          y,
          F(9),
          PAL.mute
        );
        y += 14 * FS.k;
      }
      if (!rows.length) return txt(t('当てはまるものはありません'), 2, y + 2, F(10), PAL.text);
      const rx = w - 2;
      for (const r of rows) {
        if (y + 14 * FS.k > h) {
          txt(t('ほか {n}', { n: s.n - rows.indexOf(r) }), rx, h - 12, F(9), PAL.mute, 'right');
          break;
        }
        const both = r.orphan && r.still,
          col = both ? PAL.warn : PAL.text;
        const tags = [r.orphan ? t('親なし') : '', r.still ? t('停止 {d}', { d: dur(r.idle) }) : ''].filter(Boolean).join(' · ');
        txt(`${r.mem}MB`, rx, y, F(10, true), both ? PAL.warn : ac(), 'right');
        const right = Math.min(170, w * 0.42);
        txt(fitText(tags + '  ' + t('起動 {d}前', { d: dur(r.age) }), F(9), right - 50), rx - 52, y + 1, F(9), PAL.mute, 'right');
        txt(fitText(`${r.name}  ${r.pid}`, F(10), w - right - 8), 2, y, F(10), col);
        y += 15 * FS.k;
      }
    }
  },

  /* 40 長い期間の推移 */
  {
    id: '40',
    title: 'TREND',
    sub: '実測 · 10秒ごとの記録（history/、7日まで）',
    kind: 'M',
    min: { w: 5, h: 5 },
    def: { w: 12, h: 9 },
    fps: 2,
    views: ['h6', 'h24', 'd7'],
    render(w, h) {
      const v = viewOf('40') || 'h6',
        d = history(v);
      if (!d) return empty(t('読み込み中…'), w, h);
      const rows = d.rows || [];
      if (rows.length < 2) return empty(t('まだ記録が少ないです（10秒ごとに1点。しばらく待つと線になります）'), w, h);
      const t1 = Date.now() / 1000,
        t0 = t1 - d.hours * 3600,
        th = (D.S && D.S.th) || {};
      // 凡例
      let lx = 2;
      const leg = (s, col) => {
        ctx.fillStyle = col;
        ctx.fillRect(lx, 5, 12, 2);
        txt(s, lx + 15, 0, F(9), PAL.text);
        ctx.font = F(9);
        lx += 15 + ctx.measureText(s).width + 10;
      };
      leg('CPU', ac());
      leg('COMMIT', PAL.text);
      leg('MEM', PAL.mute);
      txt(`${t(VIEWS[v])} · ${t('{n}点', { n: d.raw })}`, w - 2, 0, F(9), PAL.mute, 'right');
      const x0 = 30,
        gw = w - x0 - 4,
        top = 16,
        split = h - 16 > 120,
        gh = split ? Math.floor((h - 16 - top) * 0.55) : h - 16 - top;
      // 上: % の線（0〜100）
      ctx.strokeStyle = PAL.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 0.5, top + 0.5, gw, gh);
      for (const p of [50, 100]) txt(String(p), x0 - 3, top + gh - (gh * p) / 100 - 5, F(8), PAL.mute, 'right');
      if (th.commit_pct) {
        const yy = top + gh - (gh * th.commit_pct.warn) / 100;
        ctx.strokeStyle = rgba(PAL.warn, 0.35);
        ctx.beginPath();
        ctx.moveTo(x0, yy + 0.5);
        ctx.lineTo(x0 + gw, yy + 0.5);
        ctx.stroke();
        txt(t('COMMIT 注意 {n}%', { n: th.commit_pct.warn }), x0 + 4, yy - 10, F(8), rgba(PAL.warn, 0.7));
      }
      line(rows, 'mem', x0, top, gw, gh, t0, t1, 100, rgba(PAL.mute, 0.9), 1);
      line(rows, 'commit', x0, top, gw, gh, t0, t1, 100, PAL.text, 1.5);
      line(rows, 'cpu', x0, top, gw, gh, t0, t1, 100, ac(), 1.5);
      // 下: 確定済みメモリの多いプロセス（GB）。いまの上位 5 つ
      if (split) {
        const py = top + gh + 18,
          ph = h - 14 - py,
          last = rows[rows.length - 1].top || [],
          names = last.slice(0, 5).map(p => p[0]);
        let mx = 0.5;
        for (const r of rows) for (const [n, mb] of r.top || []) if (names.includes(n)) mx = Math.max(mx, mb / 1000);
        ctx.strokeStyle = PAL.line;
        ctx.strokeRect(x0 + 0.5, py + 0.5, gw, ph);
        txt(`${mx.toFixed(1)}GB`, x0 - 3, py - 4, F(8), PAL.mute, 'right');
        let ly = py + 3;
        names.forEach((n, i) => {
          const col = PCOL[i % PCOL.length];
          line(
            rows,
            r => {
              const e = (r.top || []).find(p => p[0] === n);
              return e ? e[1] / 1000 : null;
            },
            x0,
            py,
            gw,
            ph,
            t0,
            t1,
            mx,
            col,
            1.2
          );
          if (ly + 11 < py + ph) {
            txt(fitText(`${n} ${(last[i][1] / 1000).toFixed(1)}GB`, F(9), 160), x0 + 4, ly, F(9), col);
            ly += 11;
          }
        });
        txt(t('確定済みメモリの多いプロセス（いまの上位）'), x0 + gw - 2, py - 13, F(8), PAL.mute, 'right');
      }
      const lab = t => {
        const dd = new Date(t * 1000);
        return d.hours > 24 ? `${dd.getMonth() + 1}/${dd.getDate()}` : dd.toTimeString().slice(0, 5);
      };
      txt(lab(t0), x0, h - 10, F(8), PAL.mute);
      txt(t('いま'), x0 + gw, h - 10, F(8), PAL.mute, 'right');
    }
  }
];
