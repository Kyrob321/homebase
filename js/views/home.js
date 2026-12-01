// Home: one feed of everything new (X, videos, the Bee, NFL and team news), newest first,
// with today's games pinned on top. It ends; it never scrolls forever.
import { e, icon, ago, img, endCard } from '../ui.js';
import { churchCard } from './church.js';
import { get, muted } from '../store.js';
import { teams, state, lastSync } from '../data.js';
import { gameLine } from './sports.js';
import { gameDayCard } from './gameday.js';
import { laterBtn } from '../later.js';
import { macroCard } from './private.js';
import { stories } from './bee.js';
import { allEpisodes, episodeRow } from './listen.js';
import { savedEpisodes as spotifySaved } from '../spotify.js';
import * as player from '../player.js';
import { videos, progressBar } from './watch.js';
import { xPosts, postBody } from './xfeed.js';

// Your Food & Macro Tracker (a Claude Sheet). It updates itself whenever you log a meal with Claude.
export const MEALS_URL = 'https://claude.ai/artifact/3AoZWmqkyRbCC8GvMLpWyy';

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

const ms = (d) => Date.parse(d) || 0;

function items() {
  const st = get();
  const f = st.feed;
  const since = Date.now() - st.feedDays * 86400e3;
  const recent = (list) => list.filter((x) => ms(x.date) > since).sort((a, b) => ms(b.date) - ms(a.date));
  const groups = [];
  if (f.x) groups.push(recent(xPosts().map((p) => ({ type: 'x', date: p.date, p }))));
  if (f.videos) groups.push(recent(videos().list.map((v) => ({ type: 'video', date: v.date, v }))));
  if (f.bee) groups.push(recent(stories().map((s, i) => ({ type: 'bee', date: s.date, s, i }))));
  // News is capped so it can't bury everything else: a few per team, a few league-wide.
  const seen = new Set();
  const news = [];
  const addNews = (list, who, cap) => {
    let n = 0;
    for (const item of recent(list.map((x) => ({ ...x })))) {
      const k = item.url || item.title;
      if (n >= cap || seen.has(k) || muted(item.title, item.desc)) continue;
      seen.add(k);
      news.push({ type: 'news', date: item.date, n: item, who });
      n++;
    }
  };
  if (f.teamNews) for (const t of teams()) addNews(t.news || [], t.short || t.name, st.newsPerTeam);
  if (f.nfl) addNews(state.teams?.leagueNews?.nfl || [], 'NFL', st.nflNews);
  groups.push(recent(news));
  if (f.podcasts) {
    // Podcast feeds plus anything from your connected Spotify account, without doubles.
    const eps = allEpisodes().map((ep) => ({ type: 'podcast', date: ep.date, ep }));
    const titles = new Set(eps.map((x) => x.ep.title.toLowerCase()));
    for (const ep of spotifySaved()?.episodes || []) {
      if (titles.has(ep.title.toLowerCase()) || muted(ep.title, ep.show, ep.summary)) continue;
      eps.push({ type: 'spotify', date: ep.date, sp: ep });
    }
    groups.push(recent(eps).slice(0, st.podcastsMax));
  }
  return mix(groups.filter((g) => g.length));
}

// Newest first, but never more than 2 of the same kind in a row while other kinds are waiting.
function mix(groups) {
  const out = [];
  while (groups.some((g) => g.length)) {
    const open = groups.filter((g) => g.length).sort((a, b) => ms(b[0].date) - ms(a[0].date));
    const streak = out.length >= 2 && out.at(-1).type === out.at(-2).type ? out.at(-1).type : null;
    const pick = open.find((g) => g[0].type !== streak) || open[0];
    out.push(pick.shift());
  }
  return out;
}

function meta(type, who, date, save = '') {
  const t = TYPE[type];
  return `<div class="fmeta"><span class="ftag t-${type}">${icon(t.icon)}${e(t.label)}</span>${who ? `<b>${e(who)}</b>` : ''}<span class="muted">${e(ago(date))}</span>${save}</div>`;
}

function render(it, have) {
  switch (it.type) {
    case 'x':
      return `<div class="card fitem">${meta('x', '', it.p.date, laterBtn('x', it.p.id))}${postBody(it.p)}</div>`;
    case 'video':
      return `<a class="card fitem" href="#/watch/${e(it.v.id)}">${meta('video', it.v.channel, it.v.date, laterBtn('video', it.v.id))}
        <div class="vthumb big round">${img(it.v.thumb, '', it.v.title)}<span class="playglyph">${icon('play')}</span>${progressBar(it.v.id)}</div>
        <div class="title">${e(it.v.title)}</div></a>`;
    case 'bee':
      return `<a class="card fitem" href="#/bee/${it.i}">${meta('bee', it.s.tags[0], it.s.date, laterBtn('bee', it.s.id))}
        <div class="frow"><div class="grow"><div class="title">${e(it.s.title)}</div>${it.s.summary ? `<div class="muted small clamp2">${e(it.s.summary)}</div>` : ''}</div>${img(it.s.image, 'thumb')}</div></a>`;
    case 'news':
      return `<a class="card fitem" href="${e(it.n.url)}" target="_blank" rel="noopener">${meta('news', it.who, it.n.date, laterBtn('news', it.n.url || it.n.id))}
        <div class="frow"><div class="grow"><div class="title">${e(it.n.title)}</div>${it.n.desc ? `<div class="muted small clamp2">${e(it.n.desc)}</div>` : ''}</div>${img(it.n.image, 'thumb')}</div></a>`;
    case 'spotify':
      return `<div class="card fitem tappable" data-epinfo="${e(it.sp.id)}" data-src="sp">${meta('podcast', it.sp.show, it.sp.date)}
        <div class="frow">${img(it.sp.image, 'art')}<div class="grow"><div class="title">${e(it.sp.title)}</div>${it.sp.summary ? `<div class="muted small clamp2">${e(it.sp.summary)}</div>` : ''}</div></div></div>`;
    case 'podcast':
      return `<div class="card fitem">${meta('podcast', it.ep.show, it.ep.date)}<div class="list">${episodeRow(it.ep, have)}</div></div>`;
  }
  return '';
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
    <div class="quick"><a class="chip bereal" href="${MEALS_URL}" target="_blank" rel="noopener">${icon('food')} Food log</a><button class="chip bereal" data-bereal>${icon('camera')} Open BeReal</button></div>
    ${await churchCard().catch(() => '')}
    ${gameDayCard()}
    ${await macroCard().catch(() => '')}
    ${get().feed.games ? gamesStrip() : ''}
    ${list.length ? list.map((it) => render(it, have)).join('')
      : `<div class="card empty">${icon('sparkle')}<p>${synced ? 'Nothing new right now.' : 'Nothing saved yet.'}</p><p class="muted small">${synced ? 'Check the other pages, or loosen your filters in Tune.' : 'Open Homebase with signal once and it saves everything for offline.'}</p></div>`}
    ${list.length ? endCard('new stuff', `That's everything from the last ${days === 1 ? 'day' : `${days} days`}. <a class="link" href="#/more">Browse by page</a>`) : ''}
    <p class="muted tiny center sync-note">${synced ? `Synced ${e(ago(synced))}` : 'Not synced yet'}${state.online ? '' : ' · offline'}</p>`;
}

