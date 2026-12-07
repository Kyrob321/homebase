// Watch: new videos from creators you follow, filtered, played without YouTube's suggestions.
import { e, img, ago, icon, endCard } from '../ui.js';
import { videoStart } from '../twin.js';
import { get, muted } from '../store.js';
import { state } from '../data.js';
import * as audio from '../player.js';
import { laterBtn, all as laterAll } from '../later.js';

// A saved video that has since left your lists still plays from its saved details.
function renderVideoFromSave(x) {
  return `<div class="watch"><div class="stage16"><div id="ytp" data-id="${e(x.id)}">${img(x.image, 'poster')}</div></div>
    <div class="watch-info"><a class="back" href="#/later">${icon('back')} Saved</a><div class="title-row"><h1>${e(x.title)}</h1>${laterBtn('video', x.id)}</div>
    <div class="muted small">${e(x.sub || '')}</div></div></div>`;
}

const SEEN = 'homebase.yt.seen';
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set(); } };
function markSeen(id) {
  const s = seen();
  s.add(id);
  localStorage.setItem(SEEN, JSON.stringify([...s].slice(-800)));
}
export const STRICT = { off: 2, normal: 0.35, strict: 0.18 };

// Every filter in one place: creator on/off, Shorts, thumbnail check, clean words, muted words.
export function videos() {
  const y = get().youtube;
  const limit = STRICT[y.strictness] ?? STRICT.normal;
  const words = y.clean ? y.words.map((w) => w.toLowerCase()).filter(Boolean) : [];
  const all = [];
  let hidden = 0;
  for (const c of state.youtube?.channels || []) {
    if (y.channelsOff.includes(c.key)) continue;
    for (const v of c.videos || []) {
      const text = `${v.title} ${v.desc}`.toLowerCase();
      const blocked = (y.hideShorts && v.short && !c.shorts) || (v.flag != null && v.flag > limit) ||
        words.some((w) => text.includes(w)) || muted(v.title, v.desc);
      if (blocked) hidden++;
      else all.push({ ...v, channel: c.name, channelKey: c.key });
    }
  }
  all.sort((a, b) => b.date.localeCompare(a.date));
  return { list: all, hidden };
}

export function unseenCount() {
  const s = seen();
  const week = Date.now() - 7 * 86400e3;
  return videos().list.filter((v) => !s.has(v.id) && Date.parse(v.date) > week).length;
}

// Where you stopped in each video, so it picks up there next time. Kept on this phone.
const POS = 'homebase.yt.pos';
const positions = () => { try { return JSON.parse(localStorage.getItem(POS) || '{}'); } catch { return {}; } };
export function savedPos(id) { return positions()[id] || null; }
function setPos(id, t, d) {
  const all = positions();
  if (!t || t < 5 || (d && t > d - 15)) delete all[id]; // barely started, or finished
  else all[id] = { t: Math.floor(t), d: Math.floor(d || 0), at: Date.now() };
  const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 300);
  try { localStorage.setItem(POS, JSON.stringify(Object.fromEntries(keep))); } catch {}
}
const clockOf = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function videoRow(v, s = seen()) {
  const fresh = !s.has(v.id) && Date.parse(v.date) > Date.now() - 7 * 86400e3;
  return `<a class="row video" href="#/watch/${e(v.id)}">
    <div class="vthumb">${img(v.thumb, '', v.title)}${fresh && !savedPos(v.id) ? '<span class="new-dot">NEW</span>' : ''}${progressBar(v.id)}</div>
    <div class="grow"><div class="title two">${e(v.title)}</div>
    <div class="muted tiny">${savedPos(v.id) ? `<b class="resume">Resume at ${clockOf(savedPos(v.id).t)}</b> · ` : ''}${e([v.channel, ago(v.date), v.views ? `${fmtViews(v.views)} views` : ''].filter(Boolean).join(' · '))}</div></div>
  </a>`;
}

export function progressBar(id) {
  const p = savedPos(id);
  return p && p.d ? `<span class="vprog"><i style="width:${Math.min(100, Math.round((p.t / p.d) * 100))}%"></i></span>` : '';
}

const fmtViews = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

// "For you": only the topics listed in config/youtube.json, same filters, minus anything you already follow.
export function suggested() {
  const y = get().youtube;
  const limit = STRICT[y.strictness] ?? STRICT.normal;
  const words = y.clean ? y.words.map((w) => w.toLowerCase()).filter(Boolean) : [];
  const following = new Set(videos().list.map((v) => v.id));
  const groups = [];
  let hidden = 0;
  for (const g of state.youtube?.suggested || []) {
    const list = [];
    for (const v of g.videos || []) {
      if (following.has(v.id) || groups.some((x) => x.list.some((o) => o.id === v.id))) continue;
      const text = `${v.title} ${v.desc}`.toLowerCase();
      if ((y.hideShorts && v.short) || (v.flag != null && v.flag > limit) || words.some((w) => text.includes(w)) || muted(v.title, v.desc)) { hidden++; continue; }
      list.push({ ...v, suggested: g.topic });
    }
    if (list.length) groups.push({ topic: g.topic, list });
  }
  return { groups, hidden };
}

let creator = '';
let mode = 'following';
export function renderWatch() {
  const findLink = `<a class="find-link" href="#/find">${icon('search')} Find that scene</a>`;
  const tabs = `<div class="seg wide"><button class="${mode === 'following' ? 'on' : ''}" data-mode="following">Following</button><button class="${mode === 'foryou' ? 'on' : ''}" data-mode="foryou">For you</button></div>`;
  const s = seen();
  if (mode === 'foryou') {
    const { groups, hidden } = suggested();
    const total = groups.reduce((n, g) => n + g.list.length, 0);
    return `<h1 class="page-title">Watch</h1>${findLink}${tabs}
      ${total ? groups.map((g) => `<h2>${e(g.topic)}</h2><div class="card list">${g.list.map((v) => videoRow(v, s)).join('')}</div>`).join('')
        : `<div class="card pad small">${state.youtube?.suggested?.length ? 'Nothing left after your filters.' : 'Suggestions come only from topics you choose, built from a few hand-picked channels. Tell Claude what you like and they’ll show up here.'}</div>`}
      ${total ? endCard('videos', `${hidden ? `${hidden} hidden by your filters. ` : ''}New picks arrive as these channels post.`) : ''}`;
  }
  const { list, hidden } = videos();
  const channels = (state.youtube?.channels || []).filter((c) => !get().youtube.channelsOff.includes(c.key));
  const shown = creator ? list.filter((v) => v.channelKey === creator) : list;
  if (!state.youtube?.channels?.length) {
    return `<h1 class="page-title">Watch</h1>${findLink}${tabs}<div class="card empty">${icon('wifioff')}<p>No videos saved yet.</p>
      <p class="muted small">New videos from your creators download (as a list) whenever Homebase is open with signal.</p></div>`;
  }
  const [lead, ...rest] = shown;
  return `<h1 class="page-title">Watch</h1>${findLink}${tabs}
    <div class="chips">
      <button class="chip ${creator ? '' : 'on'}" data-creator="">All</button>
      ${channels.map((c) => `<button class="chip ${creator === c.key ? 'on' : ''}" data-creator="${e(c.key)}">${e(c.name)}</button>`).join('')}
    </div>
    ${lead ? `<a class="card lead" href="#/watch/${e(lead.id)}"><div class="vthumb big">${img(lead.thumb, '', lead.title)}<span class="playglyph">${icon('play')}</span></div>
      <div class="pad"><div class="title lg">${e(lead.title)}</div><div class="muted tiny">${e([lead.channel, ago(lead.date)].join(' · '))}</div></div></a>` : '<div class="card pad muted small">Nothing to show with your current filters.</div>'}
    ${rest.length ? `<div class="card list">${rest.map((v) => videoRow(v, s)).join('')}</div>` : ''}
    ${lead ? endCard('videos', `${hidden ? `${hidden} hidden by your filters · ` : ''}<a class="link" href="#/tune">Video filters</a>`) : ''}`;
}

export function mountWatch(root, rerender) {
  root.querySelectorAll('[data-creator]').forEach((b) => b.addEventListener('click', () => { creator = b.dataset.creator; rerender(); }));
  root.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; rerender(); }));
}

// ---- the player page
let apiReady;
function loadApi() {
  apiReady ||= new Promise((res, rej) => {
    if (window.YT?.Player) return res(window.YT);
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiReady = null; rej(new Error('offline')); };
    document.head.appendChild(s);
  });
  return apiReady;
}

// A search result can open a video at an exact second.
let forcedStart = null;
export const startAt = (t) => { forcedStart = t == null ? null : +t + 3; };

let ytPlayer = null;
let ytId = null;
let ytTimer = null;
function savePlayer() {
  try { if (ytPlayer && ytId && ytPlayer.getCurrentTime) setPos(ytId, ytPlayer.getCurrentTime(), ytPlayer.getDuration()); } catch {}
}
export function stopVideo() {
  savePlayer();
  clearInterval(ytTimer);
  try { ytPlayer?.destroy(); } catch {}
  ytPlayer = null;
  ytId = null;
}
// Save when the app goes to the background or closes, too.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') savePlayer(); });
addEventListener('pagehide', savePlayer);

export function renderVideo(id) {
  const all = [...videos().list, ...suggested().groups.flatMap((g) => g.list)];
  const v = all.find((x) => x.id === id) || (state.youtube?.channels || []).flatMap((c) => (c.videos || []).map((x) => ({ ...x, channel: c.name }))).find((x) => x.id === id);
  const saved = !v && laterAll().find((x) => x.type === 'video' && x.id === id);
  if (saved) return renderVideoFromSave(saved);
  if (!v) return `<a class="back" href="#/watch">${icon('back')} Watch</a><p class="muted">That video isn't in your list (it may be filtered out).</p>`;
  const i = all.findIndex((x) => x.id === id);
  const next = all.filter((x, k) => k !== i && x.channel === v.channel).slice(0, 4);
  const more = all.filter((x, k) => k !== i && x.channel !== v.channel).slice(0, 4);
  const s = seen();
  return `<div class="watch">
      <div class="stage16"><div id="ytp" data-id="${e(v.id)}">${img(v.thumb, 'poster')}</div></div>
      <div class="watch-info">
        <a class="back" href="#/watch">${icon('back')} Watch</a>
        <div class="title-row"><h1>${e(v.title)}</h1>${laterBtn('video', v.id)}</div>
        <div class="muted small">${e([v.channel, ago(v.date), v.views ? `${fmtViews(v.views)} views` : ''].filter(Boolean).join(' · '))}</div>
        ${(() => { const st = videoStart(v, v.channel); return st ? `<p class="muted small">Picking up ${st.from ? `where you stopped in ${st.from}` : 'where you stopped'} (${clockOf(st.t)}).</p>` : ''; })()}
        <details class="desc pip"><summary class="small">Keep watching in other apps</summary><p class="small">Tap the full-screen button in the player, then swipe up to go home. The video should keep playing in a small window you can move around. iPhone decides whether to allow it, so it may not work on every iOS version.</p></details>
        ${v.desc ? `<details class="desc"><summary class="small">Description</summary><p class="small">${e(v.desc)}</p></details>` : ''}
      </div>
    </div>
    ${next.length ? `<h2>More from ${e(v.channel)}</h2><div class="card list">${next.map((x) => videoRow(x, s)).join('')}</div>` : ''}
    ${more.length ? `<h2>Your other creators</h2><div class="card list">${more.map((x) => videoRow(x, s)).join('')}</div>` : ''}`;
}

export async function mountVideo(root) {
  const box = root.querySelector('#ytp');
  if (!box) return;
  const id = box.dataset.id;
  markSeen(id);
  stopVideo();
  audio.pause();
  if (!navigator.onLine) {
    box.insertAdjacentHTML('beforeend', `<div class="vmsg">${icon('wifioff')}<span>Videos need a connection.<br>Your list stays here offline.</span></div>`);
    return;
  }
  try {
    const YT = await loadApi();
    if (!document.body.contains(box)) return;
    box.innerHTML = '<div id="ytframe"></div>';
    const vv = videos().list.find((x) => x.id === id);
    const resumeAt = forcedStart ?? (vv ? videoStart(vv, vv.channel)?.t : savedPos(id)?.t) ?? 0;
    forcedStart = null;
    ytId = id;
    ytPlayer = new YT.Player('ytframe', {
      host: 'https://www.youtube-nocookie.com',
      videoId: id,
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, fs: 1, origin: location.origin, start: Math.max(0, resumeAt - 3) },
      events: {
        onReady: (ev) => {
          // Let iPhone offer Picture in Picture and full screen for this player.
          try { ev.target.getIframe().setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen'); } catch {}
          clearInterval(ytTimer);
          ytTimer = setInterval(() => { if (ytPlayer?.getPlayerState?.() === 1) savePlayer(); }, 5000);
        },
        // When a video ends, remove YouTube's player before it can show its suggestion grid.
        onStateChange: (ev) => {
          if (ev.data === 2) savePlayer(); // paused
          if (ev.data !== 0) return;
          setPos(id, 0, 0); // finished: start from the beginning next time
          ytId = null;
          stopVideo();
          const list = videos().list;
          const k = list.findIndex((x) => x.id === id);
          const nx = list[k + 1] || list[0];
          box.innerHTML = `<div class="vmsg end"><button class="btn ghost" data-replay>${icon('refresh')} Watch again</button>
            ${nx && nx.id !== id ? `<a class="btn" href="#/watch/${e(nx.id)}">${icon('play')} Next: ${e(nx.title.slice(0, 40))}${nx.title.length > 40 ? '…' : ''}</a>` : ''}
            <a class="btn ghost" href="#/watch">Back to list</a></div>`;
          box.querySelector('[data-replay]').onclick = () => mountVideo(root);
        },
      },
    });
  } catch {
    box.insertAdjacentHTML('beforeend', `<div class="vmsg">${icon('wifioff')}<span>Couldn't load the player. Check your connection.</span></div>`);
  }
}
