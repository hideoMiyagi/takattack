// 再生中の音を、9つの帯域・キック・声の強さに変換する
const EDGES = [35, 75, 130, 230, 420, 800, 1500, 2900, 5600, 12000];

const FFT = 2048, MIN_DB = -85, MAX_DB = -2; // 音圧の高い曲でも低音が振り切れない範囲

// AnalyserNode と同じ値を、波形から直接計算する(音を出せない間の動き用)
const WINDOW = Float32Array.from({ length: FFT }, (_, i) => .42 - .5 * Math.cos(2 * Math.PI * i / FFT) + .08 * Math.cos(4 * Math.PI * i / FFT));
const re = new Float32Array(FFT), im = new Float32Array(FFT);
function spectrum(pcm, end, out) {
  for (let i = 0, j = 0; i < FFT; i++) {
    re[j] = (pcm[end - FFT + i] || 0) * WINDOW[i]; im[j] = 0;
    let m = FFT >> 1; while (m && j & m) { j ^= m; m >>= 1; } j |= m;
  }
  for (let n = 2; n <= FFT; n *= 2) {
    const h = n / 2, a = -2 * Math.PI / n;
    for (let k = 0; k < h; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      for (let i = k; i < FFT; i += n) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y; }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, (20 * Math.log10(Math.hypot(re[i], im[i]) / FFT + 1e-12) - MIN_DB) / (MAX_DB - MIN_DB) * 255));
}

export class Listener {
  silent = false; time = 0; // 音なしで動いているか、その位置(秒)
  constructor(el) {
    this.el = el;
    this.bands = new Float32Array(9);
    this.voice = 0; this.level = 0; this.kick = false; this.snare = false;
    this.peak = new Float32Array(9).fill(.12);
    this.floor = new Float32Array(9).fill(.6);
    this.prev = new Float32Array(9);
    this.lowFlux = 0; this.midFlux = 0; this.voicePeak = .1; this.voiceFloor = 0;
    this.sinceKick = 9; this.sinceSnare = 9;
  }
  // 再生ボタンが押されてから呼ぶ(ブラウザの自動再生制限のため)
  start() {
    if (!this.ctx) {
      try { navigator.audioSession.type = 'playback'; } catch { /* 未対応のブラウザ */ } // iPhone の消音スイッチが入っていても曲を鳴らす
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.an = this.ctx.createAnalyser();
      this.an.fftSize = FFT; this.an.smoothingTimeConstant = 0; this.an.minDecibels = MIN_DB; this.an.maxDecibels = MAX_DB;
      const src = this.ctx.createMediaElementSource(this.el);
      src.connect(this.an); src.connect(this.ctx.destination);
      this.data = new Uint8Array(this.an.frequencyBinCount);
    }
    return this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume();
  }
  // 音は出さずに、曲を解析しながら進める
  async mime(src) {
    // 音を出すまでのつなぎなので、曲の頭の1分ほどだけ読む。途中で切れると読めない形式なら全部読む
    const read = async (headers) => new OfflineAudioContext(2, 1, 44100).decodeAudioData(await (await fetch(src, { headers })).arrayBuffer());
    const song = await read({ Range: 'bytes=0-2399999' }).catch(() => read({}));
    const l = song.getChannelData(0), r = song.numberOfChannels > 1 ? song.getChannelData(1) : l;
    this.pcm = l.map((v, i) => (v + r[i]) / 2); this.rate = song.sampleRate; this.mimed = new Uint8Array(FFT / 2);
    this.time = 0; this.silent = true;
  }
  loud() { this.silent = false; this.pcm = null; }
  avg(lo, hi) {
    const k = FFT / (this.silent ? this.rate : this.ctx.sampleRate), data = this.silent ? this.mimed : this.data;
    const a = Math.max(1, Math.round(lo * k)), b = Math.max(a + 1, Math.round(hi * k));
    let s = 0; for (let i = a; i < b; i++) s += data[i];
    return s / (b - a) / 255;
  }
  update(dt) {
    this.kick = this.snare = false;
    const fall = (r) => Math.exp(-dt * r);
    if (this.silent) {
      this.time = (this.time + dt) % (this.pcm.length / this.rate); spectrum(this.pcm, Math.floor(this.time * this.rate), this.mimed);
    } else if (!this.an || this.el.paused) {
      for (let i = 0; i < 9; i++) this.bands[i] *= fall(5);
      this.voice *= fall(12); this.level *= fall(5);
      return;
    }
    if (!this.silent) this.an.getByteFrequencyData(this.data);
    let sum = 0, low = 0, mid = 0;
    for (let i = 0; i < 9; i++) {
      const v = this.avg(EDGES[i], EDGES[i + 1]);
      // 曲ごとの音量差を吸収するため、帯域ごとの最近の最大値で割る
      this.peak[i] = Math.max(v, this.peak[i] * fall(.12), .12);
      // 鳴り続ける低音でも動きが出るよう、最近の最小値から最大値までの間のどこにいるかで見る
      this.floor[i] += (v - this.floor[i]) * (1 - fall(v < this.floor[i] ? 12 : .35));
      const low0 = Math.min(this.floor[i] * .92, this.peak[i] - .1), n = Math.min(1, Math.max(0, (v - low0) / (this.peak[i] - low0))) ** 1.5, rise = Math.max(0, v - this.prev[i]);
      if (i < 2) low += rise; if (i >= 3 && i < 8) mid += rise;
      this.prev[i] = v; sum += n;
      this.bands[i] = Math.max(n, this.bands[i] * fall(7));
    }
    this.level += (sum / 9 - this.level) * (1 - fall(6));
    this.sinceKick += dt; this.sinceSnare += dt;
    if (low > .1 && low > this.lowFlux * 2.4 && this.sinceKick > .24) { this.kick = true; this.sinceKick = 0; }
    if (mid > .35 && mid > this.midFlux * 2.6 && this.sinceSnare > .3) { this.snare = true; this.sinceSnare = 0; }
    this.lowFlux += (low - this.lowFlux) * (1 - fall(5));
    this.midFlux += (mid - this.midFlux) * (1 - fall(5));
    // 声: 中域の、鳴り続ける伴奏より上に出た分だけを口の開きにする
    const v = this.avg(350, 2600);
    this.voicePeak = Math.max(v, this.voicePeak * fall(.15), .1);
    this.voiceFloor += (v - this.voiceFloor) * (1 - fall(v < this.voiceFloor ? 6 : .5));
    const open = Math.min(1, Math.max(0, (v - this.voiceFloor - .02) / Math.max(.06, (this.voicePeak - this.voiceFloor) * .8)));
    this.voice += (open - this.voice) * (1 - fall(open > this.voice ? 45 : 20));
  }
}
