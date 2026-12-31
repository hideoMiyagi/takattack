// 音に合わせて寄り引きとアングルを変えるカメラ。
// 寄り・傾きは描画の変形、見上げ・斜めの遠近は canvas 自体を CSS の 3D で傾けて作る
const RAD = Math.PI / 180, BASE = { fx: .5, fy: .5, z: 1, roll: 0, yaw: 0, pitch: 0, blur: 0 };
const rnd = (a, b) => a + Math.random() * (b - a), sign = () => (Math.random() < .5 ? -1 : 1), clamp = (v, a, b) => Math.min(Math.max(v, a), b);

// fx, fy=画面のどこを中心に見るか(割合), z=寄り, roll=傾き, yaw=斜め, pitch=正で見上げ・負で見下ろし(度)。push=映している間にさらに寄る量, blur=背景のボケ(0〜1)
const SHOTS = {
  face: (v) => ({ fy: v.y(740), z: clamp(Math.min(v.H * .98 / (690 * v.s), v.W * .98 / (560 * v.s)), 1.15, 2), roll: rnd(-4, 4), push: .07, blur: 1 }),
  low: (v) => ({ fy: v.y(600), z: 1.02, pitch: 21, roll: rnd(-3, 3), push: .05 }),
  high: (v) => ({ fy: v.y(760), z: 1.08, pitch: -19, push: .04 }),
  side: (v) => ({ fy: v.y(760), z: 1.12, yaw: 22 * sign(), push: .04, blur: .3 }),
  dutch: (v) => ({ fy: v.y(700), z: 1.24, roll: 8 * sign(), push: .04, blur: .65 }),
  legs: (v) => ({ fy: v.y(190), z: 2, pitch: 8, push: .05, blur: 1 }),
  speaker: (v) => { const [cx, cy, rx] = v.cones[Math.random() < .5 ? 0 : 1]; return { fx: cx, fy: cy, z: clamp(v.W * .42 / (rx * v.W * 2), 1.5, 2), yaw: cx < .5 ? -8 : 8, push: .06 }; },
};

export class Camera {
  from = BASE; to = BASE; c = { ...BASE }; name = 'wide'; age = 0; ease = 0; hold = 7; punch = 0; bag = [];

  shot(name, view, ease = 0) {
    this.from = { ...this.c }; this.to = { ...BASE, push: 0, ...(SHOTS[name]?.(view) || {}) };
    this.name = name; this.age = 0; this.ease = ease;
  }
  // W,H=画面, s=人形の大きさ, feet=足元の高さ, room=部屋が画面のどこに広がっているか
  update(dt, snd, on, calm, held, { W, H, s, feet, room }) {
    const view = { W, H, s, y: (h) => (feet - h * s) / H, cones: room.R.cones.map(([x, y, rx]) => [(room.x + x * room.w) / W, (room.y + y * room.h) / H, rx * room.w / W]) };
    this.age += dt;
    if (!on || calm) { if (this.name !== 'wide') this.shot('wide', view, 1.2); this.hold = 5; }
    else if (!held && this.age > this.hold && (snd.kick || this.age > this.hold + 2)) {
      // 引きの画を基本に、ときどき別のショットを1〜2回はさむ。同じものは一巡するまで出さない
      if (this.name !== 'wide' && Math.random() < .65) { this.shot('wide', view, Math.random() < .5 ? .9 : 0); this.hold = rnd(6, 11); }
      else {
        if (!this.bag.length) this.bag = Object.keys(SHOTS).sort(() => Math.random() - .5);
        const name = this.bag.pop(); this.shot(name, view, name !== 'speaker' && name !== 'legs' && Math.random() < .4 ? .7 : 0); this.hold = name === 'speaker' || name === 'legs' ? rnd(1.6, 2.6) : rnd(2.6, 4.8);
      }
    }
    if (on && !calm && snd.kick) this.punch = 1;
    this.punch *= Math.exp(-dt * 9);

    const t = this.ease ? Math.min(1, this.age / this.ease) : 1, e = 1 - (1 - t) ** 3, c = this.c;
    for (const k in BASE) c[k] = this.from[k] + (this.to[k] - this.from[k]) * e;
    const drift = 1 + (this.to.push || 0) * Math.min(1, this.age / 5);

    // 傾けても部屋の外が映らないよう、必要な分だけ寄せて中心をずらす
    const r = Math.abs(c.roll) * RAD, bw = W * Math.cos(r) + H * Math.sin(r), bh = W * Math.sin(r) + H * Math.cos(r);
    const z = Math.max(c.z * drift * (1 + this.punch * (this.name === 'wide' ? .008 : .02)), bw / room.w, bh / room.h);
    this.v = { W, H, z, roll: c.roll * RAD, x: clamp(c.fx * W, room.x + bw / 2 / z, room.x + room.w - bw / 2 / z), y: clamp(c.fy * H, room.y + bh / 2 / z, room.y + room.h - bh / 2 / z) };
    this.shift = -c.yaw * W * .0022; // 斜めから見ると、手前の人形は奥の壁より大きくずれる
    this.close = z > 1.004 || !!c.roll;

    const P = 1.5 * Math.max(W, H), a = Math.abs(c.yaw) * RAD, b = Math.abs(c.pitch) * RAD;
    const k = P / (P * Math.cos(a) - W / 2 * Math.sin(a)) * P / (P * Math.cos(b) - H / 2 * Math.sin(b));
    this.css = a > .001 || b > .001 ? `perspective(${P}px) rotateX(${c.pitch.toFixed(3)}deg) rotateY(${c.yaw.toFixed(3)}deg) scale(${k.toFixed(4)})` : '';
  }
  begin(g) { const { W, H, z, roll, x, y } = this.v; g.save(); if (this.close) { g.translate(W / 2, H / 2); g.rotate(roll); g.scale(z, z); g.translate(-x, -y); } }
  // canvas 上の位置を、カメラで変形する前の位置に戻す
  unproject(X, Y) {
    if (!this.v || !this.close) return [X, Y];
    const { W, H, z, roll, x, y } = this.v, dx = (X - W / 2) / z, dy = (Y - H / 2) / z, C = Math.cos(roll), S = Math.sin(roll);
    return [x + dx * C + dy * S, y - dx * S + dy * C];
  }
}
