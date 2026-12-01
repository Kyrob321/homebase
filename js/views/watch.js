// Watch: new videos from creators you follow, filtered, played without YouTube's suggestions.
import { e, img, ago, icon, endCard } from '../ui.js';
import { get, muted } from '../store.js';
import { state } from '../data.js';
import * as audio from '../player.js';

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
      const blocked = (y.hideShorts && v.short) || (v.flag != null && v.flag > limit) ||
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

export function videoRow(v, s = seen()) {
  const fresh = !s.has(v.id) && Date.parse(v.date) > Date.now() - 7 * 86400e3;
  return `<a class="row video" href="#/watch/${e(v.id)}">
    <div class="vthumb">${img(v.thumb, '', v.title)}${fresh ? '<span class="new-dot">NEW</span>' : ''}</div>
    <div class="grow"><div class="title two">${e(v.title)}</div>
    <div class="muted tiny">${e([v.channel, ago(v.date), v.views ? `${fmtViews(v.views)} views` : ''].filter(Boolean).join(' · '))}</div></div>
  </a>`;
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
  const tabs = `<div class="seg wide"><button class="${mode === 'following' ? 'on' : ''}" data-mode="following">Following</button><button class="${mode === 'foryou' ? 'on' : ''}" data-mode="foryou">For you</button></div>`;
  const s = seen();
  if (mode === 'foryou') {
    const { groups, hidden } = suggested();
    const total = groups.reduce((n, g) => n + g.list.length, 0);
    return `<h1 class="page-title">Watch</h1>${tabs}
      ${total ? groups.map((g) => `<h2>${e(g.topic)}</h2><div class="card list">${g.list.map((v) => videoRow(v, s)).join('')}</div>`).join('')
        : `<div class="card pad small">${state.youtube?.suggested?.length ? 'Nothing left after your filters.' : 'Suggestions come only from topics you choose. Tell Claude what you like (for example "The Office clips"), and add the free YouTube key described in the setup notes.'}</div>`}
      ${total ? endCard('videos', `${hidden ? `${hidden} hidden by your filters. ` : ''}New picks arrive every few hours.`) : ''}`;
  }
  const { list, hidden } = videos();
  const channels = (state.youtube?.channels || []).filter((c) => !get().youtube.channelsOff.includes(c.key));
  const shown = creator ? list.filter((v) => v.channelKey === creator) : list;
  if (!state.youtube?.channels?.length) {
    return `<h1 class="page-title">Watch</h1>${tabs}<div class="card empty">${icon('wifioff')}<p>No videos saved yet.</p>
      <p class="muted small">New videos from your creators download (as a list) whenever Homebase is open with signal.</p></div>`;
  }
  const [lead, ...rest] = shown;
  return `<h1 class="page-title">Watch</h1>${tabs}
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

let ytPlayer = null;
export function stopVideo() {
  try { ytPlayer?.destroy(); } catch {}
  ytPlayer = null;
}

export function renderVideo(id) {
  const all = [...videos().list, ...suggested().groups.flatMap((g) => g.list)];
  const v = all.find((x) => x.id === id) || (state.youtube?.channels || []).flatMap((c) => (c.videos || []).map((x) => ({ ...x, channel: c.name }))).find((x) => x.id === id);
  if (!v) return `<a class="back" href="#/watch">${icon('back')} Watch</a><p class="muted">That video isn't in your list (it may be filtered out).</p>`;
  const i = all.findIndex((x) => x.id === id);
  const next = all.filter((x, k) => k !== i && x.channel === v.channel).slice(0, 4);
  const more = all.filter((x, k) => k !== i && x.channel !== v.channel).slice(0, 4);
  const s = seen();
  return `<div class="watch">
      <div class="stage16"><div id="ytp" data-id="${e(v.id)}">${img(v.thumb, 'poster')}</div></div>
      <div class="watch-info">
        <a class="back" href="#/watch">${icon('back')} Watch</a>
        <h1>${e(v.title)}</h1>
        <div class="muted small">${e([v.channel, ago(v.date), v.views ? `${fmtViews(v.views)} views` : ''].filter(Boolean).join(' · '))}</div>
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
    ytPlayer = new YT.Player('ytframe', {
      host: 'https://www.youtube-nocookie.com',
      videoId: id,
      playerVars: { autoplay: 1, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, fs: 1, origin: location.origin },
      events: {
        // When a video ends, remove YouTube's player before it can show its suggestion grid.
        onStateChange: (ev) => {
          if (ev.data !== 0) return;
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
