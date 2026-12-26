/* 普段は隠れているメニュー（画面の左端にマウスを寄せる / M キー）。
   項目のオン・オフ、配置の保存と呼び出し（名前の上で右クリック →「削除」→ 確認してから消す）、テーマと表示の設定 */
import { CFG, THEMES, FONTS, DEFAULT_LAYOUT, TH, save, resetAll, PREVIEW } from './config.js';
import { WIDGETS, IDS } from '../widgets/registry.js';
import { visibleIds, showItem, hideItem, sync, sanitize, spotlight } from './wm.js';
import { clone, esc } from './util.js';
import { syncVisibility } from './data.js';
import { t, applyDom, LANGS, lang } from './i18n.js';

let side,
  closeTimer = 0;
const $ = s => side.querySelector(s);

function isOpen() {
  return side.classList.contains('open');
}
const HINT_KEY = 'kiyo-observatory-v4-knows-menu';
try {
  if (localStorage.getItem(HINT_KEY)) document.body.classList.add('knows-menu');
} catch (e) {
  /* 保存できない環境では毎回出す */
}
export function open() {
  try {
    localStorage.setItem(HINT_KEY, '1');
  } catch (e) {
    /* 無視 */
  }
  document.body.classList.add('knows-menu');
  clearTimeout(closeTimer);
  side.classList.add('open');
  render();
}
export function close() {
  spotlight(null);
  side.classList.remove('open');
  PREVIEW.k = null;
  if (side.querySelector('#sd-pop')) hidePop();
}
export function toggle() {
  isOpen() ? close() : open();
}

function render() {
  const vis = visibleIds();
  $('#sd-items').innerHTML = IDS.map(id => {
    const w = WIDGETS[id];
    return `<label class="chk k${w.kind}" title="${esc(w.title)}"><span class="tag ${w.kind}">${id}</span><span class="nm">${esc(w.title)}</span><input type="checkbox" data-id="${id}" ${vis.has(id) ? 'checked' : ''}></label>`;
  }).join('');
  const names = Object.keys(CFG.saved);
  $('#sd-saved').innerHTML = names.length
    ? names.map(n => `<div class="saved" data-n="${esc(n)}" title="${t('クリックで呼び出し / 右クリックで削除')}">${esc(n)}</div>`).join('')
    : `<div class="note">${t('まだ保存した配置はありません')}</div>`;
  $('#sd-themes').innerHTML = Object.entries(THEMES)
    .map(([k, t]) => `<button data-th="${k}" class="${CFG.theme === k ? 'on' : ''}">${t.name}</button>`)
    .join('');
  $('#s-font').value = CFG.font;
  $('#s-accent-on').checked = CFG.accentOn;
  $('#s-accent').value = CFG.accentOn ? CFG.accent : TH().normal; // 自分の色を使っていないときは、テーマの基本色を見せる（2026-11-30 夜 デザイン評価）
  $('#s-glow').value = CFG.glow;
  $('#s-scan').value = CFG.scanLv;
  $('#s-particles').checked = CFG.particles;
  $('#s-standby').checked = !!CFG.standby;
  $('#s-bgrest').checked = CFG.bgRest !== false;
  side.querySelectorAll('[data-vn]').forEach(el => {
    const v = CFG.vyNeb[el.dataset.vn];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v;
  });
  side.querySelectorAll('[data-hb]').forEach(el => {
    const v = CFG.hbNeb[el.dataset.hb];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v;
  });
  showVals();
}
/* つまみの横の表示。光は「テーマどおり」を 100%、走査線は 0 を「切」にする */
function showVals() {
  $('#s-glow-v').textContent = Math.round(CFG.glow * 100) + '%';
  $('#s-scan-v').textContent = TH().noScan
    ? t('切（{name}）', { name: TH().name })
    : CFG.scanLv > 0
      ? Math.round(CFG.scanLv * 100) + '%'
      : t('切');
}

/* ---------- 保存した配置の削除：右クリック →「削除」ボタン → 確認 → 削除 ---------- */
let popName = null;
function hidePop() {
  const p = $('#sd-pop');
  p.style.display = 'none';
  popName = null;
  side.querySelectorAll('.saved.sel').forEach(el => el.classList.remove('sel'));
}
function showPop(el, n) {
  hidePop();
  popName = n;
  el.classList.add('sel');
  const p = $('#sd-pop');
  p.innerHTML = `<button>${t('削除')}</button>`;
  p.style.display = 'block';
  p.style.left = el.offsetLeft + el.offsetWidth - p.offsetWidth - 4 + 'px';
  p.style.top = el.offsetTop + (el.offsetHeight - p.offsetHeight) / 2 + 'px';
  p.querySelector('button').onclick = ev => {
    ev.stopPropagation();
    const name = popName;
    hidePop();
    askDelete(name);
  };
}
function askDelete(n) {
  const box = document.getElementById('confirm'),
    msg = document.getElementById('cf-msg');
  msg.textContent = t('配置「{n}」を本当に削除しますか？ 元に戻せません。', { n });
  box.style.display = 'block';
  box.style.left = '20px';
  box.style.top = Math.max(20, innerHeight / 2 - 60) + 'px';
  const done = ok => {
    box.style.display = 'none';
    removeEventListener('keydown', key, true);
    if (ok && CFG.saved[n]) {
      delete CFG.saved[n];
      save();
      render();
      flash(t('「{n}」を削除しました', { n }));
    }
  };
  const key = e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      done(false);
    }
    if (e.key === 'Enter') {
      e.stopPropagation();
      e.preventDefault();
      done(true);
    }
  };
  addEventListener('keydown', key, true);
  document.getElementById('cf-yes').onclick = () => done(true);
  document.getElementById('cf-no').onclick = () => done(false);
  document.getElementById('cf-no').focus();
}
function flash(msg) {
  const n = $('#sd-msg');
  n.textContent = msg;
  n.classList.add('show');
  setTimeout(() => n.classList.remove('show'), 1800);
}

/* ---------- メニューの幅：右の境界をドラッグで変える。文字の大きさも幅に比例する（CSS の --sf）。CFG.sideW に残す ---------- */
const SIDE_W0 = 380; // 既定の幅（文字の倍率は幅÷340。既定で 1.12 倍＝前より大きい）
let resizing = false;
function sideMax() {
  return Math.max(SIDE_W0, Math.min(900, innerWidth * 0.6));
}
function setSideW(px) {
  const w = Math.round(Math.max(280, Math.min(sideMax(), px || SIDE_W0)));
  document.documentElement.style.setProperty('--side-w', w + 'px');
  document.documentElement.style.setProperty('--sf', (w / 340).toFixed(3));
  return w;
}
function initResize() {
  const grip = document.getElementById('side-grip');
  setSideW(CFG.sideW);
  grip.addEventListener('mouseenter', () => clearTimeout(closeTimer));
  grip.addEventListener('mouseleave', () => {
    if (resizing) return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, 450);
  });
  grip.addEventListener('pointerdown', e => {
    e.preventDefault();
    resizing = true;
    grip.setPointerCapture(e.pointerId);
    grip.classList.add('drag');
    document.body.classList.add('side-resizing');
    const move = ev => setSideW(ev.clientX + 2);
    const up = ev => {
      resizing = false;
      grip.classList.remove('drag');
      document.body.classList.remove('side-resizing');
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      CFG.sideW = setSideW(ev.clientX + 2);
      save();
      // 指を離した場所がメニューの外なら、ふだんどおり少し待って閉じる
      const r = side.getBoundingClientRect();
      if (ev.clientX > r.right + 8) closeTimer = setTimeout(close, 450);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
  addEventListener('resize', () => setSideW(CFG.sideW));
}

export function initSide() {
  side = document.getElementById('side');
  initResize();
  FONTS.forEach(f => $('#s-font').add(new Option(f, f)));
  LANGS.forEach(([k, n]) => $('#s-lang').add(new Option(n, k)));
  $('#s-lang').value = lang();
  $('#s-lang').onchange = e => {
    CFG.lang = e.target.value;
    save();
    location.reload(); // メニューの文は起動のときに訳すので、読み直して全体をそろえる
  };
  applyDom(side);
  applyDom(document.getElementById('menubtn'));
  applyDom(document.getElementById('edge-hint'));
  applyDom(document.getElementById('bye'));
  applyDom(document.getElementById('confirm'));
  applyDom(document.getElementById('side-grip'));
  // 左端に寄せると出る。マウスがメニューから離れたら、開き方に関係なく閉じる。
  // ただし、選択欄・色選び（ブラウザの別窓が開く）と削除の確認が出ている間は閉じない
  document.getElementById('edge').addEventListener('mouseenter', open);
  side.addEventListener('mouseenter', () => clearTimeout(closeTimer));
  side.addEventListener('mouseleave', e => {
    if (resizing || e.relatedTarget?.id === 'side-grip') return; // 幅を変えている間・境界のつまみへ移ったときは閉じない
    const a = document.activeElement;
    if (a && side.contains(a) && a.matches('select, input[type=color]')) return;
    if (document.getElementById('confirm').style.display === 'block') return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, 450);
  });
  // 選び終わったら選択欄・色選びから焦点を外し、次に離れたときは閉じるようにする
  side.addEventListener('change', e => {
    if (e.target.matches('select, input[type=color]')) e.target.blur();
  });
  document.getElementById('menubtn').onclick = toggle;

  $('#sd-items').addEventListener('change', e => {
    const id = e.target.dataset.id;
    if (!id) return;
    e.target.checked ? showItem(id) : hideItem(id);
    spotlight(e.target.checked ? id : null);
  });
  // 項目の行に乗せると、そのウィンドウの枠が光って場所が分かる（表示していない項目は何もしない）
  $('#sd-items').addEventListener('mouseover', e => {
    const row = e.target.closest('.chk');
    if (!row) return;
    const id = row.querySelector('input').dataset.id;
    if (row.dataset.on !== '1') {
      side.querySelectorAll('#sd-items .chk[data-on="1"]').forEach(r => (r.dataset.on = ''));
      row.dataset.on = '1';
      spotlight(id);
    }
  });
  $('#sd-items').addEventListener('mouseleave', () => {
    side.querySelectorAll('#sd-items .chk[data-on="1"]').forEach(r => (r.dataset.on = ''));
    spotlight(null);
  });
  $('#sd-save').onclick = () => {
    const inp = $('#sd-name'),
      n = inp.value.trim().slice(0, 40);
    if (!n) return flash(t('名前を入れてください'));
    CFG.saved[n] = clone(CFG.layout);
    save();
    inp.value = '';
    render();
    flash(t('「{n}」を保存しました', { n }));
  };
  $('#sd-name').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('#sd-save').click();
    e.stopPropagation();
  });
  $('#sd-saved').addEventListener('click', e => {
    const n = e.target.dataset.n;
    if (n == null || !CFG.saved[n]) return;
    CFG.layout = sanitize(clone(CFG.saved[n]));
    save();
    sync();
    render();
    flash(t('「{n}」を呼び出しました', { n }));
  });
  $('#sd-saved').addEventListener('contextmenu', e => {
    const el = e.target.closest('.saved');
    if (!el) return;
    e.preventDefault();
    showPop(el, el.dataset.n);
  });
  side.addEventListener('pointerdown', e => {
    if (popName != null && !e.target.closest('#sd-pop')) hidePop();
  });
  side.addEventListener('scroll', hidePop);
  // 終了：押し間違いを防ぐため、1回目は「もう一度押すと終了」に変わり、3秒以内にもう一度押すと止める。
  // ダブルクリック（0.5秒以内の2回目）は数えない（1回のつもりのダブルクリックで止まらないように）
  let quitArm = 0;
  $('#sd-quit').onclick = async () => {
    const b = $('#sd-quit');
    const since = Date.now() - quitArm;
    if (since < 500) return;
    if (since > 3000) {
      quitArm = Date.now();
      b.textContent = t('もう一度押すと終了します');
      b.classList.add('on');
      setTimeout(() => {
        if (Date.now() - quitArm >= 3000) {
          b.textContent = t('OBSERVATORY を終了する');
          b.classList.remove('on');
        }
      }, 3100);
      return;
    }
    try {
      let r = null;
      try {
        r = await fetch('/quit', { method: 'POST', headers: { 'X-Kiyo-Quit': '1' } });
      } catch (e) {
        // 返事が届く前にサーバーが止まると「Failed to fetch」になる。止まったかどうかを /ping で確かめる（止まっていれば終了できた）
        const alive = await fetch('/ping', { cache: 'no-store' }).then(
          x => x.ok,
          () => false
        );
        if (alive) throw e;
      }
      if (r && !r.ok) throw new Error(r.status);
      close();
      document.body.classList.add('bye');
      setTimeout(() => window.close(), 1500); // 専用の窓なら自分で閉じる（閉じられないときは案内を残す）
    } catch (e) {
      flash(t('終了できませんでした（{e}）', { e: e.message }));
    }
  };
  $('#sd-default').onclick = () => {
    CFG.layout = clone(DEFAULT_LAYOUT);
    save();
    sync();
    render();
    flash(t('初期配置に戻しました'));
  };
  $('#sd-themes').addEventListener('click', e => {
    const k = e.target.dataset.th;
    if (!k) return;
    setTheme(k);
  });

  $('#s-font').onchange = e => {
    CFG.font = e.target.value;
    save();
  };
  $('#s-accent-on').onchange = e => {
    CFG.accentOn = e.target.checked;
    // 色見本と実際の色をそろえる（入れたら見本の色を使い、外したら見本をテーマの基本色に戻す）
    if (CFG.accentOn) CFG.accent = $('#s-accent').value;
    else $('#s-accent').value = TH().normal;
    save();
  };
  $('#s-accent').oninput = e => {
    CFG.accent = e.target.value;
    CFG.accentOn = true;
    $('#s-accent-on').checked = true;
    save();
  };
  $('#s-glow').oninput = e => {
    CFG.glow = +e.target.value;
    showVals();
    save();
  };
  $('#s-scan').oninput = e => {
    CFG.scanLv = +e.target.value;
    showVals();
    save();
  };
  // 行にマウスを乗せている間だけ、その設定が効く場所を光らせる（つまみを動かしている間は止める）
  side.querySelectorAll('[data-pv]').forEach(el => {
    el.addEventListener('mouseenter', () => {
      PREVIEW.k = el.dataset.pv;
      PREVIEW.t0 = performance.now() / 1000;
    });
    el.addEventListener('mouseleave', () => {
      PREVIEW.k = null;
    });
    el.addEventListener('pointerdown', () => {
      PREVIEW.k = null;
    });
  });
  $('#s-particles').onchange = e => {
    CFG.particles = e.target.checked;
    save();
  };
  // 折りたためる節: 見出しをクリックで開閉し、開き具合を覚える
  side.querySelectorAll('section.fold').forEach(sec => {
    const k = sec.dataset.fold;
    sec.classList.toggle('open', k in CFG.fold ? !!CFG.fold[k] : sec.hasAttribute('data-open'));
    sec.querySelector('h4').onclick = () => {
      CFG.fold[k] = sec.classList.toggle('open');
      save();
    };
  });
  // VOYAGER の星雲の浮かび方（数は min〜max に収める。間隔の最短と最長が逆なら入れ替えて使う＝voyager.js）
  side.querySelectorAll('[data-vn]').forEach(el => {
    el.onchange = () => {
      const k = el.dataset.vn;
      if (el.type === 'checkbox') CFG.vyNeb[k] = el.checked;
      else {
        const n = parseFloat(el.value);
        if (!Number.isFinite(n)) return void (el.value = CFG.vyNeb[k]);
        CFG.vyNeb[k] = Math.min(+el.max, Math.max(+el.min, k === 'max' ? Math.round(n) : n));
        el.value = CFG.vyNeb[k];
      }
      save();
    };
  });
  // HUBBLE の 07 の流れ方と、星雲の写真の見せ方（hubble.js）
  side.querySelectorAll('[data-hb]').forEach(el => {
    el.onchange = () => {
      const k = el.dataset.hb;
      if (el.type === 'checkbox') CFG.hbNeb[k] = el.checked;
      else {
        const n = parseFloat(el.value);
        if (!Number.isFinite(n)) return void (el.value = CFG.hbNeb[k]);
        CFG.hbNeb[k] = Math.min(+el.max, Math.max(+el.min, n));
        el.value = CFG.hbNeb[k];
      }
      save();
    };
  });
  $('#s-standby').onchange = e => {
    CFG.standby = e.target.checked;
    save();
  };
  $('#s-bgrest').onchange = e => {
    CFG.bgRest = e.target.checked;
    save();
    syncVisibility();
  };
  $('#s-reset-views').onclick = () => {
    CFG.views = {};
    save();
    flash(t('表示形式を初期化しました'));
  };
  $('#s-reset-styles').onclick = () => {
    CFG.win = {};
    save();
    sync();
    flash(t('ウィンドウの色を初期化しました'));
  };
  $('#s-reset-all').onclick = () => {
    resetAll();
    setSideW(CFG.sideW);
    sync();
    render();
    document.dispatchEvent(new Event('themechange'));
    flash(t('すべて初期化しました（保存した配置は残します）'));
  };
  document.addEventListener('layoutchange', () => {
    if (isOpen()) render();
  });
}
export function setTheme(k) {
  CFG.theme = k;
  if (!CFG.accentOn) CFG.accent = TH().normal;
  save();
  sync();
  if (isOpen()) render();
  document.dispatchEvent(new Event('themechange'));
}
