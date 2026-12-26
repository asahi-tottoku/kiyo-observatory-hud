/* 01〜06・08・09（ホストの実測） */
import { F } from '../core/config.js';
import { D, ac } from '../core/data.js';
import { ctx, PAL, txt, fitText, glow, noglow, empty } from '../core/draw.js';
import { clamp, fmtMB, rgba } from '../core/util.js';
import { t } from '../core/i18n.js';

const pct = v => v.toFixed(0);
const S = () => D.S;

export default [
  {
    id: '01',
    title: 'CPU',
    sub: '実測 · CPU の使用率',
    kind: 'M',
    fps: 20,
    min: { w: 3, h: 3 },
    def: { w: 5, h: 5 },
    views: ['graph', 'meter', 'scope'],
    metric: () => ({ val: S() ? D.disp.cpu : 0, fmt: pct, unit: '%', arr: D.hist.cpu, max: 100, zones: true })
  },
  {
    id: '02',
    title: 'CORES',
    sub: '実測 · コアごとの使用率',
    kind: 'M',
    fps: 20,
    min: { w: 3, h: 2 },
    def: { w: 5, h: 3 },
    inline: false,
    render(w, h) {
      const s = S();
      if (!s) return empty('--', w, h);
      const n = s.cores.length,
        bw = clamp((w - 4) / n - 2, 2, 24),
        bh = h - 14;
      s.cores.forEach((v, i) => {
        const x = 2 + i * (bw + 2),
          hh = (bh * v) / 100;
        ctx.fillStyle = PAL.line;
        ctx.fillRect(x, 2, bw, bh);
        const col = v >= 90 ? PAL.crit : v >= 70 ? PAL.warn : null;
        glow(col || ac(), 6);
        ctx.fillStyle = col || ac();
        ctx.fillRect(x, 2 + bh - hh, bw, hh);
        noglow();
        if (bw >= 12) txt(String(i), x + bw / 2, bh + 4, F(8), PAL.mute, 'center');
      });
    }
  },
  {
    id: '03',
    title: 'MEM',
    sub: '実測 · メモリの使用量',
    kind: 'M',
    fps: 20,
    min: { w: 3, h: 3 },
    def: { w: 5, h: 5 },
    views: ['graph', 'meter', 'scope'],
    metric: () => ({
      val: S() ? S().mem_pct : 0,
      fmt: pct,
      unit: '%',
      arr: D.hist.memp,
      max: 100,
      zones: true,
      sub: S() ? `${D.disp.mem.toFixed(2)} / ${S().mem_total} GB` : ''
    })
  },
  {
    id: '04',
    title: 'DISK',
    sub: '実測 · 読み書きの合計',
    kind: 'M',
    fps: 20,
    min: { w: 3, h: 3 },
    def: { w: 5, h: 4 },
    views: ['graph', 'meter', 'scope'],
    metric: () => ({
      val: S() ? D.disp.disk : 0,
      fmt: fmtMB,
      unit: 'MB/s',
      arr: D.hist.disk,
      max: Math.max(50, ...D.hist.disk.map(p => p.v))
    })
  },
  {
    id: '05',
    title: 'NET',
    sub: '実測 · 送受信の合計',
    kind: 'M',
    fps: 20,
    min: { w: 3, h: 3 },
    def: { w: 5, h: 4 },
    views: ['graph', 'meter', 'scope'],
    metric: () => ({ val: S() ? D.disp.net : 0, fmt: fmtMB, unit: 'MB/s', arr: D.hist.net, max: Math.max(1, ...D.hist.net.map(p => p.v)) })
  },
  {
    id: '06',
    title: 'TOP PROCESSES',
    sub: '実測 · CPU順',
    kind: 'M',
    min: { w: 4, h: 3 },
    def: { w: 5, h: 7 },
    fps: 10,
    render(w, h, now) {
      const s = S();
      if (!s) return empty('--', w, h);
      txt('CPU%    MEM', w - 2, 0, F(9), PAL.mute, 'right');
      const rows = Math.max(0, Math.floor((h - 14) / 19)),
        nameW = Math.max(50, w - 180);
      s.top.slice(0, rows).forEach((p, i) => {
        const y = 14 + i * 19,
          fresh = [...D.nodes.values()].some(o => o.name === p.name && now - o.born < 4),
          col = fresh ? PAL.warn : PAL.text;
        txt(fitText(p.name, F(11), nameW), 2, y, F(11), col);
        if (p.count > 1) txt('×' + p.count, nameW + 26, y, F(10), PAL.mute, 'right');
        const bx = nameW + 30;
        ctx.strokeStyle = PAL.line;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, y + 3.5, 46, 6);
        ctx.fillStyle = fresh ? PAL.warn : ac();
        ctx.fillRect(bx + 1, y + 4, 46 * Math.min(1, p.cpu / 50), 5);
        txt(p.cpu.toFixed(1).padStart(5), w - 50, y, F(11), PAL.mute, 'right');
        txt((p.mem >= 1000 ? (p.mem / 1000).toFixed(2) + 'G' : p.mem.toFixed(0) + 'M').padStart(6), w - 2, y, F(11), PAL.mute, 'right');
      });
    }
  },
  {
    id: '08',
    title: 'PROCESSES',
    sub: '実測 · プロセス数',
    kind: 'M',
    fps: 10,
    min: { w: 3, h: 2 },
    def: { w: 4, h: 3 },
    views: ['list', 'graph', 'meter', 'scope'],
    inline: true,
    metric: () => {
      const v = D.hist.nproc.map(p => p.v);
      return {
        val: S() ? S().nproc : 0,
        fmt: n => String(Math.round(n)),
        unit: 'proc',
        arr: D.hist.nproc,
        min: v.length ? Math.min(...v) * 0.9 : 0,
        max: Math.max(10, ...v) * 1.05,
        sub: S() ? `THREADS ${S().nthreads ?? '--'}` : ''
      };
    },
    render(w, h) {
      const s = S();
      const line = s ? `PROC ${s.nproc}   THREADS ${s.nthreads ?? '--'}` : 'PROC --';
      txt(fitText(line, F(h >= 30 ? 13 : 11, true), w - 4), 2, Math.max(0, h / 2 - 8), F(h >= 30 ? 13 : 11, true), PAL.text);
    }
  },
  {
    id: '09',
    title: 'LAUNCH',
    sub: '実測 · 2秒で3つ以上の起動',
    kind: 'M',
    min: { w: 3, h: 2 },
    def: { w: 5, h: 3 },
    fps: 20,
    render(w, h, now) {
      const lb = D.bursts[D.bursts.length - 1];
      if (lb && now - lb.t < 3.5) {
        const al = Math.min(1, (now - lb.t) * 4) * Math.min(1, (lb.t + 3.5 - now) * 2);
        glow(PAL.warn, 10);
        txt(fitText(`▲ LAUNCH  ${lb.name}`, F(14, true), w - 4), 2, 0, F(14, true), rgba(PAL.warn, al));
        noglow();
        txt(`+${lb.n} new processes / 2s`, 2, 18, F(10), rgba(PAL.warn, al * 0.8));
        return;
      }
      if (!D.launches.length) return txt(t('まだ検出していません'), 2, 2, F(10), PAL.mute);
      const rows = Math.max(1, Math.floor(h / 15));
      D.launches
        .slice(-rows)
        .reverse()
        .forEach((b, i) =>
          txt(
            fitText(`${new Date(b.wall).toTimeString().slice(0, 8)}  ${b.name}  +${b.n}`, F(10), w - 4),
            2,
            i * 15,
            F(10),
            i ? PAL.mute : PAL.text
          )
        );
    }
  }
];
