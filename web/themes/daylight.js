/* 景色の時刻（2026-12-14 作者「色の調整だけでできるものを進めて」）。今の日時から東京の太陽の高さを計算し、
   写真の景色の明るさと色を、朝・昼・夕方・宵・夜で変える。景色は飾りなので、データ（蛍・木漏れ日・きらめき）には掛けない。
   外へは何も送らない（PC の時計と計算だけ）。確かめるときは URL に ?tod=17:30 を付けると、その時刻の空になる。
   使い方: const L = daylight(); L.alt（度）・L.am（正午より前か）。テーマは keys（太陽の高さ→値の表）を grade() で引く */
import { sunAlt } from './moon_astro.js';
import { D } from '../core/data.js';

const LAT = 35.68,
  LNG = 139.69; // 東京

/* ?tod=HH:MM があれば今日のその時刻（確かめる用）。無ければ今 */
let fixed;
function clock() {
  if (fixed === undefined) {
    fixed = null;
    try {
      const m = /[?&]tod=(\d{1,2}):?(\d{2})/.exec(location.search);
      if (m) fixed = [+m[1], +m[2]];
    } catch {
      /* location の無い所（試験）では今のまま */
    }
  }
  const d = new Date();
  if (fixed) d.setHours(fixed[0], fixed[1], 0, 0);
  return d;
}

/* 見本の時刻（07 の下の 昼・夕方・夜 のボタン。2026-12-14 作者）。もう一度押すと今の時刻に戻る。3 分で自動で戻る */
const PV_AT = { day: { alt: 30, am: false }, dusk: { alt: 2, am: false }, night: { alt: -30, am: false } };
let PV = null;
const pvOn = () => PV && Date.now() < PV.until;
export const previewKey = () => (pvOn() ? PV.key : null);
export function timeButtons(at, where) {
  const one = (key, name, on, title) => ({
    label: () => (previewKey() === key ? on : name),
    title,
    cls: 'cool',
    busy: () => false,
    at,
    run: () => {
      PV = previewKey() === key ? null : { ...PV_AT[key], key, until: Date.now() + 180000 };
    }
  });
  return [
    one(
      'day',
      '昼',
      '● 昼（見本）',
      where === 'frost'
        ? '昼の林を見本で見る（もう一度押すと今の時刻に戻る。3 分で自動で戻る）'
        : '昼の庭を見本で見る（もう一度押すと今の時刻に戻る。3 分で自動で戻る）'
    ),
    one('dusk', '夕方', '● 夕方（見本）', '夕方の金色の光を見本で見る（もう一度押すと今の時刻に戻る）'),
    one('night', '夜', '● 夜（見本）', '月明かりの夜を見本で見る（もう一度押すと今の時刻に戻る）')
  ];
}

let cache = { t: -1e9, v: null };
/* 太陽の高さ（度）と、午前か。10 秒ごとに計算し直す（1 分で 0.25° しか動かない）。見本の時刻のあいだはそれを返す */
export function daylight(date) {
  if (date) return state(date);
  if (pvOn()) return PV;
  const t = Date.now();
  if (t - cache.t > 10000 || !cache.v) cache = { t, v: state(clock()) };
  return cache.v;
}
function state(date) {
  const alt = (sunAlt(date, LAT, LNG) * 180) / Math.PI,
    alt2 = (sunAlt(new Date(date.valueOf() + 600000), LAT, LNG) * 180) / Math.PI;
  return { alt, am: alt2 > alt }; // 10 分後のほうが高い＝昇っている（午前）
}

/* 表を太陽の高さで引いて、隣の 2 行のあいだを直線でつなぐ。keys＝[[高さ(度), {名前: 数 か 数の配列}], …]（高さの小さい順）。
   表の外は端の行のまま */
export function grade(keys, alt) {
  if (alt <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [a1, v1] = keys[i];
    if (alt <= a1) {
      const [a0, v0] = keys[i - 1],
        k = (alt - a0) / (a1 - a0),
        out = {};
      for (const n in v1) {
        const x = v0[n],
          y = v1[n];
        out[n] = Array.isArray(y) ? y.map((q, j) => x[j] + (q - x[j]) * k) : x + (y - x) * k;
      }
      return out;
    }
  }
  return keys[keys.length - 1][1];
}

/* 昼の写真（JAPAN・FROST）用の重ね方: mul＝掛ける色（白なら変わらない）、tint＝柔らかく重ねる色と濃さ（[r,g,b,a]） */
export function tintScene(g, x, y, w, h, v) {
  const m = v.mul;
  g.save();
  if (m[0] < 254.5 || m[1] < 254.5 || m[2] < 254.5) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = `rgb(${m.map(Math.round).join(',')})`;
    g.fillRect(x, y, w, h);
  }
  const t = v.tint,
    ta = t ? t[3] * calm() : 0;
  if (ta > 0.004) {
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = `rgba(${t.slice(0, 3).map(Math.round).join(',')},${ta.toFixed(3)})`;
    g.fillRect(x, y, w, h);
  }
  g.restore();
}

/* 注意・危険のあいだは、夕焼け・朝焼けの色味を弱める（世界の色が変わるのは異常のときだけ、の決まりとまぎれないように）。1＝ふだん、0＝危険 */
export const calm = () => Math.max(0, 1 - Math.max(0, D.level || 0));

/* 昼の写真の表（午前・午後）。夜は月明かりの色（FROST は夜空に月を描く） */
const W = [255, 255, 255];
export const DAY_PM = [
  [-12, { mul: [92, 106, 162], tint: [120, 140, 225, 0.16] }], // 月明かりの夜（2026-12-14）
  [-6, { mul: [112, 118, 165], tint: [90, 100, 190, 0.2] }],
  [-2, { mul: [196, 158, 168], tint: [255, 120, 95, 0.3] }],
  [2, { mul: [255, 206, 165], tint: [255, 140, 80, 0.42] }],
  [8, { mul: [255, 238, 215], tint: [255, 170, 100, 0.25] }],
  [18, { mul: W, tint: [255, 200, 150, 0] }]
];
export const DAY_AM = [
  [-12, { mul: [92, 106, 162], tint: [120, 140, 225, 0.16] }],
  [-6, { mul: [118, 124, 170], tint: [120, 130, 200, 0.2] }],
  [-2, { mul: [205, 175, 190], tint: [255, 160, 170, 0.3] }],
  [2, { mul: [255, 220, 205], tint: [255, 175, 150, 0.36] }],
  [8, { mul: [255, 244, 232], tint: [255, 205, 170, 0.2] }],
  [18, { mul: W, tint: [255, 220, 190, 0] }]
];
export const dayGrade = (L = daylight()) => grade(L.am ? DAY_AM : DAY_PM, L.alt);
