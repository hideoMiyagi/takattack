// ラップに合わせて、歌詞を1行ずつ小さく出す。歌詞と時間は public/music の .lrc ファイルで直す
const LEAD = .12; // 声より少し早く出すと、ぴったりに見える(秒)

export class Lyrics {
  lines = []; now = -1;
  constructor(el) { this.el = el; }
  set(lines = []) {
    this.lines = lines; this.now = -1; this.el.textContent = '';
    const text = [...new Set(lines.map((l) => l[1]).join(''))].join(''), css = getComputedStyle(this.el);
    if (text) document.fonts?.load(`${css.fontSize} ${css.fontFamily}`, text).catch(() => {}); // 出す瞬間に書体が変わらないよう、先に読み込む
  }
  update(time, show) {
    let i = -1; if (show) while (i + 1 < this.lines.length && this.lines[i + 1][0] <= time + LEAD) i++;
    if (i === this.now) return;
    this.now = i; const text = this.lines[i]?.[1] || '';
    this.el.textContent = text; if (!text) return;
    this.el.style.setProperty('--tilt', (i % 2 ? .8 : -.8) + 'deg');
    this.el.getAnimations?.().forEach((a) => { a.cancel(); a.play(); });
  }
}
