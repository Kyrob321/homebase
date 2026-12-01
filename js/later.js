// Save for later: one list across articles, videos, news, episodes and posts, kept on this phone
// with an offline copy of what was saved (article text, video details, episode audio link).
import { idb } from './store.js';
import { state } from './data.js';
import { e, icon, toast } from './ui.js';

let items = [];
const ready = idb.get('kv', 'later').then((v) => { items = Array.isArray(v) ? v : []; }).catch(() => {});
const subs = new Set();
export const onLater = (f) => subs.add(f);
export const whenReady = () => ready;
export const all = () => items;
export const has = (type, id) => items.some((x) => x.type === type && x.id === id);
const persist = () => idb.put('kv', 'later', items).catch(() => {});

// Copy the item out of today's data, so it still opens after it scrolls out of the feeds.
function snapshot(type, id) {
  if (type === 'bee') {
    const s = (state.feeds?.feeds || []).flatMap((f) => f.items || []).find((x) => x.id === id);
    return s && { title: s.title, sub: s.tags?.[0] || 'The Bee', image: s.image, date: s.date, data: { url: s.url, html: s.html, summary: s.summary, author: s.author, tags: s.tags } };
  }
  if (type === 'video') {
    const yt = state.youtube || {};
    const v = [...(yt.channels || []).flatMap((c) => (c.videos || []).map((x) => ({ ...x, channel: x.channel || c.name }))), ...(yt.suggested || []).flatMap((g) => g.videos || [])].find((x) => x.id === id);
    return v && { title: v.title, sub: v.channel, image: v.thumb, date: v.date, data: { desc: v.desc } };
  }
  if (type === 'news') {
    const teams = state.teams || {};
    const n = [...(teams.teams || []).flatMap((t) => (t.news || []).map((x) => ({ ...x, who: t.short || t.name }))), ...(teams.leagueNews?.nfl || []).map((x) => ({ ...x, who: 'NFL' }))].find((x) => (x.url || x.id) === id);
    return n && { title: n.title, sub: n.who, image: n.image, date: n.date, data: { url: n.url, desc: n.desc } };
  }
  if (type === 'podcast') {
    for (const s of state.podcasts?.shows || []) {
      const ep = (s.episodes || []).find((x) => `${s.key}|${x.id}` === id);
      if (ep) return { title: ep.title, sub: s.title, image: ep.image || s.image, date: ep.date, data: { audio: ep.audio, secs: ep.secs, summary: ep.summary, show: s.title } };
    }
  }
  if (type === 'x') {
    for (const a of state.x?.accounts || []) {
      const p = (a.posts || []).find((x) => x.id === id);
      if (p) return { title: p.text.slice(0, 140), sub: `@${a.handle}`, image: p.image, date: p.date, data: { text: p.text, url: `https://x.com/${a.handle}/status/${p.id}` } };
    }
  }
  return null;
}

export async function toggle(type, id) {
  await ready;
  if (has(type, id)) {
    items = items.filter((x) => !(x.type === type && x.id === id));
    toast('Removed from Later');
  } else {
    const snap = snapshot(type, id);
    if (!snap) return toast("Couldn't save that one");
    items = [{ type, id, saved: Date.now(), ...snap }, ...items].slice(0, 300);
    toast('Saved for later');
  }
  await persist();
  subs.forEach((f) => f());
}

export const laterBtn = (type, id) =>
  `<button class="save-btn ${has(type, id) ? 'on' : ''}" data-later="${e(type)}" data-lid="${e(id)}" aria-label="${has(type, id) ? 'Remove from Later' : 'Save for later'}">${icon(has(type, id) ? 'bookmarked' : 'bookmark')}</button>`;
