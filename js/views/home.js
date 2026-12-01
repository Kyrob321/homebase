// Home: one feed of everything new (X, videos, the Bee, NFL and team news), newest first,
// with today's games pinned on top. It ends; it never scrolls forever.
import { e, icon, ago, img, endCard } from '../ui.js';
import { get, muted } from '../store.js';
import { teams, state, lastSync } from '../data.js';
import { gameLine } from './sports.js';
import { stories } from './bee.js';
import { allEpisodes, episodeRow } from './listen.js';
import * as player from '../player.js';
import * as snaps from './snaps.js';
import { videos } from './watch.js';
import { xPosts, postBody } from './xfeed.js';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const TYPE = {
  x: { label: 'X', icon: 'bird', page: '#/x' },
  video: { label: 'Video', icon: 'video', page: '#/watch' },
  bee: { label: 'The Bee', icon: 'paper', page: '#/bee' },
  news: { label: 'News', icon: 'trophy', page: '#/sports' },
  podcast: { label: 'Podcast', icon: 'headphones', page: '#/listen' },
};

// Games worth pinning: live now, starting within 18 hours, or finished in the last 24.
function gamesStrip() {
  const cards = [];
  for (const t of teams()) {
    for (const g of t.games || []) {
      const at = Date.parse(g.date);
      const keep = g.state === 'in' || (g.state === 'pre' && at - Date.now() < 18 * 3600e3 && at > Date.now() - 6 * 3600e3) ||
        (g.state === 'post' && Date.now() - at < 30 * 3600e3);
      if (keep) cards.push({ t, g, rank: g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2 });
    }
  }
  if (!cards.length) return '';
  cards.sort((a, b) => a.rank - b.rank || a.g.date.localeCompare(b.g.date));
  return `<div class="strip">${cards.map(({ t, g }) => `<a class="card game-chip ${get().theme.teamTint ? 'tinted' : ''}" href="#/sports/${e(t.key)}" style="--team:${e(t.color || '#333')}">
      <div class="gc-top">${img(t.logo, 'logo sm', t.name)}<b>${e(t.short || t.name)}</b></div>${gameLine(g)}</a>`).join('')}</div>`;
}

function items() {
  const f = get().feed;
  const since = Date.now() - get().feedDays * 86400e3;
  const out = [];
  if (f.x) for (const p of xPosts()) out.push({ type: 'x', date: p.date, p });
  if (f.videos) for (const v of videos().list) out.push({ type: 'video', date: v.date, v });
  if (f.bee) stories().forEach((s, i) => out.push({ type: 'bee', date: s.date, s, i }));
  const seen = new Set();
  const addNews = (n, who) => {
    const k = n.url || n.title;
    if (seen.has(k) || muted(n.title, n.desc)) return;
    seen.add(k);
    out.push({ type: 'news', date: n.date, n, who });
  };
  if (f.teamNews) for (const t of teams()) for (const n of t.news || []) addNews(n, t.short || t.name);
  if (f.nfl) for (const n of state.teams?.leagueNews?.nfl || []) addNews(n, 'NFL');
  if (f.podcasts) for (const ep of allEpisodes()) out.push({ type: 'podcast', date: ep.date, ep });
  return out.filter((x) => Date.parse(x.date) > since).sort((a, b) => b.date.localeCompare(a.date));
}

function meta(type, who, date) {
  const t = TYPE[type];
  return `<div class="fmeta"><span class="ftag t-${type}">${icon(t.icon)}${e(t.label)}</span>${who ? `<b>${e(who)}</b>` : ''}<span class="muted">${e(ago(date))}</span></div>`;
}

function render(it, have) {
  switch (it.type) {
    case 'x':
      return `<div class="card fitem">${meta('x', '', it.p.date)}${postBody(it.p)}</div>`;
    case 'video':
      return `<a class="card fitem" href="#/watch/${e(it.v.id)}">${meta('video', it.v.channel, it.v.date)}
        <div class="vthumb big round">${img(it.v.thumb, '', it.v.title)}<span class="playglyph">${icon('play')}</span></div>
        <div class="title">${e(it.v.title)}</div></a>`;
    case 'bee':
      return `<a class="card fitem" href="#/bee/${it.i}">${meta('bee', it.s.tags[0], it.s.date)}
        <div class="frow"><div class="grow"><div class="title">${e(it.s.title)}</div>${it.s.summary ? `<div class="muted small clamp2">${e(it.s.summary)}</div>` : ''}</div>${img(it.s.image, 'thumb')}</div></a>`;
    case 'news':
      return `<a class="card fitem" href="${e(it.n.url)}" target="_blank" rel="noopener">${meta('news', it.who, it.n.date)}
        <div class="frow"><div class="grow"><div class="title">${e(it.n.title)}</div>${it.n.desc ? `<div class="muted small clamp2">${e(it.n.desc)}</div>` : ''}</div>${img(it.n.image, 'thumb')}</div></a>`;
    case 'podcast':
      return `<div class="card fitem">${meta('podcast', it.ep.show, it.ep.date)}<div class="list">${episodeRow(it.ep, have)}</div></div>`;
  }
  return '';
}

async function snapBanner() {
  if (!get().feed.snap) return '';
  const st = await snaps.status();
  if (!st.urgent) return '';
  return `<a class="card pad snap-card urgent" href="#/snaps"><span class="snap-icon">${icon('camera')}</span>
    <div class="grow"><b>It's snap time!</b><div class="muted small">${Math.max(1, Math.round(st.left / 60e3))} min left to be on time</div></div>${icon('chevron')}</a>`;
}

export async function renderHome() {
  const have = get().feed.podcasts ? await player.downloadedIds() : new Set();
  const list = items();
  const synced = lastSync();
  const days = get().feedDays;
  return `<div class="hello">
      <div class="muted small">${e(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</div>
      <h1>${greeting()}</h1>
    </div>
    ${await snapBanner().catch(() => '')}
    ${get().feed.games ? gamesStrip() : ''}
    ${list.length ? list.map((it) => render(it, have)).join('')
      : `<div class="card empty">${icon('sparkle')}<p>${synced ? 'Nothing new right now.' : 'Nothing saved yet.'}</p><p class="muted small">${synced ? 'Check the other pages, or loosen your filters in Tune.' : 'Open Homebase with signal once and it saves everything for offline.'}</p></div>`}
    ${list.length ? endCard('new stuff', `That's everything from the last ${days === 1 ? 'day' : `${days} days`}. <a class="link" href="#/more">Browse by page</a>`) : ''}
    <p class="muted tiny center sync-note">${synced ? `Synced ${e(ago(synced))}` : 'Not synced yet'}${state.online ? '' : ' · offline'}</p>`;
}

