// One spot for one episode: a podcast episode and its YouTube video share where you stopped.
// They're matched by title (same show, same episode), so watching 30 minutes on YouTube
// lets the podcast player pick up at 30 minutes, and the other way round. All on this phone.
import { state } from './data.js';

const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };
const ytPos = (id) => read('homebase.yt.pos')[id] || null; // { t, d, at }
const podPos = (id) => { const p = read('homebase.pos')[id]; return p == null ? null : typeof p === 'number' ? { t: p, at: 0 } : p; };

const STOP = new Set(['the', 'and', 'with', 'for', 'from', 'that', 'this', 'you', 'your', 'are', 'was', 'ft', 'feat', 'episode', 'ep', 'podcast', 'full', 'video', 'audio']);
function words(title, show = '') {
  const showWords = new Set(String(show).toLowerCase().match(/[a-z0-9]+/g) || []);
  return new Set((String(title).toLowerCase().replace(/&amp;/g, '&').match(/[a-z0-9]+/g) || [])
    .filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !STOP.has(w) && !showWords.has(w)));
}
function same(a, b) {
  if (a.size < 2 || b.size < 2) return false;
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / Math.min(a.size, b.size) >= 0.75 && both >= 2;
}
const near = (d1, d2) => !d1 || !d2 || Math.abs(Date.parse(d1) - Date.parse(d2)) < 21 * 86400e3;

// The YouTube video that is this podcast episode, if one is synced.
export function videoFor(ep) {
  const w = words(ep.title, ep.show);
  for (const c of state.youtube?.channels || []) for (const v of c.videos || []) {
    if (!v.short && near(v.date, ep.date) && same(w, words(v.title, `${c.name} ${ep.show}`))) return v;
  }
  return null;
}
// The podcast episode that is this video.
export function episodeFor(v, channelName = '') {
  for (const s of state.podcasts?.shows || []) {
    const w = words(v.title, `${channelName} ${s.title}`);
    for (const ep of s.episodes || []) if (near(v.date, ep.date) && same(w, words(ep.title, s.title))) return { ...ep, id: `${s.key}|${ep.id}`, show: s.title };
  }
  return null;
}

// Where to start the podcast: its own spot, or the video's if you watched more recently.
export function podcastStart(ep) {
  const own = podPos(ep.id);
  const v = videoFor(ep);
  const other = v && ytPos(v.id);
  if (other && (!own || (other.at || 0) > (own.at || 0))) return { t: Math.max(0, other.t - 10), from: 'YouTube' };
  return own ? { t: own.t, from: '' } : null;
}
// Where to start the video: its own spot, or the podcast's if you listened more recently.
export function videoStart(v, channelName) {
  const own = ytPos(v.id);
  const ep = episodeFor(v, channelName);
  const other = ep && podPos(ep.id);
  if (other && (!own || (other.at || 0) > (own.at || 0))) return { t: Math.max(0, other.t - 10), from: 'the podcast' };
  return own ? { t: own.t, from: '' } : null;
}
