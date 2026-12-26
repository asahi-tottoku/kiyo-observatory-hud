/* 設定・テーマ・配置の保存（localStorage。読み書きは必ず try/catch） */
import { clone } from './util.js';

/* テーマ。draw に項目番号ごとの描画関数を入れると、その項目の描き方を差し替えられる
   （「宇宙」「脳」「コックピット」は 07・10・11 を web/themes/ の描画で差し替える。入れるのは web/themes/index.js） */
export const THEMES = {
  neon: {
    name: 'NEON',
    bg: '#05080d',
    panel: '#070d14',
    line: '#16283a',
    grid: '#0c141c',
    text: '#e1eef5',
    mute: '#6e8c9b',
    normal: '#39d0ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  phosphor: {
    name: 'PHOSPHOR',
    bg: '#020a04',
    panel: '#04110a',
    line: '#0f3a1e',
    grid: '#061a0d',
    text: '#c4ffd2',
    mute: '#4f8f60',
    normal: '#33ff77',
    warn: '#ffcc33',
    crit: '#ff3344',
    glow: 1.3,
    node: 'square',
    bracket: true,
    draw: {}
  },
  blueprint: {
    name: 'BLUEPRINT',
    bg: '#0b2545',
    panel: '#0d2a4f',
    line: '#3e6e9e',
    grid: '#123563',
    text: '#eef5ff',
    mute: '#8fb0d6',
    normal: '#e8f1ff',
    warn: '#ffd166',
    crit: '#ff6b6b',
    glow: 0.35,
    node: 'square',
    bracket: false,
    draw: {}
  },
  minimal: {
    name: 'MINIMAL',
    bg: '#0e0f12',
    panel: '#15171c',
    line: '#2a2d35',
    grid: null,
    text: '#e6e6e6',
    mute: '#7a7f8a',
    normal: '#8ab4ff',
    warn: '#f5b041',
    crit: '#ff5c5c',
    glow: 0.0,
    node: 'circle',
    bracket: false,
    draw: {}
  },
  // 描き方ごと差し替えるテーマ（07・10・11 の描画は web/themes/ にある。hi＝明るい文字、acc2＝差し色）。橙・赤は注意・危険だけに使う
  space: {
    name: 'HUBBLE',
    bg: '#02040d',
    panel: '#050a1a',
    line: '#1b2c4e',
    grid: '#0a1328',
    text: '#e4f2ff',
    mute: '#7690b8',
    hi: '#dff4ff',
    acc2: '#b28cff',
    normal: '#8fd6ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.1,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  brain: {
    name: 'BRAIN',
    bg: '#07030f',
    panel: '#0e0720',
    line: '#2e1c50',
    grid: '#150b2a',
    text: '#f1e6ff',
    mute: '#8c7ab4',
    hi: '#f1e6ff',
    acc2: '#5fe3ff',
    normal: '#c9a2ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.2,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  cockpit: {
    name: 'COCKPIT',
    bg: '#030807',
    panel: '#0a1213',
    line: '#1e3532',
    grid: '#0b1716',
    text: '#f4ecd6',
    mute: '#9c8f68',
    hi: '#f4ecd6',
    acc2: '#59c8ff',
    normal: '#ead39a',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'square',
    bracket: true,
    draw: {}
  },
  // 2026-11-29 追加（作者の見本画像）。セフィロトの基本色は淡い金（白寄り。注意の橙と紛れないように）、花は藤色寄りの桃色（危険の赤と紛れないように）
  sefirot: {
    name: 'SEFIROT',
    bg: '#04061a',
    panel: '#070b26',
    line: '#2a2f66',
    grid: '#0c1030',
    text: '#f3efff',
    mute: '#8a8fc4',
    hi: '#fff8e6',
    acc2: '#8fd0ff',
    normal: '#f4e8c8',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.2,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  flower: {
    name: 'FLOWER',
    bg: '#0f0619',
    panel: '#180a28',
    line: '#4a2a5e',
    grid: '#1b0d2c',
    text: '#fff0fa',
    mute: '#b08cc4',
    hi: '#fff0fa',
    acc2: '#7fe0ff',
    normal: '#e9a6ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.2,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  // 2026-11-29 夜 追加の5テーマ（作者の見本画像）。真鍮は淡くして注意の橙と、紅葉の赤は使わずに危険の赤と紛れないようにした
  clockwork: {
    name: 'CLOCKWORK',
    bg: '#070a12',
    panel: '#0c1018',
    line: '#3a3424',
    grid: '#11141c',
    text: '#f3ead2',
    mute: '#9a917a',
    hi: '#fff6dc',
    acc2: '#8ff0ea',
    normal: '#e9d9a6',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'square',
    bracket: true,
    draw: {}
  },
  abyss: {
    name: 'ABYSS',
    bg: '#010a12',
    panel: '#03141f',
    line: '#0f3a48',
    grid: '#04202c',
    text: '#e0fffb',
    mute: '#5fa0a8',
    hi: '#e8fffc',
    acc2: '#b8a6ff',
    normal: '#6ff2e2',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.3,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  bionet: {
    name: 'BIONET',
    bg: '#04030d',
    panel: '#0a0820',
    line: '#2c2a66',
    grid: '#0e0c28',
    text: '#ece8ff',
    mute: '#8a86c4',
    hi: '#f0ecff',
    acc2: '#e9a8ff',
    normal: '#a3b4ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.2,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  rain: {
    name: 'GROTTO',
    noScan: true,
    bg: '#04080e',
    panel: '#08101a',
    line: '#1e3448',
    grid: '#0a1520',
    text: '#e8f2ff',
    mute: '#7f98b0',
    hi: '#eef6ff',
    acc2: '#c9bcff',
    normal: '#9fd4ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-11-29 雨の水面（ZEN の代わりの静かなテーマ）→ 同日、地底湖に描き直し
  fairy: {
    name: 'FAIRY',
    bg: '#02060b',
    panel: '#050b12',
    line: '#1f3a4c',
    grid: '#0a1822',
    text: '#e8f6ff',
    mute: '#8aa4b8',
    hi: '#f4f8ff',
    acc2: '#c59cff',
    normal: '#9fe0ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.2,
    node: 'circle',
    bracket: true,
    draw: {}
  },
  aurora: {
    name: 'AURORA',
    noScan: true,
    bg: '#02040c',
    panel: '#050a18',
    line: '#173a48',
    grid: '#08141f',
    text: '#e6fff6',
    mute: '#76a8a0',
    hi: '#effff9',
    acc2: '#c9bcff',
    normal: '#7dffc4',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.1,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-11-29 夜空いっぱいのオーロラ（陸地なし）
  frost: {
    name: 'FROST',
    noScan: true,
    bg: '#030814',
    panel: '#071022',
    line: '#1d3a56',
    grid: '#0a1626',
    text: '#eef8ff',
    mute: '#86a4c0',
    hi: '#f6fbff',
    acc2: '#cbbcff',
    normal: '#bfe6ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-11-30 霜の結晶（暗い窓ガラスに育つ霜）
  voyager: {
    name: 'VOYAGER',
    bg: '#02040b',
    panel: '#060a16',
    line: '#1c2a44',
    grid: '#08101e',
    text: '#eef3ff',
    mute: '#8a9abc',
    hi: '#f5f8ff',
    acc2: '#c9bcff',
    normal: '#cfe0ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-11-30 深宇宙を進む探査機
  firefly: {
    name: 'FIREFLY',
    noScan: true,
    bg: '#010407',
    panel: '#04100f',
    line: '#1d3a32',
    grid: '#06120f',
    text: '#eaffe0',
    mute: '#8aa898',
    hi: '#f2ffe8',
    acc2: '#d8f5b0',
    normal: '#bfff78',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.1,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-11-30 森の中の小さな池の蛍
  campfire: {
    name: 'CAMPFIRE',
    noScan: true,
    bg: '#040304',
    panel: '#0c0907',
    line: '#3a2a20',
    grid: '#100c0a',
    text: '#f5ead8',
    mute: '#a89580',
    hi: '#fff6e8',
    acc2: '#d8e2f5',
    normal: '#f3e2c0',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 0.9,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-11-30 夜の河原の焚き火
  japan: {
    name: 'JAPAN',
    noScan: true,
    bg: '#060504',
    panel: '#0d0a07',
    line: '#3a2c1e',
    grid: '#110d09',
    text: '#f3ead9',
    mute: '#a8957c',
    hi: '#fff7ea',
    acc2: '#cfe0b8',
    normal: '#f3e2c0',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 0.9,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-12-02 暗い和室の丸窓と紅葉
  planetx: {
    name: 'PLANET X',
    noScan: true,
    bg: '#0a0f14',
    panel: '#0f161d',
    line: '#2e4352',
    grid: '#0f181f',
    text: '#e6eef3',
    mute: '#98abb8',
    hi: '#f4f8fb',
    acc2: '#a8e4ff',
    normal: '#b6cede',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-12-03 見知らぬ星の浮島と青紫の川 → 2026-12-06 月夜の湖の浮島（色も月明かりの青灰に）
  hanabi: {
    name: 'HANABI',
    noScan: true,
    bg: '#030202',
    panel: '#0b0705',
    line: '#3a2418',
    grid: '#0f0a07',
    text: '#f6e6d4',
    mute: '#a89078',
    hi: '#fff4e6',
    acc2: '#ffd9a8',
    normal: '#f2cfa0',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-12-04 闇夜の線香花火
  moon: {
    name: 'MOON',
    noScan: true,
    bg: '#02040a',
    panel: '#070b16',
    line: '#26324c',
    grid: '#0a1020',
    text: '#e8eefc',
    mute: '#94a2c2',
    hi: '#f6f8ff',
    acc2: '#cfdcff',
    normal: '#bcd0ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 0.9,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-12-04 今夜の空の月とプロセスの星
  shuttle2: {
    name: 'SHUTTLE',
    noScan: true,
    bg: '#020309',
    panel: '#070912',
    line: '#2a3042',
    grid: '#0b0e1a',
    text: '#f1ece2',
    mute: '#9a958a',
    hi: '#f8f5ee',
    acc2: '#8fc4ff',
    normal: '#e9e2d0',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 0.9,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-12-11 夜の発射台の動画のコマ（整備塔の開閉は動画をそのまま流す）
  spectrum: {
    name: 'SPECTRUM',
    noScan: true,
    bg: '#04050c',
    panel: '#090a18',
    line: '#2c2c4a',
    grid: '#0c0c1c',
    text: '#eeeaff',
    mute: '#9a96b8',
    hi: '#f6f4ff',
    acc2: '#c9c2ff',
    normal: '#d8d0ff',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 0.9,
    node: 'circle',
    bracket: true,
    draw: {}
  }, // 2026-12-18 1つの景色を紫外線〜マイクロ波で見た姿
  steamclock: {
    name: 'STEAM CLOCK',
    bg: '#0d0904',
    panel: '#140e07',
    line: '#3a3424',
    grid: '#16100a',
    text: '#f3ead2',
    mute: '#9a917a',
    hi: '#fff6dc',
    acc2: '#8ff0ea',
    normal: '#e9d9a6',
    warn: '#ffb347',
    crit: '#ff4d5e',
    glow: 1.0,
    node: 'square',
    bracket: true,
    draw: {}
  } // 2026-12-24 下から見上げる斜めの蒸気時計（design/steamclock）
};
export const FONTS = ['Consolas', 'Cascadia Mono', 'BIZ UDGothic', 'Meiryo', 'Yu Gothic UI', 'Courier New', 'Segoe UI'];

/* 既定の配置（24列 × 36行で、ちょうど1画面）。v3 の並びをなぞる。m があるものは統合 */
export const DEFAULT_LAYOUT = [
  { i: '01', x: 0, y: 0, w: 5, h: 5 },
  { i: '02', x: 0, y: 5, w: 5, h: 3 },
  { i: '03', x: 0, y: 8, w: 5, h: 5 },
  { i: '04', x: 0, y: 13, w: 5, h: 4 },
  { i: '05', x: 0, y: 17, w: 5, h: 4 },
  { i: '06', x: 0, y: 21, w: 5, h: 7 },
  { i: '07', x: 5, y: 0, w: 9, h: 25 },
  { i: '08', x: 5, y: 25, w: 4, h: 3 },
  { i: '09', x: 9, y: 25, w: 5, h: 3 },
  { i: '19', x: 14, y: 0, w: 5, h: 5 },
  { i: '20', x: 14, y: 5, w: 5, h: 3 },
  { i: '21', x: 14, y: 8, w: 5, h: 4 },
  { i: '22', x: 14, y: 12, w: 5, h: 4 },
  { i: '23', x: 14, y: 16, w: 5, h: 4 },
  { i: 'b-small', m: ['24', '25'], x: 14, y: 20, w: 5, h: 3 },
  { i: '26', x: 14, y: 23, w: 5, h: 5 },
  { i: '10', x: 19, y: 0, w: 5, h: 10 },
  { i: '27', x: 19, y: 10, w: 5, h: 4 },
  { i: '11', x: 19, y: 14, w: 5, h: 4 },
  { i: '12', x: 19, y: 18, w: 5, h: 10 },
  { i: '13', x: 0, y: 28, w: 8, h: 7 },
  { i: '16', x: 8, y: 28, w: 5, h: 7 },
  { i: '17', x: 13, y: 28, w: 5, h: 7 },
  { i: '14', x: 18, y: 28, w: 6, h: 7 },
  { i: '15', x: 0, y: 35, w: 24, h: 1 },
  // v4.1 で追加（1画面目の下。スクロールすると見える）
  { i: '28', x: 0, y: 36, w: 8, h: 8 },
  { i: '29', x: 8, y: 36, w: 6, h: 8 },
  { i: '30', x: 14, y: 36, w: 5, h: 8 },
  { i: '31', x: 19, y: 36, w: 5, h: 8 },
  { i: '32', x: 0, y: 44, w: 8, h: 6 },
  { i: '33', x: 8, y: 44, w: 5, h: 6 },
  { i: '34', x: 13, y: 44, w: 5, h: 6 },
  { i: '37', x: 18, y: 44, w: 6, h: 6 },
  { i: '35', x: 0, y: 50, w: 6, h: 6 },
  { i: '36', x: 6, y: 50, w: 6, h: 6 },
  { i: '38', x: 12, y: 50, w: 6, h: 6 },
  // 段階1（2026-11-29）: 39 取り残し（推定）・40 長い期間の推移
  { i: '39', x: 18, y: 50, w: 6, h: 6 },
  { i: '40', x: 0, y: 56, w: 16, h: 9 },
  // 2026-11-30: 41 Claude Code の道具の使い方（会話記録から。実測）
  { i: '41', x: 16, y: 56, w: 8, h: 9 }
];
/* 前の版の保存データに無かった項目（ここに並べたもの）は、初回に既定の位置へ自動で出す */
export const ADDED_V41 = ['28', '29', '30', '31', '32', '33', '34', '35', '36', '37', '38', '39', '40', '41'];

const DEFAULTS = {
  theme: 'neon',
  font: 'Consolas',
  accentOn: false,
  accent: '#39d0ff',
  glow: 1,
  scanLv: 0.35,
  particles: true,
  pinSess: null, // 10・11・12・14・27 に映す会話（右クリックの「映す会話」。会話記録の _file。null＝いちばん最近動いた会話）
  standby: false, // 10 ORBIT に、動いていない子のモデルも「待機中」として出す（メニューの「待機中のエージェント」）
  bgRest: true,
  // VOYAGER の 07：星雲を普段は隠し、一つずつランダムな順で浮かべては消す（2026-12-11 作者。秒・0〜1。web/themes/voyager.js）
  fold: {}, // 隠しメニューの折りたためる節（data-fold の名前 → 開いていれば true。覚えていなければ、data-open の付いた節だけ開く）
  // HUBBLE の 07：空を流す速さ（度／秒）・写真のフェードイン（拡大）／表示／フェードアウト（縮小）・次の星雲までの間隔（秒）（2026-12-14 作者。web/themes/hubble.js）
  hbNeb: { v: 2, drift: 0.2, fin: 6, hold: 40, fout: 6, gap: 20, cpu: true },
  vyNeb: { on: true, fin: 1.5, hold: 6, fout: 2, gapMin: 8, gapMax: 15, max: 1, alpha: 0.85, ring: false, cpu: false, big: true },
  views: {},
  win: {},
  opt: {},
  layout: clone(DEFAULT_LAYOUT),
  saved: {},
  orbitPos: {} // 10 ORBIT で動かした子の位置 { テーマ: { モデル名: [x, y]（窓に対する割合 0〜1） } }（web/core/orbitdrag.js）
};
export const KEY = 'kiyo-observatory-v4';
const KEY_V3 = 'kiyo-observatory-v3';
const CARRY = ['theme', 'font', 'accentOn', 'accent', 'glow', 'scan', 'particles']; // v3 から引き継ぐもの（scan＝旧の入/切は下で scanLv に直す）

export const CFG = clone(DEFAULTS);
export let migratedFromV3 = false;
try {
  const v4 = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (v4 && typeof v4 === 'object') Object.assign(CFG, v4);
  else {
    const v3 = JSON.parse(localStorage.getItem(KEY_V3) || 'null');
    if (v3 && typeof v3 === 'object') {
      for (const k of CARRY) if (k in v3) CFG[k] = v3[k];
      if (v3.views && typeof v3.views === 'object') CFG.views = { ...v3.views };
      migratedFromV3 = true;
    }
  }
} catch (_) {}
if ('scan' in CFG) {
  CFG.scanLv = CFG.scan ? 0.35 : 0;
  delete CFG.scan;
} // 旧版の走査線（入/切）を強さへ
if (typeof CFG.scanLv !== 'number' || !(CFG.scanLv >= 0)) CFG.scanLv = 0.35;
CFG.glow = Math.min(3, Math.max(0, +CFG.glow || 0));
for (const k of ['views', 'win', 'saved', 'opt', 'orbitPos', 'fold'])
  if (!CFG[k] || typeof CFG[k] !== 'object' || Array.isArray(CFG[k])) CFG[k] = {};
CFG.vyNeb = { ...DEFAULTS.vyNeb, ...(CFG.vyNeb && typeof CFG.vyNeb === 'object' ? CFG.vyNeb : {}) }; // 後から足した値も既定で埋める
// 12-14 にフェードの意味が変わった（拡大・縮小の時間になった）ので、版の違う前の値は使わない
CFG.hbNeb = { ...DEFAULTS.hbNeb, ...(CFG.hbNeb && typeof CFG.hbNeb === 'object' && CFG.hbNeb.v === DEFAULTS.hbNeb.v ? CFG.hbNeb : {}) };
CFG.vyNeb.on = CFG.vyNeb.big = true; // 2026-12-13 「浮かべる」「へびつかい座と同じ大きさ」はメニューから外し、いつもオン（前に切った設定が残っていても戻す）
if (!Array.isArray(CFG.layout)) CFG.layout = clone(DEFAULT_LAYOUT);
// 2026-12-02 BLOOM を FAIRY に置き換えた。テーマを移し、BLOOM の 10 で動かした子の位置（絵が違うので使えない）は消して、一度だけ保存し直す
if (CFG.theme === 'bloom' || 'bloom' in CFG.orbitPos) {
  if (CFG.theme === 'bloom') CFG.theme = 'fairy';
  delete CFG.orbitPos.bloom;
  save();
}
// 2026-12-18 LOOM・SCORE・旧 SHUTTLE を消し、SHUTTLE 2 を SHUTTLE と呼ぶことにした（中の名前は shuttle2 のまま）。旧 SHUTTLE を選んでいた人は新しい SHUTTLE へ
if (CFG.theme === 'shuttle') CFG.theme = 'shuttle2';
if (!THEMES[CFG.theme]) CFG.theme = 'neon';

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(CFG));
  } catch (_) {}
}
/* 名前を付けた配置（saved）と「見たことのある項目」（known）と言語（lang。消すとメニューと画面の言葉が混ざる）は残す。known を消すと、閉じた新項目が再読み込みで勝手に戻るため */
export function resetAll() {
  const { saved, known, lang } = CFG;
  for (const k of Object.keys(CFG)) delete CFG[k];
  Object.assign(CFG, clone(DEFAULTS), { saved, known }, lang ? { lang } : {});
  save();
}
export const TH = () => THEMES[CFG.theme] || THEMES.neon;
export const FONT = () => `'${CFG.font}','Consolas','Yu Gothic UI','Meiryo','BIZ UDGothic',monospace`;
/* FS.k: いま描いているウィンドウの文字の倍率（右クリック →「文字の大きさ」）。ウィンドウ以外（ヘッダー）では 1 */
export const FS = { k: 1 };
/* 画面の広さに合わせた文字の倍率。1920×1080 の画面のふつうのブラウザの窓（中身 1920×約940）を 1 とし、狭い画面（例: 125% 拡大のノートPC＝1536×864 → 0.8）では
   ウィンドウと一緒に文字も縮めて、重ならないようにする。広い画面では大きくしない（最大 1、最小 0.6） */
export const viewK = () => Math.max(0.6, Math.min(1, innerWidth / 1920, innerHeight / 940));
export const F = (px, bold) => `${bold ? 'bold ' : ''}${Math.round(px * FS.k * 10) / 10}px ${FONT()}`;

/* 光の強さ。つまみ（0〜3）を、テーマの光の量にかけた「ぼかしの倍率」に直す。
   1 まではテーマの光を 0→そのまま、1 を超えると急に強くなる（光の無いテーマでも効く） */
export function glowK() {
  if (PREVIEW.k === 'glow') return 3.2 * (0.5 - 0.5 * Math.cos((performance.now() / 1000 - PREVIEW.t0) * 2.4)); // ホバー中は 0 ↔ 強 を行き来して、効く場所を見せる
  const v = CFG.glow,
    base = TH().glow;
  if (v <= 1) return base * Math.pow(v, 1.6);
  const x = v - 1;
  return base + x * 0.9 + x * x * 1.1 + (base ? 0 : x * 0.3);
}
/* 設定メニューの行にマウスを乗せている間、その設定が効く場所を光らせる（side.js が入れる） */
export const PREVIEW = { k: null, t0: 0 };
