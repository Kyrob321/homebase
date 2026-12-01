// Settings (localStorage) and a tiny IndexedDB wrapper for photos, audio and imports.

import { CLEAN_WORDS } from './sources/youtube.js';

const KEY = 'homebase.settings.v1';

// What can appear in the Home feed. Each also has its own page.
export const SOURCES = {
  games: 'Games (live, today, results)',
  macros: 'Macro ring (private)',
  x: 'Posts on X',
  videos: 'New videos from creators',
  bee: 'The Babylon Bee',
  teamNews: 'Team news',
  nfl: 'NFL news',
  podcasts: 'New podcast episodes (incl. Spotify)',
};

export const DEFAULTS = {
  feed: { games: true, macros: true, x: true, videos: true, bee: true, teamNews: true, nfl: true, podcasts: true },
  schema: 2,
  feedDays: 3,
  podcastsMax: 8,
  newsPerTeam: 3,
  nflNews: 4,
  teams: { seahawks: true, ducks: true, blazers: true },
  teamNews: true,
  spoilers: false,
  muted: [],
  beeHiddenTags: [],
  youtube: { clean: true, words: CLEAN_WORDS, hideShorts: true, strictness: 'normal', channelsOff: [] },
  density: 'comfy',
  theme: { mode: 'auto', accent: '#4f7cff', font: 'system', radius: 18, teamTint: true },
  dev: { unlocked: false, liveEspn: true, dataUrl: 'data/', debug: false },
  spotify: { clientId: '' },
  // Bible: church mode on by hand, and the Sunday lock (day 0 = Sunday) that turns it on for the service.
  bible: { church: false, lock: true, day: 0, start: '09:50', end: '11:45', size: 20 },
};

function merge(base, over) {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
  const out = { ...base };
  for (const k of Object.keys(over || {})) out[k] = k in base ? merge(base[k], over[k]) : over[k];
  return out;
}

let settings = load();
const subs = new Set();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    const s = merge(structuredClone(DEFAULTS), saved);
    // v2: every kind of content shows on Home, podcasts included.
    if ((saved.schema || 1) < 2) {
      s.feed.podcasts = true;
      s.schema = 2;
      localStorage.setItem(KEY, JSON.stringify(s));
    }
    return s;
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export const get = () => settings;

export function set(mutator) {
  mutator(settings);
  localStorage.setItem(KEY, JSON.stringify(settings));
  subs.forEach((f) => f(settings));
}

export const onChange = (f) => subs.add(f);

export function replaceAll(obj) {
  settings = merge(structuredClone(DEFAULTS), obj);
  localStorage.setItem(KEY, JSON.stringify(settings));
  subs.forEach((f) => f(settings));
}

export function resetAll() {
  localStorage.removeItem(KEY);
  settings = structuredClone(DEFAULTS);
  subs.forEach((f) => f(settings));
}

// Muted words apply everywhere: articles, sports news, podcasts and the X archive.
export function muted(...texts) {
  const words = settings.muted.map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!words.length) return false;
  const hay = texts.join(' ').toLowerCase();
  return words.some((w) => hay.includes(w));
}

// ---- small key/value cache for last good data (survives without the service worker)
export const cache = {
  get(k) {
    try { return JSON.parse(localStorage.getItem('homebase.cache.' + k)); } catch { return null; }
  },
  set(k, v) {
    try { localStorage.setItem('homebase.cache.' + k, JSON.stringify(v)); } catch { /* quota: data still lives in the SW cache */ }
  },
};

// ---- IndexedDB
let dbp;
function db() {
  dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('homebase', 1);
    r.onupgradeneeded = () => {
      for (const s of ['snaps', 'audio', 'x', 'kv']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  }));
}

export const idb = {
  get: (s, k) => tx(s, 'readonly', (o) => o.get(k)),
  put: (s, k, v) => tx(s, 'readwrite', (o) => o.put(v, k)),
  del: (s, k) => tx(s, 'readwrite', (o) => o.delete(k)),
  keys: (s) => tx(s, 'readonly', (o) => o.getAllKeys()),
  all: (s) => tx(s, 'readonly', (o) => o.getAll()),
  clear: (s) => tx(s, 'readwrite', (o) => o.clear()),
};
