/* テーマ「MOON」：07＝今夜の空の月と、プロセスの星（2026-12-04 作者「実際の月齢に合わせて、月の角度や画像、形を再現」）。
     月：今の日時と見る場所（東京に固定。外へは何も送らない）から、満ち欠け・輝く側の向き・高さを計算して描く（moon_astro.js）。
       表面は NASA の月の地図（LRO・パブリックドメイン。tools/moon_cut.py で web/themes/moon/map.webp に縮める）。
       月は PC のデータではない（今の空の本物の月）。1 分ごとに描き直す。自転軸の小さな傾き・秤動は入れていない。
     星（実測）：CPU の多い上位6＝明るい星（十字の光と札）。またたきの速さ＝処理の切り替え/s のふだんとの比。
       ほかのプロセス＝小さな星（大きさ＝メモリ、明るさ＝CPU）。起動＝橙の輪、終了＝赤の輪、端の点＝通信先（線は引かない）。
     背景のかすかな星と月の光のにじみは飾り。10 は標準のまま、11＝淡い青白の帯。 */
import { loadFor } from '../core/themeload.js';
import { t as tr } from '../core/i18n.js';
import { ctx } from '../core/draw.js';
import { C, rgba, off, pal, label, rng, textBox } from './kit.js';
import { tokenBars } from './space.js';
import { starField } from './starfield.js';
import { moonState } from './moon_astro.js';

export const PLACE = { name: '東京', lat: 35.68, lng: 139.77 };

let TEX = null,
  texFail = false;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => {
    try {
      const c = off(im.width, im.height),
        g = c.getContext('2d');
      g.drawImage(im, 0, 0);
      TEX = { w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data };
    } catch (err) {
      texFail = true;
    }
  };
  im.onerror = () => (texFail = true);
  loadFor(['moon', 'frost'], im, new URL('./moon/map.webp', import.meta.url).href);
}

/* ほかのテーマ（FROST の夜空）からも月の円盤を使う。絵（map.webp）がまだ読めていなければ null */
export const moonDisc = (R, mo) => (TEX ? renderMoon(R, mo) : null);

/* 月の円盤を 1 画素ずつ描く（表面の明るさ × 太陽の当たり方）。R＝半径(px)。重いので 1 分に 1 回だけ */
function renderMoon(R, mo) {
  const N = R * 2,
    c = off(N, N),
    g = c.getContext('2d'),
    img = g.createImageData(N, N),
    bx = -Math.sin(mo.limb),
    by = -Math.cos(mo.limb), // 輝く側の向き（画面。y は下向き）
    sx = bx * Math.sin(mo.inc),
    sy = by * Math.sin(mo.inc),
    sz = Math.cos(mo.inc), // 太陽の向き
    cn = Math.cos(mo.north),
    sn = Math.sin(mo.north), // 月の北を天の北にそろえる
    { w: TW, h: TH, d: TD } = TEX;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5 - R) / R,
        y = (j + 0.5 - R) / R,
        r2 = x * x + y * y;
      if (r2 > 1) continue;
      const z = Math.sqrt(1 - r2),
        mx = x * cn - y * sn,
        my = x * sn + y * cn,
        la = Math.asin(Math.max(-1, Math.min(1, -my))),
        lo = Math.atan2(mx, z),
        u = Math.min(TW - 1, Math.max(0, ((lo / (2 * Math.PI) + 0.5) * TW) | 0)),
        v = Math.min(TH - 1, Math.max(0, ((0.5 - la / Math.PI) * TH) | 0)),
        t = (v * TW + u) * 4,
        r = TD[t] / 255,
        gg = TD[t + 1] / 255,
        b = TD[t + 2] / 255,
        L = Math.max(0.02, 0.3 * r + 0.59 * gg + 0.11 * b),
        A = Math.min(1, L * 1.25);
      const mu0 = x * sx + y * sy + z * sz,
        lit = mu0 > 0 ? Math.min(1.6, (2 * mu0) / (mu0 + z)) : 0, // 縁まで明るい（月らしい明るさ）
        soft = Math.min(1, Math.max(0, (mu0 + 0.02) / 0.06)), // 明暗の境目を少しやわらかく
        earth = 0.035 * (0.6 + 0.4 * z), // 地球照
        edge = Math.min(1, (1 - Math.sqrt(r2)) * R * 0.8),
        val = A * lit * soft * 0.95 + A * earth,
        k = (j * N + i) * 4;
      img.data[k] = Math.min(255, (255 * val * r) / L);
      img.data[k + 1] = Math.min(255, (255 * val * gg) / L + 255 * A * earth * 0.15);
      img.data[k + 2] = Math.min(255, (255 * val * b) / L + 255 * A * earth * 0.5);
      img.data[k + 3] = 255 * edge;
    }
  g.putImageData(img, 0, 0);
  return c;
}

const field = starField(),
  st = { moon: null, mo: null, key: '', t: -1e9, sky: null, skyKey: '' };

function skyImg(w, h) {
  const k = Math.round(w) + 'x' + Math.round(h);
  if (st.skyKey === k) return st.sky;
  const c = off(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))),
    g = c.getContext('2d'),
    r = rng(3),
    n = Math.round((w * h) / 2600);
  for (let i = 0; i < n; i++) {
    const x = r() * w,
      y = r() * h,
      b = r() ** 4;
    g.fillStyle = `rgba(200,215,255,${(0.08 + 0.3 * b).toFixed(3)})`;
    g.fillRect(x, y, 1 + b, 1 + b);
  }
  st.skyKey = k;
  return (st.sky = c);
}

function d07(w, h, now, dt) {
  pal();
  const S = Math.min(w, h),
    R = Math.max(12, Math.round(S * 0.2)),
    cx = w * 0.5,
    cy = Math.max(R + 70, h * 0.4);
  // 夜空
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.8);
  bg.addColorStop(0, '#0b1424');
  bg.addColorStop(1, '#010205');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(skyImg(w, h), 0, 0);

  // 月（1 分ごと、または大きさが変わったときに描き直す）
  const ms = Date.now(); // 月は今の空の本物の月なので、描画の時計（now）でなく実際の日時で計算する
  if (!st.mo || ms - st.t > 60000) {
    st.mo = moonState(new Date(ms), PLACE.lat, PLACE.lng);
    st.t = ms;
    st.key = '';
  }
  const mo = st.mo;
  if (TEX && st.key !== R + '') {
    st.moon = renderMoon(R, mo);
    st.key = R + '';
  }
  const halo = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 2.4);
  halo.addColorStop(0, `rgba(170,190,230,${(0.18 * mo.fraction).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(170,190,230,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  const moonMsg = texFail ? '月の地図（web/themes/moon/）を読めません' : '…';
  if (st.moon) ctx.drawImage(st.moon, cx - R, cy - R);
  else label(moonMsg, cx, cy, rgba(C.hi, texFail ? 0.45 : 0.6), 12, 'center');

  // 月の数値（今の空の本物の月。PC のデータではない）
  const age = mo.phase * 29.53,
    my = cy + R + 18;
  const altD = Math.round((mo.alt * 180) / Math.PI),
    longOf = (a, f, ph, al) =>
      tr('月齢 {a}　輝面 {f}%　{ph}　高さ {al}°{below}（{place}）', {
        a,
        f,
        ph: tr(ph),
        al,
        below: al < 0 ? tr('（地平線の下）') : '',
        place: tr(PLACE.name)
      }),
    shortOf = (a, f) => tr('月齢 {a}　輝面 {f}%', { a, f }),
    long = longOf(age.toFixed(1), Math.round(mo.fraction * 100), mo.phase < 0.5 ? '満ちていく' : '欠けていく', altD),
    // 長い形・短い形の選び分けと置かない箱は、いちばん長くなる文字で決める（数値の桁が変わっても星の置き方が変わらないように）
    lBox = textBox(longOf('29.5', 100, '欠けていく', -90), cx, my, 10, 'center'),
    useLong = lBox[2] - lBox[0] < w - 20,
    mtx = useLong ? long : shortOf(age.toFixed(1), Math.round(mo.fraction * 100)), // 狭い窓では短く
    mBox0 = useLong ? lBox : textBox(shortOf('29.5', 100), cx, my, 10, 'center'),
    mShow = mBox0[3] < h - 26, // 低すぎる窓では下の文字と重なるので出さない（凡例の先頭に「月＝今の空の月」がある）
    mBox = mShow ? mBox0 : [cx, cy + R, cx, cy + R];
  if (mShow) label(mtx, cx, my, 'rgba(200,214,240,.75)', 10, 'center');

  const legItems = [
    '月＝今の空の月', // 短くして、狭い窓・大きな文字でも凡例の先頭に残す
    '月の形＝日時から計算・表面は NASA の月の地図',
    '明るい星＝CPU の多い上位6',
    '小さな星＝ほかのプロセス（大きさ＝メモリ、明るさ＝CPU）',
    'またたき＝処理の切り替え',
    '端の点＝通信先',
    '起動＝橙の輪、終了＝赤の輪',
    'かすかな星は飾り'
  ];
  const noGo = [];
  if (mShow) noGo.push(mBox); // 月の数値
  if (!st.moon) noGo.push(textBox(moonMsg, cx, cy, 12, 'center')); // 月の地図を読む前・読めないときの文字
  field(w, h, now, dt, { S, R, cx, cy, legItems, noGo, block: mShow ? [mBox] : [] });
}

const d11 = (w, h) => tokenBars(w, h, { spikes: true, col: '#bcd0ff' });
export default { '07': d07, 11: d11 };
