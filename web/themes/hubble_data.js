/* テーマ HUBBLE の星雲の表（2026-12-14 に各ページを読んで写した。事実の値。距離はページの値。らせん星雲だけ、ページの 2500 光年ではなく、ほかのページと同じ約 700 光年）。
   NEB＝写真のある星雲（① で中に入る。2026-12-14 夜に 10 個足して 27 個）。ra・de＝写真の中心（度）、fov＝写真の視野（横・縦。分角）、
     rot＝写真の中で天の北が上から左回りに何度か（esahubble.org の Orientation）、ly＝距離（光年）、credit＝写真のページの Credit そのまま。fact＝豆知識（各ページの説明から短く）。
   MARK＝写真の無い星雲（② ③ ④ に点と名前だけ置く。座標・距離は esahubble.org の各ページ）。
   空の写真・銀河の想像図のクレジットは SKY_CREDIT・GALAXY_CREDIT。使ってよい条件は CC BY 4.0（ESA/Hubble・ESO）と
   CC BY-SA 3.0 IGO（ESA/Gaia）。どれもクレジットを変えずに画面に出す。 */
const hms = (h, m, s) => (h + m / 60 + s / 3600) * 15,
  dms = (d, m, s) => Math.sign(d || -0.0) * (Math.abs(d) + m / 60 + s / 3600);

export const NEB = [
  {
    id: 'orion',
    name: 'オリオン大星雲',
    cat: 'M42',
    fact: '肉眼でも見える、いちばん近い大きな「星のゆりかご」。中心の 4 つの星（トラペジウム）が星雲を照らしている',
    ra: hms(5, 35, 9.73),
    de: dms(-5, 24, 50.32),
    fov: [30.03, 30.03],
    rot: 0,
    ly: 1400,
    file: 'orion.webp',
    credit: 'NASA, ESA, M. Robberto (STScI/ESA) and the Hubble Space Telescope Orion Treasury Project Team'
  },
  {
    id: 'eagle',
    name: 'わし星雲「創造の柱」',
    cat: 'M16',
    fact: '「創造の柱」はガスとちりの柱。いちばん高い柱は約 4 光年あり、中で新しい星が生まれている',
    ra: hms(18, 18, 52.72),
    de: dms(-13, 50, 21.97),
    fov: [4.53, 4.72],
    rot: 34.98,
    ly: 7000,
    file: 'eagle.webp',
    credit: 'NASA, ESA/Hubble and the Hubble Heritage Team'
  },
  {
    id: 'lagoon',
    name: 'ラグーン星雲',
    cat: 'M8',
    fact: '中心の重い星の強い光と風が、ガスを削って竜巻のような形を作っている。ハッブル 28 周年の記念写真',
    ra: hms(18, 3, 39.42),
    de: dms(-24, 22, 49.77),
    fov: [3.19, 4.02],
    rot: -45.12,
    ly: 4000,
    file: 'lagoon.webp',
    credit: 'NASA, ESA, STScI'
  },
  {
    id: 'veil',
    name: 'ベール星雲',
    cat: 'NGC 6960',
    fact: '約 1 万〜2 万年前に爆発した星（超新星）の残り。広がり続けるガスの波が、レースのような筋を描いている',
    ra: hms(20, 45, 42.62),
    de: dms(30, 57, 53.92),
    fov: [7.11, 4.74],
    rot: 137.66,
    ly: 2100,
    file: 'veil.webp',
    credit: 'NASA, ESA, Hubble Heritage Team'
  },
  {
    id: 'bubble',
    name: 'バブル星雲',
    cat: 'NGC 7635',
    fact: '太陽の約 45 倍の重い星の風がふくらませた泡。泡の差し渡しは約 7 光年。ハッブル 26 周年の記念写真',
    ra: hms(23, 20, 42.09),
    de: dms(61, 11, 28.39),
    fov: [5.19, 4.93],
    rot: 33.58,
    ly: 8000,
    file: 'bubble.webp',
    credit: 'NASA, ESA, Hubble Heritage Team'
  },
  {
    id: 'horsehead',
    name: '馬頭星雲',
    cat: 'Barnard 33',
    fact: '赤外線で撮った姿。ふつうの光では、黒い馬の頭のシルエットに見える。ハッブル 23 周年の記念写真',
    ra: hms(5, 41, 0.99),
    de: dms(-2, 27, 11.92),
    fov: [5.78, 6.04],
    rot: 103.0,
    ly: 1300,
    file: 'horsehead.webp',
    credit: 'NASA, ESA, and the Hubble Heritage Team (AURA / STScI)'
  },
  {
    id: 'crab',
    name: 'かに星雲',
    cat: 'M1',
    fact: '1054 年の超新星の残り。日本の『明月記』にも記録がある。中心では中性子星が 1 秒に約 30 回まわっている',
    ra: hms(5, 34, 32.53),
    de: dms(22, 0, 54.87),
    fov: [6.41, 6.41],
    rot: 0.0,
    ly: 6500,
    file: 'crab.webp',
    credit: 'NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA / Hubble)'
  },
  {
    id: 'cone',
    name: 'コーン星雲',
    cat: 'NGC 2264',
    fact: 'いっかくじゅう座の「星のゆりかご」NGC 2264 にある、円すい形のガスの柱。2002 年に入ったハッブルの新しいカメラ ACS の初めての写真のひとつ',
    ra: hms(6, 41, 12.38),
    de: dms(9, 25, 36.59),
    fov: [3.43, 2.58],
    rot: -4.2,
    ly: 3000,
    file: 'cone.webp',
    credit: 'NASA, Holland Ford (JHU), the ACS Science Team and ESA'
  },
  {
    id: 'rosette',
    name: 'バラ星雲',
    cat: 'NGC 2237',
    fact: 'バラの花のように見える大きな星雲の一部。ハッブル 35 周年（2025 年）の記念に公開された',
    ra: hms(6, 30, 41.95),
    de: dms(4, 59, 52.27),
    fov: [2.7, 2.65],
    rot: 159.0,
    ly: 5200,
    file: 'rosette.webp',
    credit: 'NASA, ESA, STScI'
  },
  {
    id: 'carina',
    name: 'カリーナ星雲',
    cat: 'NGC 3372',
    fact: '天の川でも指折りの大きく明るい星雲で、重い星イータ・カリーナがある。ハッブルのとても大きな写真のひとつ',
    ra: hms(10, 44, 28.8),
    de: dms(-59, 35, 47.49),
    fov: [24.6, 11.92],
    rot: -50.3,
    ly: 7500,
    file: 'carina.webp',
    credit: 'NASA, ESA, N. Smith (University of California, Berkeley), and The Hubble Heritage Team (STScI/AURA)'
  },
  {
    id: 'butterfly',
    name: 'バタフライ星雲',
    cat: 'NGC 6302',
    fact: '一生を終えようとする星が吐き出したガスの翼。中心の星の表面は 20 万℃をこえる',
    ra: hms(17, 13, 43.76),
    de: dms(-37, 6, 12.51),
    fov: [2.35, 2.74],
    rot: -128.4,
    ly: 4000,
    file: 'butterfly.webp',
    credit: 'NASA, ESA and the Hubble SM4 ERO Team'
  },
  {
    id: 'trifid',
    name: '三裂星雲',
    cat: 'M20',
    fact: '暗いちりの筋で 3 つに分かれて見えるので「三裂」。赤く光るガスと、青く光を返すちりがとなり合う',
    ra: hms(18, 2, 28.65),
    de: dms(-23, 4, 27.03),
    fov: [2.69, 2.6],
    rot: 44.9,
    ly: 5000,
    file: 'trifid.webp',
    credit: 'NASA, ESA, STScI. Image processing: J. DePasquale (STScI)'
  },
  {
    id: 'omega',
    name: 'オメガ星雲',
    cat: 'M17',
    fact: '形がギリシャ文字の Ω や白鳥に見えるので、オメガ星雲・白鳥星雲と呼ばれる',
    ra: hms(18, 20, 47.34),
    de: dms(-16, 9, 20.44),
    fov: [1.79, 1.46],
    rot: 177.6,
    ly: 5500,
    file: 'omega.webp',
    credit: 'European Space Agency, NASA, and J. Hester (Arizona State University)'
  },
  {
    id: 'ring',
    name: 'リング星雲',
    cat: 'M57',
    fact: '一生を終えた星が吐き出したガスの輪。ドーナツではなく、ラグビーボールのような形を端から見ている',
    ra: hms(18, 53, 35.21),
    de: dms(33, 1, 44.13),
    fov: [2.1, 2.1],
    rot: 11.7,
    ly: 2500,
    file: 'ring.webp',
    credit: 'NASA, ESA, and C. Robert O’Dell (Vanderbilt University).'
  },
  {
    id: 'helix',
    name: 'らせん星雲',
    cat: 'NGC 7293',
    fact: 'いちばん近い惑星状星雲のひとつで、見かけは満月に近い大きさ。「神の目」とも呼ばれる',
    ra: hms(22, 29, 39.82),
    de: dms(-20, 50, 19.81),
    fov: [26.64, 26.64],
    rot: 0.4,
    ly: 700,
    file: 'helix.webp',
    credit: 'NASA, NOAO, ESA, the Hubble Helix Nebula Team, M. Meixner (STScI), and T.A. Rector (NRAO).'
  },
  {
    id: 'casa',
    name: 'カシオペヤ座A',
    cat: 'Cas A',
    fact: '天の川でいちばん新しい超新星の残りのひとつ。爆発の光が地球に届いたのは約 340 年前',
    ra: hms(23, 23, 26.1),
    de: dms(58, 48, 53.52),
    fov: [8.55, 6.15],
    rot: 0.4,
    ly: 11000,
    file: 'casa.webp',
    credit:
      'NASA, ESA, and the Hubble Heritage (STScI / AURA)- ESA / Hubble Collaboration. Acknowledgement: Robert A. Fesen (Dartmouth College, USA) and James Long (ESA/Hubble)'
  },
  {
    id: 'catseye',
    name: 'キャッツアイ星雲',
    cat: 'NGC 6543',
    fact: '少なくとも 11 の殻が重なった、とても入り組んだ形の惑星状星雲',
    ra: hms(17, 58, 33.26),
    de: dms(66, 37, 58.15),
    fov: [1.17, 1.17],
    rot: 144.6,
    ly: 3000,
    file: 'catseye.webp',
    credit: 'ESA, NASA, HEIC and The Hubble Heritage Team (STScI / AURA)'
  },
  // 2026-12-14 夜に足した 10 個（同じく各ページから。卵星雲と猫の頭星雲はページに距離が無いので、卵星雲は広く使われる約 3000 光年、
  //   猫の頭星雲は、ある場所（りゅうこつ座の大星雲の中）の距離 7500 光年）
  {
    id: 'egg',
    name: '卵星雲',
    cat: 'CRL 2688',
    fact: '太陽のような星が、惑星状星雲になる手前の姿。ちりの殻のすきまから、中の星の光が 4 本の筋になって漏れている',
    ra: hms(21, 2, 18.61),
    de: dms(36, 41, 36.42),
    fov: [1.1, 1.03],
    rot: 45.0,
    ly: 3000,
    file: 'egg.webp',
    credit: 'ESA/Hubble & NASA, B. Balick (University of Washington)'
  },
  {
    id: 'm76',
    name: '小亜鈴状星雲',
    cat: 'M76',
    fact: '死にゆく星が吐き出したガスの環を、真横から見た姿。両側に泡のようなふくらみがある。ハッブル 34 周年の記念写真',
    ra: hms(1, 42, 19.75),
    de: dms(51, 34, 30.86),
    fov: [5.01, 3.16],
    rot: -19.1,
    ly: 3400,
    file: 'm76.webp',
    credit: 'NASA, ESA, STScI, A. Pagan (STScI)'
  },
  {
    id: 'ngc2899',
    name: 'NGC 2899',
    cat: 'NGC 2899',
    fact: '中心の白色矮星は約 2 万 2000 ℃。ガスが両側へ噴き出した、蛾のような形の惑星状星雲',
    ra: hms(9, 27, 3.86),
    de: dms(-56, 6, 16.03),
    fov: [2.58, 2.57],
    rot: -4.0,
    ly: 4500,
    file: 'ngc2899.webp',
    credit: 'NASA, ESA, STScI'
  },
  {
    id: 'ngc1333',
    name: 'NGC 1333',
    cat: 'NGC 1333',
    fact: '数百の生まれたての星を包む、ちりの雲。黒い所は空っぽではなく、ちりで隠れている。ハッブル 33 周年の記念写真',
    ra: hms(3, 29, 9.74),
    de: dms(31, 22, 25.89),
    fov: [4.93, 7.51],
    rot: -33.9,
    ly: 960,
    file: 'ngc1333.webp',
    credit: 'NASA, ESA, STScI'
  },
  {
    id: 'monkey',
    name: 'モンキー星雲',
    cat: 'NGC 2174',
    fact: '若い星の光に照らされたガスとちりの一部を、赤外線で撮った。ハッブル 24 周年の記念写真',
    ra: hms(6, 9, 9.88),
    de: dms(20, 27, 32.65),
    fov: [3.97, 3.97],
    rot: -145.1,
    ly: 6500,
    file: 'monkey.webp',
    credit: 'NASA, ESA, and the Hubble Heritage Team (STScI/AURA)'
  },
  {
    id: 'westerlund',
    name: 'ウェスタールンド 2',
    cat: 'Gum 29',
    fact: '約 3000 個の星が集まった若い星団と、それを包む星のゆりかご。ハッブル 25 周年の記念写真',
    ra: hms(10, 24, 6.5),
    de: dms(-57, 45, 48.42),
    fov: [7.44, 5.57],
    rot: 8.8,
    ly: 20000,
    file: 'westerlund.webp',
    credit: 'NASA, ESA, the Hubble Heritage Team (STScI/AURA), A. Nota (ESA/STScI), and the Westerlund 2 Science Team'
  },
  {
    id: 'ngc3603',
    name: 'NGC 3603',
    cat: 'NGC 3603',
    fact: '天の川でとびきり重い若い星団のひとつ。約 100 万年前にいっせいに生まれた青く熱い星が、ガスに大きな空洞を掘っている',
    ra: hms(11, 15, 8.61),
    de: dms(-61, 15, 44.76),
    fov: [3.24, 3.26],
    rot: 61.6,
    ly: 20000,
    file: 'ngc3603.webp',
    credit: 'NASA, ESA and the Hubble Heritage (STScI/AURA)-ESA/Hubble Collaboration'
  },
  {
    id: 'redrect',
    name: '赤い四角形星雲',
    cat: 'HD 44179',
    fact: '地上の望遠鏡では赤い四角に見える。ハッブルで見ると、はしごのような段が重なっていた',
    ra: hms(6, 19, 58.24),
    de: dms(-10, 38, 14.52),
    fov: [0.52, 0.4],
    rot: -120.0,
    ly: 2300,
    file: 'redrect.webp',
    credit: 'NASA/ESA, Hans Van Winckel (Catholic University of Leuven, Belgium) and Martin Cohen (University of California, USA)'
  },
  {
    id: 'hourglass',
    name: '砂時計星雲',
    cat: 'MyCn 18',
    fact: '太陽のような星が一生の終わりに吐き出したガスが、砂時計の形に広がった若い惑星状星雲',
    ra: hms(13, 39, 35.12),
    de: dms(-67, 22, 52.14),
    fov: [0.41, 0.41],
    rot: -155.4,
    ly: 8000,
    file: 'hourglass.webp',
    credit: 'Raghvendra Sahai and John Trauger (JPL), the WFPC2 science team, and NASA/ESA'
  },
  {
    id: 'cathead',
    name: '猫の頭星雲',
    cat: 'Carina',
    fact: 'ちりでできた暗い柱。赤く光る「目」は、ちりに埋もれた若い星かもしれない',
    ra: hms(10, 45, 59.82),
    de: dms(-60, 6, 24.07),
    fov: [2.36, 3.48],
    rot: -6.5,
    ly: 7500,
    file: 'cathead.webp',
    credit: 'NASA, ESA, STScI. Image Processing: J. Depasquale (STScI).'
  }
];

/* 惑星と月（位置は hubble_planets.js が日時から計算する）。写真はハッブルが撮ったもの（year＝撮った年）。
   km＝写真の円盤の直径（km。土星は輪をよけて縦に測るので極の直径）、disc＝写真の中の円盤の直径（画素。tools/hubble_cut.py が測る）、
   size＝写真の大きさ（画素）。月は全体を一度に写せないので、写真はアリスタルコス台地（月の西寄り、北緯 23.7°・西経 47.4°）の一部。
   月の写真の幅は約 83 km（ページの「1 画素 50〜100 m」と、直径約 40 km のクレーターの写り方から見積もった） */
export const BODY = [
  {
    id: 'moon',
    name: '月',
    km: 3474.8,
    photoKm: [83, 95.6],
    sel: [23.7, -47.4],
    size: [1720, 1982],
    year: 2005,
    file: 'moon.webp',
    fact: 'ハッブルは視野が狭く、月全体を一度に写せない。これは月の一部で、左下の大きな穴が直径約 40 km のアリスタルコス・クレーター',
    credit: 'NASA, ESA and J. Garvin (NASA/GSFC)'
  },
  {
    id: 'mars',
    name: '火星',
    km: 6792,
    disc: 581,
    size: [880, 882],
    year: 2018,
    file: 'mars.webp',
    fact: '火星全体を砂嵐が覆っていたころの姿。下の白い所は南極の氷',
    credit: 'NASA, ESA, and STScI'
  },
  {
    id: 'jupiter',
    name: '木星',
    km: 142984,
    disc: 2068,
    size: [3050, 3050],
    year: 2019,
    file: 'jupiter.webp',
    fact: '大赤斑は、地球がすっぽり入る大きさの嵐。近年は少しずつ小さくなっている',
    credit: 'NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)'
  },
  {
    id: 'saturn',
    name: '土星',
    km: 108728,
    disc: 643,
    size: [2505, 1592],
    year: 2019,
    file: 'saturn.webp',
    fact: '輪は主に氷のかけら。差し渡しは約 27 万 km もあるのに、厚さは 1 km にも満たない',
    credit: 'NASA, ESA, A. Simon (Goddard Space Flight Center), and M.H. Wong (University of California, Berkeley)'
  },
  {
    id: 'uranus',
    name: '天王星',
    km: 51118,
    disc: 164,
    size: [600, 600],
    year: 2022,
    file: 'uranus.webp',
    fact: '自転の軸がほぼ横倒しの惑星。北極が太陽に向く季節で、北極を白いもやが覆っている',
    credit: 'NASA, ESA, STScI, A. Simon (NASA-GSFC), M. H. Wong (UC Berkeley), J. DePasquale (STScI)'
  },
  {
    id: 'neptune',
    name: '海王星',
    km: 49528,
    disc: 338,
    size: [372, 372],
    year: 2023,
    file: 'neptune.webp',
    fact: '太陽からいちばん遠い惑星。届く太陽の光は、地球の約 900 分の 1',
    credit: 'NASA, ESA, A. Simon (NASA-GSFC), M. H. Wong (UC Berkeley), J. DePasquale (STScI)'
  }
];

// 写真の無い星雲（今はすべての星雲に写真がある。足すときは [名前, 赤経 時, 分, 赤緯 度, 分, 距離 光年]。座標は 1 分角まで）
export const MARK = [].map(([name, h, m, d, dm, ly]) => ({ id: name, name, ra: hms(h, m, 0), de: dms(d, dm, 0), ly }));

export const SKY_CREDIT = 'ESO/S. Brunier';
export const GALAXY_CREDIT = 'ESA/Gaia/DPAC, Stefan Payne-Wardenaar';
/* 天の川の想像図（galaxy.webp、2400×2400）の中の太陽と縮尺。名前入りの版の同心円（1 kpc ごと）から読んだ（2026-12-14）。
   銀河の中心は絵の真ん中、太陽はその真下 8.1 kpc。上が銀河の中心の方向（l=0°）、左が l=90°（はくちょう座の方向） */
export const GALAXY = { cx: 0.5, cy: 0.5, sunX: 0.5, sunY: 0.7035, kpc: 0.025 }; // 割合（絵の一辺に対して）
export const LY_PER_KPC = 3261.6;
