/* 注意・危険の判定と「原因」。しきい値はサーバーの thresholds.json（S.th）。原因ごとに、揺らす・光らせるウィンドウ（ids）と、
   いちばん効いているプロセス（who）を返す。色の意味（橙＝注意・赤＝危険）は変えない */
import { t } from './i18n.js';
const DEF = { cpu_pct: { warn: 70, crit: 90 }, commit_pct: { warn: 80, crit: 90 }, mem_free_gb: { warn: 2, crit: 1 } };
const hi = (v, t) => (v >= t.crit ? 2 : v >= t.warn ? 1 : 0); // 大きいほど悪い
const lo = (v, t) => (v <= t.crit ? 2 : v <= t.warn ? 1 : 0); // 小さいほど悪い

export function causes(S, cpuSlow) {
  if (!S) return [];
  const th = { ...DEF, ...(S.th || {}) },
    out = [];
  const lc = hi(cpuSlow, th.cpu_pct);
  if (lc) {
    const p = (S.top || [])[0];
    out.push({
      k: 'cpu',
      lvl: lc,
      ids: ['01'],
      head: `CPU ${cpuSlow.toFixed(0)}%`,
      who: p ? `${p.name} ${p.cpu.toFixed(0)}%` : '',
      proc: p && p.name
    });
  }
  const cm = S.x && S.x.commit;
  if (cm && cm.limit) {
    const pct = (100 * cm.used) / cm.limit,
      l = hi(pct, th.commit_pct);
    if (l) {
      const p = (cm.top || [])[0];
      out.push({
        k: 'commit',
        lvl: l,
        ids: ['34'],
        head: `COMMIT ${pct.toFixed(0)}%`,
        who: p ? `${p.name} ${p.gb.toFixed(1)}GB` : '',
        proc: p && p.name
      });
    }
  }
  if (typeof S.mem_avail === 'number') {
    const l = lo(S.mem_avail, th.mem_free_gb);
    if (l) {
      const g = {};
      for (const n of S.nodes || []) g[n.name] = (g[n.name] || 0) + n.mem; // 使用中（rss, MB）を名前ごとに
      const top = Object.entries(g).sort((a, b) => b[1] - a[1])[0];
      out.push({
        k: 'free',
        lvl: l,
        ids: ['03'],
        head: t('空きメモリ {g}GB', { g: S.mem_avail.toFixed(1) }),
        who: top ? `${top[0]} ${(top[1] / 1000).toFixed(1)}GB` : '',
        proc: top && top[0]
      });
    }
  }
  return out.sort((a, b) => b.lvl - a.lvl);
}
/* 項目 id ごとの原因の強さ（0・1・2） */
export function causeLevelOf(list, ids) {
  let m = 0;
  for (const c of list) if (c.ids.some(i => ids.includes(i))) m = Math.max(m, c.lvl);
  return m;
}
