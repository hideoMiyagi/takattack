// 写真が届くまでの仮パーツ。布やマネキンの陰影を計算で描く。全部の写真が揃ったら不要
const S = 1.6;
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 5) * .15;

const MAT = {
  heather: (x, y) => { const n = 150 + hash(x | 0, (y / 3) | 0) * 34; return [n, n, n + 4]; },
  denim: (x, y, u) => { const f = 1.15 - Math.abs(u) * .45, tw = ((x + y) % 4 < 2 ? 10 : -6); return [62 * f + tw, 92 * f + tw, 142 * f + tw]; },
  check: (x, y) => { const a = (x / 26 | 0) % 2, b = (y / 26 | 0) % 2; return a && b ? [40, 22, 24] : a || b ? [138, 28, 30] : [214, 48, 42]; },
  puffer: (x, y) => { const q = Math.abs(((y / 62) % 1) - .5) * 2, k = 1.35 - q * q * 1.05; return [48 * k, 52 * k, 58 * k]; },
  track: (x, y, u) => (Math.abs(u - .45) < .1 || Math.abs(u - .75) < .08 ? [236, 234, 226] : [30, 92, 66]),
  mannequin: () => [205, 202, 198],
  knit: (x, y) => { const k = (Math.sin(x * .55) * .5 + .5) * 40; return [226 - k, 160 - k, 30]; },
  white: () => [240, 239, 234], rubber: () => [205, 196, 178], black: () => [44, 42, 46], metal: () => [150, 153, 160],
};

function sheet(w, h) { const c = document.createElement('canvas'); c.width = w * S; c.height = h * S; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(S, S); return { c, g, w, h }; }

// 形(path)を、素材(mat)と陰影で塗る
function cloth(sh, path, mat, { folds = 1, seed = 0 } = {}) {
  const m = sheet(sh.w, sh.h); m.g.fill(new Path2D(path));
  const W = m.c.width, H = m.c.height, im = m.g.getImageData(0, 0, W, H), d = im.data;
  for (let y = 0; y < H; y++) {
    let l = 0, r = W - 1;
    while (l < W && d[(y * W + l) * 4 + 3] < 128) l++;
    while (r > l && d[(y * W + r) * 4 + 3] < 128) r--;
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4; if (!d[o + 3]) continue;
      const u = Math.max(-1, Math.min(1, ((x - l) / Math.max(1, r - l)) * 2 - 1));
      let lum = .42 + .72 * Math.max(0, -u * .5 + Math.sqrt(1 - u * u) * .8);
      if (folds) { const wy = y * .02 + x * .009, q = fbm(x * .013 + seed, wy), q2 = fbm(x * .013 + seed + .05, wy + .06); lum += (q - q2) * 5.5 * folds; }
      lum += (hash(x, y + seed * 99) - .5) * .13;
      const k = MAT[mat](x, y, u); d[o] = k[0] * lum; d[o + 1] = k[1] * lum; d[o + 2] = k[2] * lum;
    }
  }
  m.g.putImageData(im, 0, 0);
  sh.g.drawImage(m.c, 0, 0, sh.w, sh.h);
}
const px = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.map((n) => n * S) : v]));
const line = (g, p, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(new Path2D(p)); };

function upperArm(mat, seed) {
  const s = sheet(140, 240);
  cloth(s, 'M22 34 L52 8 L92 10 L122 40 L118 130 L108 226 L34 230 L26 130Z', mat, { seed });
  return { image: s.c, ...px({ from: [71, 42], to: [71, 205] }) };
}
function foreArm(mat, seed, mic) {
  const s = sheet(190, 390);
  if (mic) {
    cloth(s, 'M80 262 L112 262 L108 330 L84 330Z', 'black', { folds: 0 });
    cloth(s, 'M70 336 L82 322 L110 322 L122 336 L122 360 L110 378 L82 378 L70 360Z', 'metal', { folds: .3 });
    for (let i = 0; i < 5; i++) line(s.g, `M72 ${332 + i * 9} L120 ${332 + i * 9} M${78 + i * 9} 325 L${78 + i * 9} 376`, 'rgba(20,20,24,.45)', 1.5);
    cloth(s, 'M46 218 L66 200 L126 200 L146 220 L148 268 L130 290 L62 290 L44 268Z', 'mannequin', { folds: .3, seed });
    line(s.g, 'M48 228 L104 226 M46 246 L106 244 M50 266 L104 264 M106 214 L108 278', 'rgba(60,50,50,.5)', 3);
  } else {
    cloth(s, 'M58 200 L128 200 L150 236 L176 252 L170 268 L142 266 L140 330 L126 334 L120 288 L116 346 L101 348 L97 290 L88 342 L74 338 L76 286 L60 322 L48 314 L56 256Z', 'mannequin', { folds: .3, seed });
  }
  cloth(s, 'M50 34 L72 10 L116 10 L138 36 L136 120 L128 212 L62 212 L54 120Z', mat, { seed });
  cloth(s, 'M58 198 L132 198 L130 224 L60 224Z', mat === 'check' ? 'black' : mat, { folds: .4, seed });
  return { image: s.c, ...px({ from: [94, 40], to: [94, 226] }) };
}
function thigh(mat, seed) {
  const s = sheet(170, 250);
  cloth(s, 'M20 30 L48 8 L124 8 L150 32 L146 140 L134 238 L38 240 L26 140Z', mat, { seed });
  return { image: s.c, ...px({ from: [85, 42], to: [85, 208] }) };
}
function shin(mat, seed, dir) {
  const s = sheet(300, 320), f = (p) => p.replace(/(-?\d+) (-?\d+)/g, (_, x, y) => `${dir > 0 ? x : 300 - x} ${y}`);
  cloth(s, f('M96 214 L176 212 L206 236 L262 250 L280 274 L280 290 L92 290Z'), dir > 0 ? 'white' : 'check', { folds: .5, seed });
  cloth(s, f('M88 280 L284 278 L282 304 L90 306Z'), dir > 0 ? 'rubber' : 'white', { folds: 0 });
  line(s.g, f('M172 232 L194 220 M186 242 L208 229 M202 249 L222 237'), dir > 0 ? '#25222a' : '#fff', 5);
  cloth(s, f('M80 34 L104 8 L164 8 L190 36 L186 130 L196 226 L82 228 L88 130Z'), mat, { seed });
  return { image: s.c, ...px({ from: [dir > 0 ? 135 : 165, 40], to: [dir > 0 ? 135 : 165, 240] }) };
}
function torso() {
  const s = sheet(330, 390);
  cloth(s, 'M118 24 L212 24 L292 62 L300 130 L282 250 L286 366 L46 368 L48 250 L30 130 L38 62Z', 'heather', { seed: 3, folds: 1.3 });
  cloth(s, 'M48 344 L286 342 L284 374 L48 376Z', 'heather', { seed: 8, folds: .5 });
  cloth(s, 'M92 40 L122 14 L208 14 L238 40 L204 86 L165 104 L126 86Z', 'heather', { seed: 12, folds: 1.6 });
  line(s.g, 'M88 252 L112 214 L218 214 L242 252 L242 318 L88 320Z', 'rgba(40,40,48,.45)', 3);
  line(s.g, 'M138 92 L134 182 M192 92 L198 168', '#f4f1ea', 6);
  return { image: s.c, ...px({ neck: [165, 58], hip: [165, 343], shoulderL: [54, 98], shoulderR: [276, 98], hipL: [106, 336], hipR: [224, 336] }) };
}
function head(neck = true) {
  const s = sheet(420, 480);
  if (neck) cloth(s, 'M150 350 L270 350 L276 466 L144 466Z', 'mannequin', { folds: .3, seed: 4 });
  cloth(s, 'M44 214 L66 206 L78 300 L58 296 L42 262Z M376 214 L354 206 L342 300 L362 296 L378 262Z', 'mannequin', { folds: 0 });
  cloth(s, 'M66 150 L354 150 L358 270 L338 352 L282 416 L210 432 L138 416 L82 352 L62 270Z', 'mannequin', { folds: .5, seed: 2 });
  cloth(s, 'M60 168 L70 92 L120 34 L210 14 L300 34 L350 92 L360 168Z', 'knit', { seed: 5, folds: .7 });
  cloth(s, 'M50 132 L370 130 L374 196 L46 198Z', 'knit', { seed: 9, folds: .4 });
  // 実際の顔に見せかけず、写真待ちだと分かるようにする
  s.g.fillStyle = '#1c1216'; s.g.textAlign = 'center'; s.g.textBaseline = 'middle';
  s.g.font = '900 104px "Zen Kaku Gothic New","Hiragino Kaku Gothic ProN",sans-serif'; s.g.fillText('顔', 210, 268);
  return { image: s.c, ...px({ neck: [210, neck ? 436 : 430], top: [210, 16], mouth: [210, 352] }) };
}

export const placeholders = {
  head: () => head(), miniHead: () => head(false), torso,
  upperArmL: () => upperArm('check', 1), foreArmL: () => foreArm('check', 2, false),
  upperArmR: () => upperArm('puffer', 6), foreArmR: () => foreArm('puffer', 7, true),
  thighL: () => thigh('denim', 3), shinL: () => shin('denim', 4, -1),
  thighR: () => thigh('track', 8), shinR: () => shin('track', 9, 1),
};
