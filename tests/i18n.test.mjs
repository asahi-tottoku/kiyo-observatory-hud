/* 言語の切り替え（web/core/i18n.js）のテスト。英語の表（i18n_en.js）に無い文は、英語の画面でも日本語のまま出てしまう（壊れはしないので気づきにくい）。
   1 回目の範囲（メニュー index.html・t('…') で書いた文・ウィンドウのサブタイトル・このウィンドウの意味・項目の設定）が表にそろっているかを確かめる */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EN } from '../web/core/i18n_en.js';
import { ABOUT } from '../web/core/about.js';
import { CFG } from '../web/core/config.js';
import { t, tSub } from '../web/core/i18n.js';

const J = /[぀-ヿ一-鿿]/;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const missing = list => [...new Set(list)].filter(s => J.test(s) && EN[s] == null);

test('i18n: メニュー（index.html）の文と title・placeholder が表にある', () => {
  const html = read('web/index.html').replace(/<!--[\s\S]*?-->/g, '');
  const texts = [...html.matchAll(/>([^<>]+)</g)].map(m => m[1].trim()).filter(Boolean);
  const attrs = [...html.matchAll(/\s(?:title|placeholder)="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(missing([...texts, ...attrs]), []);
});

test("i18n: コードの t('…') の文が表にある", () => {
  const files = ['web/main.js', ...readdirSync(new URL('../web/core', import.meta.url)).map(f => 'web/core/' + f), 'web/themes/kit.js'];
  for (const d of ['web/widgets']) for (const f of readdirSync(new URL('../' + d, import.meta.url))) files.push(d + '/' + f);
  const keys = files.filter(f => f.endsWith('.js')).flatMap(f => [...read(f).matchAll(/\b(?:t|tr)\('((?:[^'\\]|\\.)*)'/g)].map(m => m[1]));
  assert.ok(keys.length > 30, '拾えた数が少なすぎる（正規表現の壊れ）');
  assert.deepEqual(missing(keys), []);
});

test('i18n: ウィンドウのサブタイトル・このウィンドウの意味・項目の設定が表にある', () => {
  const src = readdirSync(new URL('../web/widgets', import.meta.url))
    .map(f => read('web/widgets/' + f))
    .join('\n');
  const subs = [...src.matchAll(/^\s{4}sub: '([^']+)'/gm)].flatMap(m => m[1].split(' · '));
  const agent = [...src.matchAll(/subOf\('([^']+)', '([^']+)'\)/g)].flatMap(m => [...m[1].split(' · '), m[2]]);
  const opts = [...src.matchAll(/name: '([^']+)'/g), ...src.matchAll(/\['\w+', '([^']+)'\]/g)].map(m => m[1]);
  assert.ok(subs.length > 30);
  assert.deepEqual(missing([...subs, ...agent, ...opts, ...Object.values(ABOUT)]), []);
});

/* テーマ（web/themes/）の文。凡例・札・右下の文は kit.js の legend・label・textBox・fieldFooter が表から引くので、
   画面に出る日本語の文字列はすべて表に要る。文の中に値を埋める日本語のテンプレート文字列（`…${x}…`）は表で引けないので使わない（tr('…{n}…', { n }) にする） */
const NOT_SHOWN = new Set(['・', '橙']); // voyager の折り返しの区切り・凡例の橙の行の見分け（画面の文ではない）
test('i18n: テーマの日本語の文が表にある', () => {
  const dir = new URL('../web/themes/', import.meta.url);
  const lits = [],
    tmpl = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) {
    const src = read('web/themes/' + f)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split(/\r?\n/)
      .map(l => l.replace(/(^|\s)\/\/\s.*$/, ''))
      .join('\n');
    for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)) {
      if (m[1] != null && J.test(m[1]) && !NOT_SHOWN.has(m[1])) lits.push(m[1]);
      if (m[2] != null && J.test(m[2]) && m[2].includes('${')) tmpl.push(f + ': ' + m[2]);
    }
  }
  assert.ok(lits.length > 200, '拾えた数が少なすぎる（正規表現の壊れ）');
  assert.deepEqual(tmpl, []);
  assert.deepEqual(missing(lits), []);
});

test('i18n: VOYAGER の吹き出しの星雲・惑星の名前と星座・写る光・探査機が表にある', async () => {
  const { NEB, NEB_R } = await import('../web/themes/voyager/neb_list.js');
  const { PL } = await import('../web/themes/voyager/planet_list.js');
  const vals = [...NEB, ...NEB_R].flatMap(n => [n.name, n.con, n.band]).concat(PL.flatMap(p => [p.name, p.by]));
  assert.ok(vals.length > 40);
  assert.deepEqual(missing(vals), []);
});

test('i18n: t と tSub の動き', () => {
  CFG.lang = 'ja';
  assert.equal(t('保存'), '保存');
  assert.equal(tSub('実測 · 電源'), '実測 · 電源');
  CFG.lang = 'en';
  assert.equal(t('保存'), 'Save');
  assert.equal(t('「{n}」を保存しました', { n: 'A' }), 'Saved "A"');
  assert.equal(t('表に無い文'), '表に無い文'); // 表に無ければ日本語のまま
  assert.equal(tSub('実測 · 電源'), 'measured · power');
  CFG.lang = 'xx';
  assert.equal(t('保存'), '保存'); // 知らない言語は日本語
  delete CFG.lang;
});

test('i18n: 英語の表に同じ鍵が 2 つ無い（後ろが勝つので、別の所の訳が黙って変わる）', () => {
  const keys = [...read('web/core/i18n_en.js').matchAll(/^  (?:'((?:[^'\\]|\\.)+)'|([^\s':,]+)):/gm)].map(m => m[1] || m[2]);
  assert.deepEqual(
    keys.filter((k, i) => keys.indexOf(k) !== i),
    []
  );
});
