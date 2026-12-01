import { e, img, ago, sanitize, icon, endCard } from '../ui.js';
import { get, set, muted } from '../store.js';
import { feed } from '../data.js';
import { laterBtn } from '../later.js';

export function stories() {
  const f = feed('bee');
  const hidden = new Set(get().beeHiddenTags.map((t) => t.toLowerCase()));
  return (f?.items || []).filter((s) => !muted(s.title, s.summary) && !s.tags.some((t) => hidden.has(t.toLowerCase())));
}

export function allTags() {
  const counts = {};
  for (const s of feed('bee')?.items || []) for (const t of s.tags) counts[t] = (counts[t] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

export const storyRow = (s, i) => `
  <a class="row story" href="#/bee/${i}">
    <div class="grow"><div class="title">${e(s.title)}</div>
    <div class="muted tiny">${e([s.tags[0], ago(s.date)].filter(Boolean).join(' · '))}</div></div>
    ${img(s.image, 'thumb')}
  </a>`;

let filter = '';
export function renderBee() {
  const all = stories();
  const list = filter ? all.filter((s) => s.tags.includes(filter)) : all;
  const tags = allTags().filter((t) => !get().beeHiddenTags.includes(t)).slice(0, 10);
  if (!all.length) {
    return `<h1 class="page-title">The Bee</h1><div class="card empty">${icon('wifioff')}<p>No stories saved yet.</p>
      <p class="muted small">Stories download whenever Homebase is open with signal.</p></div>`;
  }
  const [lead, ...rest] = list;
  return `<h1 class="page-title">The Bee</h1>
    <div class="chips">
      <button class="chip ${filter ? '' : 'on'}" data-beetag="">All</button>
      ${tags.map((t) => `<button class="chip ${filter === t ? 'on' : ''}" data-beetag="${e(t)}">${e(t)}</button>`).join('')}
    </div>
    ${lead ? `<a class="card lead" href="#/bee/${all.indexOf(lead)}">
      ${img(lead.image, 'hero')}
      <div class="pad"><div class="title lg">${e(lead.title)}</div><div class="muted small">${e(lead.summary)}</div>
      <div class="muted tiny">${e(ago(lead.date))}</div></div></a>` : ''}
    ${rest.length ? `<div class="card list">${rest.map((s) => storyRow(s, all.indexOf(s))).join('')}</div>` : ''}
    ${endCard('articles', 'New stories arrive throughout the day.')}`;
}

export function mountBee(root, rerender) {
  root.querySelectorAll('[data-beetag]').forEach((b) =>
    b.addEventListener('click', () => { filter = b.dataset.beetag; rerender(); }));
}

export function renderStory(i) {
  const s = stories()[+i];
  if (!s) return `<a class="back" href="#/bee">${icon('back')} The Bee</a><p class="muted">Story not found.</p>`;
  const body = s.html ? sanitize(s.html) : `<p>${e(s.summary)}</p>`;
  return `<a class="back" href="#/bee">${icon('back')} The Bee</a>
    <article class="reader">
      <div class="muted tiny">${e(s.tags.join(' · '))}</div>
      <h1>${e(s.title)}</h1>
      <div class="muted small">${e([s.author, new Date(s.date).toLocaleDateString()].filter(Boolean).join(' · '))}</div>
      ${s.html ? '' : img(s.image, 'hero')}
      <div class="body">${body}</div>
      ${s.html ? '' : '<p class="muted small">The feed only includes a summary for this story.</p>'}
      <div class="btnrow"><a class="btn" href="${e(s.url)}" target="_blank" rel="noopener">${icon('out')} Open on babylonbee.com</a><span class="save-wrap">${laterBtn('bee', s.id)} Save</span></div>
      <button class="btn ghost" data-hidetag="${e(s.tags[0] || '')}" ${s.tags[0] ? '' : 'hidden'}>Show less “${e(s.tags[0] || '')}”</button>
    </article>`;
}

export function mountStory(root) {
  root.querySelector('[data-hidetag]')?.addEventListener('click', (ev) => {
    const t = ev.currentTarget.dataset.hidetag;
    set((s) => { if (!s.beeHiddenTags.includes(t)) s.beeHiddenTags.push(t); });
    location.hash = '#/bee';
  });
}
