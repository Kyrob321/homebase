// One audio player for the whole app, with offline downloads stored on the phone (IndexedDB).
import { idb } from './store.js';
import { e, icon, img, mmss, toast } from './ui.js';
import { podcastStart } from './twin.js';

const audio = new Audio();
audio.preload = 'metadata';
let current = null;
let blobUrl = null;
const downloading = new Map(); // id -> progress 0..1
const subs = new Set();
export const onPlayer = (f) => subs.add(f);
const emit = () => subs.forEach((f) => f());

const POS = 'homebase.pos';
const positions = () => { try { return JSON.parse(localStorage.getItem(POS) || '{}'); } catch { return {}; } };
function savePos() {
  if (!current) return;
  const p = positions();
  if (audio.duration && audio.currentTime > audio.duration - 20) delete p[current.id];
  else p[current.id] = { t: Math.floor(audio.currentTime), at: Date.now() };
  localStorage.setItem(POS, JSON.stringify(p));
}

export const epId = (show, ep) => `${show.key}|${ep.id}`;

export async function downloadedIds() {
  try { return new Set(await idb.keys('audio')); } catch { return new Set(); }
}

export async function downloads() {
  try { return (await idb.all('audio')).map((d) => d.meta).sort((a, b) => (b.saved || 0) - (a.saved || 0)); } catch { return []; }
}

export const progress = (id) => downloading.get(id);

export async function download(meta) {
  if (downloading.has(meta.id)) return;
  if (!navigator.onLine) return toast('Connect to download episodes');
  downloading.set(meta.id, 0);
  emit();
  try {
    const r = await fetch(meta.audio, { mode: 'cors' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const total = +r.headers.get('content-length') || 0;
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    let lastEmit = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total && Date.now() - lastEmit > 300) { downloading.set(meta.id, got / total); lastEmit = Date.now(); emit(); }
    }
    const blob = new Blob(chunks, { type: r.headers.get('content-type') || 'audio/mpeg' });
    await idb.put('audio', meta.id, { blob, meta: { ...meta, bytes: blob.size, saved: Date.now() } });
    toast('Downloaded for offline');
  } catch (err) {
    console.warn(err);
    toast("This podcast's host doesn't allow downloads here. Stream it, or use Spotify.");
  } finally {
    downloading.delete(meta.id);
    emit();
  }
}

export async function remove(id) {
  await idb.del('audio', id);
  if (current?.id === id && blobUrl) { /* keep playing current blob */ }
  emit();
}

export async function play(meta) {
  if (current?.id === meta.id) return toggle();
  savePos();
  const saved = await idb.get('audio', meta.id).catch(() => null);
  if (blobUrl) URL.revokeObjectURL(blobUrl), (blobUrl = null);
  if (saved?.blob) {
    blobUrl = URL.createObjectURL(saved.blob);
    audio.src = blobUrl;
  } else if (navigator.onLine) {
    audio.src = meta.audio;
  } else {
    return toast('Download this episode to play it offline');
  }
  current = meta;
  const tw = podcastStart(meta); // its own spot, or the matching YouTube video's if watched more recently
  const start = tw?.t || 0;
  if (tw?.from) toast(`Picking up at ${mmss(start)} from ${tw.from}`);
  audio.addEventListener('loadedmetadata', () => { if (start) audio.currentTime = start; }, { once: true });
  audio.play().catch(() => {});
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: meta.title, artist: meta.show, album: 'Homebase',
      artwork: meta.image ? [{ src: meta.image, sizes: '512x512' }] : [],
    });
  }
  emit();
}

export const toggle = () => (audio.paused ? audio.play() : audio.pause());
export const pause = () => audio.pause();
const skip = (s) => { audio.currentTime = Math.max(0, Math.min((audio.duration || 0), audio.currentTime + s)); };

if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler('play', () => audio.play());
  ms.setActionHandler('pause', () => audio.pause());
  ms.setActionHandler('seekbackward', () => skip(-15));
  ms.setActionHandler('seekforward', () => skip(30));
  try { ms.setActionHandler('seekto', (d) => { audio.currentTime = d.seekTime; }); } catch {}
}

['play', 'pause', 'ended'].forEach((ev) => audio.addEventListener(ev, () => { savePos(); emit(); }));
let tick = 0;
audio.addEventListener('timeupdate', () => {
  const bar = document.querySelector('#player .bar i');
  if (bar && audio.duration) bar.style.width = `${(audio.currentTime / audio.duration) * 100}%`;
  const t = document.querySelector('#player .time');
  if (t) t.textContent = `${mmss(audio.currentTime)} / ${mmss(audio.duration)}`;
  if (Date.now() - tick > 5000) { tick = Date.now(); savePos(); }
});

export const isPlaying = (id) => current?.id === id && !audio.paused;

export function renderPlayer(el) {
  if (!current) { el.hidden = true; document.body.classList.remove('has-player'); return; }
  el.hidden = false;
  document.body.classList.add('has-player');
  el.innerHTML = `
    <div class="bar"><i style="width:${audio.duration ? (audio.currentTime / audio.duration) * 100 : 0}%"></i></div>
    <div class="pl-row">
      ${img(current.image, 'art')}
      <div class="grow pl-text"><div class="title one">${e(current.title)}</div><div class="muted tiny"><span class="time">${mmss(audio.currentTime)} / ${mmss(audio.duration)}</span> · ${e(current.show)}</div></div>
      <button class="iconbtn" data-pl="back" aria-label="Back 15 seconds">${icon('back15')}</button>
      <button class="iconbtn play" data-pl="toggle" aria-label="Play or pause">${icon(audio.paused ? 'play' : 'pause')}</button>
      <button class="iconbtn" data-pl="fwd" aria-label="Forward 30 seconds">${icon('fwd30')}</button>
    </div>`;
  el.querySelector('[data-pl=back]').onclick = () => skip(-15);
  el.querySelector('[data-pl=fwd]').onclick = () => skip(30);
  el.querySelector('[data-pl=toggle]').onclick = toggle;
  el.querySelector('.bar').onclick = (ev) => {
    const r = ev.currentTarget.getBoundingClientRect();
    if (audio.duration) audio.currentTime = ((ev.clientX - r.left) / r.width) * audio.duration;
  };
}
