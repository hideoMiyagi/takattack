// 曲名を、ペンで書くように一文字ずつ描く。一定時間ごとに消して書き直す
const TIME = {
  hold: 10,   // 書き終わってから、次に消し始めるまで(秒)
  letter: .5, // 1文字を書く時間
  lift: .07,  // 次の画や文字へ移る間
  erase: .7,  // 全体を消す時間
  blank: .35, // 消えてから書き始めるまで
};
// 書き順。文字の外枠を 0〜1 とした位置で、| が画の区切り。ここに無い文字は左から順に現れる
const ORDER = {
  A: '.65,.05 .4,.5 .05,.95|.65,.05 .75,.5 .9,.95|.4,.7 .8,.7', B: '.2,.2 .12,.95|.05,.25 .55,.05 .3,.4 .9,.35 .7,.75 .1,.95', C: '.8,.5 .88,.05|.6,.3 .2,.6 .15,.9 .5,.92 .92,.75',
  D: '.1,.08 .3,.3 .3,.7 .05,.95|.1,.05 .6,.25 .97,.55 .6,.8 .05,.97', E: '.25,.1 .3,.4 .15,.95|.2,.1 .6,.22 .95,.2|.3,.55 .7,.5|.1,.95 .9,.88', F: '.4,.2 .2,.97|.05,.3 .5,.12 .95,.05|.05,.6 .85,.4',
  G: '.85,.25 .75,.05 .3,.3 .05,.65 .3,.85 .6,.7|.6,.55 .95,.5 .85,.97', H: '.35,.08 .1,.95|.65,.05 .75,.95|.25,.5 .95,.5', I: '.5,.3 .25,.97|.55,.12 .8,.05', J: '.25,.25 .95,.05|.75,.15 .7,.7 .5,.95 .05,.7',
  K: '.25,.05 .1,.97|.85,.15 .2,.6|.3,.55 .85,.5 .6,.85 .95,.8', L: '.35,.05 .1,.95 .6,.65 .7,.95', M: '.3,.05 .05,.97|.3,.05 .5,.6 .85,.05|.85,.05 .85,.97', N: '.3,.05 .1,.97|.3,.05 .65,.95|.65,.95 .9,.05',
  O: '.6,.03 .15,.4 .1,.85 .4,.97 .8,.6 .9,.2 .6,.03', P: '.3,.15 .15,.95|.1,.1 .95,.05 .6,.4 .25,.65', Q: '.6,.05 .15,.3 .1,.7 .5,.95 .9,.6 .85,.2 .6,.05|.3,.3 .95,.95', R: '.25,.15 .15,.95|.1,.2 .5,.05 .8,.2 .65,.45 .3,.6 .6,.9 .9,.6',
  S: '.65,.3 .9,.05 .15,.15 .75,.6 .9,.92 .05,.95 .1,.7', T: '.05,.3 .1,.15 .95,.05|.45,.15 .35,.97', U: '.2,.08 .2,.3 .1,.95 .6,.9 .85,.05', V: '.2,.05 .3,.95 .85,.05', W: '.1,.05 .15,.95 .5,.35 .65,.95 .9,.05',
  X: '.15,.08 .9,.95|.9,.05 .05,.97', Y: '.4,.1 .35,.5 .6,.6 .8,.1|.8,.1 .9,.6 .6,.97 .05,.7', Z: '.15,.1 .95,.05 .15,.95 .9,.9|.2,.55 .8,.4',
};
const SOFT = .035, PAD = 12; // ペン先のにじみ(秒)、文字のはみ出しの余白(px)

// 書き順を、細かい点 [x, y, 時刻] に分ける。w, h は文字の大きさ
function trace(ch, w, h) {
  const lines = (ORDER[ch] || '0,.5 1,.5').split('|').map((l) => l.split(' ').map((p) => { const [x, y] = p.split(',').map(Number); return [x * w, y * h]; }));
  const span = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), total = lines.reduce((t, l) => t + l.slice(1).reduce((n, p, i) => n + span(l[i], p), 0), 0);
  const out = []; let t = 0;
  lines.forEach((l, k) => {
    if (k) t += TIME.lift;
    for (let i = 1; i < l.length; i++) {
      const d = span(l[i - 1], l[i]), n = Math.max(2, Math.ceil(d / 2)), sec = d / total * TIME.letter;
      for (let j = 0; j <= n; j++) out.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * j / n, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * j / n, t + sec * j / n]);
      t += sec;
    }
  });
  return { pts: out, sec: t, sweep: !ORDER[ch] };
}

export class Lettering {
  phase = 'hold'; t = 0;
  constructor(button) {
    this.el = button; this.span = button.firstElementChild;
    this.c = document.createElement('canvas'); this.c.setAttribute('aria-hidden', 'true'); this.c.hidden = true; button.append(this.c); this.g = this.c.getContext('2d');
  }
  // 新しい曲名。フォントが届いてから書き始める
  async set(text) {
    this.span.textContent = text; this.ready = false; this.el.classList.add('writing'); this.c.hidden = true;
    const css = getComputedStyle(this.span);
    await Promise.race([document.fonts?.load(`${css.fontSize} ${css.fontFamily}`, text).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    if (this.span.textContent !== text) return;
    this.build(); this.go('write');
  }
  // 文字の画素ごとに「いつ書かれるか」を決めておく
  build() {
    const text = this.span.textContent, d = Math.min(2, devicePixelRatio || 1), css = getComputedStyle(this.span), box = this.el.getBoundingClientRect();
    const mark = document.createElement('i'); mark.style.cssText = 'display:inline-block;width:0;height:0'; this.span.prepend(mark);
    const base = mark.getBoundingClientRect().bottom - box.top; mark.remove();
    const W = this.c.width = Math.ceil((box.width + PAD * 2) * d), H = this.c.height = Math.ceil((box.height + PAD * 2) * d);
    this.c.style.cssText = `left:${-PAD}px;top:${-PAD}px;width:${W / d}px;height:${H / d}px`;
    const s = document.createElement('canvas'); s.width = W; s.height = H; const g = s.getContext('2d', { willReadFrequently: true });
    g.font = `${css.fontWeight} ${parseFloat(css.fontSize) * d}px ${css.fontFamily}`; g.fillStyle = '#fff';
    this.ink = this.g.createImageData(W, H); this.alpha = new Float32Array(W * H); this.when = new Float32Array(W * H).fill(-1);
    const node = this.span.firstChild, r = document.createRange(); let start = 0, at = 0;
    for (const ch of text) {
      const from = at; at += ch.length; if (!ch.trim()) { start += TIME.lift; continue; }
      r.setStart(node, from); r.setEnd(node, at);
      const x = (r.getBoundingClientRect().left - box.left + PAD) * d, y = (base + PAD) * d, m = g.measureText(ch);
      const l = x - m.actualBoundingBoxLeft, top = y - m.actualBoundingBoxAscent, w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      g.clearRect(0, 0, W, H); g.fillText(ch, x, y);
      const x0 = Math.max(0, Math.floor(l) - 2), y0 = Math.max(0, Math.floor(top) - 2), bw = Math.min(W - x0, Math.ceil(w) + 4), bh = Math.min(H - y0, Math.ceil(h) + 4);
      if (bw < 1 || bh < 1) continue; // 長い曲名の、枠からはみ出た文字
      const px = g.getImageData(x0, y0, bw, bh).data, { pts, sec, sweep } = trace(ch, w, h);
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
        const a = px[(j * bw + i) * 4 + 3]; if (!a) continue;
        const k = (y0 + j) * W + x0 + i, X = x0 + i - l, Y = y0 + j - top; let best = 1e9, when = 0;
        if (sweep) when = Math.max(0, Math.min(1, (X + Y * .25) / (w + h * .25))) * sec;
        else for (const p of pts) { const q = (p[0] - X) ** 2 + (p[1] - Y) ** 2; if (q < best) { best = q; when = p[2]; } }
        this.alpha[k] = Math.min(255, this.alpha[k] + a); if (this.when[k] < 0) this.when[k] = start + when;
      }
      start += sec + TIME.lift;
    }
    this.total = start; this.ready = true;
    const p = this.ink.data; for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255;
  }
  go(phase) { this.phase = phase; this.t = 0; const live = phase !== 'hold'; this.el.classList.toggle('writing', live); this.c.hidden = !live; if (live) this.paint(); }
  resize() { if (this.ready) { this.build(); if (this.phase !== 'hold') this.paint(); } }
  update(dt, calm) {
    if (!this.ready) return;
    if (calm) { if (this.phase !== 'hold') this.go('hold'); return; }
    this.t += dt;
    if (this.phase === 'hold') { if (this.t > TIME.hold) this.go('erase'); return; }
    if (this.phase === 'erase' && this.t > TIME.erase + TIME.blank) return this.go('write');
    if (this.phase === 'write' && this.t > this.total + SOFT) return this.go('hold');
    this.paint();
  }
  paint() {
    const p = this.ink.data, { alpha, when, total } = this, wipe = this.phase === 'erase', now = wipe ? this.t / TIME.erase * (total + SOFT) : this.t, soft = wipe ? SOFT * total / TIME.erase : SOFT;
    for (let i = 0; i < alpha.length; i++) if (alpha[i]) { const v = Math.max(0, Math.min(1, (now - when[i]) / soft)); p[i * 4 + 3] = alpha[i] * (wipe ? 1 - v : v); }
    this.g.putImageData(this.ink, 0, 0);
  }
}
