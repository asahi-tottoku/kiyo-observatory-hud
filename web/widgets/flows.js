/* 16 プロセス別ディスク I/O・17 通信先・18 親子関係（実測） */
import { F, FS } from '../core/config.js';
import { t } from '../core/i18n.js';
import { D, ac } from '../core/data.js';
import { ctx, PAL, txt, fitText } from '../core/draw.js';
import { fmtMB, rgba, svc } from '../core/util.js';

const S = () => D.S;

export default [
  {
    id: '16',
    title: 'DISK I/O',
    sub: '実測 · プロセスごとの読み(R)・書き(W) MB/s',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 5, h: 7 },
    views: ['list', 'graph', 'meter', 'scope'],
    fps: 10,
    metric: () => ({
      val: (S() ? S().top_io || [] : []).reduce((a, p) => a + p.rd + p.wr, 0),
      fmt: fmtMB,
      unit: 'MB/s',
      arr: D.hist.pio,
      max: Math.max(1, ...D.hist.pio.map(p => p.v)),
      sub: '上位プロセスの合計'
    }),
    render(w, h) {
      const io = S() ? S().top_io || [] : [],
        mx = Math.max(1, ...io.map(p => p.rd + p.wr));
      if (!io.length) return txt(fitText(t('いま書き込み・読み込み中のプロセスはありません'), F(10), w - 4), 2, 2, F(10), PAL.mute);
      let y = 2;
      for (const p of io) {
        if (y + 15 * FS.k > h) break;
        const nw = Math.max(40, w - 150);
        txt(fitText(p.name, F(10), nw), 2, y, F(10), PAL.text);
        const bx = nw + 8,
          bw = 50,
          L = v => Math.log10(1 + v * 10) / Math.log10(1 + mx * 10);
        ctx.fillStyle = ac(0.9);
        ctx.fillRect(bx, y + 2, bw * L(p.rd), 4);
        ctx.fillStyle = rgba(PAL.text, 0.7);
        ctx.fillRect(bx, y + 7, bw * L(p.wr), 4);
        txt(`${fmtMB(p.rd)} / ${fmtMB(p.wr)}`, w - 2, y, F(10), PAL.mute, 'right');
        y += 16 * FS.k;
      }
    }
  },
  {
    id: '17',
    title: 'CONNECTIONS',
    sub: '実測 · いまつながっている通信先（名前は調べない）',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 5, h: 7 },
    views: ['list', 'graph', 'meter', 'scope'],
    fps: 10,
    metric: () => {
      const cs = S() ? S().conns || [] : [];
      return {
        val: cs.reduce((a, c) => a + c.n, 0),
        fmt: v => String(Math.round(v)),
        unit: t('本'),
        arr: D.hist.conn,
        max: Math.max(10, ...D.hist.conn.map(p => p.v)) * 1.1,
        sub: S() ? `${t('ローカル')} ${S().conn_info.local}` : ''
      };
    },
    render(w, h, now) {
      const cs = S() ? S().conns || [] : [],
        ci = S() ? S().conn_info : null;
      txt(ci ? t('外部 {a} / ローカル {b}', { a: cs.reduce((a, c) => a + c.n, 0), b: ci.local }) : '--', 2, 2, F(10), PAL.mute);
      let y = 18;
      if (ci && !ci.ok)
        return txt(fitText(t('権限不足で取得できません（管理者として起動すると取得できます）'), F(10), w - 4), 2, y, F(10), PAL.warn);
      if (!cs.length) return txt(t('外部との接続はありません'), 2, y, F(10), PAL.mute);
      for (const c of cs) {
        if (y + 15 * FS.k > h) break;
        const fresh = now - (D.connSeen.get(c.pid + '|' + c.ip) || -99) < 3;
        txt(
          fitText(`${c.name} → ${c.ip}:${c.ports.map(svc).join(',')}`, F(10), w - 34),
          2,
          y,
          F(10),
          fresh ? PAL.text : rgba(PAL.text, 0.75)
        );
        txt('×' + c.n, w - 2, y, F(10), PAL.mute, 'right');
        y += 16 * FS.k;
      }
    }
  },
  {
    id: '18',
    title: 'FAMILY',
    sub: '実測 · プロセスの親 → 子 のつながり',
    kind: 'M',
    min: { w: 3, h: 3 },
    def: { w: 6, h: 7 },
    fps: 4,
    render(w, h, now) {
      const nodes = D.nodes;
      let y = 2;
      const recent = D.spawnMarks
        .filter(m => now - m.t < 30)
        .slice(-4)
        .reverse(); // 直近30秒の誕生
      for (const m of recent) {
        if (y + 14 * FS.k > h) return;
        txt(fitText(`${m.parent || '?'} → ${m.name}`, F(10), w - 50), 2, y, F(10), PAL.warn);
        txt(`${Math.round(now - m.t)}s`, w - 2, y, F(9), PAL.mute, 'right');
        y += 15 * FS.k;
      }
      if (recent.length) y += 4 * FS.k;
      const fam = new Map(); // 子の多い親（07 に載っているプロセスの範囲）
      for (const o of nodes.values()) {
        const p = nodes.get(o.ppid);
        if (!p || p === o) continue;
        let f = fam.get(p.name);
        if (!f) fam.set(p.name, (f = { kids: {} }));
        f.kids[o.name] = (f.kids[o.name] || 0) + 1;
      }
      const rows = [...fam.entries()]
        .map(([n, f]) => [n, Object.entries(f.kids).sort((a, b) => b[1] - a[1]), Object.values(f.kids).reduce((a, b) => a + b, 0)])
        .sort((a, b) => b[2] - a[2]);
      if (!rows.length) return txt(t('親子のそろったプロセスがまだありません'), 2, y, F(10), PAL.mute);
      for (const [n, kids, tot] of rows) {
        if (y + 14 * FS.k > h) break;
        txt(fitText(n, F(10, true), w * 0.4), 2, y, F(10, true), PAL.text);
        txt(
          fitText('└ ' + kids.map(([k, c]) => (c > 1 ? `${k}×${c}` : k)).join(', '), F(9), w * 0.6 - 36),
          w * 0.4 + 8,
          y + 1,
          F(9),
          PAL.mute
        );
        txt(String(tot), w - 2, y, F(10), ac(), 'right');
        y += 15 * FS.k;
      }
    }
  }
];
