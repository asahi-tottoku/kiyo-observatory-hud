/* 窓の中をホイールで送る（2026-12-03 作者「伸ばさないと見えないのは不便」）。
   一覧の窓だけ、本当の高さより高い「仮の高さ」で描いて、見える所だけをずらして映す。
   描いた一番下の位置を覚えて、中身の高さとする（データの数は変えない） */

// 窓を最小にすると下が切れる一覧の窓（2026-12-03 に全 41 窓を測った）。25 は 1 行に詰める描き方なので外す
export const SCROLL_IDS = new Set([
  ...['06', '09', '12', '16', '17', '18', '20', '22', '23', '26', '27'],
  ...['28', '29', '30', '31', '32', '34', '35', '36', '38', '39', '41']
]);
export const FREEZE = 2.5; // ホイールを回してからこの秒数は絵を止める（並べ替えで行が逃げないように）
export const BACK = 30; // この秒数さわらなければ一番上に戻す
export const PROBE = 400; // 中身の高さを知るため、前に測った高さよりこれだけ高く描いてみる

/* グラフ・メーター表示のとき、テーマが描き替えているときは送らない */
export const scrollable = (id, wd, view, themed) => SCROLL_IDS.has(id) && !themed && !(wd.metric && view !== 'list');
/* 描くときの仮の高さ。fixed は窓が自分で決める高さ（下までグラフを伸ばす 28・41） */
export const virtH = (ch, nat, fixed) => (fixed ? Math.max(ch, fixed) : Math.max(ch, (nat || 0) + PROBE));
export const SLACK = 6; // これ以下のはみ出しは送らない（中身の高さは文字の位置から見積もるので、数 px の誤差がある）
export const maxOff = (nat, ch) => {
  const m = Math.round((nat || 0) - ch);
  return m > SLACK ? m : 0;
};
export const BAR = 4; // つまみを出すとき、本体の右をこれだけ空ける
/* 右端のつまみ。中身が窓に収まっていれば null */
export function thumb(off, nat, ch) {
  if (!maxOff(nat, ch)) return null;
  const h = Math.max(16, (ch * ch) / nat),
    m = nat - ch;
  return { y: ((ch - h) * Math.min(off, m)) / m, h };
}
/* ホイールの 1 回分を px にする（行単位・ページ単位の指定もある） */
export const wheelPx = e => (e.deltaMode === 1 ? e.deltaY * 15 : e.deltaMode === 2 ? e.deltaY * 300 : e.deltaY);
