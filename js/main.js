import { Listener } from './audio.js?v=5286ea0e';
import { Puppet, MiniPuppet } from './puppet.js?v=5286ea0e';
import { Room } from './room.js?v=5286ea0e';
import { Camera } from './camera.js?v=5286ea0e';
import { Film } from './film.js?v=5286ea0e';
import { Lettering } from './lettering.js?v=5286ea0e';
import { Lyrics } from './lyrics.js?v=5286ea0e';

const $ = (id) => document.getElementById(id);
const audio = $('audio'), stage = $('stage'), g = stage.getContext('2d'), seek = $('seek'), list = $('list'), title = $('title');
const kind = new URLSearchParams(location.search).get('body');
const snd = new Listener(audio), room = new Room(), cam = new Camera(), film = new Film($('film')), name = new Lettering(title), lyrics = new Lyrics($('lyric')), puppet = kind === 'paper' ? new Puppet() : new MiniPuppet(kind === 'cloth' ? 'cloth' : 'toy'), calm = matchMedia('(prefers-reduced-motion: reduce)');
let tracks = [], now = 0, W = 0, H = 0, seeking = false;

const say = (t) => { $('msg').textContent = t || ''; $('msg').hidden = !t; };
const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

function size() {
  const d = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight;
  stage.width = W * d; stage.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
  film.size(W, H); name.resize();
  return room.size(W, H, d).catch((e) => say(e.message));
}
function select(i) {
  now = (i + tracks.length) % tracks.length;
  const t = tracks[now];
  audio.src = t.src; name.set(t.title); lyrics.set(t.lyrics);
  const soon = [1, -1].map((n) => tracks[(now + n + tracks.length) % tracks.length].title);
  for (const x of [room, puppet]) x.song?.(t.title, soon).catch((e) => say(e.message));
  document.title = `${t.title} | TAKATTACK`;
  [...list.querySelectorAll('button')].forEach((b, n) => b.setAttribute('aria-current', n === now));
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: 'TAKATTACK' });
  progress();
}
// ページを開いたら自動で始める。音をブラウザに止められたら、音なしで踊り始め、最初の操作で頭から音を出す
let acted = false;    // 見る人が一度でも操作したか。操作したら自動開始の処理は手を引く
let pending = false;  // 音が出るのを待っている間
let begun = 0;        // 最後に音が出始めた時刻
const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/.test(navigator.userAgent);
async function autoplay() {
  hint();
  if (!tracks.length || calm.matches || acted) return;
  const src = audio.src, quit = () => acted || audio.src !== src;
  // スマホでは音ありの自動再生を試さない。LINE などのアプリ内では「再生できた」ことになっても聞こえない場合があり、最初のタップが停止になってしまう
  if (!touch) try {
    await audio.play();
    await Promise.race([snd.start(), new Promise((r) => setTimeout(r, 400))]);
    if (snd.ctx.state === 'running' || quit()) return;
    audio.pause(); audio.currentTime = 0;
  } catch { /* 自動再生が許可されていない */ }
  if (quit()) return;
  await snd.mime(src).catch(() => {});
  if (quit()) snd.loud(); else hint();
}
const hint = () => {
  $('hint').hidden = pending || !tracks.length || !(snd.silent || audio.paused); $('hint').textContent = acted && !snd.silent ? 'Tap to play' : 'Tap for sound';
  $('play').textContent = snd.silent ? '音を出して再生' : audio.paused ? '再生' : '一時停止';
};
async function play(from) {
  acted = pending = true; say('');
  if (snd.silent) audio.currentTime = from || 0;
  // iPhone は操作の直後に呼ばないと音を許可しないので、待たずに両方を始める。音が出るまでは音なしの踊りを続ける
  const track = audio.src;
  try { snd.start().catch(() => {}); hint(); await audio.play(); snd.loud(); begun = performance.now(); }
  catch (e) { if (e.name !== 'AbortError') say('再生できませんでした。もう一度押してください。'); }
  if (audio.src === track) pending = false;
  hint();
}
// 音が出るのを待つ間と出た直後のタップは、続けて押しただけとみなして止めない
const toggle = () => {
  if (!tracks.length || pending) return;
  if (audio.paused || snd.silent || !acted && snd.ctx?.state !== 'running') play();
  else if (performance.now() - begun > 700) { acted = true; audio.pause(); }
};
const go = (i, start = !audio.paused || snd.silent) => { if (!tracks.length) return; select(i); if (start) play(); };
function progress() {
  const at = snd.silent ? snd.time : audio.currentTime;
  if (!seeking) seek.value = audio.duration ? at / audio.duration * 1000 : 0;
  const t = seeking ? seek.value / 1000 * audio.duration : at;
  seek.style.setProperty('--p', seek.value / 10 + '%'); $('time').textContent = '-' + clock(Math.max(0, Math.ceil((audio.duration || 0) - t)));
  seek.setAttribute('aria-valuetext', `${clock(t)} / ${clock(audio.duration)}`);
}
const openList = (o) => { list.hidden = !o; title.setAttribute('aria-expanded', o); };

$('play').onclick = toggle;
for (const [id, step] of [['prev', -1], ['next', 1]]) {
  $(id).onclick = () => { openList(false); go(now + step, true); };
  $(id).onmousedown = (e) => e.preventDefault(); // 押したあともスペースキーで再生 / 停止できるよう、フォーカスを移さない
}
title.onclick = () => openList(list.hidden);
seek.oninput = () => { seeking = true; progress(); };
seek.onchange = () => { const t = seek.value / 1000 * (audio.duration || 0); seeking = false; if (snd.silent) play(t); else if (audio.duration) audio.currentTime = t; };
for (const e of ['play', 'pause']) audio.addEventListener(e, hint);
audio.addEventListener('timeupdate', progress); audio.addEventListener('loadedmetadata', progress);
audio.addEventListener('ended', () => go(now + 1, true));
audio.addEventListener('error', () => say(`「${tracks[now]?.title}」を読み込めませんでした。`));
if ('mediaSession' in navigator) for (const [k, f] of [['play', () => play()], ['pause', () => audio.pause()], ['previoustrack', () => go(now - 1)], ['nexttrack', () => go(now + 1)]]) navigator.mediaSession.setActionHandler(k, f);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !list.hidden) { openList(false); title.focus(); }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('button, input')) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) toggle(); }
  if (e.key === 'ArrowRight') go(now + 1); if (e.key === 'ArrowLeft') go(now - 1);
});

// 人形はつかんで動かせる。動かさずに離せば再生 / 停止
let held = null, dragged = false;
const at = (e) => cam.unproject(e.offsetX, e.offsetY);
stage.addEventListener('pointerdown', (e) => {
  if (held) return;
  const open = !list.hidden; openList(false);
  held = { id: e.pointerId, n: puppet.pick(...at(e)), x: e.clientX, y: e.clientY, moved: open };
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', (e) => {
  if (!held) { stage.classList.toggle('can-grab', !!puppet.pick(...at(e))); return; }
  if (e.pointerId !== held.id) return;
  if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > (e.pointerType === 'touch' ? 12 : 6)) held.moved = true;
  if (held.moved && held.n) { stage.classList.add('grabbing'); puppet.drag(held.n, ...at(e)); }
});
const drop = (e) => { if (!held || e.pointerId !== held.id) return; dragged = held.moved; if (dragged && snd.silent && e.type === 'pointerup') toggle(); held = null; puppet.release(); stage.classList.remove('grabbing'); };
stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);
stage.addEventListener('click', () => { if (!dragged) toggle(); }); // iPhone で音が確実に許可されるのは click
// 電話や画面ロックから戻ったとき、曲が続いているのに音だけ止まったままになるのを防ぐ
document.addEventListener('visibilitychange', () => { if (!document.hidden && !audio.paused && snd.ctx) snd.start().catch(() => {}); });

let last = 0;
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  snd.update(dt);
  const on = !audio.paused || snd.silent; if (snd.silent) progress();
  puppet.update(dt, snd, on, calm.matches); room.update(dt, snd, on, calm.matches);
  const feet = room.feet, s = Math.min(feet * .96 / 1130, W / 880);
  cam.update(dt, snd, on, calm.matches, held, { W, H, s, feet, room });
  film.update(dt, calm.matches); name.update(dt, calm.matches);
  lyrics.update(audio.currentTime, !audio.paused && !snd.silent);
  const look = film.css + cam.css; if (stage.style.transform !== look) stage.style.transform = look;
  g.clearRect(0, 0, W, H);
  cam.begin(g);
  room.back(g, cam.close, cam.c.blur);
  puppet.draw(g, W / 2 + cam.shift, feet, s);
  room.front(g);
  g.restore();
  requestAnimationFrame(frame);
}

// 手書きの書体が届いてから出す(別の書体が一瞬見えるのを防ぐ)
const loading = $('loading'), lit = () => loading.classList.add('on');
document.fonts ? document.fonts.load('400 40px "Sedgwick Ave Display"', 'Loading').then(lit, lit) : lit();
try {
  await document.fonts?.load('900 104px "Zen Kaku Gothic New"', '顔').catch(() => {});
  let failed; tracks = await fetch('tracks.json?v=5286ea0e').then((r) => r.json()).catch((e) => { failed = e; return []; });
  await puppet.init(tracks[0]?.title);
  if (failed) throw failed;
  if (!tracks.length) throw new Error('曲がありません。public/music に音声ファイルを入れてください。');
  tracks.forEach((t, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = t.title; b.onclick = () => { openList(false); go(i, true); title.focus(); }; li.append(b); list.append(li); });
  if (tracks.length < 2) title.disabled = true; else $('skip').hidden = false;
  select(0);
} catch (e) { say(e.message); console.error(e); }
await size(); addEventListener('resize', size);
loading.remove();
if (puppet.J && room.R) requestAnimationFrame(frame);
autoplay();
