/* 項目のレジストリ。{ id, title, sub, kind: 'M'|'S'|'D', min, def, views?, metric?, render?, fps?, inline?, bare? }
   min / def の単位はグリッド（24列 × 行）。views の先頭が既定の表示 */
import host from './host.js';
import field from './field.js';
import system from './system.js';
import flows from './flows.js';
import agent from './agent.js';
import live from './live.js';
import extra from './extra.js';
import judge from './judge.js';
import activity from './activity.js';
import { CFG, TH } from '../core/config.js';
import { metric, WAVE_VIEWS } from '../core/draw.js';
import { wakeTheme } from '../core/themeload.js';
import '../themes/index.js'; // 宇宙・脳・コックピット・セフィロト・花の描画を THEMES[x].draw へ入れる

export const WIDGETS = {};
for (const w of [...host, ...field, ...system, ...flows, ...agent, ...live, ...extra, ...judge, ...activity]) WIDGETS[w.id] = w;
// グラフを持つ数値の項目には、波形の見せ方（リボン・鏡の棒・LED・なめらか）も足す。グラフ・メーター・オシロのすぐ後ろに入れ、先頭（既定の表示）は変えない
for (const w of Object.values(WIDGETS))
  if (w.metric && w.views && w.views.includes('graph')) {
    const at = Math.max(...['graph', 'meter', 'scope'].map(k => w.views.indexOf(k))) + 1;
    w.views = [...w.views.slice(0, at), ...WAVE_VIEWS.filter(k => !w.views.includes(k)), ...w.views.slice(at)];
  }
export const IDS = Object.keys(WIDGETS).sort();

export const viewOf = id => {
  const w = WIDGETS[id];
  if (!w || !w.views) return null;
  const v = CFG.views[id];
  return w.views.includes(v) ? v : w.views[0];
};

/* 本体を描く。テーマが draw[id] を持っていれば、それで差し替える */
export function renderWidget(id, w, h, now, dt) {
  const wd = WIDGETS[id],
    alt = (TH().draw || {})[id];
  if (alt) {
    wakeTheme(CFG.theme); // このテーマの絵を読み始める（初めてのときだけ）
    return alt(w, h, now, dt);
  }
  const v = viewOf(id);
  if (wd.metric && v && v !== 'list') return metric(wd.metric(), v, w, h, now);
  if (wd.render) return wd.render(w, h, now, dt);
}
