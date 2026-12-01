// The dashboard: only the sections you turned on, in the order you chose.
import { e, icon, ago } from '../ui.js';
import { get } from '../store.js';
import { teams, state, lastSync } from '../data.js';
import { teamCard } from './sports.js';
import { stories, storyRow } from './bee.js';
import { allEpisodes, episodeRow } from './listen.js';
import * as player from '../player.js';
import * as snaps from './snaps.js';
import * as x from './x.js';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

const head = (title, href, more = 'See all') =>
  `<div class="h2row"><h2>${e(title)}</h2>${href ? `<a class="link" href="${href}">${e(more)} ${icon('chevron')}</a>` : ''}</div>`;

const SECTION = {
  async sports() {
    const list = teams();
    if (!list.length) return '';
    // Teams with a live or upcoming game float to the top.
    const rank = (t) => {
      const g = t.games || [];
      if (g.some((x) => x.state === 'in')) return 0;
      const next = g.find((x) => x.state === 'pre');
      return next ? 1 + (Date.parse(next.date) - Date.now()) / 1e12 : 3;
    };
    return head('Teams', '#/sports') + [...list].sort((a, b) => rank(a) - rank(b)).map(teamCard).join('');
  },
  async bee() {
    const s = stories().slice(0, get().beeCount);
    if (!s.length) return '';
    const all = stories();
    return head('The Bee', '#/bee') + `<div class="card list">${s.map((x) => storyRow(x, all.indexOf(x))).join('')}</div>`;
  },
  async listen() {
    const eps = allEpisodes().slice(0, get().episodeCount);
    if (!eps.length) return '';
    const have = await player.downloadedIds();
    return head('New episodes', '#/listen') + `<div class="card list">${eps.map((ep) => episodeRow(ep, have)).join('')}</div>`;
  },
  async snap() {
    const st = await snaps.status();
    if (st.snap) return head('Daily snap', '#/snaps', 'Memories') + `<a class="card pad snap-card" href="#/snaps">${snaps.snapThumb({ ...st.snap, day: 'today' })}<div class="grow"><b>Today's snap is in</b><div class="muted small">${e(st.snap.caption || 'Tap to see memories')}</div></div></a>`;
    return head('Daily snap') + `<a class="card pad snap-card ${st.urgent ? 'urgent' : ''}" href="#/snaps">
      <span class="snap-icon">${icon('camera')}</span>
      <div class="grow"><b>${st.urgent ? "It's snap time!" : st.open ? 'Post a late snap' : 'Snap time is a surprise'}</b>
      <div class="muted small">${st.urgent ? `${Math.max(1, Math.round(st.left / 60e3))} min left to be on time` : st.open ? 'You missed it today, but you can still snap' : 'Check back later today'}</div></div>${icon('chevron')}</a>`;
  },
  async x() {
    const list = await x.onThisDay();
    if (!list.length) return '';
    return head('On this day on X', '#/x') + `<div class="card list">${list.slice(0, 3).map(x.tweetRow).join('')}</div>`;
  },
};

export async function renderHome() {
  const s = get();
  const parts = await Promise.all(s.sections.order.filter((k) => s.sections.on[k] && SECTION[k]).map((k) => SECTION[k]().catch(() => '')));
  const body = parts.filter(Boolean).join('');
  const synced = lastSync();
  return `<div class="hello">
      <div class="muted small">${e(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</div>
      <h1>${greeting()}</h1>
    </div>
    ${body || `<div class="card empty">${icon('sparkle')}<p>Nothing to show yet.</p><p class="muted small">${synced ? 'Everything is turned off or filtered out. Tap the sliders to adjust.' : 'Open Homebase with signal once and it will save everything for offline.'}</p></div>`}
    <p class="muted tiny center sync-note">${synced ? `Synced ${e(ago(synced))}` : 'Not synced yet'}${state.online ? '' : ' · offline'}</p>`;
}
