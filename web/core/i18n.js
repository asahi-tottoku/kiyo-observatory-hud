/* 画面の言語（2026-12-09 作者「設定でほかの言語を選べるように」。1 回目はメニュー・設定・右クリック・警告・ウィンドウの説明だけ英語にする）。
   日本語の文そのものを鍵にして、英語の表（i18n_en.js）から引く。表に無い文は日本語のまま出す（訳し漏れても壊れない）。
   {名前} は vars で差し込む。言語を替えたらページを読み直す（メニューの DOM は起動のときに一度だけ訳すため） */
import { CFG } from './config.js';
import { EN } from './i18n_en.js';

export const LANGS = [
  ['ja', '日本語'],
  ['en', 'English']
];
export const lang = () => (CFG.lang === 'en' ? 'en' : 'ja');

/* ウィンドウのサブタイトル：「実測 · 会話記録 · 親と子」のように「 · 」で分けた 1 つずつを引く */
export const tSub = s =>
  lang() === 'ja' || !s
    ? s
    : String(s)
        .split(' · ')
        .map(p => t(p))
        .join(' · ');

export function t(ja, vars) {
  let s = lang() === 'en' && EN[ja] != null ? EN[ja] : ja;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/* index.html に書いてある文（文字の部分と title・placeholder）を、表にあれば置き換える。前後の空白は残す */
export function applyDom(root) {
  if (lang() === 'ja' || !root) return;
  document.documentElement.lang = 'en';
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const k = n.nodeValue.trim();
    if (k && EN[k] != null) n.nodeValue = n.nodeValue.replace(k, EN[k]);
  }
  for (const el of [root, ...root.querySelectorAll('[title],[placeholder]')])
    for (const a of ['title', 'placeholder']) {
      const v = el.getAttribute(a);
      if (v && EN[v] != null) el.setAttribute(a, EN[v]);
    }
}
