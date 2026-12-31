import { Listener } from './audio.js';
import { Puppet, MiniPuppet } from './puppet.js';
import { Room } from './room.js';
import { Camera } from './camera.js';
import { fetched } from './fetched.js';
import { Film } from './film.js';
import { Lettering } from './lettering.js';

const $ = (id) => document.getElementById(id);
const audio = $('audio'), stage = $('stage'), g = stage.getContext('2d'), seek = $('seek'), list = $('list'), title = $('title');
const kind = new URLSearchParams(location.search).get('body');
const snd = new Listener(audio), room = new Room(), cam = new Camera(), film = new Film($('film')), name = new Lettering(title), puppet = kind === 'paper' ? new Puppet() : new MiniPuppet(kind === 'cloth' ? 'cloth' : 'toy'), calm = matchMedia('(prefers-reduced-motion: reduce)');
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
  audio.src = t.src; name.set(t.title);
  document.title = `${t.title} | TAKATTACK`;
  [...list.querySelectorAll('button')].forEach((b, n) => b.setAttribute('aria-current', n === now));
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: 'TAKATTACK' });
  progress();
}
// ページを開いたら自動で始める。音をブラウザに止められたら、音なしで踊り始め、最初の操作で頭から音を出す
let starting = false; // 音ありで始められるか試している間
async function autoplay() {
  if (!tracks.length || calm.matches) return;
  const src = audio.src, quit = () => !audio.paused || audio.src !== src;
  try {
    starting = true;
    await audio.play();
    await Promise.race([snd.start(), new Promise((r) => setTimeout(r, 400))]);
    if (snd.ctx.state === 'running') return;
    if (navigator.userActivation?.hasBeenActive) return; // 待っている間に操作された
    audio.pause(); audio.currentTime = 0;
  } catch { /* 自動再生が許可されていない */ } finally { starting = false; }
  if (quit()) return;
  await snd.mime(src).catch(() => {});
  if (quit()) snd.loud(); else hint();
}
const hint = () => { $('hint').hidden = !snd.silent; $('play').textContent = snd.silent ? '音を出して再生' : audio.paused ? '再生' : '一時停止'; };
async function play(from) {
  if (snd.silent) { snd.loud(); audio.currentTime = from || 0; }
  hint();
  try { say(''); await snd.start(); await audio.play(); }
  catch (e) { if (e.name !== 'AbortError') say('再生できませんでした。もう一度押してください。'); }
}
const toggle = () => { if (tracks.length) audio.paused || starting ? play() : audio.pause(); };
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
let held = null;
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
  if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > 6) held.moved = true;
  if (held.moved && held.n) { stage.classList.add('grabbing'); puppet.drag(held.n, ...at(e)); }
});
const drop = (e) => { if (!held || e.pointerId !== held.id) return; if ((!held.moved || snd.silent) && e.type === 'pointerup') toggle(); held = null; puppet.release(); stage.classList.remove('grabbing'); };
stage.addEventListener('pointerup', drop); stage.addEventListener('pointercancel', drop);

let last = 0;
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  snd.update(dt);
  const on = !audio.paused || snd.silent; if (snd.silent) progress();
  puppet.update(dt, snd, on, calm.matches); room.update(dt, snd, on, calm.matches);
  const feet = room.feet, s = Math.min(feet * .96 / 1130, W / 880);
  cam.update(dt, snd, on, calm.matches, held, { W, H, s, feet, room });
  film.update(dt, calm.matches); name.update(dt, calm.matches);
  const look = film.css + cam.css; if (stage.style.transform !== look) stage.style.transform = look;
  g.clearRect(0, 0, W, H);
  cam.begin(g);
  room.back(g, cam.close);
  puppet.draw(g, W / 2 + cam.shift, feet, s);
  room.front(g);
  g.restore();
  requestAnimationFrame(frame);
}

say('読み込み中…');
try {
  await document.fonts?.load('900 104px "Zen Kaku Gothic New"', '顔').catch(() => {});
  await puppet.init();
  tracks = await (await fetch('tracks.json')).json();
  for (const t of tracks) t.src = await fetched(t.src);
  if (!tracks.length) throw new Error('曲がありません。public/music に音声ファイルを入れてください。');
  tracks.forEach((t, i) => { const li = document.createElement('li'), b = document.createElement('button'); b.textContent = t.title; b.onclick = () => { openList(false); go(i, true); title.focus(); }; li.append(b); list.append(li); });
  if (tracks.length < 2) title.disabled = true;
  select(0); say('');
} catch (e) { say(e.message); console.error(e); }
await size(); addEventListener('resize', size);
if (puppet.J && room.R) requestAnimationFrame(frame);
autoplay();
