/* テーマの絵は、そのテーマを初めて描くときに読み込む（使わないテーマの絵まで起動のたびに読まないため）。
   テーマのファイルは loadFor('テーマの中の名前', im, アドレス) で頼んでおき、registry.js が描く直前に wakeTheme する。
   読み終わるまでの描き方は、起動直後と同じ（それぞれのファイルが、絵が無いときの描き方を持つ）。
   アプリの起動し直しと重なると読めないので、約 1 分は読み直し、それでも読めないときだけテーマの onerror に伝える */
const RETRY = [1, 2, 4, 8, 15, 30]; // 読み直すまでの秒
const waiting = new Map(), // テーマ → [読み始める関数]
  awake = new Set();

export function loadFor(themes, im, url) {
  // 2 つのテーマで使う絵（月の地図）は、並びで渡す。先に描いたほうで 1 回だけ読む
  const start = () => im.src || read(im, url),
    list = [].concat(themes);
  if (list.some(t => awake.has(t))) start();
  else for (const t of list) waiting.set(t, [...(waiting.get(t) || []), start]);
}
function read(im, url) {
  const fail = im.onerror;
  let n = 0;
  im.onerror = e => {
    if (n < RETRY.length) setTimeout(() => (im.src = url), RETRY[n++] * 1000);
    else fail?.call(im, e);
  };
  im.src = url;
}
export function wakeTheme(theme) {
  if (awake.has(theme)) return;
  awake.add(theme);
  const list = waiting.get(theme) || [];
  waiting.delete(theme);
  for (const start of list) start();
}
