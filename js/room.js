import { fetched } from './fetched.js?v=5286ea0e';
// ミニチュアの部屋。スピーカーは低音で押し出され、照明は音量で明るくなる。ときどきゴキブリとねずみが横切る。
// 位置はすべて部屋の画像に対する割合(横 x, 縦 y)。cone は [中心x, 中心y, 半径x, 半径y, ドーム中心x, ドーム中心y]
// lamps は [x, y, 光の広がり, 光の色]。色を省くと電球の赤いにじみ
const ROOMS = {
  home: {
    wide: { src: 'room/wide.webp', lamps: [[.2835, .265, .15], [.711, .265, .15]], cones: [[.1545, .5425, .0571, .1166, .1518, .5404], [.8455, .5425, .0571, .1166, .8502, .5404]] },
    tall: { src: 'room/tall.webp', lamps: [[.5, .266, .4]], cones: [[.2208, .5792, .0904, .0528, .2112, .5788], [.7792, .5792, .0904, .0528, .7888, .5788]] },
  },
  office: {
    wide: { src: 'room/office-wide.webp', lamps: [[.278, .235, .13], [.714, .235, .13]], cones: [[.1523, .5438, .0571, .1166, .1496, .5417], [.8484, .5438, .0571, .1166, .8531, .5417]] },
    tall: { src: 'room/office-tall.webp', lamps: [[.5, .243, .3]], cones: [[.2208, .5807, .0904, .0528, .2112, .5803], [.7792, .5807, .0904, .0528, .7888, .5803]] },
  },
  apartment: {
    wide: { src: 'room/apartment-wide.webp', lamps: [[.281, .255, .15], [.709, .255, .15]], cones: [[.1567, .5425, .0571, .1166, .154, .5404], [.8426, .5425, .0571, .1166, .8473, .5404]] },
    tall: { src: 'room/apartment-tall.webp', lamps: [[.5, .19, .4]], cones: [[.171, .5608, .061, .0371, .1646, .5605], [.8272, .5599, .061, .0356, .8336, .5596]] },
  },
  park: {
    wide: { src: 'room/park-wide.webp', lamps: [[.289, .272, .13], [.71, .272, .13]], cones: [[.153, .5438, .0571, .1166, .1503, .5417], [.8462, .5425, .0571, .1166, .8509, .5404]] },
    tall: { src: 'room/park-tall.webp', lamps: [[.496, .461, .3]], cones: [[.2977, .6399, .052, .0316, .2921, .6397], [.6985, .6393, .0542, .0317, .7043, .639]] },
  },
  living: {
    wide: { src: 'room/living-wide.webp', lamps: [[.277, .269, .1], [.712, .269, .1]], cones: [[.153, .5438, .0571, .1166, .1503, .5417], [.847, .5438, .0571, .1166, .8517, .5417]] },
    tall: { src: 'room/living-tall.webp', lamps: [[.5, .262, .25]], cones: [[.2196, .5785, .0881, .0515, .2102, .5781], [.778, .5792, .0881, .0515, .7873, .5788]] },
  },
  club: {
    wide: { src: 'room/club-wide.webp', lamps: [[.294, .21, .2, '50,140,255'], [.701, .21, .2, '180,70,255']], cones: [[.153, .5425, .0571, .1166, .1503, .5404], [.8462, .5425, .0571, .1166, .8509, .5404]] },
    tall: { src: 'room/club-tall.webp', lamps: [[.5, .24, .6, '80,110,255']], cones: [[.2208, .5799, .0904, .0528, .2112, .5795], [.7792, .5799, .0904, .0528, .7888, .5795]] },
  },
  records: {
    wide: { src: 'room/records-wide.webp', lamps: [[.2825, .266, .15], [.7125, .266, .15]], cones: [[.1545, .5438, .0571, .1166, .1518, .5417], [.8455, .5425, .0571, .1166, .8502, .5404]] },
    tall: { src: 'room/records-tall.webp', lamps: [[.503, .277, .4]], cones: [[.246, .6201, .0768, .0467, .2379, .6198], [.7641, .6208, .0768, .0467, .7722, .6205]] },
  },
  beach: {
    wide: { src: 'room/beach-wide.webp', lamps: [[.502, .43, .42]], cones: [[.1545, .5425, .0571, .1166, .1518, .5404], [.8455, .5425, .0571, .1166, .8502, .5404]] },
    tall: { src: 'room/beach-tall.webp', lamps: [[.5, .49, .6]], cones: [[.2208, .5792, .0904, .0528, .2112, .5788], [.7792, .5792, .0904, .0528, .7888, .5788]] },
  },
};
// 人形の足元と床の奥の高さ。どの部屋も同じ
const SHAPE = { wide: { feet: .885, floor: .82 }, tall: { feet: .86, floor: .73 } };
// 曲名ごとの部屋。ここに無い曲は home
const SCENES = { SUIYOUBI: 'office', '10YA': 'park', LazyAfternoon: 'living', YORUNOYAMI: 'club', Vibes: 'records', KIMARI: 'home', Sunsetbeach: 'beach' };
const FADE = .45; // 部屋が入れ替わる時間(秒)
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
  scene = 'home'; fade = 0;

  image(scene, key) { return this.images[scene + key] ||= load(ROOMS[scene][key].src).catch((e) => { delete this.images[scene + key]; throw e; }); }
  // 曲に合わせて部屋を替える。soon=次に来そうな曲の部屋は先に読んでおく
  async song(title, soon = []) {
    this.scene = SCENES[title] || 'home';
    if (this.R) await this.size(this.W, this.H, this.d);
    this.soon = soon.map((t) => SCENES[t] || 'home'); if (this.R) this.ahead();
  }
  ahead() { for (const s of this.soon || []) this.image(s, this.key).catch(() => {}); }
  // 寄りのときに重ねる、ボケた背景(scripts/room-blur.py で作る)。間に合わなければボケないだけ
  blurs = {};
  blurred(scene, key) {
    const src = ROOMS[scene][key].src;
    return this.blurs[src] ||= Promise.all(['soft', 'deep'].map((n) => load(src.replace('.webp', `-${n}.webp`)))).catch(() => { delete this.blurs[src]; return null; });
  }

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
    const scene = this.scene, img = await this.image(scene, key);
    if (turn !== this.turn) return;
    const R = { ...ROOMS[scene][key], ...SHAPE[key] }, s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s;
    const x = (W - w) / 2, y = Math.min(0, Math.max(H - h, H * .9 - R.feet * h));
    const c = document.createElement('canvas'); c.width = Math.ceil(W * d); c.height = Math.ceil(H * d);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.setTransform(d, 0, 0, d, 0, 0); g.drawImage(img, x, y, w, h);
    if (this.shownScene && this.shownScene !== scene && this.key === key) { this.old = this.still; this.fade = 1; }
    Object.assign(this, { key, R, img, x, y, w, h, W, H, d, still: c, feet: y + R.feet * h, shownScene: scene });
    this.haze = null; this.blurred(scene, key).then((b) => { if (turn === this.turn) this.haze = b; });
    this.ahead();
  }
  update(dt, snd, on, calm) {
    if (!this.R) return;
    const to = on ? Math.max(0, (snd.bands[0] - .5) / .5) : 0;
    if (on && snd.kick) this.pumpV += calm ? 1 : 9;
    this.pumpV += ((to * (calm ? .3 : .8) - this.pump) * 900 - this.pumpV * 34) * dt; this.pump += this.pumpV * dt;
    this.glow += ((on ? snd.level : 0) - this.glow) * (1 - Math.exp(-dt * 10));
    this.clock += dt;
    if (this.fade > 0 && (this.fade -= dt / FADE) <= 0) { this.fade = 0; this.old = null; }
    const tick = this.clock > 1 / 15;
    if (!calm) this.crawl(dt, tick);
    if (tick || snd.kick) { this.clock = 0; this.shown = { pump: this.pump, glow: this.glow }; }
  }
  // blur=背景のボケ(0〜1)
  back(g, close, blur = 0) {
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
    if (blur > .01 && this.haze) {
      const [soft, deep] = this.haze, put = (i, a) => { if (a > 0) { g.globalAlpha = Math.min(1, a); g.drawImage(i, x, y, w, h); } };
      g.save(); put(soft, blur / .3); put(deep, (blur - .3) / .7); g.restore();
    }
    g.save(); g.globalCompositeOperation = 'screen';
    for (const [lx, ly, lw, tone] of R.lamps) {
      // 強い光がフィルムの上で赤くにじむ感じ
      const q = lw * w * .5, hx = x + lx * w, hy = y + ly * h, L = g.createRadialGradient(hx, hy, 0, hx, hy, q);
      L.addColorStop(0, `rgba(${tone || '255,120,50'},${.34 + shown.glow * .2})`); L.addColorStop(.35, `rgba(${tone || '255,80,30'},.13)`); L.addColorStop(1, `rgba(${tone || '255,60,20'},0)`); g.fillStyle = L; g.fillRect(hx - q, hy - q, q * 2, q * 2);
      const r = lw * w * 1.1; g.save(); g.translate(x + lx * w, y + ly * h); g.scale(1, .6);
      const G = g.createRadialGradient(0, 0, 0, 0, 0, r), a = shown.glow * .3;
      G.addColorStop(0, `rgba(${tone || '255,232,190'},${a})`); G.addColorStop(1, `rgba(${tone || '255,232,190'},0)`); g.fillStyle = G; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
    }
    g.restore();
    if (this.old) { g.save(); g.globalAlpha = Math.min(1, this.fade); g.drawImage(this.old, 0, 0, this.W, this.H); g.restore(); }
    this.drawPests(g, false);
  }
  front(g) { if (this.R) this.drawPests(g, true); }
}
