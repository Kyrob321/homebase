import { e, img, ago, icon, sanitize, endCard } from '../ui.js';
import { all, whenReady, laterBtn } from '../later.js';

const KIND = { bee: 'The Bee', video: 'Video', news: 'News', podcast: 'Podcast', x: 'X' };

function open(x) {
  if (x.type === 'bee') return `#/later/bee/${encodeURIComponent(x.id)}`;
  if (x.type === 'video') return `#/watch/${encodeURIComponent(x.id)}`;
  return x.data?.url || '';
}

export async function renderLater() {
  await whenReady();
  const list = all();
  const head = `<a class="back" href="#/more">${icon('back')} More</a><h1 class="page-title">Saved for later</h1>`;
  if (!list.length) return `${head}<div class="card empty">${icon('bookmark')}<p>Nothing saved yet.</p><p class="muted small">Tap the bookmark on any article, video, news story or episode. Saved articles stay readable offline.</p></div>`;
  return `${head}<div class="card list">${list.map((x) => {
    const href = open(x);
    const ext = href.startsWith('http');
    const inner = `${img(x.image, x.type === 'video' ? 'thumb wide' : 'thumb')}<div class="grow"><div class="muted tiny">${e(KIND[x.type] || '')} · ${e(x.sub || '')}</div><div class="title two">${e(x.title)}</div><div class="muted tiny">Saved ${e(ago(x.saved))}</div></div>`;
    return `<div class="row later-row">${x.type === 'podcast' ? `<button class="grow row-btn" data-later-play="${e(x.id)}">${inner}</button>` : `<a class="grow row-btn" href="${e(href)}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${inner}</a>`}${laterBtn(x.type, x.id)}</div>`;
  }).join('')}</div>${endCard('saved items')}`;
}

export async function renderSavedStory(id) {
  await whenReady();
  const x = all().find((i) => i.type === 'bee' && i.id === id);
  if (!x) return `<a class="back" href="#/later">${icon('back')} Saved</a><p class="muted">That story isn't saved anymore.</p>`;
  const d = x.data || {};
  return `<a class="back" href="#/later">${icon('back')} Saved</a>
    <article class="reader"><div class="muted tiny">${e((d.tags || []).join(' · '))}</div><h1>${e(x.title)}</h1>
    <div class="muted small">${e([d.author, new Date(x.date).toLocaleDateString()].filter(Boolean).join(' · '))}</div>
    ${d.html ? '' : img(x.image, 'hero')}<div class="body">${d.html ? sanitize(d.html) : `<p>${e(d.summary || '')}</p>`}</div>
    ${d.url ? `<a class="btn" href="${e(d.url)}" target="_blank" rel="noopener">${icon('out')} Open on babylonbee.com</a>` : ''}</article>`;
}
