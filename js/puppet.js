import { fetched } from './fetched.js?v=5286ea0e';
// 切り抜き人形。写真そのものは変形させず、関節の角度だけで動かす
import { parts, mini, outfits, lightOf, options } from './rig-config.js?v=5286ea0e';
import { placeholders } from './placeholder.js?v=5286ea0e';

const RES = 1.6, INK = '#1c1216', RAD = Math.PI / 180;
const LEN = { head: 400, torso: 285, upperArmL: 163, upperArmR: 163, foreArmL: 186, foreArmR: 186, thighL: 166, thighR: 166, shinL: 200, shinR: 200 };

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`画像を読み込めません: ${src}`)); fetched(src).then((x) => { i.src = x; }, i.onerror); });

// 写真を、関節が原点・骨がまっすぐ(dir=1 下向き / -1 上向き)になるよう整える
function place(image, a, b, len, dir) {
  const k = len / Math.hypot(b[0] - a[0], b[1] - a[1]), r = dir * Math.PI / 2 - Math.atan2(b[1] - a[1], b[0] - a[0]);
  const map = ([x, y]) => { const X = (x - a[0]) * k, Y = (y - a[1]) * k; return [X * Math.cos(r) - Y * Math.sin(r), X * Math.sin(r) + Y * Math.cos(r)]; };
  const cs = [[0, 0], [image.width, 0], [0, image.height], [image.width, image.height]].map(map), pad = options.outline + 3;
  const x0 = Math.min(...cs.map((p) => p[0])) - pad, y0 = Math.min(...cs.map((p) => p[1])) - pad;
  const x1 = Math.max(...cs.map((p) => p[0])) + pad, y1 = Math.max(...cs.map((p) => p[1])) + pad;
  const c = canvas((x1 - x0) * RES, (y1 - y0) * RES), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.scale(RES, RES); g.translate(-x0, -y0); g.rotate(r); g.scale(k, k); g.translate(-a[0], -a[1]); g.drawImage(image, 0, 0);
  return { c, x0, y0, map };
}
const tint = (src, color) => { const c = canvas(src.width, src.height), g = c.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c; };

function cutout({ c, x0, y0 }, outline = options.outline) {
  const out = canvas(c.width, c.height), g = out.getContext('2d'), r = outline * RES;
  if (r) { const white = tint(c, '#fff'); for (let i = 0; i < 28; i++) g.drawImage(white, Math.cos(i / 28 * 6.2832) * r, Math.sin(i / 28 * 6.2832) * r); }
  g.drawImage(c, 0, 0);
  return { img: out, shadow: tint(out, INK), x: x0, y: y0, w: c.width / RES, h: c.height / RES };
}
// 周りの透明な余白を落とす
function trim(art) {
  const { width: w, height: h } = art.img, d = art.img.getContext('2d').getImageData(0, 0, w, h).data; let l = w, t = h, r = 0, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 4) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  l = Math.max(0, l - 2); t = Math.max(0, t - 2); r = Math.min(w, r + 3); b = Math.min(h, b + 3);
  const cut = (src) => { const c = canvas(r - l, b - t); c.getContext('2d').drawImage(src, -l, -t); return c; };
  return { img: cut(art.img), shadow: cut(art.shadow), x: art.x + l / RES, y: art.y + t / RES, w: (r - l) / RES, h: (b - t) / RES };
}
// 靴の輪郭の下側の点。床に着ける高さの計算に使う
function soles({ img, x, y }) {
  const { width: w, height: h } = img, d = img.getContext('2d').getImageData(0, 0, w, h).data, pts = [];
  for (let i = 0; i < w; i += 6) for (let j = h - 1; j > h * .4; j--) if (d[(j * w + i) * 4 + 3] > 128) { pts.push([i / RES + x, j / RES + y]); break; }
  return pts;
}
// 部屋の光を当てる。side: 'L'/'R'=その側の腕や脚, 'body'=胴(あごの影も付ける), 'head'=顔
function relight(src, light, side) {
  const { width: w, height: h } = src, c = canvas(w, h), g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const fill = (mode, style) => { g.globalCompositeOperation = mode; g.fillStyle = style; g.fillRect(0, 0, w, h); };
  const fade = (x0, y0, x1, y1, color, a) => { const s = g.createLinearGradient(x0, y0, x1, y1), hex = (v) => color + Math.round(v * 255).toString(16).padStart(2, '0'); s.addColorStop(0, hex(a)); s.addColorStop(.4, hex(a * .45)); s.addColorStop(1, hex(0)); return s; };
  fill('multiply', light.base);
  const { left: l, right: r, top: t } = light;
  // もとの色に掛かる光を主に、つやを少しだけ足す(黒い髪や服が白くかすまないように)
  const beam = (x0, y0, x1, y1, [color, a], k = 1) => {
    const lit = canvas(w, h), q = lit.getContext('2d'); q.drawImage(src, 0, 0);
    q.globalCompositeOperation = 'multiply'; q.fillStyle = color; q.fillRect(0, 0, w, h);
    q.globalCompositeOperation = 'destination-in'; q.fillStyle = fade(x0, y0, x1, y1, '#000000', Math.min(1, a * k)); q.fillRect(0, 0, w, h); q.globalCompositeOperation = 'destination-in'; q.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.drawImage(lit, 0, 0);
    fill('screen', fade(x0, y0, x1, y1, color, a * k * .12));
  };
  if (side === 'head' || side === 'body') {
    if (l) beam(0, 0, w * .5, 0, l); if (r) beam(w, 0, w * .5, 0, r); if (t) beam(0, 0, 0, h * .5, t);
    if (side === 'body') fill('multiply', fade(0, h * .12, 0, h * .5, '#1c1216', .6));
  } else { const b = side === 'L' ? l : r; if (b) beam(side === 'L' ? 0 : w, 0, side === 'L' ? w * 1.4 : -w * .4, 0, b, .6); }
  g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0);
  return c;
}
function makeHead(def, len, outline) {
  const p = place(def.image, def.neck, def.top, len, -1);
  return options.mouth && def.mouth ? splitHead(p, p.map(def.mouth)[1], outline) : { upper: cutout(p, outline) };
}
function splitHead(p, y, outline) {
  const Y = (y - p.y0) * RES;
  const half = (top) => { const c = canvas(p.c.width, p.c.height), g = c.getContext('2d'); g.beginPath(); top ? g.rect(0, 0, c.width, Y) : g.rect(0, Y, c.width, c.height); g.clip(); g.drawImage(p.c, 0, 0); return cutout({ ...p, c }, outline); };
  // 口の中の暗い面の幅は、切れ目の位置の顔幅に合わせる
  const row = p.c.getContext('2d').getImageData(0, Math.max(0, Math.round(Y) - 1), p.c.width, 1).data;
  let l = 0, r = p.c.width - 1; while (l < r && row[l * 4 + 3] < 128) l++; while (r > l && row[r * 4 + 3] < 128) r--;
  const strip = canvas(p.c.width, 2); strip.getContext('2d').drawImage(p.c, 0, Math.round(Y) - 1, p.c.width, 2, 0, 0, p.c.width, 2); // 開いた口の両端をふさぐ頬の肌
  return { strip, x: p.x0, w: p.c.width / RES, whole: cutout(p, outline), upper: half(true), lower: half(false), y, l: l / RES + p.x0, r: r / RES + p.x0 };
}

// 角度は「外側へ開く向き」が正。腕: [肩, ひじ]、脚: [股, ひざ]
const pose = (torso, head, armL, armR, legL, legR) => ({ torso, head, upperArmL: armL[0], foreArmL: armL[1], upperArmR: armR[0], foreArmR: armR[1], thighL: legL[0], shinL: legL[1], thighR: legR[0], shinR: legR[1] });
const POSES = [
  pose(-7, 9, [74, 82], [42, -186], [20, -14], [34, -52]),
  pose(8, -10, [30, -78], [48, -194], [36, -54], [16, -10]),
  pose(-3, -7, [122, 28], [36, -180], [30, -32], [30, -32]),
  pose(11, 8, [92, -8], [54, -196], [48, -28], [10, -6]),
  pose(-12, -9, [52, 112], [40, -184], [8, -6], [50, -26]),
  pose(4, 12, [142, -62], [44, -188], [40, -64], [24, -20]),
  pose(-5, -13, [18, 34], [70, -214], [14, -10], [44, -74]),
  pose(7, 5, [104, 70], [98, -308], [34, -40], [34, -40]), // 両手を上げる
];
// 空いている手をカメラへ突き出す動き。[肩, ひじ] の角度で、キックごとに順に出す
const REACH = {
  arms: [[44, 4], [72, -4], [26, -30], [60, -28], [84, -12]],
  beats: [3, 6],        // 続けて突き出す回数
  rest: [5, 10],        // 次に始まるまでの、ほかのポーズの回数
  tilt: [52, 68],       // いっぱいに突き出したとき、上腕と前腕がカメラへ倒れる角度
  eye: 212,             // カメラまでの距離。小さいほど手が大きく迫る
  back: .42,            // 突いたあと、次のキックまでに引いておく位置(0〜1)
};
const SLACK = pose(5, 23, [7, 3], [5, 4], [26, -47], [18, -34]);
const NAMES = Object.keys(SLACK);
const side = (n) => (n.endsWith('L') ? -1 : 1);

export class Puppet {
  // 版ごとの違い: 骨の長さ、停止中の姿、頭の揺れ・跳ね・横移動の大きさ、頭を沈める量
  len = LEN; rest = SLACK; k = { head: 1, hop: 1, x: 1, sink: 0 };
  async init() {
    this.art = {};
    for (const n of NAMES) {
      const def = parts[n] ? { ...parts[n], image: await load(parts[n].src) } : placeholders[n]();
      if (n === 'head') this.art.head = makeHead(def, LEN.head);
      else if (n === 'torso') {
        const p = place(def.image, def.hip, def.neck, LEN.torso, -1);
        this.art.torso = cutout(p);
        this.at = Object.fromEntries(['neck', 'shoulderL', 'shoulderR', 'hipL', 'hipR'].map((k) => [k, p.map(def[k])]));
      } else {
        this.art[n] = cutout(place(def.image, def.from, def.to, LEN[n], 1));
        if (n.startsWith('shin')) this.art[n].soles = soles(this.art[n]);
      }
    }
    this.reset();
  }
  reset() {
    this.a = { ...this.rest }; this.v = Object.fromEntries(NAMES.map((n) => [n, 0]));
    this.shown = { ...this.rest, hop: 0, mouth: 0, x: 0, reach: 0 }; this.reach = 0;
    this.target = this.rest; this.last = -1; this.flip = 1; this.hop = 0; this.hopV = 0; this.x = 0; this.tx = 0; this.clock = 0; this.t = 0; this.since = 0;
    this.solve();
  }
  nextPose() { let i; do i = Math.floor(Math.random() * POSES.length); while (i === this.last); this.last = i; this.target = POSES[i]; this.tx = (Math.random() - .5) * 90; this.since = 0; }

  update(dt, snd, playing, calm) {
    this.t += dt; this.since += dt;
    if (!playing) { this.target = this.rest; this.tx = 0; }
    else {
      if (this.target === this.rest) { for (const j of NAMES) this.a[j] -= Math.round(this.a[j] / 360) * 360; this.nextPose(); }
      if (snd.kick) { this.nextPose(); if (!calm) this.hopV = 330; }
      else if (this.since > 1.6 && snd.level > .1) this.nextPose(); // ドラムのない部分でも止まらない
      if (snd.snare) { this.flip *= -1; this.v.head += this.flip * (calm ? 60 : 260); this.v.foreArmL += calm ? 60 : 320; }
    }
    const K = playing ? 330 : 70, D = playing ? 17 : 7, amp = calm ? .45 : 1;
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let s = 0; s < n; s++) {
      for (const j of NAMES) {
        let to = this.target[j];
        if (playing) {
          to = this.rest[j] * (1 - amp) + to * amp;
          if (j === 'torso') to += snd.bands[0] * 4 * this.flip * amp;
          if (j === 'foreArmL') to += snd.bands[7] * 16 * amp;
          if (j.startsWith('thigh')) to += snd.bands[1] * 8 * amp;
          if (j.startsWith('shin')) to -= snd.bands[1] * 15 * amp;
        } else {
          to += Math.round((this.a[j] - to) / 360) * 360; // 近い回り方で垂れ下がる
          if (j === 'head') to += Math.sin(this.t * 1.3) * 1.5;
        }
        let k = K, d = D;
        if (this.grab?.n === j) { to = this.grab.angle; k = 700; d = 40; }
        this.v[j] += ((to - this.a[j]) * k - this.v[j] * d) * h;
        this.a[j] += this.v[j] * h;
      }
      this.hopV -= 2600 * h; this.hop += this.hopV * h; if (this.hop < 0) { this.hop = 0; this.hopV = 0; }
    }
    this.x += (this.tx - this.x) * (1 - Math.exp(-dt * 9));
    // コマ撮りの質感: 毎秒15コマで更新し、キックとつかんでいる間だけ即座に反映する
    this.clock += dt;
    if (this.clock > 1 / 15 || snd.kick || this.grab) { this.clock = 0; this.shown = { ...this.a, hop: this.hop, x: this.x, reach: this.reach, mouth: playing ? snd.voice : this.shown.mouth * .5 }; }
    this.solve();
  }

  // 角度から各パーツの位置を求め、低い方の足を床に着ける
  solve() {
    const a = this.shown, J = {}, rot = ([x, y], r) => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
    const add = (p, q) => [p[0] + q[0], p[1] + q[1]], tr = a.torso * RAD;
    J.torso = { p: [0, 0], r: tr };
    J.head = { p: rot(this.at.neck, tr), r: tr * .4 + a.head * this.k.head * RAD };
    J.head.p[1] += this.k.sink;
    for (const s of ['L', 'R']) {
      const chain = (n1, n2, root, base) => {
        const r1 = base - side(s) * a[n1 + s] * RAD, r2 = r1 - side(s) * a[n2 + s] * RAD, p2 = add(root, rot([0, this.len[n1 + s]], r1));
        J[n1 + s] = { p: root, r: r1 }; J[n2 + s] = { p: p2, r: r2, end: add(p2, rot([0, this.len[n2 + s]], r2)) };
      };
      chain('upperArm', 'foreArm', rot(this.at['shoulder' + s], tr), tr);
      chain('thigh', 'shin', rot(this.at['hip' + s], tr), 0);
    }
    const low = Math.max(...['shinL', 'shinR'].flatMap((n) => this.art[n].soles.map((q) => J[n].p[1] + rot(q, J[n].r)[1])));
    for (const n in J) for (const k of ['p', 'end']) if (J[n][k]) J[n][k] = add(J[n][k], [a.x * this.k.x, -low - a.hop * this.k.hop]);
    this.J = J;
  }

  draw(g, cx, floor, scale) {
    this.view = { cx, floor, scale };
    const piece = (art, j, dx = 0, dy = 0, tilt = 0) => {
      for (const sh of [true, false]) {
        g.save();
        g.translate(cx, floor); g.scale(scale, scale);
        if (sh) { g.translate(9, 12); g.globalAlpha = .3; }
        g.translate(j.p[0], j.p[1]); g.rotate(j.r); g.translate(dx, dy); g.rotate(tilt);
        g.drawImage(sh ? art.shadow : art.img, art.x, art.y, art.w, art.h);
        g.restore();
      }
    };
    const pin = (p) => {
      if (!options.pins) return;
      g.save(); g.translate(cx + p[0] * scale, floor + p[1] * scale); g.scale(scale, scale);
      g.fillStyle = INK; g.beginPath(); g.arc(1.5, 2.5, 10, 0, 7); g.fill();
      g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
      g.fillStyle = '#f3dd9c'; g.beginPath(); g.arc(-2.5, -3, 3.4, 0, 7); g.fill();
      g.restore();
    };
    const J = this.J, A = this.art;
    for (const s of ['L', 'R']) { piece(A['thigh' + s], J['thigh' + s]); piece(A['shin' + s], J['shin' + s]); pin(J['shin' + s].p); }
    piece(A.torso, J.torso); pin(J.thighL.p); pin(J.thighR.p);
    const arm = (s) => { piece(A['upperArm' + s], J['upperArm' + s]); piece(A['foreArm' + s], J['foreArm' + s]); pin(J['upperArm' + s].p); pin(J['foreArm' + s].p); };
    arm('L');
    const H = A.head, m = this.shown.mouth;
    if (H.lower && m <= .04) piece(H.whole, J.head); // 閉じている間は切れ目を見せない
    else if (H.lower) {
      piece(H.lower, J.head);
      const lift = m * 58, tilt = m * -5 * RAD;
      if (m > .04) {
        g.save(); g.translate(cx, floor); g.scale(scale, scale); g.translate(...J.head.p); g.rotate(J.head.r);
        const i = (H.r - H.l) * .1; g.fillStyle = '#2a0a10'; g.beginPath();
        g.moveTo(H.l + i, H.y + 4); g.lineTo(H.r - i, H.y + 4); g.lineTo(H.r - i, H.y - lift - 6); g.lineTo(H.l + i, H.y - lift - 6); g.fill(); g.restore();
      }
      piece(H.upper, J.head, 0, -lift, tilt);
    } else piece(H.upper, J.head);
    arm('R');
  }

  // 画面座標から、つかめるパーツを探す
  pick(x, y) {
    if (!this.view) return; // まだ一度も描いていない
    const { cx, floor, scale } = this.view, q = [(x - cx) / scale, (y - floor) / scale];
    const near = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(q[0] - a[0] - d[0] * t, q[1] - a[1] - d[1] * t); };
    const J = this.J, on = [];
    for (const s of ['R', 'L']) on.push(['foreArm' + s, J['foreArm' + s].p, J['foreArm' + s].end, 62], ['upperArm' + s, J['upperArm' + s].p, J['foreArm' + s].p, 52], ['shin' + s, J['shin' + s].p, J['shin' + s].end, 66], ['thigh' + s, J['thigh' + s].p, J['shin' + s].p, 58]);
    const h = J.head, up = (d) => [h.p[0] + Math.sin(h.r) * d, h.p[1] - Math.cos(h.r) * d];
    on.splice(2, 0, ['head', up(110), up(280), 170]);
    return on.find(([, a, b, r]) => near(a, b) < r)?.[0];
  }
  drag(n, x, y) {
    const { cx, floor, scale } = this.view, p = this.J[n].p, dx = (x - cx) / scale - p[0], dy = (y - floor) / scale - p[1];
    let deg;
    if (n === 'head') deg = (Math.atan2(dx, -dy) - this.J.torso.r * .4) / RAD / this.k.head;
    else {
      const parent = { fore: 'upperArm', shin: 'thigh', uppe: 'torso' }[n.slice(0, 4)];
      const base = !parent ? 0 : parent === 'torso' ? this.J.torso.r : this.J[parent + n.slice(-1)].r;
      deg = (base - Math.atan2(-dx, dy)) / RAD * side(n);
    }
    const cur = this.grab?.n === n ? this.grab.angle : this.a[n];
    deg += Math.round((cur - deg) / 360) * 360; // 逆回りに一周しないように
    if (n === 'head') deg = Math.max(-70, Math.min(70, deg));
    this.grab = { n, angle: deg };
  }
  release() { this.grab = null; }
}


// ミニチュアの体に大きな実写の顔を載せた版。動きの仕組みは紙人形と同じで、肩・ひじ・股・ひざ・首・口が動く
export class MiniPuppet extends Puppet {
  constructor(body = 'toy') { super(); this.base = mini[body]; }
  k = { head: .5, hop: .7, x: .5, sink: 30 };
  rest = pose(1, 14, [9, 4], [17, -14], [1, -1], [1, -1]);

  sets = new Map(); face = mini.faces[new URLSearchParams(location.search).get('face')] || mini.faces[mini.face];
  // 服1着ぶんのパーツを読んで組み立てる。一度作ったら使い回す
  dress(title) {
    const body = this.look(title), key = this.face.lit ? title : body;
    if (!this.sets.has(key)) this.sets.set(key, this.build(body, lightOf(title)).catch((e) => { this.sets.delete(key); throw e; }));
    return this.sets.get(key);
  }
  async build(body, light) {
    const P = body.parts, files = {}, art = {}, len = {}; let at;
    await Promise.all([...new Set([...Object.values(P), ...(body.reach ? [body.reach] : [])].map((d) => d.src))].map(async (src) => { files[src] = await load(src); }));
    const unit = mini.bodySize / (body.soleY - P.torso.neck[1]);
    for (const [n, def] of Object.entries(P)) {
      const d = this.cut(files[def.src], def), [a, b] = n === 'torso' ? [d.hip, d.neck] : [d.from, d.to];
      len[n] = Math.hypot(b[0] - a[0], b[1] - a[1]) * unit * (def.zoom || 1);
      const p = place(d.image, a, b, len[n], n === 'torso' ? -1 : 1);
      art[n] = trim(cutout(p, 0));
      if (n === 'torso') at = Object.fromEntries(['neck', 'shoulderL', 'shoulderR', 'hipL', 'hipR'].map((k) => [k, p.map(d[k])]));
      if (n.startsWith('shin')) art[n].soles = soles(art[n]);
    }
    if (body.reach) { // 大きく映るので、2倍の細かさで持つ
      const f = body.reach, d = this.cut(files[f.src], f), l = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1]) * f.size;
      art.reach = trim(cutout(place(d.image, d.from, d.to, l * 2, 1), 0)); len.reach = l;
    }
    if (this.face.lit) for (const n in art) art[n].img = relight(art[n].img, light, n === 'torso' ? 'body' : n === 'reach' ? 'L' : n.slice(-1));
    this.photo ||= load(this.face.src); const image = await this.photo;
    if (this.face.lit) art.head = makeHead({ ...this.face, image: relight(image, light, 'head') }, mini.headSize, 0);
    else art.head = this.head ||= makeHead({ ...this.face, image }, mini.headSize, 0);
    return { body, art, len, at };
  }
  put({ body, art, len, at }) { this.body = body; this.art = art; this.len = len; this.at = at; }
  // 曲に合わせて着替える。soon=次に来そうな曲の服は先に読んでおく
  look(title) { return this.base === mini.toy && outfits[title] || this.base; }
  async song(title, soon = []) {
    this.want = title; const set = await this.dress(title);
    if (this.want !== title) return;
    if (this.art !== set.art) this.put(set);
    if (this.face.lit) for (const k of this.sets.keys()) if (k !== title && !soon.includes(k)) this.sets.delete(k); // スマホのメモリを使いすぎないよう、前後の曲だけ残す
    for (const t of soon) this.dress(t).catch(() => {});
  }
  async init(title) {
    this.put(await this.dress(title)); this.reset();
  }
  reset() { this.left = 0; this.wait = 3; this.reachV = 0; this.turn = 0; super.reset(); }
  nextPose() {
    super.nextPose();
    const some = ([a, b]) => a + Math.floor(Math.random() * (b - a + 1));
    if (this.left > 0) { if (!--this.left) this.wait = some(REACH.rest); }
    else if (--this.wait <= 0) this.left = some(REACH.beats);
    if (!this.left) return;
    const [u, f] = REACH.arms[this.turn++ % REACH.arms.length];
    this.target = { ...this.target, upperArmL: u, foreArmL: f, upperArmR: 44, foreArmR: -188 }; // マイクは口元のまま
  }
  update(dt, snd, playing, calm) {
    if (!playing) this.left = 0;
    const to = !this.left || this.grab?.n.endsWith('ArmL') ? 0 : (this.since < .26 ? 1 : REACH.back) * (calm ? .45 : 1), n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (let i = 0; i < n; i++) { this.reachV += ((to - this.reach) * 620 - this.reachV * 30) * h; this.reach += this.reachV * h; }
    super.update(dt, snd, playing, calm);
  }
  // 突き出した腕を、カメラから見た遠近に直す
  solve() {
    super.solve();
    const q = Math.max(0, Math.min(1.12, this.shown.reach || 0)); this.arm = null;
    if (q < .02) return;
    const J = this.J, up = J.upperArmL, fore = J.foreArmL, [a, b] = REACH.tilt.map((t) => t * q * RAD), L = this.len.upperArmL;
    const dir = (r) => [-Math.sin(r), Math.cos(r)], d1 = dir(up.r), d2 = dir(fore.r);
    // 腕に沿った距離 y(ひじから先は L を足した所)の、画面上の位置と大きさ
    const at = (y1, y2) => { const k = REACH.eye / (REACH.eye - y1 * Math.sin(a) - y2 * Math.sin(b)), m = y1 * Math.cos(a), n = y2 * Math.cos(b); return { k, x: up.p[0] + (d1[0] * m + d2[0] * n) * k, y: up.p[1] + (d1[1] * m + d2[1] * n) * k }; };
    this.arm = { upperArmL: (y) => at(y, 0), foreArmL: (y) => at(L, y) };
    const e = at(L, 0), w = at(L, this.len.foreArmL); fore.p = [e.x, e.y]; fore.end = [w.x, w.y];
    if (!this.art.reach || q < .3) return;
    // 専用の腕に差し替える。ひじから手首までは細く絞り、突き出すほど全体を大きくする
    const l = this.len.reach, size = .48 + .52 * q, thin = 1 - (1 - this.body.reach.taper) * Math.min(1, q);
    this.arm.foreArmL = (y2) => {
      const y = y2 / 2, m = Math.max(0, Math.min(l, y)), v = (Math.min(0, y) * thin + m * thin + (1 - thin) * m * m / (2 * l) + Math.max(0, y - l)) * size;
      return { k: (thin + (1 - thin) * m / l) * size / 2, x: e.x + d2[0] * v, y: e.y + d2[1] * v };
    };
    const t = this.arm.foreArmL(l * 2); fore.end = [t.x, t.y]; this.arm.swap = true;
  }
  // 手前ほど大きくなる腕を、まっすぐな向きのまま1画素の行ごとに作ってから、回転して描く
  limb(g, n) {
    const art = this.art[n === 'foreArmL' && this.arm.swap ? 'reach' : n], j = this.J[n], R = 2.5, N = 60, cos = Math.cos(j.r), sin = Math.sin(j.r), k = art.img.height / art.h;
    const pts = Array.from({ length: N + 1 }, (_, i) => { const y = art.y + art.h * i / N, p = this.arm[n](y), X = p.x - j.p[0], Y = p.y - j.p[1]; return { y, k: p.k, u: X * cos + Y * sin, v: Y * cos - X * sin }; });
    const x0 = Math.min(...pts.map((p) => p.u + art.x * p.k)) - 1, x1 = Math.max(...pts.map((p) => p.u + (art.x + art.w) * p.k)) + 1, y0 = pts[0].v, y1 = pts[N].v;
    const c = (this.sheet ||= canvas(1, 1)), w = Math.ceil((x1 - x0) * R), h = Math.ceil((y1 - y0) * R);
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    const s = c.getContext('2d'); s.clearRect(0, 0, w + 2, h + 2);
    for (let row = 0, i = 0; row < h; row++) {
      const v = y0 + (row + .5) / R; while (i < N - 1 && pts[i + 1].v < v) i++;
      const a = pts[i], b = pts[i + 1], t = (v - a.v) / (b.v - a.v), z = a.k + (b.k - a.k) * t, sy = (a.y + (b.y - a.y) * t - art.y) * k;
      s.drawImage(art.img, 0, Math.max(0, Math.min(art.img.height - 1, sy - .5)), art.img.width, 1, (a.u + (b.u - a.u) * t + art.x * z - x0) * R, row, art.w * z * R, 1);
    }
    g.save(); g.translate(...j.p); g.rotate(j.r); g.drawImage(c, 0, 0, w, h, x0, y0, w / R, h / R); g.restore();
  }
  // 輪郭で切り抜き、必要なら左右を反転する
  cut(image, def) {
    const c = canvas(image.width, image.height), g = c.getContext('2d'), W = image.width;
    if (def.flip) { g.translate(W, 0); g.scale(-1, 1); }
    if (def.cap) { g.fillStyle = def.capColor || '#121213'; g.beginPath(); g.arc(...def.from, def.cap, 0, 7); g.fill(); }
    g.beginPath(); def.cut.forEach((p) => g.lineTo(...p)); g.closePath(); g.clip(); g.drawImage(image, 0, 0);
    const out = { image: c };
    for (const [k, v] of Object.entries(def)) if (Array.isArray(v) && k !== 'cut') out[k] = def.flip ? [W - v[0], v[1]] : v;
    return out;
  }
  draw(g, cx, floor, scale) {
    this.view = { cx, floor, scale };
    const J = this.J, H = this.art.head, m = this.shown.mouth, k = mini.headSize / LEN.head;
    const at = (j, f) => { g.save(); g.translate(cx, floor); g.scale(scale, scale); g.translate(...j.p); g.rotate(j.r); f(); g.restore(); };
    const put = (art) => g.drawImage(art.img, art.x, art.y, art.w, art.h);
    const parts = (...names) => names.forEach((n) => {
      if (!this.arm?.[n]) return at(J[n], () => put(this.art[n]));
      g.save(); g.translate(cx, floor); g.scale(scale, scale); this.limb(g, n); g.restore();
    });
    for (const n of ['shinL', 'shinR']) { // 足ごとの影。床から離れるほど薄い
      const f = J[n].end, up = Math.min(1, Math.max(0, (-f[1] - 45) / 90));
      g.save(); g.translate(cx + f[0] * scale, floor); g.scale(scale, scale * .13); g.globalAlpha = 1 - up * .7;
      const s = g.createRadialGradient(0, 0, 0, 0, 0, 95); s.addColorStop(0, 'rgba(28,18,22,.6)'); s.addColorStop(1, 'rgba(28,18,22,0)');
      g.fillStyle = s; g.fillRect(-95, -95, 190, 190); g.restore();
    }
    parts('shinL', 'shinR', 'thighL', 'thighR', 'upperArmL', 'upperArmR', 'torso');
    at(J.head, () => {
      if (!H.lower) return put(H.upper);
      if (m <= .04) return put(H.whole);
      const lift = m * 40 * k, tilt = m * -4 * RAD, i = (H.r - H.l) * .08;
      // 下あごの切り口から上あごの切り口まで、切れ目の肌を少しずつ傾けながら伸ばして埋める
      const N = 12, far = [Math.cos(tilt) * H.x - Math.sin(tilt) * H.y, Math.sin(tilt) * H.x + Math.cos(tilt) * H.y - lift];
      for (let n = 0; n < N; n++) {
        const t = n / (N - 1), a = tilt * t;
        g.save(); g.translate(H.x + (far[0] - H.x) * t, H.y + (far[1] - H.y) * t); g.rotate(a);
        const b = lift / N + Math.abs(tilt) * H.w / N + 1.5; g.drawImage(H.strip, 0, -b / 2, H.w, b); g.restore();
      }
      put(H.lower);
      g.fillStyle = '#2a0a10'; g.fillRect(H.l + i, H.y - lift - 6, H.r - H.l - i * 2, lift + 10);
      g.translate(0, -lift); g.rotate(tilt); put(H.upper);
    });
    parts('foreArmL', 'foreArmR'); // 手とマイクは顔の手前
  }
  pick(x, y) {
    if (!this.view) return; // まだ一度も描いていない
    const { cx, floor, scale } = this.view, q = [(x - cx) / scale, (y - floor) / scale], J = this.J;
    const near = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1.5, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(q[0] - a[0] - d[0] * t, q[1] - a[1] - d[1] * t); };
    for (const s of ['R', 'L']) if (near(J['foreArm' + s].p, J['foreArm' + s].end) < 26) return 'foreArm' + s;
    const { p, r } = J.head, d = mini.headSize / 2;
    if (Math.hypot(q[0] - p[0] - Math.sin(r) * d, q[1] - p[1] + Math.cos(r) * d) < d * .9) return 'head';
    for (const s of ['R', 'L']) {
      if (near(J['upperArm' + s].p, J['foreArm' + s].p) < 26) return 'upperArm' + s;
      if (near(J['shin' + s].p, J['shin' + s].end) < 38) return 'shin' + s;
      if (near(J['thigh' + s].p, J['shin' + s].p) < 38) return 'thigh' + s;
    }
  }
}
