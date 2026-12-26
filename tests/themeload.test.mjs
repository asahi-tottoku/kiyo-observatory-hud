/* テーマの絵を、そのテーマを初めて描くときに読む仕組み（web/core/themeload.js）のテスト */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadFor, wakeTheme } from '../web/core/themeload.js';

test('themeload: 描くまで読まず、描いたら 1 回だけ読む', () => {
  const log = [],
    pic = () => ({ s: '', get src() { return this.s; }, set src(v) { log.push(v); this.s = v; } }); // prettier-ignore
  loadFor('a', pic(), 'a1');
  loadFor(['a', 'b'], pic(), 'ab');
  loadFor('b', pic(), 'b1');
  assert.deepEqual(log, []);
  wakeTheme('b');
  assert.deepEqual(log, ['ab', 'b1']);
  wakeTheme('a');
  wakeTheme('a');
  assert.deepEqual(log, ['ab', 'b1', 'a1']);
  loadFor('a', pic(), 'late');
  assert.deepEqual(log, ['ab', 'b1', 'a1', 'late']);
});

test('themeload: 読めなければ間を空けて読み直し、読めたらそこで終わり、だめなときだけ 1 回伝える', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const run = okAt => {
    const r = { reads: 0, bad: 0 },
      im = {
        s: '',
        onerror: () => r.bad++,
        get src() { return this.s; },
        set src(v) { this.s = v; if (++r.reads !== okAt) this.onerror(); },
      }; // prettier-ignore
    loadFor('retry', im, 'r');
    wakeTheme('retry');
    assert.deepEqual(r, { reads: 1, bad: 0 }); // すぐには読み直さず、失敗とも言わない
    for (let i = 0; i < 300; i++) t.mock.timers.tick(1000);
    return r;
  };
  assert.deepEqual(run(3), { reads: 3, bad: 0 });
  assert.deepEqual(run(0), { reads: 7, bad: 1 });
});

/* 絵を頼んでいるファイルが、どのテーマから読まれているかをたどり、頼んだテーマの名前と合っているか。
   名前が違うと、そのテーマでは絵がいつまでも出ない */
test('themeload: 絵を頼むテーマの名前が、そのファイルを使うテーマとそろっている', () => {
  const dir = new URL('../web/themes/', import.meta.url),
    src = Object.fromEntries(
      readdirSync(dir)
        .filter(f => f.endsWith('.js'))
        .map(f => [f, readFileSync(new URL(f, dir), 'utf8')])
    ),
    imports = f => [...src[f].matchAll(/from '\.\/(\w+\.js)'/g)].map(m => m[1]),
    reach = (f, seen = new Set()) => {
      if (!seen.has(f)) {
        seen.add(f);
        imports(f).forEach(g => reach(g, seen));
      }
      return seen;
    },
    used = {};
  for (const [, theme, args] of src['index.js'].matchAll(/Object\.assign\(THEMES\.(\w+)\.draw, ([^)]*)\)/g))
    for (const name of args.split(',').map(s => s.trim())) {
      const file = src['index.js'].match(new RegExp(`import ${name}\\b[^;]*from '\\./(\\w+\\.js)'`))[1];
      for (const f of reach(file)) (used[f] ||= new Set()).add(theme);
    }
  let n = 0;
  for (const [f, s] of Object.entries(src)) {
    assert.ok(!/\bim\.src = /.test(s), f + ' は loadFor で読む');
    for (const [, who] of s.matchAll(/\bloadFor\((\[[^\]]*\]|'\w+')/g)) {
      n++;
      assert.deepEqual([...who.matchAll(/\w+/g)].map(m => m[0]).sort(), [...used[f]].sort(), f);
    }
  }
  assert.ok(n >= 28);
});
