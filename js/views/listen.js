import { e, img, ago, icon, mins, toast, endCard } from '../ui.js';
import { get, muted } from '../store.js';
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
    <div class="grow">
      <div class="title two">${e(ep.title)}</div>
      <div class="muted tiny">${e([ep.show, ago(ep.date), ep.secs ? mins(ep.secs) : ''].filter(Boolean).join(' · '))}</div>
    </div>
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

function spotifyBlock() {
  const s = get().spotify;
  if (!spotify.connected()) {
    return `<h2>Spotify</h2><div class="card pad">
      <p class="small">Connect your own Spotify account to see new episodes from every show you follow, and save them to Your Episodes in one tap.</p>
      ${s.clientId ? `<button class="btn" data-sp="connect">Connect Spotify</button>`
        : `<p class="muted small">One-time setup: add a free Spotify Client ID in Developer settings (tap the Homebase logo 7 times).</p>`}
    </div>`;
  }
  const data = spotify.savedEpisodes();
  const eps = (data?.episodes || []).filter((ep) => !muted(ep.title, ep.show, ep.summary));
  return `<div class="h2row"><h2>From Spotify</h2><button class="link" data-sp="refresh">${icon('refresh')} Refresh</button></div>
    <div class="card list">
      ${eps.length ? eps.slice(0, 20).map((ep) => `<div class="row ep">
        ${img(ep.image, 'art')}
        <div class="grow"><div class="title two">${e(ep.title)}</div><div class="muted tiny">${e([ep.show, ep.date, mins(ep.secs)].join(' · '))}</div></div>
        <div class="ep-actions">
          <button class="iconbtn" data-spsave="${e(ep.id)}" aria-label="Save to Your Episodes">${icon('download')}</button>
          <a class="iconbtn" href="${e(ep.url)}" target="_blank" rel="noopener" aria-label="Open in Spotify">${icon('out')}</a>
        </div></div>`).join('')
        : `<div class="row muted small">${navigator.onLine ? 'Tap Refresh to load new episodes.' : 'Connect to the internet to check Spotify.'}</div>`}
    </div>
    <p class="muted tiny">${data?.updated ? `Checked ${e(ago(data.updated))} · ` : ''}<button class="link" data-sp="disconnect">Disconnect</button></p>`;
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
      spotify.connect();
    } else if (b.dataset.sp === 'disconnect') {
      spotify.disconnect(); rerender();
    } else if (b.dataset.sp === 'refresh') {
      if (!navigator.onLine) return toast('Connect to the internet to check Spotify');
      b.disabled = true;
      try { await spotify.newEpisodes(); rerender(); } catch (err) { toast(`Spotify: ${err.message}`); b.disabled = false; }
    } else if (b.dataset.spsave) {
      try { await spotify.saveEpisode(b.dataset.spsave); b.innerHTML = icon('check'); b.classList.add('on'); toast('Saved to Your Episodes. Download it in Spotify to listen offline.'); }
      catch (err) { toast(`Couldn't save: ${err.message}`); }
    }
  });
}
