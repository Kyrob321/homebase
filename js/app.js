import { get, set, onChange } from './store.js';
import { state, onData, refresh, log } from './data.js';
import { icon, toast } from './ui.js';
import { applyTheme } from './theme.js';
import { onPlayer, renderPlayer } from './player.js';
import { handleRedirect, loadConfig as loadSpotifyConfig } from './spotify.js';
import { renderHome } from './views/home.js';
import { renderSports, renderTeam, revealed } from './views/sports.js';
import { renderBee, mountBee, renderStory, mountStory } from './views/bee.js';
import { renderListen, mountListen } from './views/listen.js';
import { renderX, mountX } from './views/x.js';
import { renderXFeed, mountXFeed } from './views/xfeed.js';
import { renderTune, mountTune } from './views/tune.js';
import { renderDev, mountDev } from './views/dev.js';
import { MEALS_URL } from './views/home.js';
import { renderLater, renderSavedStory } from './views/later.js';
import { renderPrivate, mountPrivate, mountMacro } from './views/private.js';
import * as later from './later.js';
import * as player from './player.js';
import { renderWatch, mountWatch, renderVideo, mountVideo, stopVideo, unseenCount, startAt } from './views/watch.js';
import { renderFind, mountFind } from './views/scene.js';
import { renderBible, mountBible, renderChapter, mountChapter, renderSearch, mountSearch, renderNotes, mountNotes } from './views/bible.js';
import { applyChurch, lockActive, lastRead } from './bible.js';
import { renderSermons, mountSermons } from './views/church.js';

let current = document.getElementById('view');

const GAMES = [
  { id: 'dingerverse', name: 'Dingerverse', tagline: 'Home-run derby where every homer becomes a ride' },
  { id: 'blitz', name: 'Blacktop Blitz', tagline: '7-on-7 street football' },
];

function renderMore() {
  const s = get();
  const item = (href, ic, label, sub) => `<a class="row nav-row" href="${href}"><span class="nav-ic">${icon(ic)}</span><div class="grow"><div>${label}</div>${sub ? `<div class="muted tiny">${sub}</div>` : ''}</div>${icon('chevron')}</a>`;
  return `<h1 class="page-title">More</h1>
    <div class="card list">
      ${item('#/bible', 'paper', 'Bible', 'KJV with Greek and Hebrew, notes, church mode')}
      ${item('#/private', 'lock', 'Private lane', 'Macro ring and other private cards, locked to this phone')}
      ${item('#/later', 'bookmark', 'Saved for later', 'Articles, videos, news and episodes you saved')}
      ${item('#/x', 'bird', 'X', 'Posts from accounts you follow')}
      <a class="row nav-row" href="${MEALS_URL}" target="_blank" rel="noopener"><span class="nav-ic">${icon('food')}</span><div class="grow"><div>Food &amp; Macro Tracker</div><div class="muted tiny">Your live meal log in Claude</div></div>${icon('out')}</a>
      <button class="row nav-row" data-bereal><span class="nav-ic">${icon('camera')}</span><div class="grow"><div>BeReal</div><div class="muted tiny">Opens the BeReal app</div></div>${icon('out')}</button>
      ${item('#/x/archive', 'archive', 'My X archive', 'Your own posts and likes, offline')}
    </div>
    <h2>Games</h2>
    <div class="card list">
      ${GAMES.map((g) => item(`arcade.html#${g.id}`, 'gamepad', g.name, g.tagline)).join('')}
      ${item('arcade.html', 'grid', 'Arcade', 'All games, saved for offline')}
    </div>
    <div class="card list">
      ${item('#/tune', 'sliders', 'Tune your feed', 'Home feed, teams, video filters, muted words')}
      ${s.dev.unlocked ? item('#/dev', 'code', 'Developer', 'Theme, sync, alerts, Spotify, storage, backup') : ''}
    </div>
    <p class="muted tiny center">${s.dev.unlocked ? '' : 'Tip: tap the Homebase logo 7 times for developer mode.'}</p>
    <p class="muted tiny center">Version ${document.querySelector('meta[name=build]')?.content.replace('__BUILD__', 'dev') || 'dev'}</p>`;
}

const ROUTES = [
  [/^$|^home$/, 'home', () => renderHome(), (r, rr) => { mountListen(r, rr); mountMacro(r, rr); }],
  [/^sports$/, 'sports', () => renderSports()],
  [/^watch$/, 'watch', () => renderWatch(), mountWatch],
  [/^watch\/([\w-]+)(?:\/(\d+))?$/, 'watch', (m) => { startAt(m[2]); return renderVideo(m[1]); }, mountVideo],
  [/^find$/, 'watch', () => renderFind(), mountFind],
  [/^sports\/(\w+)$/, 'sports', (m) => renderTeam(m[1])],
  [/^bee$/, 'bee', () => renderBee(), mountBee],
  [/^bee\/(\d+)$/, 'bee', (m) => renderStory(m[1]), mountStory],
  [/^listen$/, 'listen', () => renderListen(), mountListen],
  [/^more$/, 'more', () => renderMore()],
  [/^bible$/, 'more', () => renderBible(), mountBible],
  [/^bible\/search(?:\/(.*))?$/, 'more', (m) => renderSearch(m[1] != null ? decodeURIComponent(m[1]) : undefined), mountSearch],
  [/^bible\/notes$/, 'more', () => renderNotes(), mountNotes],
  [/^bible\/sermons$/, 'more', () => renderSermons(), mountSermons],
  [/^bible\/(\d+)\/(\d+)(?:\/(\d+))?$/, 'more', (m) => renderChapter(+m[1], +m[2], +m[3] || 0), mountChapter],
  [/^later$/, 'more', () => renderLater()],
  [/^private$/, 'more', () => renderPrivate(), mountPrivate],
  [/^later\/bee\/(.+)$/, 'more', (m) => renderSavedStory(decodeURIComponent(m[1]))],
  [/^x$/, 'more', () => renderXFeed(), mountXFeed],
  [/^x\/archive$/, 'more', () => renderX(), mountX],
  [/^tune$/, 'more', () => renderTune(), mountTune],
  [/^dev$/, 'more', () => (get().dev.unlocked ? renderDev() : renderMore()), (r, rr) => get().dev.unlocked && mountDev(r, rr)],
];

let renderId = 0;
let lastPath = null;
async function render() {
  const path = location.hash.replace(/^#\/?/, '');
  const id = ++renderId;
  let match;
  // Sunday lock: during the service only the Bible pages open.
  if (lockActive() && !path.startsWith('bible')) {
    const l = lastRead();
    location.replace(l ? `#/bible/${l.b}/${l.c}` : '#/bible');
    return;
  }
  const route = ROUTES.find(([re]) => (match = path.match(re))) || ROUTES[0];
  if (!path.startsWith('watch/')) stopVideo();
  const html = await route[2](match || []);
  if (id !== renderId) return; // a newer render started
  const sc = document.getElementById('scroller');
  const y = sc.scrollTop;
  // Swap in a fresh element so old event listeners go away with it.
  const fresh = current.cloneNode(false);
  fresh.innerHTML = html;
  fresh.classList.toggle('enter', path !== lastPath);
  current.replaceWith(fresh);
  current = fresh;
  route[3]?.(fresh, render);
  applyChurch();
  document.querySelectorAll('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === route[1]));
  sc.scrollTop = path !== lastPath ? 0 : y;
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

// Open BeReal: its app if installed, otherwise its website.
document.addEventListener('click', (ev) => {
  if (!ev.target.closest('[data-bereal]')) return;
  const t = setTimeout(() => { if (document.visibilityState === 'visible') location.href = 'https://bere.al'; }, 1500);
  document.addEventListener('visibilitychange', () => clearTimeout(t), { once: true });
  location.href = 'bereal://';
});

// Bookmark buttons work everywhere; they only swap themselves so a playing video isn't reloaded.
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-later]');
  if (b) {
    ev.preventDefault();
    ev.stopPropagation();
    await later.toggle(b.dataset.later, b.dataset.lid);
    document.querySelectorAll(`[data-later="${b.dataset.later}"]`).forEach((x) => { if (x.dataset.lid === b.dataset.lid) x.outerHTML = later.laterBtn(x.dataset.later, x.dataset.lid); });
    if (location.hash === '#/later') render();
    return;
  }
  const p = ev.target.closest('[data-later-play]');
  if (p) {
    const x = later.all().find((i) => i.type === 'podcast' && i.id === p.dataset.laterPlay);
    if (x?.data?.audio) player.play({ id: x.id, title: x.title, show: x.data.show || x.sub, image: x.image, audio: x.data.audio, secs: x.data.secs });
  }
}, true);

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
onChange(() => { applyTheme(); applyChurch(); });
// The Sunday lock starts and ends on its own: check each minute.
let wasLocked = lockActive();
setInterval(() => { const now = lockActive(); if (now !== wasLocked) { wasLocked = now; applyChurch(); render(); } }, 30e3);
onData(() => {
  renderHeader();
  navigator.setAppBadge?.(unseenCount()).catch?.(() => {});
  // Don't rebuild the page under a playing video or while you're typing.
  if (!location.hash.startsWith('#/watch/') && !location.hash.startsWith('#/bible') && !document.activeElement?.matches('input, select, textarea')) render();
});
onPlayer(() => { renderPlayer(document.getElementById('player')); const p = location.hash; if (p === '#/listen' || p === '' || p === '#/home') render(); });
addEventListener('hashchange', render);
// Keep the game-day countdown and live score fresh while Home is open.
setInterval(() => {
  const p = location.hash.replace(/^#\/?/, '');
  if ((p === '' || p === 'home') && document.documentElement.classList.contains('gameday') && document.visibilityState === 'visible' && !document.activeElement?.matches('input, select, textarea')) render();
}, 60e3);

applyTheme();
renderHeader();
await loadSpotifyConfig();
await handleRedirect();
render();
refresh();

if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => { log('offline mode ready'); reg.update().catch(() => {}); }).catch((err) => log(`service worker: ${err.message}`));
  // When an update has been downloaded and takes over, reload once so it shows right away.
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
}
navigator.storage?.persist?.().catch(() => {});
window.addEventListener('error', (ev) => log(`error: ${ev.message}`));

// No pinch-zoom (iPhone ignores the viewport setting for pinches).
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (ev) => ev.preventDefault(), { passive: false });
