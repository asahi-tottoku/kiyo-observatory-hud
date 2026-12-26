/* 19〜26（カーネル・資源の実測） */
import { F, FS } from '../core/config.js';
import { t } from '../core/i18n.js';
import { D, ac } from '../core/data.js';
import { ctx, PAL, txt, fitText, empty, viewH } from '../core/draw.js';
import { fmtN, fmtMB, rgba } from '../core/util.js';

const S = () => D.S;
const K = () => (S() && S().kernel) || { ctx: 0, intr: 0, soft: 0, sys: 0 };
const pct = v => v.toFixed(0);
const uptime = u => {
  const d = Math.floor(u / 86400);
  return `${d ? d + 'd ' : ''}${String(Math.floor((u % 86400) / 3600)).padStart(2, '0')}:${String(Math.floor((u % 3600) / 60)).padStart(2, '0')}:${String(u % 60).padStart(2, '0')}`;
};

export default [
  {
    id: '19',
    title: 'KERNEL',
    sub: '実測 · 処理の切り替えと割り込み（回/秒）',
    kind: 'M',
    fps: 15,
    min: { w: 3, h: 3 },
    def: { w: 5, h: 5 },
    views: ['graph', 'meter', 'scope'],
    metric: () => ({
      val: D.disp.ctx,
      fmt: fmtN,
      unit: 'ctx/s',
      arr: D.hist.ctx,
      max: Math.max(1000, ...D.hist.ctx.map(p => p.v)) * 1.1,
      sub: `INT ${fmtN(K().intr)}  DPC ${fmtN(K().soft)}${K().sys ? '  SYS ' + fmtN(K().sys) : ''}`
    })
  },
  {
    id: '20',
    title: 'CPU TIME',
    sub: '実測 · 内訳 %',
    kind: 'M',
    min: { w: 3, h: 2 },
    def: { w: 5, h: 3 },
    fps: 15,
    render(w, h) {
      const s = S();
      if (!s || !s.cputime) return empty('--', w, h);
      const t = s.cputime,
        intr = t.interrupt ?? t.irq ?? 0,
        dpc = t.dpc ?? t.softirq ?? 0,
        user = t.user || 0,
        sys = t.system || 0,
        idle = t.idle || 0;
      const other = Math.max(0, 100 - user - sys - intr - dpc - idle),
        bw = w - 4,
        bh = Math.max(6, Math.min(18, viewH(h) - 22));
      const segs = [
        ['USR', user, ac(1)],
        ['SYS', sys, ac(0.55)],
        ['INT', intr, rgba(PAL.text, 0.75)],
        ['DPC', dpc, rgba(PAL.text, 0.45)],
        ['OTH', other, rgba(PAL.mute, 0.6)]
      ];
      let bx = 2;
      ctx.strokeStyle = PAL.line;
      ctx.lineWidth = 1;
      ctx.strokeRect(2.5, 2.5, bw - 1, bh);
      for (const [, v, c] of segs) {
        const sw = (bw * v) / 100;
        ctx.fillStyle = c;
        ctx.fillRect(bx, 3, sw, bh - 1);
        bx += sw;
      }
      let lx = 2,
        ly = bh + 8;
      for (const [n, v, c] of segs.slice(0, 4).concat([['IDLE', idle, rgba(PAL.mute, 0.4)]])) {
        const s2 = `${n} ${v.toFixed(0)}`;
        ctx.font = F(9);
        const sw = ctx.measureText(s2).width + 16;
        if (lx + sw > w && lx > 2) {
          lx = 2;
          ly += 13;
        }
        ctx.fillStyle = c;
        ctx.fillRect(lx, ly + 3, 5, 5);
        txt(s2, lx + 8, ly, F(9), PAL.mute);
        lx += sw;
      }
    }
  },
  {
    id: '21',
    title: 'PAGEFILE',
    sub: '実測 · メモリの退避先（ページファイル）の使用率',
    kind: 'M',
    fps: 10,
    min: { w: 3, h: 2 },
    def: { w: 5, h: 4 },
    views: ['graph', 'meter', 'scope'],
    metric: () => {
      const s = S() && S().swap ? S().swap : { pct: 0, used: 0, total: 0 };
      return {
        val: s.pct,
        fmt: pct,
        unit: '%',
        arr: D.hist.swap,
        max: 100,
        zones: true,
        sub: s.total ? `${s.used} / ${s.total} GB` : t('なし')
      };
    }
  },
  {
    id: '22',
    title: 'DRIVES',
    sub: '実測 · 使用率と空き',
    kind: 'M',
    min: { w: 3, h: 2 },
    def: { w: 5, h: 4 },
    fps: 4,
    render(w, h) {
      const drives = S() ? S().drives || [] : [];
      if (!drives.length) return empty('--', w, h);
      let y = 2;
      for (const d of drives) {
        if (y + 15 * FS.k > h) break;
        const col = d.pct >= 95 ? PAL.crit : d.pct >= 85 ? PAL.warn : ac(),
          lw = Math.min(70, w * 0.25),
          bw = Math.max(10, w - lw - 100);
        txt(fitText(d.mount, F(10), lw), 2, y, F(10), PAL.text);
        ctx.strokeStyle = PAL.line;
        ctx.lineWidth = 1;
        ctx.strokeRect(lw + 8.5, y + 3.5, bw, 6);
        ctx.fillStyle = col;
        ctx.fillRect(lw + 9, y + 4, ((bw - 1) * d.pct) / 100, 5);
        txt(`${d.pct.toFixed(0)}%  ${d.free}G`, w - 2, y, F(10), PAL.mute, 'right');
        y += 17 * FS.k;
      }
    }
  },
  {
    id: '23',
    title: 'NICS',
    sub: '実測 · ネットの口ごとの ↑送信 ↓受信 MB/s',
    kind: 'M',
    min: { w: 3, h: 2 },
    def: { w: 5, h: 4 },
    views: ['list', 'graph', 'meter', 'scope'],
    fps: 10,
    metric: () => ({
      val: (S() ? S().nics || [] : []).reduce((a, n) => a + n.up + n.down, 0),
      fmt: fmtMB,
      unit: 'MB/s',
      arr: D.hist.nic,
      max: Math.max(1, ...D.hist.nic.map(p => p.v)),
      sub: '全接続口の合計'
    }),
    render(w, h) {
      const nics = S() ? S().nics || [] : [];
      if (!nics.length) return empty('--', w, h);
      let y = 2;
      for (const n of nics) {
        if (y + 15 * FS.k > h) break;
        txt(fitText(n.name, F(10), w - 130), 2, y, F(10), PAL.text);
        txt(`↑${fmtMB(n.up)}  ↓${fmtMB(n.down)}`, w - 2, y, F(10), n.up + n.down > 0.01 ? ac() : PAL.mute, 'right');
        y += 17 * FS.k;
      }
    }
  },
  {
    id: '24',
    title: 'POWER',
    sub: '実測 · 電源',
    kind: 'M',
    min: { w: 2, h: 2 },
    def: { w: 5, h: 2 },
    views: ['list', 'graph', 'meter'],
    inline: true,
    fps: 4,
    metric: () => {
      const p = S() ? S().power : null;
      return {
        val: p ? p.pct : 0,
        fmt: pct,
        unit: '%',
        arr: D.hist.batt,
        max: 100,
        sub: p ? (p.plugged ? t('AC接続') : t('バッテリー')) : t('バッテリーなし')
      };
    },
    render(w, h) {
      const s = S(),
        p = s ? s.power : null;
      const ps = !s
        ? '--'
        : p
          ? `${p.pct.toFixed(0)}%  ${p.plugged ? t('AC接続') : t('バッテリー')}${p.secs ? '  ' + t('残り') + ' ' + Math.floor(p.secs / 3600) + ':' + String(Math.floor((p.secs % 3600) / 60)).padStart(2, '0') : ''}`
          : t('AC / バッテリーなし');
      txt(fitText(ps, F(11), w - 4), w - 2, Math.max(0, h / 2 - 7), F(11), p && !p.plugged && p.pct < 20 ? PAL.warn : PAL.text, 'right');
    }
  },
  {
    id: '25',
    title: 'UPTIME',
    sub: '実測 · 起動からの時間と再起動待ち',
    kind: 'M',
    min: { w: 2, h: 2 },
    def: { w: 5, h: 2 },
    inline: true,
    fps: 4,
    render(w, h) {
      const s = S();
      if (!s) return txt('--', w - 2, Math.max(0, h / 2 - 7), F(11), PAL.text, 'right');
      // 再起動待ち（レジストリを読むだけ）と、すすめる条件: Windows Update の再起動待ち、または 3日超＋メモリの注意・危険
      const rb = (s.x || {}).reboot,
        wu = rb && rb.reasons.includes('Windows Update'),
        mem = D.causes.some(c => c.k === 'commit' || c.k === 'free');
      const rec = wu || (s.uptime > 3 * 86400 && mem);
      const why = rec ? (wu ? t('更新の再起動待ち') : t('メモリが逼迫')) : '';
      const pend = rb && rb.pending ? t('再起動待ち: {r}', { r: rb.reasons.map(x => t(x)).join(t('・')) }) : rb ? t('再起動待ちなし') : '';
      const a = uptime(s.uptime),
        b = rec ? t('▲ 再起動をすすめます（{w}）', { w: why }) : pend;
      if (h >= 34) {
        txt(a, w - 2, 2, F(11), PAL.text, 'right');
        txt(fitText(b, F(10), w - 4), w - 2, 18, F(10), rec ? PAL.warn : PAL.mute, 'right');
        return;
      }
      ctx.font = F(11);
      const aw = ctx.measureText(a).width;
      txt(a, w - 2, Math.max(0, h / 2 - 7), F(11), PAL.text, 'right');
      if (b) txt(fitText(b, F(9), w - aw - 14), w - aw - 10, Math.max(0, h / 2 - 6), F(9), rec ? PAL.warn : PAL.mute, 'right');
    }
  },
  {
    id: '26',
    title: 'SERVICES',
    sub: '実測 · Windows のサービス（30秒ごと）',
    kind: 'M',
    min: { w: 3, h: 2 },
    def: { w: 5, h: 5 },
    views: ['list', 'graph', 'meter', 'scope'],
    fps: 4,
    metric: () => {
      const sv = S() ? S().services : null;
      return {
        val: sv && sv.available ? sv.running : 0,
        fmt: v => String(Math.round(v)),
        unit: 'running',
        arr: D.hist.svc,
        max: sv && sv.total ? sv.total : 100,
        sub: sv && sv.available ? `${t('全')} ${sv.total}` : t('Windows専用')
      };
    },
    render(w, h) {
      const sv = S() ? S().services : null;
      txt(!sv ? '--' : sv.available ? `RUNNING ${sv.running} / ${sv.total}` : t('Windows専用'), 2, 2, F(11, true), PAL.text);
      if (!sv || !sv.available) return;
      let y = 20;
      if (!sv.changes.length) txt(t('起動してから状態の変わったサービスはありません'), 2, y, F(9), PAL.mute);
      for (const c of sv.changes.slice().reverse()) {
        if (y + 13 * FS.k > h) break;
        txt(
          fitText(`${new Date(c.t * 1000).toTimeString().slice(0, 5)} ${c.name} → ${c.status}`, F(9), w - 4),
          2,
          y,
          F(9),
          c.status === 'running' ? ac() : PAL.mute
        );
        y += 14 * FS.k;
      }
    }
  }
];
