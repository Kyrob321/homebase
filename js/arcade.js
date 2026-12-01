// Arcade: lists the games, saves them for offline, and plays them full screen.
import { applyTheme } from './theme.js';
import { e, toast } from './ui.js';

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

async function save(g) {
  if (!navigator.onLine) return toast('Connect once to save this game');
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
    toast(failed ? `Saved, but ${failed} files failed. Play once online to finish.` : `${g.name} is ready offline`);
  } catch (err) {
    toast(`Couldn't save: ${err.message || err}`);
  } finally {
    busy.delete(g.id);
    draw();
  }
}

let games = [];
function draw() {
  if (!games.length) {
    list.innerHTML = `<div class="card empty"><p>No games here yet.</p><p class="muted small">Games are added when the site is published.</p></div>`;
    return;
  }
  list.innerHTML = games.map((g) => {
    const have = localStorage.getItem(verKey(g.id));
    const p = busy.get(g.id);
    const status = p != null ? `<span class="muted small">Saving… ${Math.round(p * 100)}%</span>`
      : !have ? `<button class="btn ghost sm" data-save="${e(g.id)}">Save for offline · ${mb(g.bytes)}</button>`
      : have !== g.version ? `<button class="btn ghost sm" data-save="${e(g.id)}">Update available</button>`
      : `<span class="pill">Ready offline</span>`;
    return `<div class="card game-card">
      <img class="gicon" src="${e(g.icon)}" alt="" style="--gc:${e(g.color)}">
      <div class="grow">
        <div class="name">${e(g.name)}</div>
        <div class="muted small">${e(g.tagline)}</div>
        <div class="actions"><button class="btn sm" data-play="${e(g.id)}">Play</button>${status}</div>
      </div>
    </div>`;
  }).join('');
}

function play(g) {
  if (!navigator.onLine && !localStorage.getItem(verKey(g.id))) return toast('Save this game for offline first');
  stage.innerHTML = `<iframe src="${e(g.path)}index.html" allow="autoplay; fullscreen" title="${e(g.name)}"></iframe>`;
  stage.hidden = false;
  exit.hidden = false;
  document.body.style.overflow = 'hidden';
  history.pushState({ game: g.id }, '', `#play/${g.id}`);
}

function close() {
  stage.innerHTML = '';
  stage.hidden = true;
  exit.hidden = true;
  document.body.style.overflow = '';
}

exit.onclick = () => history.back();
addEventListener('popstate', () => { if (!stage.hidden) close(); });
list.addEventListener('click', (ev) => {
  const b = ev.target.closest('button');
  const g = games.find((x) => x.id === (b?.dataset.play || b?.dataset.save));
  if (!g) return;
  if (b.dataset.play) play(g); else save(g);
});

games = await manifest();
draw();
if (location.hash.startsWith('#play/')) history.replaceState(null, '', location.pathname);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
const status = document.getElementById('status');
const net = () => { status.className = `status ${navigator.onLine ? '' : 'off'}`; status.textContent = navigator.onLine ? '' : 'Offline'; };
addEventListener('online', net); addEventListener('offline', net); net();
