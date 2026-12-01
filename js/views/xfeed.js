// X page: recent posts from the accounts you chose (when the X sync is set up), filtered, and finite.
import { e, img, ago, icon, endCard } from '../ui.js';
import { get, muted } from '../store.js';
import { state } from '../data.js';
import { STRICT } from './watch.js';

export function xPosts() {
  const y = get().youtube; // the same clean words and thumbnail strictness as videos
  const limit = STRICT[y.strictness] ?? STRICT.normal;
  const words = y.clean ? y.words.map((w) => w.toLowerCase()) : [];
  const out = [];
  for (const a of state.x?.accounts || []) {
    for (const p of a.posts || []) {
      const text = p.text.toLowerCase();
      if (muted(p.text) || words.some((w) => text.includes(w))) continue;
      out.push({ ...p, name: a.name, handle: a.handle, avatar: a.avatar, hideImage: p.flag != null && p.flag > limit });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

const linkify = (t) => e(t).replace(/https?:\/\/\S+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\//, '').slice(0, 30)}…</a>`);

export function postBody(p) {
  return `<div class="post">
    ${img(p.avatar, 'avatar', p.name)}
    <div class="grow">
      <div class="small"><b>${e(p.name)}</b> <span class="muted">@${e(p.handle)}</span></div>
      <div class="tw-text">${linkify(p.text.replace(/\s*https:\/\/t\.co\/\w+$/, ''))}</div>
      ${p.image && !p.hideImage ? img(p.image, 'post-img') : ''}
      ${p.hideImage ? '<div class="muted tiny">Image hidden by your filters</div>' : ''}
      <div class="muted tiny">${p.likes ? `♥ ${p.likes.toLocaleString()} · ` : ''}<a href="https://x.com/${e(p.handle)}/status/${e(p.id)}" target="_blank" rel="noopener">Open on X</a></div>
    </div></div>`;
}

let who = '';
export function renderXFeed() {
  const enabled = state.x?.enabled;
  const posts = xPosts();
  const accounts = state.x?.accounts || [];
  const shown = who ? posts.filter((p) => p.handle === who) : posts;
  const archive = `<a class="card row nav-row" href="#/x/archive"><span class="nav-ic">${icon('archive')}</span><div class="grow"><div>My X archive</div><div class="muted tiny">Your own posts and likes, offline</div></div>${icon('chevron')}</a>`;
  if (!enabled || !accounts.length) {
    return `<a class="back" href="#/more">${icon('back')} More</a><h1 class="page-title">X</h1>
      <div class="card pad">
        <p><b>Posts from people you follow aren't set up yet.</b></p>
        <p class="small">X only shares posts with other apps through its paid developer API. Once you add a key, Homebase checks the accounts you pick every few hours and shows their posts here and on Home, filtered like everything else.</p>
        <p class="muted small">Setup: developer.x.com → create an app → copy the Bearer Token → add it to the homebase repo as a secret named <code>X_BEARER_TOKEN</code>, and tell Claude which accounts to follow.</p>
      </div>
      ${archive}
      <a class="btn ghost" href="https://x.com/home" target="_blank" rel="noopener">${icon('out')} Open X</a>`;
  }
  return `<a class="back" href="#/more">${icon('back')} More</a><h1 class="page-title">X</h1>
    <div class="chips"><button class="chip ${who ? '' : 'on'}" data-who="">All</button>
      ${accounts.map((a) => `<button class="chip ${who === a.handle ? 'on' : ''}" data-who="${e(a.handle)}">${e(a.name)}</button>`).join('')}</div>
    ${shown.map((p) => `<div class="card fitem">${postBody(p)}<div class="muted tiny right">${e(ago(p.date))}</div></div>`).join('')}
    ${endCard('posts', `Checked ${e(ago(state.x?.updated))}.`)}
    ${archive}`;
}

export function mountXFeed(root, rerender) {
  root.querySelectorAll('[data-who]').forEach((b) => b.addEventListener('click', () => { who = b.dataset.who; rerender(); }));
}
