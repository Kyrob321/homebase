// Runs on GitHub Actions on a schedule. Fetches sports, articles and podcasts,
// and writes small JSON files to data/ that the phone downloads and keeps offline.
// No AI, no API keys. If a source fails, the last good copy from the live site is kept.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fetchTeam, fetchLeagueNews } from '../js/sources/espn.js';
import { parseFeed, isoDate, textOf, durationSecs } from '../js/sources/rss.js';
import { syncYouTube } from './youtube.mjs';
import { syncX } from './x.mjs';
import { syncArchive } from './archive.mjs';
import { syncChurch } from './church.mjs';

const ROOT = new URL('..', import.meta.url);
const OUT = new URL('data/', ROOT);
const PREV = process.env.PAGES_URL ? process.env.PAGES_URL.replace(/\/?$/, '/') + 'data/' : '';
const UA = 'Mozilla/5.0 (personal feed reader; +https://github.com)';
const log = (...a) => console.log(...a);

const readConfig = async (f) => JSON.parse(await readFile(new URL(`config/${f}`, ROOT), 'utf8'));

async function once(url, opts) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    return await fetch(url, { ...opts, signal: ctl.signal, headers: { 'user-agent': UA, ...(opts.headers || {}) } });
  } finally {
    clearTimeout(t);
  }
}

// Retries network blips and rate limits a couple of times, with a growing pause.
async function http(url, opts = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await once(url, opts);
      if ((r.status === 429 || r.status >= 500) && i < 2) throw new Error(`HTTP ${r.status}`);
      return r;
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((res) => setTimeout(res, 3000 * (i + 1)));
    }
  }
}

async function previous(file) {
  if (!PREV) return null;
  try {
    const r = await http(PREV + file);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

async function save(file, obj) {
  await writeFile(new URL(file, OUT), JSON.stringify(obj));
  log(`wrote data/${file}`);
}

async function syncTeams() {
  const { teams } = await readConfig('teams.json');
  const prev = (await previous('teams.json'))?.teams || [];
  const out = [];
  for (const t of teams) {
    try {
      const r = await fetchTeam(http, t);
      if (!r.games.length && !r.record) throw new Error('empty response: ' + r.errors.join('; '));
      out.push(r);
      log(`team ${t.key}: ${r.record || '-'} · ${r.games.length} games · ${r.news.length} stories`);
    } catch (e) {
      log(`team ${t.key} FAILED: ${e.message}`);
      const old = prev.find((p) => p.key === t.key);
      out.push(old ? { ...old, stale: true } : { key: t.key, name: t.name, league: t.league, id: t.id, color: t.color, games: [], news: [], stale: true });
    }
  }
  let nfl = (await previous('teams.json'))?.leagueNews?.nfl || [];
  try { nfl = await fetchLeagueNews(http, 'nfl'); log(`nfl news: ${nfl.length} stories`); } catch (e) { log(`nfl news FAILED: ${e.message}`); }
  await save('teams.json', { updated: new Date().toISOString(), teams: out, leagueNews: { nfl } });
}

async function syncFeeds() {
  const { feeds } = await readConfig('feeds.json');
  const prev = (await previous('feeds.json'))?.feeds || [];
  const out = [];
  for (const f of feeds) {
    const old = prev.find((p) => p.key === f.key);
    try {
      const r = await http(f.url, { headers: { accept: 'application/rss+xml, application/xml, text/xml' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { channel, items } = parseFeed(await r.text());
      if (!items.length) throw new Error('feed had no items');
      const fresh = items.map((i) => ({
        id: i.guid || i.link,
        title: i.title,
        url: i.link,
        date: isoDate(i.date),
        author: i.author,
        tags: i.categories.slice(0, 6),
        image: i.image,
        summary: textOf(i.desc).slice(0, 400),
        html: i.html,
      }));
      // Keep older stories we already had so the offline archive grows a little.
      const seen = new Set(fresh.map((s) => s.id));
      const merged = [...fresh, ...(old?.items || []).filter((s) => !seen.has(s.id))]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, f.keep || 40);
      out.push({ key: f.key, name: f.name || channel.title, site: channel.link, items: merged, updated: new Date().toISOString() });
      log(`feed ${f.key}: ${fresh.length} items (${fresh.filter((s) => s.html).length} with full text)`);
    } catch (e) {
      log(`feed ${f.key} FAILED: ${e.message}`);
      out.push(old ? { ...old, stale: true } : { key: f.key, name: f.name, items: [], stale: true });
    }
  }
  await save('feeds.json', { updated: new Date().toISOString(), feeds: out });
}

// Names must really match: a loose search once matched "Max the Meat Guy" to a different show.
const norm = (t) => String(t || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const sameShow = (a, b) => { const x = norm(a); const y = norm(b); return !!x && !!y && (x === y || x.startsWith(y) || y.startsWith(x)); };

async function findRss(name) {
  const r = await http(`https://itunes.apple.com/search?media=podcast&entity=podcast&limit=10&term=${encodeURIComponent(name)}`);
  const j = await r.json();
  const hit = (j.results || []).find((h) => h.feedUrl && sameShow(h.collectionName, name));
  if (!hit) throw Object.assign(new Error(`"${name}" isn't listed outside Spotify`), { spotifyOnly: true });
  return { rss: hit.feedUrl, image: hit.artworkUrl600 || hit.artworkUrl100 || '', title: hit.collectionName };
}

// A web app can only save an episode if every server on the way (trackers, then the host)
// allows it with an Access-Control-Allow-Origin header. Follow the redirects and check each one.
const APP_ORIGIN = 'https://kyrob321.github.io';
async function downloadAllowed(url) {
  try {
    for (let hop = 0; hop < 8; hop++) {
      const r = await http(url, { headers: { origin: APP_ORIGIN, range: 'bytes=0-1' }, redirect: 'manual' });
      const acao = r.headers.get('access-control-allow-origin');
      const ok = acao === '*' || acao === APP_ORIGIN;
      const next = r.status >= 300 && r.status < 400 && r.headers.get('location');
      r.body?.cancel?.().catch(() => {});
      if (!next) return ok && r.status < 400;
      if (!ok) return false;
      url = new URL(next, url).href;
    }
  } catch { /* unreachable counts as not downloadable */ }
  return false;
}

// Show notes as plain text, keeping paragraph breaks.
const paras = (html) => String(html || '').replace(/<\s*(br|\/p|\/li|\/h\d)[^>]*>/gi, '\n').split('\n').map((x) => textOf(x)).filter(Boolean).join('\n\n');

async function syncPodcasts() {
  const { shows } = await readConfig('podcasts.json');
  const prev = (await previous('podcasts.json'))?.shows || [];
  const out = [];
  for (const s of shows) {
    const key = s.rss || s.search;
    const old = prev.find((p) => p.key === key);
    try {
      let rss = s.rss;
      let found = {};
      if (!rss) {
        found = old?.rss && sameShow(old.title, s.search) ? { rss: old.rss } : await findRss(s.search);
        rss = found.rss;
      }
      const r = await http(rss);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { channel, items } = parseFeed(await r.text());
      out.push({
        key,
        rss,
        title: channel.title || found.title || s.search,
        author: channel.author,
        image: channel.image || found.image || '',
        spotify: s.spotify || '',
        episodes: items.filter((i) => i.audio).slice(0, 8).map((i, n) => ({
          id: i.guid || i.audio,
          title: i.title,
          date: isoDate(i.date),
          secs: durationSecs(i.duration),
          summary: paras(i.html || i.desc).slice(0, n < 3 ? 3000 : 600),
          audio: i.audio,
          image: i.image || '',
        })),
        updated: new Date().toISOString(),
      });
      const first = out.at(-1).episodes[0];
      out.at(-1).downloadable = first ? await downloadAllowed(first.audio) : false;
      log(`podcast ${key} (${out.at(-1).title}): ${out.at(-1).episodes.length} episodes, ${out.at(-1).downloadable ? 'downloads OK' : 'host blocks downloads'}`);
    } catch (e) {
      log(`podcast ${key} FAILED: ${e.message}`);
      if (e.spotifyOnly) out.push({ key, title: s.search, spotify: s.spotify || '', episodes: [], spotifyOnly: true });
      else out.push(old && sameShow(old.title, s.search || old.title) ? { ...old, stale: true } : { key, title: s.search || s.rss, spotify: s.spotify || '', episodes: [], stale: true });
    }
  }
  await save('podcasts.json', { updated: new Date().toISOString(), shows: out });
}

// If a whole section fails, publish its last good copy instead of dropping it.
const keepLast = (file) => async (e) => {
  console.error(`${file} failed, keeping the last copy:`, e);
  const old = await previous(file);
  if (old) await save(file, { ...old, stale: true });
};

// Which optional keys this run can see (never their values), to make setup problems easy to spot.
for (const k of ['YOUTUBE_API_KEY', 'VAPID_PRIVATE_KEY', 'PUSH_SUBSCRIPTIONS', 'X_BEARER_TOKEN']) {
  const v = (process.env[k] || '').trim();
  log(`key check: ${k} ${v ? `found (${v.length} characters)` : 'not found'}`);
}

await mkdir(OUT, { recursive: true });
const results = await Promise.allSettled([
  syncTeams(),
  syncFeeds(),
  syncPodcasts(),
  syncYouTube({ http, previous, root: ROOT }).then((d) => save('youtube.json', d), keepLast('youtube.json')),
  syncX({ http, previous, root: ROOT }).then((d) => save('x.json', d), keepLast('x.json')),
  syncChurch({ http, previous, root: ROOT }).then((d) => save('church.json', d), keepLast('church.json')),
]);
await save('meta.json', { synced: new Date().toISOString() });

try { await syncArchive({ root: ROOT, out: OUT, previous }); } catch (e) { console.error('archive failed:', e.message); }

// Report how much of each source is recent enough for the Home feed (last 3 days).
try {
  const since = Date.now() - 3 * 86400e3;
  const fresh = (list) => `${list.filter((x) => Date.parse(x.date) > since).length}/${list.length} recent, ${list.filter((x) => !Number.isFinite(Date.parse(x.date))).length} undated, newest ${list.map((x) => x.date).sort().at(-1) || 'none'}`;
  const read = async (f) => JSON.parse(await readFile(new URL(f, OUT), 'utf8'));
  const feeds = await read('feeds.json');
  for (const f of feeds.feeds) log(`home check ${f.key}: ${fresh(f.items)}`);
  const yt = await read('youtube.json');
  log(`home check videos: ${fresh(yt.channels.flatMap((c) => c.videos || []).filter((v) => !v.short))}`);
  const tm = await read('teams.json');
  log(`home check news: ${fresh([...tm.teams.flatMap((t) => t.news || []), ...(tm.leagueNews?.nfl || [])])}`);
} catch (e) { log(`home check failed: ${e.message}`); }
for (const r of results) if (r.status === 'rejected') console.error(r.reason);
