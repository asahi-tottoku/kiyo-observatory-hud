/* ウィンドウの管理：DOM の枠・タイトル・ハンドル、ドラッグ移動、境界のリサイズ、右クリックメニュー、統合 */
import { CFG, TH, F, FS, save, DEFAULT_LAYOUT, ADDED_V41, viewK } from './config.js';
import { ABOUT } from './about.js';
import { t, tSub } from './i18n.js';
import { D, alarmMix, pickSessions } from './data.js';
import { causeLevelOf } from './alarm.js';
import { begin, VIEWS, VIEW, txt, tag, PAL, UNDER } from './draw.js';
import { COLS, ROWS, compact, findSpot, bottom } from './grid.js';
import { WIDGETS, IDS, viewOf, renderWidget } from '../widgets/registry.js';
import { clone, esc, hex2, rgba, toHex, clamp, MODEL } from './util.js';
import { scrollable, virtH, maxOff, thumb, wheelPx, FREEZE, BACK, BAR } from './scroll.js';

const M = 12,
  G = 8;
let grid, sizer, ph, menu;
const wins = new Map(); // i -> { el, cv, ctx, item, last, cw, ch, segs }
const members = it => it.m || [it.i];
const findItem = i => CFG.layout.find(it => it.i === i);
const itemOf = id => CFG.layout.find(it => members(it).includes(id));
export const visibleIds = () => new Set(CFG.layout.flatMap(members));

/* ---------- 配置の整合性（壊れた保存データでも落ちないように） ---------- */
export function sanitize(layout) {
  const seen = new Set(),
    out = [];
  for (const it of Array.isArray(layout) ? layout : []) {
    if (!it || typeof it !== 'object') continue;
    const ms = (Array.isArray(it.m) ? it.m : [it.i]).filter(id => WIDGETS[id] && !seen.has(id));
    if (!ms.length) continue;
    ms.forEach(id => seen.add(id));
    const n = {
      i: ms.length > 1 ? String(it.i || 'b-' + ms.join('')) : ms[0],
      x: +it.x || 0,
      y: +it.y || 0,
      w: +it.w || WIDGETS[ms[0]].def.w,
      h: +it.h || WIDGETS[ms[0]].def.h
    };
    if (ms.length > 1) {
      n.m = ms;
      if (!n.i.startsWith('b-')) n.i = 'b-' + n.i;
      if (it.orig && typeof it.orig === 'object') n.orig = it.orig;
    }
    const mn = minOf(n);
    n.w = Math.max(mn.w, n.w);
    n.h = Math.max(mn.h, n.h);
    out.push(n);
  }
  return compact(out);
}
function minOf(it) {
  const ms = members(it).map(id => WIDGETS[id]);
  if (ms.length === 1) return ms[0].min;
  return { w: Math.max(...ms.map(w => w.min.w)), h: Math.max(2, ms.length) };
}

/* ---------- 幾何 ---------- */
function geo() {
  const cw = grid.clientWidth,
    ch = grid.clientHeight;
  return { colW: (cw - 2 * M + G) / COLS, rowH: Math.max(14, (ch - M + G) / ROWS) };
}
function px(it) {
  const g = geo();
  return { left: M + it.x * g.colW, top: it.y * g.rowH, width: it.w * g.colW - G, height: it.h * g.rowH - G };
}
function place(el, it) {
  const p = px(it);
  Object.assign(el.style, { left: p.left + 'px', top: p.top + 'px', width: p.width + 'px', height: p.height + 'px' });
}
function fitSizer(items) {
  sizer.style.height = Math.max(ROWS, bottom(items)) * geo().rowH + 'px';
}

/* ---------- DOM ---------- */
function titleHTML(it) {
  const ms = members(it).map(id => WIDGETS[id]);
  const tags = ms.map(w => `<span class="tag ${w.kind}">${w.id}</span>`).join('');
  const title = ms.map(w => esc(w.title)).join(' / ');
  const sub = ms.length === 1 ? esc(tSub(ms[0].sub)) : t('統合');
  return `<span class="grip" title="${t('ドラッグで移動')}">⠿</span>${tags}<span class="tt">${title}</span><span class="sub">${sub}</span><span class="idl" title="${t(IDLE.sub)}">${t(IDLE.lab)}</span><span class="dem" title="${t(DEMO.sub)}">${t(DEMO.lab)}</span><span class="x" title="${t('閉じる')}">×</span>`;
}
/* 画面の外（下へ送らないと見えない所）のウィンドウは描かない。見える少し手前（100px）から描き始める */
let seer = null; // initWM で作る
/* 選んでいるウィンドウ（配置の i。統合し直すと i が変わるので、そのときは選びが外れる） */
let selI = null;
function selectWin(w) {
  if (selI === (w && w.item.i)) return;
  for (const x of wins.values()) x.el.classList.toggle('sel', x === w);
  selI = w ? w.item.i : null;
}
function makeWin(it) {
  const el = document.createElement('div');
  el.className = 'win';
  const ms = members(it),
    kind = ms.map(id => WIDGETS[id].kind);
  el.classList.add('k' + (kind.every(k => k === kind[0]) ? kind[0] : 'M'));
  if (ms.length === 1 && WIDGETS[ms[0]].bare) el.classList.add('bare');
  el.innerHTML = `<div class="ttl">${titleHTML(it)}</div><canvas></canvas><div class="rz rz-e"></div><div class="rz rz-w"></div><div class="rz rz-s"></div><div class="rz rz-se"></div><div class="rz rz-sw"></div>`;
  const w = { el, cv: el.querySelector('canvas'), item: it, last: -1, cw: 0, ch: 0, segs: [], sig: '' };
  w.ctx = w.cv.getContext('2d');
  // 送れる窓では、描いた一番下の位置を測る（w.rec の間だけ。中身の高さになる）
  const c0 = w.ctx,
    ft = c0.fillText.bind(c0),
    fr = c0.fillRect.bind(c0);
  c0.fillText = (s, x, y, mw) => {
    if (w.rec) w.maxY = Math.max(w.maxY, y + 14 * FS.k);
    return mw === undefined ? ft(s, x, y) : ft(s, x, y, mw);
  };
  c0.fillRect = (x, y, rw, rh) => {
    if (w.rec) w.maxY = Math.max(w.maxY, y + clamp(rh, 0, 20));
    return fr(x, y, rw, rh);
  };
  // ホイールで送るのは、クリックで選んだウィンドウだけ（2026-12-05 作者）。選んだウィンドウの上では画面全体は上下させず、
  // 中の項目だけを送る（端まで来ても画面に渡さない）。選んでいないウィンドウの上では、いつもどおり画面全体が上下する
  el.addEventListener('pointerdown', () => selectWin(w), true);
  el.addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey || selI !== w.item.i) return;
      e.preventDefault();
      if (!w.sc) return;
      const o0 = w.off || 0,
        o = clamp(o0 + wheelPx(e), 0, maxOff(w.nat, w.ch));
      if (o === o0) return;
      w.off = o;
      w.wheelAt = performance.now() / 1000;
      w.last = -1;
    },
    { passive: false }
  );
  el.querySelector('.ttl').addEventListener('pointerdown', e => {
    if (e.button === 0 && !e.target.classList.contains('x')) startDrag(e, w, 'move');
  });
  el.querySelector('.x').addEventListener('click', () => removeItem(w.item.i));
  for (const d of ['e', 'w', 's', 'se', 'sw'])
    el.querySelector('.rz-' + d).addEventListener('pointerdown', e => {
      if (e.button === 0) startDrag(e, w, d);
    });
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    openCtx(e, w);
  });
  grid.appendChild(el);
  w.vis = true;
  if (seer) {
    el._w = w;
    seer.observe(el);
  }
  return w;
}
/* メニューの項目に乗せている間、そのウィンドウ（統合した中にあればその統合ウィンドウ）を光らせて位置を示す。id = null で消す。
   part = true なら、統合の中のその項目の部分だけを囲む。ms を渡すと、その時間がたったら自分で消える */
let spotW = null,
  spotRaf = 0,
  spotTimer = 0;
export function spotlight(id, { part = false, ms = 0 } = {}) {
  const box = document.getElementById('spot');
  if (spotW) spotW.el.classList.remove('spot');
  cancelAnimationFrame(spotRaf);
  clearTimeout(spotTimer);
  spotW = null;
  box.style.display = 'none';
  const it = id && itemOf(id),
    w = it && wins.get(it.i);
  if (!w) return false;
  spotW = w;
  w.el.classList.add('spot');
  const r0 = w.el.getBoundingClientRect();
  if (r0.bottom < 0 || r0.top > innerHeight) w.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // 画面の外なら見える所まで送る
  const follow = () => {
    let r = w.el.getBoundingClientRect(); // スクロールや詰めで動いても枠が付いていく
    const sg = part && w.item.m && w.segs.find(s => s.id === id);
    if (sg) {
      const c = w.cv.getBoundingClientRect();
      r = { left: c.left, width: c.width, top: c.top + sg.y0, height: sg.y1 - sg.y0 };
    }
    Object.assign(box.style, {
      display: 'block',
      left: r.left - 3 + 'px',
      top: r.top - 3 + 'px',
      width: r.width + 6 + 'px',
      height: r.height + 6 + 'px'
    });
    spotRaf = requestAnimationFrame(follow);
  };
  follow();
  if (ms) spotTimer = setTimeout(() => spotlight(null), ms);
  return true;
}
function drop(w) {
  if (seer) seer.unobserve(w.el);
  w.el.remove();
}
export function sync(flashId) {
  CFG.layout = sanitize(CFG.layout);
  const keep = new Set();
  for (const it of CFG.layout) {
    const sig = members(it).join(',');
    let w = wins.get(it.i);
    if (w && w.sig !== sig) {
      drop(w);
      wins.delete(it.i);
      w = null;
    }
    if (!w) {
      w = makeWin(it);
      w.sig = sig;
      wins.set(it.i, w);
    }
    w.item = it;
    keep.add(it.i);
    place(w.el, it);
    applyStyle(w);
    if (flashId && members(it).includes(flashId)) {
      w.el.classList.remove('born');
      void w.el.offsetWidth;
      w.el.classList.add('born');
      w.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  for (const [i, w] of wins)
    if (!keep.has(i)) {
      drop(w);
      wins.delete(i);
    }
  fitSizer(CFG.layout);
  document.dispatchEvent(new CustomEvent('layoutchange'));
}
function relayout() {
  for (const w of wins.values()) place(w.el, w.item);
  fitSizer(CFG.layout);
}

/* ---------- ウィンドウごとの色（文字色・タイトル色・透過率） ---------- */
const styleOf = i => CFG.win[i] || {};
function applyStyle(w) {
  const st = styleOf(w.item.i),
    th = TH(),
    a = st.alpha ?? 0.92;
  w.el.style.setProperty('--wbg', rgba(th.panel, a));
  w.el.style.setProperty('--tfs', st.fs ?? 1); // 右クリックの「文字の大きさ」はタイトルにも効かせる（2026-11-30 作者）
}
/* 毎フレーム：タイトル色。ユーザーの色でも、異常時は注意色・危険色へ移す（色の意味を守る） */
function titleColor(w) {
  const st = styleOf(w.item.i);
  if (!st.title) return '';
  return toHex(alarmMix(hex2(st.title)));
}

/* ---------- 描画（1フレームに1回）。重い 07・10 も含め、ウィンドウごとに独立した canvas に描く ---------- */
/* 10・11・12・14・27 は、データの出どころ（会話記録＝実測 M／自己申告 S）で札の線と説明が変わる */
let lastReal = null; // D.real と D.demo の組（どちらが変わってもサブタイトルを書き直す）
function refreshKinds() {
  for (const w of wins.values()) {
    const ms = members(w.item),
      ks = ms.map(id => WIDGETS[id].kind);
    w.el.classList.remove('kM', 'kS', 'kD');
    w.el.classList.add('k' + (ks.every(k => k === ks[0]) ? ks[0] : 'M'));
    w.el.querySelectorAll('.ttl .tag').forEach((t, i) => (t.className = 'tag ' + (ks[i] || 'M')));
    const sub = w.el.querySelector('.ttl .sub');
    if (sub && ms.length === 1) sub.textContent = tSub(WIDGETS[ms[0]].sub);
  }
}
const HEAVY = new Set(['07', '10']), // 描画の重い項目は、高解像度の画面でも 1.5 倍までの細かさで描く（2026-12-02 作者了解の軽量化）
  HEAVY_DPR = 1.5;
/* テーマが項目に足すボタン（TH().act[id] = { label(), title, busy(), run() }。例: SHUTTLE の 07 の点火試験）。
   テーマに無ければ外す。押してもウィンドウは選ばず、ドラッグも始めない */
function actButton(w) {
  const acts = TH().act,
    id = acts && members(w.item).find(m => acts[m]),
    list = id ? [].concat(acts[id]) : []; // 1 つでも、並び（左から順に置く。SHUTTLE の 07＝点火試験と整備塔の開閉）でもよい
  w.acts = w.acts || [];
  while (w.acts.length > list.length) w.acts.pop().remove();
  let prev = null,
    rowB = ''; // 折り返した段の高さ（1 段目は CSS の既定）
  list.forEach((a, i) => {
    let b = w.acts[i];
    if (!b) {
      b = w.acts[i] = document.createElement('button');
      b.className = 'w-act';
      b.addEventListener('pointerdown', e => e.stopPropagation());
      b.addEventListener('click', e => {
        e.stopPropagation();
        // テーマを替えると act の付く項目が変わることがあるので、押したときに探し直す
        const A = TH().act,
          m = A && members(w.item).find(x => A[x]),
          cur = m && [].concat(A[m])[i];
        if (cur && !cur.busy()) cur.run();
      });
      w.el.appendChild(b);
    }
    // hide(cv) が真なら出さない（並びの間も詰める。FLOWER の虫の名前は、「虫」のボタンで開いたときだけ）
    const hid = !!(a.hide && w.cv && a.hide(w.cv));
    if (b.hidden !== hid) b.hidden = hid;
    if (hid) return;
    const lb = t(a.label()),
      busy = !!a.busy(),
      cls = 'w-act' + (a.cls ? ' ' + a.cls : ''); // cls＝見た目の種類（cool＝橙でない落ち着いた色。橙は注意と紛れるので火の見本だけ）
    // 'at' は下で付けるので、比べるときは除く（含めて比べると、毎コマ外して付け直し、画面の配置の計算が毎回やり直しになる。2026-12-27）
    if (b.baseCls !== cls) {
      b.baseCls = cls;
      b.className = cls + (b.classList.contains('at') ? ' at' : '');
    }
    if (b.textContent !== lb) b.textContent = lb;
    if (b.title !== t(a.title)) b.title = t(a.title);
    if (b.disabled !== busy) b.disabled = busy;
    // at があれば、canvas の中の文字の箱（例: REMOTE n）の右隣に、その文字の高さの真ん中にそろえて置く。2 つ目からは前のボタンの右隣。
    // 無ければ CSS の既定（左下）
    const box = a.at && w.cv && a.at(w.cv),
      left = box
        ? Math.round(prev ? prev.offsetLeft + prev.offsetWidth + (a.gap ? 18 : 6) : w.cv.offsetLeft + box[2] + 6) + 'px'
        : prev
          ? Math.round(prev.offsetLeft + prev.offsetWidth + (a.gap ? 18 : 6)) + 'px' // 文字の箱が無い 2 つ目からも、前のボタンの右隣（FAIRY の寝返りと Magic）
          : '', // gap＝前のまとまりと少し離す（JAPAN の 昼夕夜 と 春夏秋冬）
      top = box ? Math.round(w.cv.offsetTop + (box[1] + box[3]) / 2) + 'px' : '',
      // above(cv) が真なら、前のボタンの真上に積む（FLOWER の虫の名前を細い窓で縦に並べる）
      up = !box && prev && a.above && a.above(w.cv),
      // wrap(cv) が真なら、ここで折り返して上の段の左端から並べる（FLOWER の虫の名前は「虫」と合わせて 10 個あり、1 段に入らない）
      wr = !up && !box && prev && a.wrap && a.wrap(w.cv),
      over = up || wr ? Math.round(w.el.clientHeight - prev.offsetTop + 4) + 'px' : '',
      L = up ? prev.offsetLeft + 'px' : wr ? '' : left;
    if (wr) rowB = over;
    const B = up ? over : box ? '' : rowB;
    b.classList.toggle('at', !!box);
    if (b.style.left !== L) b.style.left = L;
    if (b.style.top !== top) b.style.top = top;
    if (b.style.bottom !== B) b.style.bottom = B;
    prev = b;
  });
  // ボタンの並びが canvas のどこを覆っているか（テーマが、札や虫をその下に置かないために使う）
  if (w.cv) {
    const on = w.acts.filter(b => !b.hidden);
    w.cv.actBox = on.length
      ? [
          Math.min(...on.map(b => b.offsetLeft)) - w.cv.offsetLeft,
          Math.min(...on.map(b => b.offsetTop)) - w.cv.offsetTop,
          Math.max(...on.map(b => b.offsetLeft + b.offsetWidth)) - w.cv.offsetLeft,
          Math.max(...on.map(b => b.offsetTop + b.offsetHeight)) - w.cv.offsetTop
        ]
      : null;
  }
}
/* 絵の後ろの動画（draw.js の UNDER）を、窓の canvas の後ろに置く・外す。項目が 0.5 秒描かなければ外す（テーマを替えたときなど） */
function underVideo(w, id, now, cw, ch) {
  const u = id && UNDER[id],
    el = u && now - u.at < 0.5 ? u.el : null;
  if (w.uv && w.uv !== el) {
    w.uv.remove();
    w.uv = null;
  }
  if (!el) return;
  if (w.uv !== el) {
    el.className = 'under';
    w.cv.before(el);
    w.uv = el;
  }
  const s = el.style,
    l = w.cv.offsetLeft + u.x,
    t = w.cv.offsetTop + u.y;
  s.left = l + 'px';
  s.top = t + 'px';
  s.width = u.w + 'px';
  s.height = u.h + 'px';
  // canvas からはみ出す所は切る（窓のタイトルに重ねない）
  s.clipPath = `inset(${Math.max(0, -u.y)}px ${Math.max(0, u.x + u.w - cw)}px ${Math.max(0, u.y + u.h - ch)}px ${Math.max(0, -u.x)}px)`;
}
export function renderAll(now, dt) {
  const dpr0 = window.devicePixelRatio || 1;
  const kindKey = D.real + '|' + D.demo;
  if (kindKey !== lastReal) {
    lastReal = kindKey;
    refreshKinds();
  }
  for (const w of wins.values()) {
    const tc = titleColor(w);
    if (tc !== w.tc) {
      w.tc = tc;
      tc ? w.el.style.setProperty('--tc', tc) : w.el.style.removeProperty('--tc');
    }
    // 注意・危険の原因になっているウィンドウだけ、枠を光らせる（注意）・揺らす（危険）
    const cl = causeLevelOf(D.causes, members(w.item));
    if (cl !== w.cause) {
      w.cause = cl;
      w.el.classList.toggle('cause-w', cl === 1);
      w.el.classList.toggle('cause-c', cl === 2);
    }
    // 待機中の札はタイトルの右端に出す（中身の数字に重ねない。2026-12-03）
    const idl = !D.demo && D.idle && members(w.item).some(id => IDLE.ids.includes(id));
    if (idl !== w.idl) {
      w.idl = idl;
      w.el.classList.toggle('idle', idl);
    }
    // DEMO の札も同じくタイトルの右端に出す（11 の一番上の行の数字に重なって読めなかった。2026-12-05）
    // 起動直後の「読み込み中」も同じ札で出す（中身に重ねない。2026-12-05 /code-review）
    const badge = D.demo ? DEMO : D.loading ? LOADING : null,
      dem = badge && members(w.item).some(id => badge.ids.includes(id)) ? badge : null;
    if (dem !== w.dem) {
      w.dem = dem;
      w.el.classList.toggle('demo', !!dem);
      if (dem) {
        const el = w.el.querySelector('.dem');
        el.textContent = t(dem.lab);
        el.title = t(dem.sub);
      }
    }
    if (!w.vis) continue;
    actButton(w);
    const cw = w.cv.clientWidth,
      ch = w.cv.clientHeight;
    if (cw < 2 || ch < 2) continue;
    const ms = members(w.item),
      dpr = ms.some(id => HEAVY.has(id)) ? Math.min(dpr0, HEAVY_DPR) : dpr0;
    if (cw !== w.cw || ch !== w.ch || w.dpr !== dpr) {
      w.cw = cw;
      w.ch = ch;
      w.dpr = dpr;
      w.cv.width = Math.round(cw * dpr);
      w.cv.height = Math.round(ch * dpr);
      w.last = -1;
    }
    // ホイールで送れる窓か（1 項目だけの窓で、一覧の表示のとき）
    const id0 = ms.length === 1 ? ms[0] : null,
      sc = !!id0 && scrollable(id0, WIDGETS[id0], viewOf(id0), !!(TH().draw || {})[id0]);
    if (w.sc && !sc) Object.assign(w, { off: 0, nat: 0, snap: null });
    w.sc = sc;
    const frozen = sc && w.wheelAt > 0 && now - w.wheelAt < FREEZE;
    if (!frozen) w.snap = null;
    if (sc && w.off && now - (w.wheelAt || 0) > BACK) w.off = 0;
    underVideo(w, sc ? null : id0, now, cw, ch);
    const fps = Math.min(...ms.map(id => WIDGETS[id].fps || 60));
    if (w.last >= 0 && (frozen || now - w.last < 1 / fps - 0.004)) continue;
    const wdt = w.last >= 0 ? Math.min(0.1, now - w.last) : dt;
    w.last = now;
    const c = w.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cw, ch);
    begin(c, styleOf(w.item.i));
    try {
      if (sc) renderScrolled(w, id0, cw, ch, now, wdt, frozen);
      else if (ms.length === 1) renderWidget(ms[0], cw, ch, now, wdt);
      else renderBundle(w, cw, ch, now, wdt);
      if (D.demo) demoMark(c, ms, w, cw, ch);
      else if (D.idle) demoMark(c, ms, w, cw, ch, IDLE);
      else if (D.loading) demoMark(c, ms, w, cw, ch, LOADING);
      if (sc) scrollBar(c, w, cw, ch);
    } catch (err) {
      w.rec = false;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      txt(t('描画エラー: {m}', { m: err.message }), 4, 4, F(10), TH().crit);
      console.error(err);
    }
    c.shadowBlur = 0;
    c.setLineDash([]);
  }
  FS.k = 1;
}
/* 送れる窓を描く。ふだんは仮の高さで描いて上へずらす。ホイールを回した直後（frozen）は、
   その瞬間の中身を丸ごと描いた絵（w.snap）から見える所を写すだけにして、行が並べ替えで逃げないようにする */
function renderScrolled(w, id, cw, ch, now, dt, frozen) {
  const wd = WIDGETS[id],
    fixed = wd.scrollH ? wd.scrollH(cw) : 0,
    H = virtH(ch, w.nat, fixed);
  w.off = clamp(w.off || 0, 0, maxOff(w.nat, ch));
  VIEW.h = ch;
  try {
    drawScrolled(w, id, cw, ch, now, dt, frozen, H, fixed);
  } finally {
    VIEW.h = Infinity;
  }
}
function drawScrolled(w, id, cw, ch, now, dt, frozen, H, fixed) {
  const c = w.ctx,
    dpr = w.dpr || 1,
    bw = maxOff(w.nat, ch) ? cw - BAR : cw, // つまみを出すときは、右端の数字に重ねないよう本体を狭める
    key = `${cw}x${ch}@${dpr}`;
  if (frozen) {
    if (!w.snap || w.snapKey !== key) {
      // 止めている間に窓の大きさが変わったら撮り直す
      const s = document.createElement('canvas');
      s.width = Math.round(cw * dpr);
      s.height = Math.round(H * dpr);
      const sc = s.getContext('2d');
      sc.setTransform(dpr, 0, 0, dpr, 0, 0);
      begin(sc, styleOf(w.item.i));
      try {
        renderWidget(id, bw, H, now, dt);
      } finally {
        begin(c, styleOf(w.item.i));
      }
      w.snap = s;
      w.snapKey = key;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    const sy = Math.round(w.off * dpr),
      sh = Math.min(Math.round(ch * dpr), w.snap.height - sy);
    if (sh > 0) c.drawImage(w.snap, 0, sy, w.snap.width, sh, 0, 0, w.snap.width, sh);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    return;
  }
  c.translate(0, -w.off);
  w.rec = true;
  w.maxY = 0;
  renderWidget(id, bw, H, now, dt);
  w.rec = false;
  w.nat = fixed ? H : Math.ceil(w.maxY + 4);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
}
/* 右端の細いつまみ（中身が窓より長いときだけ） */
function scrollBar(c, w, cw, ch) {
  const t = thumb(w.off || 0, w.nat, ch);
  if (!t) return;
  c.save();
  c.setTransform(w.dpr || 1, 0, 0, w.dpr || 1, 0, 0);
  c.shadowBlur = 0;
  c.fillStyle = rgba(PAL.mute, 0.18);
  c.fillRect(cw - 2, 0, 2, ch);
  c.fillStyle = rgba(PAL.mute, 0.75);
  c.fillRect(cw - 3, t.y, 3, t.h);
  c.restore();
}
/* 見本のログ（agent_logs の sample）を描いている項目を少し暗くする（実際の記録と見分けられるように。「DEMO」の札はタイトルに出す） */
/* 本当の会話がいま動いていないときは、見本に戻さず「待機中」として最後の会話を薄く映す（14 は繰り返し再生するので除く） */
const DEMO = { ids: ['10', '11', '12', '14', '27'], lab: 'DEMO', sub: '見本のログ（実際の記録ではない）', dim: 0.28 }; // どれも同じセッションから描く。札はタイトルの .dem
const IDLE = { ids: ['10', '11', '12', '27'], lab: '待機中', sub: '最後の会話（いまは動いていない）', dim: 0.38 }; // 札はタイトルの .idl
// 起動直後、会話記録の集計が届くまで（見本も描かない）
const LOADING = { ids: ['10', '11', '12', '14', '27'], lab: '読み込み中', sub: '会話記録を数えています', dim: 0.2 }; // 札はタイトルの .dem
function demoMark(c, ms, w, cw, ch, M = DEMO) {
  const segs =
    ms.length === 1
      ? M.ids.includes(ms[0])
        ? [{ y0: 0, y1: ch }]
        : []
      : w.segs.filter(s => M.ids.includes(s.id)).map(s => ({ y0: s.y0 + 18, y1: s.y1 }));
  for (const { y0, y1 } of segs) {
    const dpr = w.dpr || 1;
    c.save();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.setLineDash([]);
    c.shadowBlur = 0;
    c.fillStyle = `rgba(0,0,0,${M.dim})`;
    c.fillRect(0, y0, cw, y1 - y0);
    c.restore();
  }
}
/* 統合：小さな項目を縦に並べる。1行の項目（inline）は見出しの右に値を出す */
function renderBundle(w, cw, ch, now, dt) {
  const ms = members(w.item),
    c = w.ctx;
  const isInline = id => WIDGETS[id].inline && (!WIDGETS[id].views || viewOf(id) === 'list');
  // 1行で描く項目の行の高さは 20。全部が1行の項目で窓が低いとき（例: 狭い画面の 24＋25）は、全部の行が入るように詰める（最小 11）
  const nInl = ms.filter(isInline).length,
    flex = ms.filter(id => !isInline(id)),
    rowH = !flex.length && nInl * 20 > ch ? Math.max(11, ch / nInl) : 20,
    fixed = nInl * rowH;
  const tot = flex.reduce((a, id) => a + WIDGETS[id].def.h, 0) || 1,
    room = Math.max(0, ch - fixed - flex.length * 18);
  let y = 0;
  w.segs = [];
  ms.forEach((id, k) => {
    const wd = WIDGETS[id],
      inl = isInline(id),
      hh = inl ? rowH : 18 + (room * wd.def.h) / tot;
    if (k) {
      c.strokeStyle = rgba(PAL.line, 0.8);
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, y + 0.5);
      c.lineTo(cw, y + 0.5);
      c.stroke();
    }
    const ty = inl && rowH < 20 ? Math.max(0, (rowH - 12) / 2) : 4;
    tag(id, 2, y + ty, wd.kind);
    txt(
      wd.title,
      30,
      y + ty,
      F(10, true),
      wd.kind === 'S' ? MODEL.Opus : wd.kind === 'D' ? PAL.mute : `rgba(${D.ACC.map(v => v | 0).join(',')},1)`
    );
    c.save();
    if (inl) {
      c.font = F(10, true);
      const lx = 30 + c.measureText(wd.title).width + 8;
      c.translate(lx, y + 1);
      c.beginPath();
      c.rect(0, 0, cw - lx, rowH - 1);
      c.clip();
      renderWidget(id, cw - lx, rowH - 1, now, dt);
    } else {
      c.translate(0, y + 18);
      c.beginPath();
      c.rect(0, 0, cw, hh - 18);
      c.clip();
      renderWidget(id, cw, hh - 18, now, dt);
    }
    c.restore();
    c.shadowBlur = 0;
    c.setLineDash([]);
    w.segs.push({ id, y0: y, y1: y + hh });
    y += hh;
  });
}
export const rects = () =>
  [...wins.values()].map(w => ({
    r: w.el.getBoundingClientRect(),
    kind: [...w.el.classList].find(c => /^k[MSD]$/.test(c)).slice(1),
    i: w.item.i,
    tc: w.tc,
    bare: w.el.classList.contains('bare')
  }));

/* ---------- ドラッグ移動・リサイズ ---------- */
function startDrag(e, w, mode) {
  e.preventDefault();
  closeCtx();
  const el = w.el,
    g = geo(),
    r0 = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight },
    sx = e.clientX,
    sy = e.clientY;
  const mn = minOf(w.item);
  let tent = null;
  el.classList.add('dragging');
  ph.style.display = 'block';
  place(ph, w.item);
  el.setPointerCapture(e.pointerId);
  const move = ev => {
    const dx = ev.clientX - sx,
      dy = ev.clientY - sy;
    tent = clone(CFG.layout);
    const t = tent.find(it => it.i === w.item.i);
    if (mode === 'move') {
      const L = r0.left + dx,
        T = Math.max(0, r0.top + dy);
      el.style.left = L + 'px';
      el.style.top = T + 'px';
      t.x = clamp(Math.round((L - M) / g.colW), 0, COLS - t.w);
      t.y = Math.max(0, Math.round(T / g.rowH));
    } else {
      const left = mode === 'w' || mode === 'sw',
        vert = mode !== 'e' && mode !== 'w';
      const H = vert ? Math.max(30, r0.height + dy) : r0.height;
      el.style.height = H + 'px';
      if (vert) t.h = Math.max(mn.h, Math.round((H + G) / g.rowH));
      if (left) {
        // 左の枠：右端を動かさず、位置と幅を一緒に変える
        const right = w.item.x + w.item.w,
          L = Math.min(r0.left + dx, r0.left + r0.width - 40);
        el.style.left = L + 'px';
        el.style.width = r0.left + r0.width - L + 'px';
        t.x = clamp(Math.round((L - M) / g.colW), 0, right - mn.w);
        t.w = right - t.x;
      } else if (mode !== 's') {
        const W = Math.max(40, r0.width + dx);
        el.style.width = W + 'px';
        t.w = clamp(Math.round((W + G) / g.colW), mn.w, COLS - t.x);
      }
    }
    compact(tent, w.item.i);
    for (const o of wins.values())
      if (o !== w) {
        const it = tent.find(x => x.i === o.item.i);
        if (it) place(o.el, it);
      }
    place(
      ph,
      tent.find(it => it.i === w.item.i)
    );
    fitSizer(tent);
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.classList.remove('dragging');
    ph.style.display = 'none';
    if (tent) {
      CFG.layout = tent;
      save();
    }
    sync();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

/* ---------- 項目の出し入れ・統合 ---------- */
export function showItem(id) {
  if (visibleIds().has(id)) return;
  const wd = WIDGETS[id],
    spot = findSpot(CFG.layout, wd.def.w, wd.def.h, ROWS);
  const it = { i: id, x: spot ? spot.x : 0, y: spot ? spot.y : 0, w: wd.def.w, h: wd.def.h };
  CFG.layout.push(it);
  compact(CFG.layout, id);
  save();
  sync(id);
}
export function hideItem(id) {
  const it = itemOf(id);
  if (!it) return;
  if (!it.m) CFG.layout = CFG.layout.filter(x => x !== it);
  else {
    it.m = it.m.filter(x => x !== id);
    if (it.m.length === 1) {
      it.i = it.m[0];
      delete it.m;
    }
  }
  compact(CFG.layout);
  save();
  sync();
}
function removeItem(i) {
  CFG.layout = CFG.layout.filter(x => x.i !== i);
  compact(CFG.layout);
  save();
  sync();
}
function bundleInto(srcI, dstI) {
  const src = findItem(srcI),
    dst = findItem(dstI);
  if (!src || !dst || src === dst) return;
  const ms = [...members(dst), ...members(src)];
  if (CFG.win[dst.i]) CFG.win['b-' + ms.join('')] = CFG.win[dst.i];
  // 統合する前の大きさを覚えておき、外したときに戻す
  const orig = { ...(dst.orig || {}), ...(src.orig || {}) };
  if (!dst.m) orig[dst.i] = { w: dst.w, h: dst.h };
  if (!src.m) orig[src.i] = { w: src.w, h: src.h };
  dst.orig = orig;
  dst.m = ms;
  dst.i = 'b-' + ms.join('');
  dst.h += Math.max(1, src.h - 1);
  dst.w = Math.max(dst.w, minOf(dst).w);
  CFG.layout = CFG.layout.filter(x => x !== src);
  compact(CFG.layout, dst.i);
  save();
  sync();
}
function unbundle(id) {
  const it = itemOf(id);
  if (!it || !it.m) return;
  const wd = WIDGETS[id],
    orig = it.orig || {},
    mine = orig[id] || wd.def;
  it.m = it.m.filter(x => x !== id);
  delete orig[id];
  if (it.m.length === 1) {
    const rest = it.m[0],
      o = orig[rest] || WIDGETS[rest].def;
    it.i = rest;
    delete it.m;
    delete it.orig;
    it.w = o.w;
    it.h = o.h;
  } else {
    it.i = 'b-' + it.m.join('');
    it.h = Math.max(minOf(it).h, it.h - mine.h + 1);
  }
  CFG.layout.push({ i: id, x: it.x, y: it.y + it.h, w: mine.w, h: mine.h });
  compact(CFG.layout, id);
  save();
  sync(id);
  setTimeout(() => spotlight(id, { ms: 2500 }), 200); // 外したウィンドウが出てくる場所を、約2.5秒光らせて知らせる（配置が動き終わってから）
}

/* ---------- 右クリックメニュー ---------- */
function closeCtx() {
  if (menu) {
    if (menu.style.display !== 'none' && spotW) spotlight(null);
    menu.style.display = 'none';
  }
}
function openCtx(e, w) {
  const ms = members(w.item),
    onTitle = !!e.target.closest('.ttl');
  let id = ms[0];
  if (ms.length > 1 && !onTitle) {
    const y = e.clientY - w.cv.getBoundingClientRect().top,
      s = w.segs.find(s => y >= s.y0 && y < s.y1);
    if (s) id = s.id;
  }
  const wd = WIDGETS[id];
  if (!onTitle && wd.views) viewMenu(w, id);
  else if (!onTitle && SESS_IDS.includes(id)) sessMenu(w, id);
  else styleMenu(w);
  const mw = 240;
  menu.style.display = 'block';
  menu.style.left = Math.min(e.clientX, innerWidth - mw - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight - 8) + 'px';
}
/* 映す会話を選ぶ（10・11・12・14・27。本体の上で右クリック）。会話を並べて動かしても、選んだ会話から表示が切り替わらない。
   「自動」で、いちばん最近動いた会話に戻す。一覧は会話記録から作った最近の会話（アプリ名 · 最後に動いた時刻）だけ */
const SESS_IDS = ['10', '11', '12', '14', '27'];
function sessMenu(w, id) {
  const list = D.realSessions,
    pin = D.pinned ? CFG.pinSess : null,
    row = (k, label, on) => `<div class="it ${on ? 'on' : ''}" data-pin="${esc(k)}">${label}<span>${on ? '●' : ''}</span></div>`;
  menu.innerHTML =
    `<h4>${id} ${esc(WIDGETS[id].title)} ― ${t('映す会話')}</h4>` +
    row('', `${t('自動（いちばん最近動いた会話）')}${D.pinMissing ? t('　※選んだ会話が一覧から外れたので、自動に戻しました') : ''}`, !pin) +
    (list.length
      ? list
          .map(x =>
            row(x._file, `${esc((x.session || '').replace(/^その他(?= · |$)/, t('その他')))}${x.live ? '　LIVE' : ''}`, x._file === pin)
          )
          .join('')
      : `<div class="it" style="opacity:.55;cursor:default">${t('会話記録がまだありません')}</div>`) +
    `<div class="sep"></div><div class="it" data-style>${t('文字・色・統合…')}</div>`;
  menu.querySelectorAll('[data-pin]').forEach(
    el =>
      (el.onclick = () => {
        CFG.pinSess = el.dataset.pin || null;
        D.pinMissing = false;
        save();
        pickSessions();
        closeCtx();
      })
  );
  menu.querySelector('[data-style]').onclick = ev => {
    ev.stopPropagation();
    styleMenu(w);
  };
}
function viewMenu(w, id) {
  const wd = WIDGETS[id],
    cur = viewOf(id);
  menu.innerHTML =
    `<h4>${id} ${esc(wd.title)}</h4>` +
    wd.views
      .map(k => `<div class="it ${cur === k ? 'on' : ''}" data-v="${k}">${t(VIEWS[k])}<span>${cur === k ? '●' : ''}</span></div>`)
      .join('') +
    `<div class="sep"></div><div class="it" data-style>${t('統合…')}</div>`;
  menu.querySelectorAll('[data-v]').forEach(
    el =>
      (el.onclick = () => {
        CFG.views[id] = el.dataset.v;
        w.last = -1;
        closeCtx();
        // 統合の中でグラフなどに切り替えたら、窮屈にならないよう統合の高さを広げる（1項目あたり3行）
        if (w.item.m) {
          const need = w.item.m.reduce((a, m) => a + (WIDGETS[m].inline && viewOf(m) === 'list' ? 1 : 3), 0);
          if (w.item.h < need) {
            w.item.h = need;
            compact(CFG.layout, w.item.i);
            sync();
          }
        }
        save();
      })
  );
  menu.querySelector('[data-style]').onclick = ev => {
    ev.stopPropagation();
    styleMenu(w);
    menu.querySelector('[data-bopen]')?.click();
  }; // 統合先の一覧を開いた状態で出す
}
/* 統合の中身の並べ替え：つかんだ行を上下に動かし、離したら統合の順番（item.m）を書き換える */
function reorderDrag(e, w, row) {
  e.preventDefault();
  e.stopPropagation();
  const list = row.parentElement;
  row.classList.add('drag');
  const move = ev => {
    const rows = [...list.children].filter(r => r !== row);
    const after = rows.find(r => {
      const b = r.getBoundingClientRect();
      return ev.clientY < b.top + b.height / 2;
    });
    after ? list.insertBefore(row, after) : list.appendChild(row);
  };
  const up = ev => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    if (ev.type === 'pointerup') move(ev); // 離した位置で最後に決める
    row.classList.remove('drag');
    const order = [...list.children].map(r => r.dataset.mid),
      it = w.item,
      old = it.i;
    if (order.join() === members(it).join()) return;
    it.m = order;
    it.i = 'b-' + order.join('');
    if (CFG.win[old]) {
      CFG.win[it.i] = CFG.win[old];
      delete CFG.win[old];
    } // 色・透過率の設定を新しい名前へ引き継ぐ
    save();
    sync();
    const nw = wins.get(it.i);
    if (nw) {
      styleMenu(nw);
      spotlight(row.dataset.mid, { part: true, ms: 1500 });
    } // メニューは開いたまま、動かした項目を光らせる
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}
/* 「このウィンドウの意味」の文字の大きさ。ウィンドウの中のふつうの文字（F(10)）と同じ＝10px×そのウィンドウの「文字の大きさ」×画面の広さ */
const aboutPx = st => Math.round(10 * ((st && st.fs) || 1) * viewK() * 10) / 10;
function styleMenu(w) {
  const it = w.item,
    i = it.i,
    st = CFG.win[i] || {},
    th = TH(),
    ms = members(it);
  const others = CFG.layout.filter(x => x !== it && !WIDGETS[members(x)[0]].bare);
  const name = x =>
    members(x)
      .map(id => `${id} ${WIDGETS[id].title}`)
      .join(' + ');
  menu.innerHTML = `<h4>${esc(name(it))}</h4>
    <label class="row">${t('文字色')} <span><input type="color" data-k="text" value="${st.text || th.text}"> <button data-reset="text">${t('既定')}</button></span></label>
    <label class="row">${t('タイトル色')} <span><input type="color" data-k="title" value="${st.title || toHex(D.ACC)}"> <button data-reset="title">${t('既定')}</button></span></label>
    <label class="row">${t('透過率')} <input type="range" data-k="alpha" min="0.1" max="1" step="0.05" value="${st.alpha ?? 0.92}"></label>
    <label class="row">${t('文字の大きさ')} <span><input type="range" data-k="fs" min="0.8" max="1.6" step="0.05" value="${st.fs ?? 1}"> <b class="fsv">${Math.round((st.fs ?? 1) * 100)}%</b></span></label>
    ${ms
      .filter(id => WIDGETS[id].opts)
      .map(id =>
        WIDGETS[id].opts
          .map(o => {
            const cur = (CFG.opt[id] || {})[o.k] || o.def;
            return `<label class="row">${esc(t(o.name))} <select data-opt="${id}" data-ok="${o.k}">${o.choices.map(([v, lb]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(t(lb))}</option>`).join('')}</select></label>`;
          })
          .join('')
      )
      .join('')}
    <div class="note">${t('注意・危険の色は、ここで変えても上書きされません。')}</div>
    <div class="sep about-sep"></div>
    <div class="about" style="--afs:${aboutPx(st)}px"><div class="ah">${t('このウィンドウの意味')}</div>${ms
      .filter(id => ABOUT[id])
      .map(id => `<p>${ms.length > 1 ? `<b>${id}</b>` : ''}${esc(t(ABOUT[id]))}</p>`) // 統合した窓だけ、どの項目の文かを番号で示す
      .join('')}</div>
    <div class="sep"></div>
    ${others.length ? `<div class="it" data-bopen>${t('統合する（先を選ぶ）')}<span>▾</span></div><div class="blist" style="display:none">${others.map(x => `<div class="it" data-bto="${esc(x.i)}">${esc(name(x))}</div>`).join('')}</div>` : ''}
    ${ms.length > 1 ? `<div class="note">${t('中身（つかんで上下に動かすと並びが変わる）')}</div><div class="mlist">${ms.map(id => `<div class="mrow" data-mid="${id}"><span class="hd">⠿</span><span class="nm">${id} ${esc(WIDGETS[id].title)}</span><button data-un="${id}">${t('外す')}</button></div>`).join('')}</div><div class="sep"></div>` : ''}
    <div class="it" data-close>${t('このウィンドウを閉じる')}</div>`;
  const set = (k, v) => {
    CFG.win[i] = { ...(CFG.win[i] || {}), [k]: v };
    if (v === undefined) delete CFG.win[i][k];
    save();
    applyStyle(w);
    w.last = -1;
  };
  menu.querySelectorAll('[data-k]').forEach(
    el =>
      (el.oninput = () => {
        const k = el.dataset.k,
          num = k === 'alpha' || k === 'fs';
        set(k, num ? +el.value : el.value);
        if (k === 'fs') {
          menu.querySelector('.fsv').textContent = Math.round(el.value * 100) + '%';
          menu.querySelector('.about').style.setProperty('--afs', aboutPx(CFG.win[i]) + 'px');
        }
      })
  );
  menu.querySelectorAll('[data-opt]').forEach(
    el =>
      (el.onchange = () => {
        const id = el.dataset.opt;
        CFG.opt[id] = { ...(CFG.opt[id] || {}), [el.dataset.ok]: el.value };
        save();
        w.last = -1;
      })
  );
  menu.querySelectorAll('[data-reset]').forEach(
    el =>
      (el.onclick = ev => {
        ev.preventDefault();
        set(el.dataset.reset, undefined);
        styleMenu(w);
      })
  );
  // 統合先の一覧：行にマウスを乗せると、その先のウィンドウの枠が光る（ブラウザ標準の選択欄では乗せた行が分からないので自前の一覧にした）
  const bo = menu.querySelector('[data-bopen]'),
    bl = menu.querySelector('.blist');
  if (bo) {
    bo.onclick = ev => {
      ev.stopPropagation();
      const show = bl.style.display === 'none';
      bl.style.display = show ? 'block' : 'none';
      bo.querySelector('span').textContent = show ? '▴' : '▾';
      const r = menu.getBoundingClientRect();
      if (r.bottom > innerHeight - 8) menu.style.top = Math.max(8, innerHeight - r.height - 8) + 'px';
    };
    bl.querySelectorAll('[data-bto]').forEach(el => {
      el.onmouseenter = () => {
        const x = findItem(el.dataset.bto);
        if (x) spotlight(members(x)[0]);
      };
      el.onclick = () => {
        spotlight(null);
        bundleInto(i, el.dataset.bto);
        closeCtx();
      };
    });
    bl.onmouseleave = () => spotlight(null);
  }
  // 統合の中身：行に乗せると統合の中のその部分を囲む。「外す」で統合から外す。左の ⠿ をドラッグして並べ替える
  menu.querySelectorAll('.mrow').forEach(row => {
    const id = row.dataset.mid;
    row.onmouseenter = () => {
      if (!menu.querySelector('.mrow.drag')) spotlight(id, { part: true });
    };
    row.onmouseleave = () => {
      if (!menu.querySelector('.mrow.drag')) spotlight(null);
    };
    row.querySelector('[data-un]').onclick = ev => {
      ev.stopPropagation();
      closeCtx();
      unbundle(id);
    };
    row.onpointerdown = ev => {
      if (ev.button === 0 && !ev.target.closest('button')) reorderDrag(ev, w, row);
    }; // 行のどこをつかんでも動かせる（「外す」以外）
  });
  menu.querySelector('[data-close]').onclick = () => {
    removeItem(i);
    closeCtx();
  };
}

export function initWM() {
  grid = document.getElementById('grid');
  sizer = document.getElementById('sizer');
  ph = document.getElementById('ph');
  menu = document.getElementById('ctx');
  if (typeof IntersectionObserver !== 'undefined')
    seer = new IntersectionObserver(list => list.forEach(e => (e.target._w.vis = e.isIntersecting)), {
      root: grid,
      rootMargin: '100px 0px'
    });
  addEventListener('resize', relayout);
  addEventListener('pointerdown', e => {
    if (!menu.contains(e.target)) closeCtx();
    // ウィンドウの外（と右クリックのメニューの外）を押したら選びを外す。ウィンドウの中は makeWin の pointerdown で選ぶ
    if (!e.target.closest('.win') && !menu.contains(e.target)) selectWin(null);
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeCtx();
      selectWin(null);
    }
  });
  // v4.1 の新しい項目を、まだ見たことのない保存データにだけ足す（あとで閉じたものは勝手に出さない）
  if (!Array.isArray(CFG.known)) CFG.known = [];
  const vis = visibleIds(),
    add = ADDED_V41.filter(id => !CFG.known.includes(id) && !vis.has(id));
  for (const id of add) {
    const d = DEFAULT_LAYOUT.find(it => it.i === id);
    CFG.layout.push({ ...d, y: d.y + Math.max(0, bottom(CFG.layout) - 36) });
  }
  CFG.known = [...new Set([...CFG.known, ...IDS])];
  if (add.length) {
    compact(CFG.layout);
    save();
  }
  sync();
}
