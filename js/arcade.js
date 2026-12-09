// Arcade: lists the games, saves them for offline, and plays them full screen.
import { applyTheme } from './theme.js';
import { e, toast } from './ui.js';
import { lockActive } from './bible.js';
// Sunday lock: no games during the service.
if (lockActive()) location.replace('./#/bible');

applyTheme();
const CACHE = 'games-v1';
const list = document.getElementById('list');
const stage = document.getElementById('stage');
const exit = document.getElementById('exit');
const busy = new Map();
const verKey = (id) => `homebase.game.${id}`;

const mb = (b) => `${(b / 1048576).toFixed(b > 1048576 * 10 ? 0 : 1)} MB`;

async function manifest() {
  try {
    const r = await fetch('games/games.json', { cache: 'no-cache' });
    const j = await r.json();
    localStorage.setItem('homebase.games', JSON.stringify(j));
    return j.games || [];
  } catch {
    try { return JSON.parse(localStorage.getItem('homebase.games')).games || []; } catch { return []; }
  }
}

async function fileList(g) {
  const r = await fetch(`${g.path}files.json`, { cache: 'no-cache' });
  const j = await r.json();
  return [...j.files.map((f) => new URL(g.path + f, location.href).href), ...j.cdn];
}

async function save(g, why = 'save') {
  if (!navigator.onLine) return why === 'save' ? toast('Connect once to save this game') : undefined;
  busy.set(g.id, 0);
  draw();
  try {
    const c = await caches.open(CACHE);
    // Drop an older copy first so updates come through.
    const prefix = new URL(g.path, location.href).href;
    for (const k of await c.keys()) if (k.url.startsWith(prefix)) await c.delete(k);
    const urls = await fileList(g);
    let done = 0;
    let failed = 0;
    const queue = [...urls];
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const u = queue.shift();
        try {
          const res = await fetch(u, { mode: 'cors', cache: 'no-cache' });
          if (!res.ok) throw new Error(res.status);
          if (u.startsWith('https://fonts.googleapis.com/')) {
            // Font stylesheets point at the actual font files; save those too.
            const css = await res.clone().text();
            for (const m of css.matchAll(/url\((https:[^)]+)\)/g)) { queue.push(m[1]); urls.push(m[1]); }
          }
          await c.put(u, res);
        } catch { failed++; }
        busy.set(g.id, ++done / urls.length);
        if (done % 5 === 0) draw();
      }
    }));
    localStorage.setItem(verKey(g.id), g.version);
    toast(failed ? `Saved, but ${failed} files failed. Play once online to finish.` : why === 'update' ? `${g.name} updated to the newest version` : `${g.name} is ready offline`);
  } catch (err) {
    toast(`Couldn't save: ${err.message || err}`);
  } finally {
    busy.delete(g.id);
    draw();
  }
}

let games = [];
// The weekly-build switch lives in config/arcade.json; shown here, changed by an owner-only request.
let auto = null;
fetch(`config/arcade.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).then((c) => { auto = !!c.autoBuild; draw(); }).catch(() => { auto = false; draw(); });
const pageOf = () => games.find((g) => g.id === location.hash.slice(1).split('/')[0]);

function statusOf(g, big = false) {
  const have = localStorage.getItem(verKey(g.id));
  const p = busy.get(g.id);
  return p != null ? `<span class="muted small">Saving… ${Math.round(p * 100)}%</span>`
    : !have ? `<button class="btn ghost ${big ? '' : 'sm'}" data-save="${e(g.id)}">Save for offline · ${mb(g.bytes)}</button>`
    : have !== g.version ? `<button class="btn ghost ${big ? '' : 'sm'}" data-save="${e(g.id)}">Update available</button>`
    : `<span class="pill">Ready offline</span>`;
}

// A page for one game.
function drawGame(g) {
  document.getElementById('hero').hidden = true;
  document.getElementById('note').hidden = true;
  document.getElementById('backlink').href = '#';
  document.getElementById('backlink').lastChild.textContent = ' Arcade';
  list.innerHTML = `<div class="game-page" style="--gc:${e(g.color)}">
      <img class="gicon xl" src="${e(g.icon)}" alt="">
      <h1>${e(g.name)}</h1>
      <p class="muted">${e(g.tagline)}</p>
      <button class="btn big" data-play="${e(g.id)}">Play</button>
      <div class="gstatus">${statusOf(g, true)}</div>
    </div>
    <div class="card list">
      <div class="row"><div class="grow">Size</div><span class="muted">${mb(g.bytes)}</span></div>
      <div class="row"><div class="grow">Offline</div><span class="muted">${localStorage.getItem(verKey(g.id)) ? 'Saved on this phone' : 'Not saved yet'}</span></div>
      <div class="row"><div class="grow">Version</div><span class="muted">${e(g.version)}</span></div>
    </div>
    <p class="muted tiny">Your progress is saved on this phone. Tap ✕ in the corner during a game to come back here.</p>`;
}

function draw() {
  const g = pageOf();
  if (g) return drawGame(g);
  document.getElementById('hero').hidden = false;
  document.getElementById('note').hidden = false;
  document.getElementById('backlink').href = './#/more';
  document.getElementById('backlink').lastChild.textContent = ' Homebase';
  if (!games.length) {
    list.innerHTML = `<div class="card empty"><p>No games here yet.</p><p class="muted small">Games are added when the site is published.</p></div>`;
    return;
  }
  const card = (g) => `<div class="card game-card">
      <a href="#${e(g.id)}"><img class="gicon" src="${e(g.icon)}" alt="" style="--gc:${e(g.color)}"></a>
      <div class="grow">
        <a class="name" href="#${e(g.id)}">${e(g.name)}</a>
        <div class="muted small">${e(g.tagline)}</div>
        <div class="actions"><button class="btn sm" data-play="${e(g.id)}">Play</button>${statusOf(g)}</div>
        ${g.weekly && g.status !== 'kept' ? `<div class="actions"><button class="btn ghost sm" data-keep="${e(g.id)}">Keep it</button><button class="btn ghost sm danger" data-trash="${e(g.id)}">Trash it</button></div>` : ''}
      </div>
    </div>`;
  const week = games.filter((g) => g.weekly && g.status !== 'kept');
  const shelf = games.filter((g) => g.weekly && g.status === 'kept');
  const classics = games.filter((g) => !g.weekly);
  list.innerHTML = `
    ${week.length ? `<h2 class="sec">This week's game</h2>${week.map(card).join('')}<p class="muted tiny">Keep it to put it on your shelf for good. If you don't, it's replaced by next Friday's game.</p>` : ''}
    <div class="card pitch switch-row"><div><b>Weekly game builds</b><p class="muted small">${auto == null ? 'Checking…' : auto ? 'On: a new game every Friday (uses your Claude plan).' : 'Off: no new games get made.'}</p></div>
      <button class="btn sm ${auto ? '' : 'ghost'}" id="autoBtn" ${auto == null ? 'disabled' : ''}>${auto ? 'Turn off' : 'Turn on'}</button></div>
    <div class="card pitch"><b>Pitch next week's game</b><p class="muted small">A sentence is plenty: "a hot-dog eating contest", "dodge linemen to the end zone". Claude builds it for Friday. No pitch? Claude picks something you like.</p>
      <form id="pitchForm" class="inline"><input class="input" id="pitchText" maxlength="180" placeholder="Your idea" autocomplete="off"><button class="btn">Send</button></form></div>
    <a class="card pitch switch-row" href="transfer.html"><div><b>Move game saves</b><p class="muted small">Bring your Dingerverse and Blacktop Blitz progress over from Safari.</p></div><span class="btn sm ghost">Open</span></a>
    ${shelf.length ? `<h2 class="sec">Your shelf</h2>${shelf.map(card).join('')}` : ''}
    ${classics.length ? `<h2 class="sec">Classics</h2>${classics.map(card).join('')}` : ''}`;
  document.getElementById('autoBtn')?.addEventListener('click', () => request(`Weekly games: ${auto ? 'off' : 'on'}`, `Sent from the Homebase Arcade. Tap Submit to turn weekly game builds ${auto ? 'off' : 'on'}.`));
  document.getElementById('pitchForm')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const t = document.getElementById('pitchText').value.trim();
    if (t.length < 3) return toast('Type a quick idea first');
    request(`Game idea: ${t}`, 'Sent from the Homebase Arcade. Tap Submit; Claude builds it for Friday.');
  });
}

const REPO = 'Kyrob321/homebase';
function request(title, body) {
  window.open(`https://github.com/${REPO}/issues/new?${new URLSearchParams({ title, body })}`, '_blank', 'noopener');
  toast('GitHub opened: tap Submit');
}

// The phone keeps one saved copy of each game (played games are kept too), and serves it until it's replaced.
// So whenever a newer version is published, replace the copy: before playing, and in the background on open.
const stale = (g) => localStorage.getItem(verKey(g.id)) !== g.version;
async function play(g) {
  if (!navigator.onLine && !localStorage.getItem(verKey(g.id))) return toast('Save this game for offline first');
  if (navigator.onLine && stale(g) && !busy.has(g.id)) { toast(`Getting the newest ${g.name}…`); await save(g, 'update'); }
  stage.innerHTML = `<iframe src="${e(g.path)}index.html${e(g.query || '')}" allow="autoplay; fullscreen" title="${e(g.name)}"></iframe>`;
  stage.hidden = false;
  exit.hidden = false;
  document.body.style.overflow = 'hidden';
  history.pushState({ game: g.id }, '', `#${g.id}/play`);
}

function close() {
  stage.innerHTML = '';
  stage.hidden = true;
  exit.hidden = true;
  document.body.style.overflow = '';
}

// The game's UPDATE button asks here. Saves live in localStorage, so swapping the saved game files never touches them.
addEventListener('message', async (ev) => {
  const frame = stage.querySelector('iframe');
  if (ev.origin !== location.origin || ev.data?.hb !== 'update' || !frame || ev.source !== frame.contentWindow) return;
  const reply = (status) => frame.contentWindow?.postMessage({ hb: 'update-result', status }, location.origin);
  if (!navigator.onLine) return reply('offline');
  games = await manifest();
  const g = games.find((x) => x.id === ev.data.id);
  if (!g) return reply('current');
  if (stale(g) && !busy.has(g.id)) {
    await save(g, 'update');
    if (stale(g)) return reply('offline');
    frame.contentWindow?.location.reload(); // new copy is saved now; the player's data stays in the browser
    return;
  }
  // Homebase's copy is current, but the game's own site may be ahead until the hourly sync runs.
  try {
    const v = async (u) => (await (await fetch(u, { cache: 'no-store' })).json()).v;
    const live = await v(new URL(`../${g.id}/version.json?t=${Date.now()}`, location.href).href);
    const mine = await v(`${g.path}version.json?t=${Date.now()}`);
    if (live && mine && live !== mine) return reply('behind');
  } catch { /* no live site to compare with */ }
  reply('current');
});

exit.onclick = () => history.back();
addEventListener('popstate', () => { if (!stage.hidden) close(); });
addEventListener('hashchange', () => { if (!location.hash.endsWith('/play')) { close(); draw(); document.getElementById('scroller').scrollTop = 0; } });
list.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  if (b?.dataset.keep) return request(`Keep game: ${b.dataset.keep}`, 'Sent from the Homebase Arcade. Tap Submit to keep this game on your shelf.');
  if (b?.dataset.trash) { if (confirm('Trash this game?')) request(`Trash game: ${b.dataset.trash}`, 'Sent from the Homebase Arcade. Tap Submit to remove this game.'); return; }
  const g = games.find((x) => x.id === (b?.dataset.play || b?.dataset.save));
  if (!g) return;
  if (b.dataset.play) play(g); else save(g);
});

games = await manifest();
draw();
for (const g of games) if (navigator.onLine && localStorage.getItem(verKey(g.id)) && stale(g)) save(g, 'update');
if (location.hash.endsWith('/play')) history.replaceState(null, '', location.hash.replace('/play', ''));
draw();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const status = document.getElementById('status');
const net = () => { status.className = `status ${navigator.onLine ? '' : 'off'}`; status.textContent = navigator.onLine ? '' : 'Offline'; };
addEventListener('online', net); addEventListener('offline', net); net();

// No pinch-zoom (iPhone ignores the viewport setting for pinches).
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (ev) => ev.preventDefault(), { passive: false });
