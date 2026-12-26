/* ブラウザの代わりの最小の小道具。web/ のモジュールを Node で読み込めるようにする（テストの中だけ） */
const store = new Map();
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.document = {
  addEventListener() {},
  visibilityState: 'visible',
  hidden: false,
  getElementById: () => null,
  createElement: () => ({ getContext: () => ({}) }),
  documentElement: { style: { setProperty() {} } },
  body: { classList: { add() {}, remove() {}, toggle() {} } }
};
globalThis.EventSource = class {
  addEventListener() {}
  close() {}
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });

/* 文字の幅を「1文字 = 大きさ × 0.6」と決めた、にせの canvas。描いた文字は texts に残す */
export function fakeCtx(width = 300, height = 300) {
  const c = {
    canvas: { width, height },
    font: '12px x',
    texts: [],
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    fillText(t, x, y) {
      c.texts.push({ t, x, y, font: c.font });
    },
    fillRect() {},
    strokeRect() {},
    measureText(t) {
      const px = parseFloat((c.font.match(/([\d.]+)px/) || [0, 12])[1]);
      return { width: String(t).length * px * 0.6 };
    },
    beginPath() {},
    arc() {},
    fill() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    setLineDash() {},
    closePath() {}
  };
  return c;
}
