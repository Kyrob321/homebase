// Optional: connect your own Spotify account straight from the phone (no server, no AI).
// Uses Spotify's "PKCE" sign-in, which needs only a free Client ID from developer.spotify.com.
import { get, cache } from './store.js';
import { toast } from './ui.js';

const TOK = 'homebase.spotify.token';
const SCOPES = 'user-library-read user-library-modify user-read-playback-position';
export const redirectUri = () => location.origin + location.pathname;

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = () => { try { return JSON.parse(localStorage.getItem(TOK)); } catch { return null; } };
export const connected = () => !!token()?.refresh_token;

// The Client ID: typed on this phone (Developer), or saved in the app's config/spotify.json for every device.
const CFG = 'homebase.spotify.cfg';
export const clientId = () => (get().spotify.clientId || '').trim() || (() => { try { return JSON.parse(localStorage.getItem(CFG))?.clientId || ''; } catch { return ''; } })();
export async function loadConfig() {
  try { const r = await fetch(`config/spotify.json?t=${Date.now()}`); if (r.ok) localStorage.setItem(CFG, JSON.stringify(await r.json())); } catch { /* offline: keep the saved copy */ }
}

// Checks each piece of the setup and says what to fix. No changes are made.
export async function check() {
  const steps = [];
  const add = (ok, label, fix = '') => { steps.push({ ok, label, fix }); return ok; };
  if (!add(!!clientId(), 'Client ID added', 'Paste your Spotify app\'s Client ID below (developer.spotify.com/dashboard → your app → Settings).')) return steps;
  if (!add(connected(), 'Signed in to Spotify', 'Tap Connect Spotify and agree on Spotify\'s page.')) return steps;
  if (!navigator.onLine) { add(false, 'Online', 'Connect to the internet to test the connection.'); return steps; }
  try {
    const me = await api('/me');
    add(true, `Spotify account works${me?.display_name ? ` (${me.display_name})` : ''}`);
  } catch (e) {
    const fix = /premium/i.test(e.message)
      ? "Spotify only lets Premium accounts use outside apps like this. Without Premium, Homebase keeps getting your shows from their public feeds: add shows under Listen → Add a podcast."
      : e.status === 403
      ? 'Spotify refused this account. In the dashboard open your app → User Management and add the email of your Spotify account, then Disconnect and Connect again.'
      : e.status === 401 || /invalid/i.test(e.message) ? 'The sign-in expired. Tap Disconnect, then Connect Spotify again.' : `Spotify said: ${e.message}`;
    add(false, 'Spotify account works', `${fix} (Spotify's answer: ${e.status || ''} ${e.message})`);
    return steps;
  }
  try {
    const j = await api('/me/shows?limit=1');
    add(true, `Can read the shows you follow (${j?.total ?? 0})`);
  } catch (e) { add(false, 'Can read the shows you follow', 'Disconnect and Connect again so Spotify asks for library access.'); return steps; }
  try {
    await api('/me/episodes?limit=1');
    add(true, 'Can save episodes to Your Episodes');
  } catch { add(false, 'Can save episodes to Your Episodes', 'Disconnect and Connect again, and allow everything on Spotify\'s page.'); }
  return steps;
}

export async function connect() {
  const id = clientId();
  if (!id) return toast('Add your Spotify Client ID first');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem('spotify.verifier', verifier);
  localStorage.setItem('spotify.verifier', verifier); // iOS can drop sessionStorage across the redirect
  const q = new URLSearchParams({
    response_type: 'code', client_id: id, scope: SCOPES, redirect_uri: redirectUri(),
    code_challenge_method: 'S256', code_challenge: challenge, state: 'homebase',
  });
  location.href = `https://accounts.spotify.com/authorize?${q}`;
}

export function disconnect() {
  localStorage.removeItem(TOK);
  cache.set('spotify', null);
}

async function tokenRequest(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), ...params }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error_description || j.error || `HTTP ${r.status}`);
  const old = token() || {};
  localStorage.setItem(TOK, JSON.stringify({ ...old, ...j, expires: Date.now() + (j.expires_in - 60) * 1000 }));
}

// Called on startup: finishes the sign-in when Spotify sends us back with ?code=
export async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  if (!q.get('code') || q.get('state') !== 'homebase') {
    if (q.get('error')) toast(`Spotify: ${q.get('error')}`);
    return false;
  }
  const verifier = sessionStorage.getItem('spotify.verifier') || localStorage.getItem('spotify.verifier');
  history.replaceState(null, '', redirectUri() + '#/listen');
  try {
    await tokenRequest({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(), code_verifier: verifier });
    toast('Spotify connected');
    return true;
  } catch (e) {
    toast(`Spotify sign-in failed: ${e.message}`);
    return false;
  } finally {
    localStorage.removeItem('spotify.verifier');
  }
}

async function api(path, opts = {}) {
  let t = token();
  if (!t) throw new Error('not connected');
  if (Date.now() > t.expires) {
    await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh_token });
    t = token();
  }
  const r = await fetch(`https://api.spotify.com/v1${path}`, { ...opts, headers: { authorization: `Bearer ${t.access_token}`, ...(opts.headers || {}) } });
  if (!r.ok) {
    let msg = '';
    try { const j = await r.clone().json(); msg = j?.error?.message || j?.error_description || ''; } catch { try { msg = (await r.text()).slice(0, 160); } catch { /* none */ } }
    throw Object.assign(new Error(`Spotify ${r.status}${msg ? `: ${msg}` : ''}`), { status: r.status });
  }
  return r.status === 204 || r.headers.get('content-length') === '0' ? null : r.json().catch(() => null);
}

// Newest episodes from every show you follow on Spotify. Saved on the phone for offline viewing.
export async function newEpisodes() {
  // every show you follow (Spotify pages them 50 at a time)
  const shows = [];
  for (let url = '/me/shows?limit=50'; url && shows.length < 500;) {
    const j = await api(url);
    shows.push(...(j?.items || []).map((x) => x.show).filter(Boolean));
    url = j?.next ? j.next.replace('https://api.spotify.com/v1', '') : '';
  }
  const eps = [];
  const queue = [...shows];
  async function worker() {
    while (queue.length) {
      const show = queue.shift();
      try {
        const j = await api(`/shows/${show.id}/episodes?limit=3&market=from_token`);
        for (const ep of j?.items || []) {
          if (!ep) continue;
          eps.push({
            id: ep.id, title: ep.name, show: show.name, showId: show.id, date: ep.release_date, secs: Math.round((ep.duration_ms || 0) / 1000),
            image: ep.images?.[1]?.url || ep.images?.[0]?.url || show.images?.[0]?.url || '',
            url: ep.external_urls?.spotify || `https://open.spotify.com/episode/${ep.id}`,
            summary: (ep.description || '').slice(0, 3000), played: !!ep.resume_point?.fully_played,
          });
        }
      } catch { /* skip a show that fails */ }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  eps.sort((a, b) => b.date.localeCompare(a.date));
  const out = { updated: new Date().toISOString(), episodes: eps.slice(0, 80), shows: shows.map((x) => ({ id: x.id, name: x.name, publisher: x.publisher || '' })) };
  cache.set('spotify', out);
  return out;
}

export const savedEpisodes = () => cache.get('spotify');

// Saves an episode to "Your Episodes" in Spotify. Tries the newer library endpoint, then the classic one.
export async function saveEpisode(id) {
  try {
    await api(`/me/library?uris=${encodeURIComponent(`spotify:episode:${id}`)}`, { method: 'PUT' });
  } catch {
    await api(`/me/episodes?ids=${id}`, { method: 'PUT' });
  }
}
