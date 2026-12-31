import { fetched } from './fetched.js?v=466132f7';
// ミニチュアの部屋。スピーカーは低音で押し出され、照明は音量で明るくなる。ときどきゴキブリとねずみが横切る。
// 位置はすべて部屋の画像に対する割合(横 x, 縦 y)。cone は [中心x, 中心y, 半径x, 半径y, ドーム中心x, ドーム中心y]
const ROOMS = {
  wide: {
    src: 'room/wide.webp', feet: .885, floor: .82, lamps: [[.2835, .265, .15], [.711, .265, .15]],
    cones: [[.1545, .5425, .0571, .1166, .1518, .5404], [.8455, .5425, .0571, .1166, .8502, .5404]],
  },
  tall: {
    src: 'room/tall.webp', feet: .86, floor: .73, lamps: [[.5, .266, .4]],
    cones: [[.2208, .5792, .0904, .0528, .2112, .5788], [.7792, .5792, .0904, .0528, .7888, .5788]],
  },
};
// 走る4コマを横に並べた画像。w,h=1コマの大きさ, base=足の裏の高さ, size=体長(横長 / 縦長の部屋の幅に対する割合)
const PESTS = {
  rat: { src: 'room/rat.webp', w: 504, h: 180, base: 168, size: { wide: .125, tall: .34 }, speed: .36, rest: 3, fps: 11 },
  roach: { src: 'room/roach.webp', w: 524, h: 243, base: 233, size: { wide: .05, tall: .14 }, speed: .55, rest: 0, fps: 15 },
};
const rnd = (a, b) => a + Math.random() * (b - a);
const load = (src) => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error(`${src} を読み込めません`)); fetched(src).then((x) => { i.src = x; }, i.onerror); });

export class Room {
  pump = 0; pumpV = 0; glow = 0; clock = 0; shown = { pump: 0, glow: 0 };

  images = {}; pests = []; next = 5; // 最初の1匹が出るまでの秒数

  // 画面の外から1匹出す。ゴキブリはたまに続けて出る
  spawn(kind, dir = Math.random() < .5 ? 1 : -1, late = 0) {
    const top = this.y + this.R.floor * this.h, low = this.H - 78, near = Math.random(), P = PESTS[kind];
    const len = P.size[this.key] * this.w * (.72 + near * .38);
    this.pests.push({ kind, dir, len, x: (dir > 0 ? -len / 2 : this.W + len / 2) - dir * late, y: top + (low - top) * near, slope: rnd(-.05, .05), go: rnd(.4, 1.3), stop: 0, step: 0, show: null });
  }
  crawl(dt, tick) {
    if ((this.next -= dt) < 0) {
      this.next = rnd(9, 20);
      const kind = this.last === 'roach' || Math.random() < .3 ? 'rat' : 'roach', dir = Math.random() < .5 ? 1 : -1; this.last = kind;
      for (let i = kind === 'roach' && Math.random() < .35 ? 3 : 1; i--;) this.spawn(kind, dir, i * rnd(60, 140));
    }
    for (const p of this.pests) {
      const P = PESTS[p.kind];
      if (p.stop > 0) p.stop -= dt; // 立ち止まって様子を見る
      else {
        const v = this.W * P.speed + p.len * .8; p.x += p.dir * v * dt; p.y = Math.min(this.H - 74, Math.max(this.y + this.R.floor * this.h, p.y + v * p.slope * dt)); p.step += dt * P.fps;
        if ((p.go -= dt) < 0) { p.go = rnd(.4, 1.4); p.slope = rnd(-.09, .09); if (p.x > 0 && p.x < this.W) p.stop = rnd(.15, .7); }
      }
      if (tick || !p.show) p.show = { x: p.x, y: p.y, f: p.stop > 0 ? P.rest : Math.floor(p.step) % 4 };
    }
    this.pests = this.pests.filter((p) => (p.dir > 0 ? p.x < this.W + p.len : p.x > -p.len));
  }
  // front=false は人形の奥、true は手前を通るもの
  drawPests(g, front) {
    for (const p of this.pests) {
      if (!p.show || p.show.y > this.feet !== front) continue;
      const P = PESTS[p.kind], k = p.len / P.w;
      g.save(); g.translate(p.show.x, p.show.y); g.scale(p.dir, 1);
      g.save(); g.translate(p.kind === 'rat' ? p.len * .12 : 0, 0); g.scale(1, .13);
      const r = p.len * .42, S = g.createRadialGradient(0, 0, 0, 0, 0, r); S.addColorStop(0, 'rgba(30,14,4,.6)'); S.addColorStop(.5, 'rgba(30,14,4,.35)'); S.addColorStop(1, 'rgba(30,14,4,0)');
      g.fillStyle = S; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
      g.drawImage(this.sheets[p.kind], p.show.f * P.w, 0, P.w, P.h, -p.len / 2, -P.base * k, p.len, P.h * k); g.restore();
    }
  }

  // 画面を部屋で埋め、足元の高さが見える位置に合わせる
  async size(W, H, d) {
    const key = W / H < .85 ? 'tall' : 'wide', turn = this.turn = (this.turn || 0) + 1;
    this.sheets ||= Object.fromEntries(await Promise.all(Object.entries(PESTS).map(async ([k, P]) => [k, await load(P.src)])));
    const img = this.images[key] ||= await load(ROOMS[key].src);
    if (turn !== this.turn) return;
    const R = ROOMS[key], s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s;
    const x = (W - w) / 2, y = Math.min(0, Math.max(H - h, H * .9 - R.feet * h));
    const c = document.createElement('canvas'); c.width = Math.ceil(W * d); c.height = Math.ceil(H * d);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.setTransform(d, 0, 0, d, 0, 0); g.drawImage(img, x, y, w, h);
    Object.assign(this, { key, R, img, x, y, w, h, W, H, still: c, feet: y + R.feet * h });
  }
  update(dt, snd, on, calm) {
    if (!this.R) return;
    const to = on ? Math.max(0, (snd.bands[0] - .5) / .5) : 0;
    if (on && snd.kick) this.pumpV += calm ? 1 : 9;
    this.pumpV += ((to * (calm ? .3 : .8) - this.pump) * 900 - this.pumpV * 34) * dt; this.pump += this.pumpV * dt;
    this.glow += ((on ? snd.level : 0) - this.glow) * (1 - Math.exp(-dt * 10));
    this.clock += dt;
    const tick = this.clock > 1 / 15;
    if (!calm) this.crawl(dt, tick);
    if (tick || snd.kick) { this.clock = 0; this.shown = { pump: this.pump, glow: this.glow }; }
  }
  back(g, close) {
    if (!this.R) return;
    const { x, y, w, h, img, R, shown } = this;
    if (close) g.drawImage(img, x, y, w, h); else g.drawImage(this.still, 0, 0, this.W, this.H); // 寄る時は元の解像度から描く
    // コーンは外側から内側へ少しずつ大きくして、手前に押し出されたように見せる
    const N = 9, push = Math.max(-.3, Math.min(1.3, shown.pump)) * .16;
    for (const [cx, cy, rx, ry, dx, dy] of R.cones) for (let i = 1; i <= N; i++) {
      const t = i / N, k = 1 - t * .72, e = Math.sin(Math.min(1, t * 1.15) * Math.PI / 2), s = 1 + push * e;
      const X = x + (cx + (dx - cx) * t) * w, Y = y + (cy + (dy - cy) * t) * h;
      g.save(); g.beginPath(); g.ellipse(X, Y, rx * w * k * s, ry * h * k * s, 0, 0, 7); g.clip();
      g.translate(X, Y); g.scale(s, s); g.translate(-X, -Y);
      const bx = (cx - rx * 1.1) * img.width, by = (cy - ry * 1.1) * img.height, bw = rx * 2.2 * img.width, bh = ry * 2.2 * img.height;
      g.drawImage(img, bx, by, bw, bh, x + bx / img.width * w, y + by / img.height * h, bw / img.width * w, bh / img.height * h);
      g.restore();
    }
    g.save(); g.globalCompositeOperation = 'screen';
    for (const [lx, ly, lw] of R.lamps) {
      // 強い光がフィルムの上で赤くにじむ感じ
      const q = lw * w * .5, hx = x + lx * w, hy = y + ly * h, L = g.createRadialGradient(hx, hy, 0, hx, hy, q);
      L.addColorStop(0, `rgba(255,120,50,${.34 + shown.glow * .2})`); L.addColorStop(.35, 'rgba(255,80,30,.13)'); L.addColorStop(1, 'rgba(255,60,20,0)'); g.fillStyle = L; g.fillRect(hx - q, hy - q, q * 2, q * 2);
      const r = lw * w * 1.1; g.save(); g.translate(x + lx * w, y + ly * h); g.scale(1, .6);
      const G = g.createRadialGradient(0, 0, 0, 0, 0, r), a = shown.glow * .3;
      G.addColorStop(0, `rgba(255,232,190,${a})`); G.addColorStop(1, 'rgba(255,232,190,0)'); g.fillStyle = G; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
    }
    g.restore();
    this.drawPests(g, false);
  }
  front(g) { if (this.R) this.drawPests(g, true); }
}
