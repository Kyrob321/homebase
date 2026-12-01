import { get, set, onChange } from './store.js';
import { state, onData, refresh, log } from './data.js';
import { icon, toast } from './ui.js';
import { applyTheme } from './theme.js';
import { onPlayer, renderPlayer } from './player.js';
import { handleRedirect } from './spotify.js';
import { renderHome } from './views/home.js';
import { renderSports, renderTeam, revealed } from './views/sports.js';
import { renderBee, mountBee, renderStory, mountStory } from './views/bee.js';
import { renderListen, mountListen } from './views/listen.js';
import { renderSnaps, mountSnaps } from './views/snaps.js';
import { renderX, mountX } from './views/x.js';
import { renderTune, mountTune } from './views/tune.js';
import { renderDev, mountDev } from './views/dev.js';

let current = document.getElementById('view');

function renderMore() {
  const s = get();
  const item = (href, ic, label, sub) => `<a class="row nav-row" href="${href}"><span class="nav-ic">${icon(ic)}</span><div class="grow"><div>${label}</div>${sub ? `<div class="muted tiny">${sub}</div>` : ''}</div>${icon('chevron')}</a>`;
  return `<h1 class="page-title">More</h1>
    <div class="card list">
      ${item('arcade.html', 'gamepad', 'Arcade', 'Dingerverse · Blacktop Blitz')}
      ${item('#/snaps', 'camera', 'Daily snap', 'Your private once-a-day photo')}
      ${item('#/x', 'bird', 'My X', 'Your posts and likes, offline')}
    </div>
    <div class="card list">
      ${item('#/tune', 'sliders', 'Tune your feed', 'Sections, teams, muted words, topics')}
      ${s.dev.unlocked ? item('#/dev', 'code', 'Developer', 'Theme, sync, Spotify, storage, backup') : ''}
    </div>
    <p class="muted tiny center">${s.dev.unlocked ? '' : 'Tip: tap the Homebase logo 7 times for developer mode.'}</p>`;
}

const ROUTES = [
  [/^$|^home$/, 'home', () => renderHome(), (r, rr) => mountListen(r, rr)],
  [/^sports$/, 'sports', () => renderSports()],
  [/^sports\/(\w+)$/, 'sports', (m) => renderTeam(m[1])],
  [/^bee$/, 'bee', () => renderBee(), mountBee],
  [/^bee\/(\d+)$/, 'bee', (m) => renderStory(m[1]), mountStory],
  [/^listen$/, 'listen', () => renderListen(), mountListen],
  [/^more$/, 'more', () => renderMore()],
  [/^snaps$/, 'more', () => renderSnaps(), mountSnaps],
  [/^x$/, 'more', () => renderX(), mountX],
  [/^tune$/, 'more', () => renderTune(), mountTune],
  [/^dev$/, 'more', () => (get().dev.unlocked ? renderDev() : renderMore()), (r, rr) => get().dev.unlocked && mountDev(r, rr)],
];

let renderId = 0;
let lastPath = null;
async function render() {
  const path = location.hash.replace(/^#\/?/, '');
  const id = ++renderId;
  let match;
  const route = ROUTES.find(([re]) => (match = path.match(re))) || ROUTES[0];
  const html = await route[2](match || []);
  if (id !== renderId) return; // a newer render started
  const y = scrollY;
  // Swap in a fresh element so old event listeners go away with it.
  const fresh = current.cloneNode(false);
  fresh.innerHTML = html;
  fresh.classList.toggle('enter', path !== lastPath);
  current.replaceWith(fresh);
  current = fresh;
  route[3]?.(fresh, render);
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === route[1]));
  if (path !== lastPath) scrollTo(0, 0); else scrollTo(0, y);
  lastPath = path;
}


// ---- header
function renderHeader() {
  const pill = document.getElementById('status');
  pill.className = `status ${state.loading ? 'busy' : state.online ? '' : 'off'}`;
  pill.innerHTML = state.loading ? `${icon('refresh', 'spin')}<span>Syncing</span>` : state.online ? '' : `${icon('wifioff')}<span>Offline</span>`;
}

let taps = 0;
let tapTimer;
document.getElementById('logo').addEventListener('click', () => {
  taps++;
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => (taps = 0), 1500);
  if (taps >= 7) {
    taps = 0;
    const on = !get().dev.unlocked;
    set((s) => { s.dev.unlocked = on; });
    toast(on ? 'Developer mode on' : 'Developer mode hidden');
    location.hash = on ? '#/dev' : '#/more';
  } else if (taps >= 4) {
    toast(`${7 - taps} more`);
  }
});
document.getElementById('refreshBtn').addEventListener('click', () => {
  if (!navigator.onLine) return toast("You're offline. Showing saved data.");
  refresh();
});

// Spoiler-protected scores: reveal one at a time.
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-reveal]');
  if (!b) return;
  ev.preventDefault();
  ev.stopPropagation();
  revealed.add(b.dataset.reveal);
  render();
}, true);

// ---- wiring
onChange(() => { applyTheme(); });
onData(() => { renderHeader(); if (!document.activeElement?.matches('input, select, textarea')) render(); });
onPlayer(() => { renderPlayer(document.getElementById('player')); const p = location.hash; if (p === '#/listen' || p === '' || p === '#/home') render(); });
addEventListener('hashchange', render);

applyTheme();
renderHeader();
await handleRedirect();
render();
refresh();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => log('offline mode ready')).catch((err) => log(`service worker: ${err.message}`));
}
navigator.storage?.persist?.().catch(() => {});
window.addEventListener('error', (ev) => log(`error: ${ev.message}`));
