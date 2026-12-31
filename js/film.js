// フィルムで撮ったような質感を、画面全体に重ねる。値を大きくするほど強くなる
const LOOK = {
  grain: .12,    // 粒子の濃さ
  fps: 16,       // 粒子が入れ替わる速さ(毎秒)
  fade: .055,    // 黒の浮きと暖色の色あせ
  vignette: .3,  // 四隅の暗さ
  weave: .7,     // 画面の揺れ(px)
  flicker: .03,  // 明るさのちらつき
  dust: .1,      // 1コマごとに、ほこりが映る確率
};
const SIZE = 512, rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => Math.random() + Math.random() + Math.random() + Math.random() - 2; // だいたい -1〜1 に収まる正規分布

// 細かい粒と、少し大きなムラを混ぜた粒子。明るい粒は白、暗い粒は黒の半透明で持つ
function grain() {
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d'), im = g.createImageData(SIZE, SIZE), d = im.data, n = SIZE / 2;
  const big = Float32Array.from({ length: n * n }, gauss);
  const raw = Float32Array.from({ length: SIZE * SIZE }, gauss), at = (x, y) => raw[(y & SIZE - 1) * SIZE + (x & SIZE - 1)];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const soft = at(x, y) * .8 + (at(x + 1, y) + at(x - 1, y) + at(x, y + 1) + at(x, y - 1)) * .4;
    const v = soft + big[(y >> 1) * n + (x >> 1)] * .45, i = (y * SIZE + x) * 4, up = v > 0, tint = gauss() * 26;
    d[i] = up ? 255 : Math.max(0, tint); d[i + 1] = up ? 244 : 0; d[i + 2] = up ? 226 - tint : Math.max(0, -tint);
    d[i + 3] = Math.min(255, Math.abs(v) * LOOK.grain * 255 * (up ? .9 : .8));
  }
  g.putImageData(im, 0, 0);
  return c;
}

export class Film {
  css = ''; clock = 1;
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.tiles = Array.from({ length: 5 }, () => this.g.createPattern(grain(), 'repeat')); }
  size(W, H) {
    const k = this.k = Math.min(2, Math.max(1, devicePixelRatio || 1)); // 高精細な画面では粒も細かくする
    W = this.W = this.c.width = Math.round(W * k); H = this.H = this.c.height = Math.round(H * k); this.drawn = false;
    const r = Math.hypot(W, H) / 2, v = this.edge = this.g.createRadialGradient(W / 2, H * .47, r * .45, W / 2, H * .47, r * 1.05);
    v.addColorStop(0, 'rgba(20,8,2,0)'); v.addColorStop(.6, `rgba(20,8,2,${LOOK.vignette * .35})`); v.addColorStop(1, `rgba(20,8,2,${LOOK.vignette})`);
  }
  update(dt, calm) {
    if (!this.W || (this.clock += dt) < (calm ? 1e9 : 1 / LOOK.fps) && this.drawn) return;
    this.clock = 0; this.drawn = true;
    const { g, W, H } = this;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    g.fillStyle = `rgba(255,186,128,${LOOK.fade})`; g.fillRect(0, 0, W, H);
    g.fillStyle = this.edge; g.fillRect(0, 0, W, H);
    if (!calm) { g.fillStyle = `rgba(16,8,4,${rnd(0, LOOK.flicker)})`; g.fillRect(0, 0, W, H); }
    let n; do n = Math.floor(Math.random() * this.tiles.length); while (n === this.last); this.last = n;
    const x = Math.floor(rnd(0, SIZE)), y = Math.floor(rnd(0, SIZE));
    g.translate(-x, -y); g.fillStyle = this.tiles[n]; g.fillRect(x, y, W, H); g.setTransform(1, 0, 0, 1, 0, 0);
    if (calm) { this.css = ''; return; }
    if (Math.random() < LOOK.dust) this.dust(g);
    this.css = `translate(${rnd(-LOOK.weave, LOOK.weave).toFixed(2)}px,${rnd(-LOOK.weave, LOOK.weave).toFixed(2)}px) scale(1.004) `;
  }
  // 点か、細い繊維か、縦の傷を1つ
  dust(g) {
    const x = rnd(0, this.W), y = rnd(0, this.H), t = Math.random();
    g.strokeStyle = g.fillStyle = Math.random() < .65 ? `rgba(255,246,230,${rnd(.35, .7)})` : `rgba(18,10,6,${rnd(.4, .7)})`; g.lineWidth = rnd(.7, 1.5) * this.k;
    g.beginPath();
    if (t < .6) { g.ellipse(x, y, rnd(.8, 2.6) * this.k, rnd(.8, 2) * this.k, rnd(0, 3), 0, 7); g.fill(); }
    else if (t < .9) { g.moveTo(x, y); g.bezierCurveTo(x + rnd(-14, 14), y + rnd(-14, 14), x + rnd(-24, 24), y + rnd(-24, 24), x + rnd(-30, 30), y + rnd(-30, 30)); g.stroke(); }
    else { g.globalAlpha = .4; g.lineWidth = .8; g.moveTo(x, 0); g.lineTo(x + rnd(-3, 3), this.H); g.stroke(); g.globalAlpha = 1; }
  }
}
