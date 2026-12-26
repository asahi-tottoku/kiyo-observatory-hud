/* FLOWER の 07「虫の図鑑」（飾り）。作者の案（2026-12-21）: 下の「虫」のボタンで虫の名前を出し（ふだんは畳んで、花や輪を隠さない。12-23）、名前を押すと、その虫をいろいろな向きから見た絵と
   名前・特徴の札を空の所に出す。どこにいるかは出さず、見た人が野原で探す。もう一度押すと閉じる。
   絵は tools/flower_zukan_cut.py の zukan.webp（9 段×3 列の丸いのぞき窓。段の順は ZUKAN と同じ）。
   特徴は、この野原の虫の動き（flower.js）と食い違わないことだけを書く（季節は言い切らない。野原は季節の混ざった絵なので） */
import { loadFor } from '../core/themeload.js';
import { t as tr, lang } from '../core/i18n.js';
import { fnt } from './kit.js';

const ZK = { cell: 200 }; // tools/flower_zukan_cut.py の CELL と同じ値
let IMG = null,
  BAD = false;
if (typeof Image !== 'undefined') {
  const im = new Image();
  im.onload = () => (IMG = im);
  im.onerror = () => (BAD = true);
  loadFor('flower', im, new URL('./flower/zukan.webp', import.meta.url).href);
}

export const ZUKAN = [
  {
    name: 'テントウムシ',
    sub: 'ナナホシテントウ・体長 約 7mm',
    views: ['歩く', '前の羽を開く', '飛ぶ'],
    facts: [
      '赤い前の羽に、黒い星が 7 つ。飛ぶときは前の羽を持ち上げ、下にたたんだ薄い羽を広げる。',
      '茎を上へ上へと登り、てっぺんまで来ると飛び立つ。',
      '幼虫も親も、草の汁を吸うアブラムシを食べる。'
    ],
    note: 'ときどき姿を見せます'
  },
  {
    name: 'アゲハチョウ',
    sub: '羽を広げて 約 8〜10cm',
    views: ['とまる', '羽を開く', '横から'],
    facts: [
      '黄色い羽に黒いすじ。後ろの羽には青い点の列と赤い目玉もよう、尾のような出っぱり。',
      '大きな羽でゆったりとはばたき、ひらひらと飛ぶ。',
      '花にとまっても羽を細かくふるわせながら、長い口で蜜を吸う。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: 'クマバチ',
    sub: 'キムネクマバチ・体長 約 2.3cm',
    views: ['とまる', '飛ぶ', 'はばたく'],
    facts: [
      '黒く丸い体に、胸だけ黄色いふさふさの毛。',
      '空中の一か所に浮かんで止まる（ホバリング）のが得意。ブーンと低い羽音。',
      '大きくて怖そうに見えるが、おとなしい。オスには針がない。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: 'ミツバチ',
    sub: '体長 約 1.2cm',
    views: ['蜜を集める', '正面', '背中'],
    facts: [
      '花の真ん中に頭を入れて蜜を吸う。体に付いた花粉は後ろ脚に丸めて「花粉だんご」にする。',
      '花から花へ渡り、蜜と花粉を巣へ運ぶ。',
      '何万匹もの仲間と、一つの巣で暮らす。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: 'モンシロチョウ',
    sub: '羽を広げて 約 5cm',
    views: ['横から', '花にとまる'],
    facts: [
      '白い羽。前の羽に黒い点が 2 つ。',
      '花にとまると羽を立てて閉じ、ときどきゆっくり開け閉めする。',
      '幼虫（青虫）は、キャベツや菜の花の仲間の葉を食べる。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: '赤とんぼ',
    sub: 'アカネの仲間・体長 約 4cm',
    views: ['草にとまる', '羽を上げる', '羽を下げる'],
    facts: [
      '透きとおった 4 枚の羽を別々に動かし、すっと進んだり空中で止まったりする。',
      '草の先が好きで、見晴らしのよい所にとまっては、小さな虫をねらって飛び立つ。',
      '幼虫（ヤゴ）は水の中で育つ。赤くなるのは、おもに大人になったオス。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: 'ベニシジミ',
    sub: '羽を広げて 約 3cm',
    views: ['花にとまる', '羽を開く', '飛ぶ'],
    facts: [
      '前の羽は明るい朱色に黒い点。羽を閉じると、後ろの羽の裏は灰色がかった茶色。',
      '小さな羽を細かくはばたかせ、花から花へすばやく飛ぶ。',
      '花の上で羽を半分開いたり、いっぱいに広げて日なたぼっこをしたりする。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: 'オオスカシバ',
    sub: 'スズメガの仲間・羽を広げて 約 6cm',
    views: ['蜜を吸う', '羽を上げる', '羽を下げる'],
    facts: [
      'ハチドリのように見えるガの仲間。羽は透きとおり、うぐいす色の体に赤い帯。',
      '花にはとまらず、空中に浮かんだまま、長い口をのばして蜜を吸う。',
      '羽化したばかりの羽には白い粉（りん粉）があり、はばたくと落ちて透明になる。'
    ],
    note: 'この野原のどこかにいます'
  },
  {
    name: 'キイトトンボ',
    sub: 'イトトンボの仲間・体長 約 4cm',
    views: ['茎につかまる', '羽を上げる', '羽を下げる'],
    facts: [
      '糸のように細い、あざやかな黄色の体。目と胸は黄緑色。',
      '草のあいだを、低くゆっくりと飛ぶ。',
      '赤とんぼと違い、とまるときは羽を背中で閉じて、草の茎につかまる。'
    ],
    note: 'この野原のどこかにいます'
  }
];

const zk = { sel: -1, shown: -1, a: 0, menu: false };
const NARROW = { ja: 530, en: 640 }, // 窓（canvas）の幅がこれより狭いと（1 段に 5 つの名前が並びきらない）、名前は「虫」の上へ縦に積む
  ROW = 4; // 広い窓では 2 段。下の段は「虫」の右に 4 つ、上の段に残りの 5 つ
const narrow = cv => cv.clientWidth < NARROW[lang()];

/* 07 のボタン: 「虫」と、それを押したときだけ出る虫の名前 9 つ */
const actMenu = {
  label: () => (zk.menu ? '🐞 虫 ▾' : '🐞 虫'),
  title: '野原にいる虫の名前を出す（押すと、その虫の図鑑が開く）',
  cls: 'cool',
  busy: () => false,
  run: () => {
    zk.menu = !zk.menu;
    if (!zk.menu) zk.sel = -1;
  }
};
export const actZukan = [
  actMenu,
  ...ZUKAN.map((z, i) => ({
    label: () => z.name,
    title: 'この虫の図鑑を開く（もう一度押すと閉じる）。どこにいるかは野原で探してみてください',
    get cls() {
      return zk.sel === i ? 'cool on' : 'cool';
    },
    hide: () => !zk.menu,
    above: cv => narrow(cv), // 細い窓では「虫」のボタンの上へ縦に積む
    wrap: () => i === ROW,
    busy: () => false,
    run: () => {
      zk.sel = zk.sel === i ? -1 : i;
    }
  }))
];

/* 文を幅 mw に折り返す（日本語は 1 文字ずつ、英語は語ごと） */
function wrap(s, mw) {
  const words = /[぀-ヿ一-鿿]/.test(s) ? [...s] : s.split(/(?<= )/),
    out = [];
  let line = '';
  for (const c of words) {
    if (line && ctx2.measureText(line + c).width > mw) {
      out.push(line.trimEnd());
      line = c.trimStart();
    } else line += c;
  }
  if (line) out.push(line.trimEnd());
  // 行頭に句読点が来たら前の行へ戻す
  for (let i = 1; i < out.length; i++)
    if (/^[、。）」]/.test(out[i])) {
      out[i - 1] += out[i][0];
      out[i] = out[i].slice(1);
    }
  return out.filter(l => l);
}
let ctx2 = null;

/* 札を描く。ctx＝07 の canvas、top＝凡例の下、avoid＝重ねたくない箱 [x0, y0, x1, y1]（CPU の数字） */
export function drawZukan(ctx, w, h, dt, top, avoid) {
  if (zk.sel >= 0) zk.shown = zk.sel;
  zk.a += ((zk.sel >= 0 ? 1 : 0) - zk.a) * (1 - Math.exp(-dt / 0.12));
  if (zk.sel < 0 && zk.a < 0.02) {
    zk.a = 0;
    zk.shown = -1;
  }
  if (zk.shown < 0 || (!IMG && !BAD)) return;
  const Z = ZUKAN[zk.shown];
  ctx2 = ctx;
  const k = Math.max(0.75, Math.min(1.25, Math.min(w / 620, h / 600))),
    pad = 14 * k,
    cw = Math.min(w - 20, 480 * k),
    inner = cw - pad * 2,
    nv = Z.views.length,
    d = Math.min(104 * k, (inner - 12 * k * 2) / 3),
    gap = (inner - d * nv) / (nv + 1),
    // 文字の大きさ: 窓の文字の倍率（fnt が掛ける）に、広い窓では k を足す。T＝文字に合わせた間の 1 単位（実際の px）
    fk = Math.max(1, k),
    T = (fk * parseFloat(fnt(100))) / 100;
  ctx.save();
  // 高さを先に測る
  ctx.font = fnt(11.5 * fk);
  const facts = Z.facts.map(f => wrap(tr(f), inner - 12 * T)),
    lh = 15.5 * T,
    nl = facts.reduce((n, a) => n + a.length, 0),
    ch = pad + 30 * T + d + 21 * T + nl * lh + (facts.length - 1) * 4 * T + 19 * T + 4 * T + pad; // 下の y の進め方と同じ足し算
  // 置き場所: 凡例の下、真ん中より少し左。CPU の数字にかかるなら左へ寄せる
  let x0 = Math.round(w * 0.42 - cw / 2),
    y0 = Math.round(Math.max(top, 8));
  if (avoid && y0 < avoid[3] && y0 + ch > avoid[1] && x0 + cw > avoid[0] - 8) x0 = Math.round(avoid[0] - 8 - cw);
  const box = ctx.canvas.actBox,
    thin = narrow(ctx.canvas),
    low = box && !thin ? Math.min(h - 60 * k, box[1] - 6) : h - 60 * k, // ボタンの並び（2 段）の上まで
    left = box && thin && zk.menu && y0 + ch + 6 > box[1] ? box[2] + 6 : 10, // 細い窓で、縦に積んだ名前に届くときは、その右から
    fit = Math.max(0.3, Math.min(1, (low - 6) / ch, (w - 10 - left) / cw)); // 入りきらない窓では、札ごと縮める
  x0 = Math.max(left, Math.min(w - cw * fit - 10, x0));
  if (y0 + ch * fit > low) y0 = Math.max(6, Math.round(low - ch * fit)); // 下のボタンにかけない
  ctx.globalAlpha = zk.a;
  ctx.translate(x0, y0 + (1 - zk.a) * 6 * k);
  ctx.scale(fit, fit);
  ctx.translate(-x0, -y0);
  // 台紙（野原の札と同じクリーム色。飾りなので枠は細く淡い）
  ctx.beginPath();
  ctx.roundRect(x0, y0, cw, ch, 10 * k);
  ctx.fillStyle = 'rgba(250,246,230,.93)';
  ctx.shadowColor = 'rgba(40,34,20,.35)';
  ctx.shadowBlur = 14 * k;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(150,132,96,.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 名前と小見出し
  let y = y0 + pad + 16 * T;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = fnt(17 * fk, true);
  ctx.fillStyle = '#3a3247';
  const nm = tr(Z.name);
  ctx.fillText(nm, x0 + pad, y);
  const nw = ctx.measureText(nm).width;
  ctx.font = fnt(10.5 * fk);
  ctx.fillStyle = '#6a6076';
  ctx.fillText(tr(Z.sub), x0 + pad + nw + 10 * T, y);
  // 右上の小さな「×」の代わりの案内
  ctx.textAlign = 'right';
  ctx.font = fnt(9.5 * fk);
  ctx.fillStyle = '#8a8070';
  ctx.fillText(tr('もう一度押すと閉じる'), x0 + cw - pad, y0 + pad + 9 * T);
  y += 4 * T;
  ctx.fillStyle = 'rgba(150,132,96,.35)';
  ctx.fillRect(x0 + pad, y + 4 * T, inner, 1);
  y += 10 * T;
  // 向きごとの絵（丸いのぞき窓）と、その下の小さな説明
  ctx.textAlign = 'center';
  ctx.font = fnt(10 * fk);
  for (let i = 0; i < nv; i++) {
    const cx = x0 + pad + gap * (i + 1) + d * i;
    if (IMG) ctx.drawImage(IMG, i * ZK.cell, zk.shown * ZK.cell, ZK.cell, ZK.cell, cx, y, d, d);
    ctx.fillStyle = '#5a5066';
    ctx.fillText(tr(Z.views[i]), cx + d / 2, y + d + 13 * T);
  }
  y += d + 21 * T; // 絵の下の説明（d＋13T）の下から特徴の 1 行目
  // 特徴（・で始める）
  ctx.textAlign = 'left';
  ctx.font = fnt(11.5 * fk);
  ctx.fillStyle = '#3a3247';
  facts.forEach((ls, j) => {
    ls.forEach((l, i) => {
      y += lh;
      if (i === 0) ctx.fillText('・', x0 + pad - 2 * T, y);
      ctx.fillText(l, x0 + pad + 12 * T, y);
    });
    if (j < facts.length - 1) y += 4 * T;
  });
  // 探す手がかり（場所は書かない）
  y += 19 * T;
  ctx.font = fnt(10 * fk, true);
  ctx.fillStyle = '#7a8a50';
  ctx.fillText('🔍 ' + tr(Z.note) + tr('（絵は飾り）'), x0 + pad, y);
  ctx.restore();
}
