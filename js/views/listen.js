import { e, img, ago, icon, mins, toast, endCard, sheet } from '../ui.js';
import { get, set, muted } from '../store.js';
import { linkify } from './listen-text.js';
import { state } from '../data.js';
import * as player from '../player.js';
import * as spotify from '../spotify.js';
import { laterBtn } from '../later.js';

const spotifyShow = (s) => (s.spotify ? `https://open.spotify.com/show/${encodeURIComponent(s.spotify)}` : '');
const spotifySearch = (q) => `https://open.spotify.com/search/${encodeURIComponent(q)}`;

export function allEpisodes() {
  const out = [];
  for (const s of state.podcasts?.shows || []) {
    for (const ep of s.episodes || []) {
      if (muted(ep.title, ep.summary, s.title)) continue;
      out.push({ ...ep, id: player.epId(s, ep), show: s.title, image: ep.image || s.image, downloadable: s.downloadable !== false, spotifyUrl: spotifyShow(s) || spotifySearch(`${s.title} ${ep.title}`) });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export function episodeRow(ep, have) {
  const dl = player.progress(ep.id);
  const saved = have.has(ep.id);
  return `<div class="row ep">
    ${img(ep.image, 'art')}
    <button class="grow ep-info" data-epinfo="${e(ep.id)}" data-src="rss">
      <div class="title two">${e(ep.title)}</div>
      <div class="muted tiny">${e([ep.show, ago(ep.date), ep.secs ? mins(ep.secs) : ''].filter(Boolean).join(' · '))}</div>
    </button>
    <div class="ep-actions">
      <button class="iconbtn play" data-play="${e(ep.id)}" aria-label="Play">${icon(player.isPlaying(ep.id) ? 'pause' : 'play')}</button>
      ${saved
        ? `<button class="iconbtn on" data-rm="${e(ep.id)}" aria-label="Remove download">${icon('check')}</button>`
        : dl != null
          ? `<span class="iconbtn prog" style="--p:${Math.round(dl * 100)}">${Math.round(dl * 100)}</span>`
          : ep.downloadable === false
            ? `<a class="sp-dl" href="${e(ep.spotifyUrl)}" target="_blank" rel="noopener" aria-label="Download in Spotify">${icon('download')}<span>Spotify</span></a>`
            : `<button class="iconbtn" data-dl="${e(ep.id)}" aria-label="Download">${icon('download')}</button>`}
      ${ep.audio ? laterBtn('podcast', ep.id) : ''}
      ${ep.spotifyUrl && ep.downloadable !== false ? `<a class="iconbtn" href="${e(ep.spotifyUrl)}" target="_blank" rel="noopener" aria-label="Open in Spotify">${icon('out')}</a>` : ''}
    </div>
  </div>`;
}

// Add any podcast by name or Spotify link: the hourly sync finds its public feed (no Spotify account needed).
function addCard() {
  return `<h2>Add a podcast</h2><div class="card pad">
    <p class="muted small">Type a show's name, or paste its Spotify link (Share → Copy Show Link). One per line for several.</p>
    <textarea class="input" id="addPods" rows="3" placeholder="The Fat Electrician" autocapitalize="words"></textarea>
    <button class="btn sm" data-sp="addpods">Add</button>
    <p class="muted tiny">Opens GitHub: tap Submit. New episodes show up in about 3 minutes.</p></div>`;
}

function spotifyBlock() {
  if (localStorage.getItem('homebase.spotify.premiumOnly') && !spotify.connected()) {
    return `<p class="muted tiny">Spotify only lets Premium accounts connect outside apps, so Homebase uses each show's public feed instead. <button class="link tiny" data-sp="retry">Got Premium? Connect</button></p>`;
  }
  const s = get().spotify;
  if (!spotify.connected()) {
    return `<h2>Spotify</h2><div class="card pad">
      <p class="small">Connect your own Spotify account to see new episodes from every show you follow, and save them to Your Episodes in one tap.</p>
      ${spotify.clientId() ? '' : `<p class="muted small">First, paste the Client ID of your Spotify app (developer.spotify.com/dashboard → your app → Settings):</p><input class="input" id="spClientId" placeholder="Spotify Client ID" autocomplete="off" autocapitalize="off" spellcheck="false">`}
      <div class="btnrow"><button class="btn" data-sp="connect">Connect Spotify</button><button class="btn ghost" data-sp="check">Check setup</button></div>
      <div id="spCheck"></div>
    </div>`;
  }
  const data = spotify.savedEpisodes();
  const eps = (data?.episodes || []).filter((ep) => !muted(ep.title, ep.show, ep.summary));
  return `<div class="h2row"><h2>From Spotify</h2><button class="link" data-sp="refresh">${icon('refresh')} Refresh</button></div>
    <div class="card list">
      ${eps.length ? eps.slice(0, 30).map((ep) => `<div class="row ep">
        ${img(ep.image, 'art')}
        <button class="grow ep-info" data-epinfo="${e(ep.id)}" data-src="sp"><div class="title two">${e(ep.title)}</div><div class="muted tiny">${e([ep.show, ep.date, mins(ep.secs)].join(' · '))}</div></button>
        <div class="ep-actions">
          <button class="iconbtn" data-spsave="${e(ep.id)}" aria-label="Save to Your Episodes">${icon('download')}</button>
          <a class="iconbtn" href="${e(ep.url)}" target="_blank" rel="noopener" aria-label="Open in Spotify">${icon('out')}</a>
        </div></div>`).join('')
        : `<div class="row muted small">${navigator.onLine ? 'Tap Refresh to load new episodes.' : 'Connect to the internet to check Spotify.'}</div>`}
    </div>
    ${missingCard(data)}
    <p class="muted tiny">${data?.updated ? `Checked ${e(ago(data.updated))}${data.shows ? ` · ${data.shows.length} shows you follow` : ''} · ` : ''}<button class="link" data-sp="check">Check Spotify</button> · <button class="link" data-sp="disconnect">Disconnect</button></p><div id="spCheck"></div>`;
}

// Shows you follow on Spotify that Homebase doesn't sync yet (synced shows get downloads and show up offline).
const normName = (t) => String(t || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
function missingShows(data) {
  const synced = state.podcasts?.shows || [];
  return (data?.shows || []).filter((sh) => !synced.some((x) => x.spotify === sh.id || normName(x.title) === normName(sh.name)));
}
function missingCard(data) {
  const miss = missingShows(data);
  if (!miss.length) return '';
  return `<div class="card pad"><b>${miss.length} more show${miss.length === 1 ? '' : 's'} you follow</b>
    <p class="muted small">${miss.slice(0, 12).map((x) => e(x.name)).join(' · ')}${miss.length > 12 ? ` and ${miss.length - 12} more` : ''}</p>
    <p class="muted small">Add them to Homebase's synced podcasts so new episodes show here and on Home, and can be saved for offline.</p>
    <button class="btn sm" data-sp="addmissing">Add ${miss.length === 1 ? 'it' : 'all ' + miss.length}</button></div>`;
}
function request(title, body) {
  window.open(`https://github.com/Kyrob321/homebase/issues/new?${new URLSearchParams({ title, body })}`, '_blank', 'noopener');
  toast('GitHub opened: tap Submit');
}

export async function renderListen() {
  const have = await player.downloadedIds();
  const eps = allEpisodes();
  const downloads = (await player.downloads()).map((m) => ({ ...m }));
  const shows = state.podcasts?.shows || [];
  return `<h1 class="page-title">Listen</h1>
    ${downloads.length ? `<h2>On this phone</h2><div class="card list">${downloads.map((d) => episodeRow(d, have)).join('')}</div>` : ''}
    <h2>New episodes</h2>
    ${eps.length ? `<div class="card list">${eps.slice(0, 25).map((ep) => episodeRow(ep, have)).join('')}</div>${endCard('episodes')}`
      : `<div class="card pad"><p class="small">${shows.length ? 'No episodes saved yet. Open Homebase with signal to check for new ones.'
        : 'No podcasts added yet. Add show names to <code>config/podcasts.json</code> in the repo (or ask Claude to), and new episodes will sync automatically.'}</p></div>`}
    ${(() => { const only = shows.filter((x) => x.spotifyOnly && x.spotify); return only.length ? `<h2>Only on Spotify</h2><div class="card pad"><p class="muted small">These shows don't publish a public feed, so new episodes show up under From Spotify and on Home instead.</p><div class="chips">${only.map((x) => `<a class="chip" href="https://open.spotify.com/show/${e(x.spotify)}" target="_blank" rel="noopener">${e(x.title)} ↗</a>`).join('')}</div></div>` : ''; })()}
    ${addCard()}
    ${spotifyBlock()}
    <p class="muted tiny">${icon('download')} saves an episode on this phone for offline. Some podcasts' servers don't allow that from a web app; those show a <b>Spotify</b> button instead, which opens the show in Spotify so you can download the episode there.</p>`;
}

export function mountListen(root, rerender) {
  const find = (id) => allEpisodes().find((x) => x.id === id) || null;
  root.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.play) {
      const ep = find(b.dataset.play) || (await player.downloads()).find((d) => d.id === b.dataset.play);
      if (ep) player.play(ep);
    } else if (b.dataset.dl) {
      const ep = find(b.dataset.dl);
      if (ep) player.download({ id: ep.id, title: ep.title, show: ep.show, image: ep.image, audio: ep.audio, secs: ep.secs, date: ep.date, spotifyUrl: ep.spotifyUrl });
    } else if (b.dataset.rm) {
      if (confirm('Remove this download from your phone?')) { await player.remove(b.dataset.rm); rerender(); }
    } else if (b.dataset.sp === 'connect') {
      const inp = root.querySelector('#spClientId');
      if (inp?.value.trim()) set((st) => { st.spotify.clientId = inp.value.trim(); });
      spotify.connect();
    } else if (b.dataset.sp === 'check') {
      const out = root.querySelector('#spCheck');
      const inp = root.querySelector('#spClientId');
      if (inp?.value.trim()) set((st) => { st.spotify.clientId = inp.value.trim(); });
      out.innerHTML = '<p class="muted small">Checking…</p>';
      const steps = await spotify.check();
      if (steps.some((x) => /premium/i.test(x.fix))) { localStorage.setItem('homebase.spotify.premiumOnly', '1'); spotify.disconnect(); }
      const allOk = steps.every((x) => x.ok) && steps.length >= 5;
      out.innerHTML = `<ul class="checklist">${steps.map((x) => `<li class="${x.ok ? 'ok' : 'bad'}">${icon(x.ok ? 'check' : 'bird')}<div><b>${e(x.label)}</b>${x.fix ? `<div class="muted small">${e(x.fix)}</div>` : ''}</div></li>`).join('')}</ul>${allOk ? '<p class="small">All set. Tap Refresh to load your shows.</p>' : ''}`;
    } else if (b.dataset.sp === 'disconnect') {
      spotify.disconnect(); rerender();
    } else if (b.dataset.sp === 'refresh') {
      if (!navigator.onLine) return toast('Connect to the internet to check Spotify');
      b.disabled = true;
      try { await spotify.newEpisodes(); rerender(); } catch (err) { toast(`Spotify: ${err.message}`); b.disabled = false; }
    } else if (b.dataset.sp === 'addpods') {
      const list = (root.querySelector('#addPods')?.value || '').split(/\n/).map((x) => x.trim()).filter(Boolean).slice(0, 30);
      if (!list.length) return toast('Type a show name or paste a Spotify link');
      request('Add podcasts', `Sent from Homebase → Listen. Tap Submit to add:\n\nShows:\n${list.join('\n')}`);
    } else if (b.dataset.sp === 'retry') {
      localStorage.removeItem('homebase.spotify.premiumOnly'); rerender();
    } else if (b.dataset.sp === 'addmissing') {
      const miss = missingShows(spotify.savedEpisodes());
      request('Add podcasts', `Sent from Homebase → Listen. Tap Submit to add these shows you follow on Spotify:\n\n${miss.map((x) => `${x.name} | ${x.id}`).join('\n')}`);
    } else if (b.dataset.spsave) {
      try { await spotify.saveEpisode(b.dataset.spsave); b.innerHTML = icon('check'); b.classList.add('on'); toast('Saved to Your Episodes. Download it in Spotify to listen offline.'); }
      catch (err) { toast(`Couldn't save: ${err.message}`); }
    }
  });
}

// ---------- episode details: full title and show notes (works on Home and Listen)
async function findEpisode(id, src) {
  if (src === 'sp') {
    const ep = spotify.savedEpisodes()?.episodes?.find((x) => x.id === id);
    return ep && { ...ep, sp: true };
  }
  return allEpisodes().find((x) => x.id === id) || (await player.downloads()).find((d) => d.id === id) || null;
}
const fmtDay = (d) => { const t = Date.parse(d); return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : ''; };
async function episodeSheet(id, src) {
  const ep = await findEpisode(id, src);
  if (!ep) return;
  const have = await player.downloadedIds();
  const notes = String(ep.summary || '').trim();
  sheet(`<div class="ep-sheet">
      <div class="ep-head">${img(ep.image, 'art lg')}<div class="grow"><div class="muted small">${e(ep.show)}</div><div class="muted tiny">${e([fmtDay(ep.date), ep.secs ? mins(ep.secs) : ''].filter(Boolean).join(' · '))}</div></div></div>
      <h3 class="ep-title">${e(ep.title)}</h3>
      <div class="ep-actions-row">${ep.sp
        ? `<button class="btn sm" data-spsave2="${e(ep.id)}">${icon('download')} Save to Your Episodes</button><a class="btn ghost sm" href="${e(ep.url)}" target="_blank" rel="noopener">${icon('out')} Open in Spotify</a>`
        : `<button class="btn sm" data-play2="${e(ep.id)}">${icon(player.isPlaying(ep.id) ? 'pause' : 'play')} ${player.isPlaying(ep.id) ? 'Pause' : 'Play'}</button>${have.has(ep.id) ? `<span class="pill">On this phone</span>` : ep.downloadable === false ? '' : `<button class="btn ghost sm" data-dl2="${e(ep.id)}">${icon('download')} Download</button>`}${ep.spotifyUrl ? `<a class="btn ghost sm" href="${e(ep.spotifyUrl)}" target="_blank" rel="noopener">${icon('out')} Spotify</a>` : ''}`}</div>
      ${notes ? `<div class="ep-notes">${notes.split(/\n{2,}|\n/).map((p) => `<p>${linkify(p)}</p>`).join('')}</div>` : '<p class="muted small">No description for this episode.</p>'}
    </div>`, (body) => {
    body.addEventListener('click', async (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.play2) { player.play(ep); episodeSheet(id, src); }
      else if (b.dataset.dl2) { player.download({ id: ep.id, title: ep.title, show: ep.show, image: ep.image, audio: ep.audio, secs: ep.secs, date: ep.date, spotifyUrl: ep.spotifyUrl }); b.disabled = true; b.textContent = 'Downloading…'; }
      else if (b.dataset.spsave2) {
        try { await spotify.saveEpisode(ep.id); b.innerHTML = `${icon('check')} Saved`; b.disabled = true; toast('Saved to Your Episodes. Download it in Spotify to listen offline.'); }
        catch (err) { toast(`Couldn't save: ${err.message}`); }
      }
    });
  });
}
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-epinfo]');
  if (!t || ev.target.closest('a, .ep-actions')) return;
  ev.preventDefault();
  episodeSheet(t.dataset.epinfo, t.dataset.src);
});
