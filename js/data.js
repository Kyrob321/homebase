// Loads the synced data files. Online: fresh from the site (and live scores straight from ESPN).
// Offline: the last copy saved on the phone.
import { get, cache } from './store.js';
import { fetchTeam } from './sources/espn.js';
import * as spotify from './spotify.js';

const FILES = ['teams', 'feeds', 'podcasts', 'youtube', 'x', 'meta', 'church'];
export const state = { teams: null, feeds: null, podcasts: null, youtube: null, x: null, meta: null, live: {}, online: navigator.onLine, loading: false, log: [] };

const subs = new Set();
export const onData = (f) => subs.add(f);
const emit = () => subs.forEach((f) => f(state));

export function log(msg) {
  state.log.unshift(`${new Date().toLocaleTimeString()} ${msg}`);
  state.log.length = Math.min(state.log.length, 80);
}

for (const f of FILES) state[f] = cache.get(f);

async function fetchWithTimeout(url, ms = 8000, opts = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctl.signal }); } finally { clearTimeout(t); }
}

export async function refresh() {
  if (state.loading) return;
  state.loading = true;
  emit();
  const base = get().dev.dataUrl || 'data/';
  await Promise.all(FILES.map(async (f) => {
    try {
      const r = await fetchWithTimeout(`${base}${f}.json?t=${Date.now()}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      state[f] = await r.json();
      cache.set(f, state[f]);
      log(`loaded ${f}.json`);
    } catch (e) {
      log(`${f}.json: ${e.message || e} (using saved copy)`);
    }
  }));
  state.online = navigator.onLine;
  state.loading = false;
  emit();
  if (get().dev.liveEspn && navigator.onLine) liveScores();
  // New episodes from your connected Spotify account, at most every 30 minutes.
  const sp = spotify.savedEpisodes();
  if (navigator.onLine && spotify.connected() && Date.now() - (Date.parse(sp?.updated || '') || 0) > 30 * 60e3) {
    spotify.newEpisodes().then(() => { log('spotify episodes updated'); emit(); }).catch((err) => log(`spotify: ${err.message}`));
  }
}

// Straight-from-ESPN refresh for teams playing today, so scores are fresher than the hourly sync.
async function liveScores() {
  const teams = state.teams?.teams || [];
  const soon = (g) => g && Math.abs(Date.parse(g.date) - Date.now()) < 8 * 3600e3;
  const todays = teams.filter((t) => get().teams[t.key] !== false && t.games?.some((g) => g.state === 'in' || (g.state === 'pre' && soon(g))));
  for (const t of todays) {
    try {
      const fresh = await fetchTeam((u, o) => fetchWithTimeout(u, 8000, o), t);
      if (fresh.games.length) {
        state.live[t.key] = fresh;
        log(`live update ${t.key}`);
      }
    } catch (e) {
      log(`live ${t.key}: ${e.message || e}`);
    }
  }
  if (todays.length) emit();
}

export function team(key) {
  return state.live[key] || state.teams?.teams?.find((t) => t.key === key) || null;
}

export function teams() {
  return (state.teams?.teams || []).map((t) => team(t.key)).filter((t) => get().teams[t.key] !== false);
}

export const feed = (key) => state.feeds?.feeds?.find((f) => f.key === key) || null;

export function lastSync() {
  const t = Date.parse(state.meta?.synced || '');
  return Number.isFinite(t) ? t : 0;
}

addEventListener('online', () => { state.online = true; refresh(); });
addEventListener('offline', () => { state.online = false; emit(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - (state._last || 0) > 5 * 60e3) {
    state._last = Date.now();
    refresh();
  }
});
