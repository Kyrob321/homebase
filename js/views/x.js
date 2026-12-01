// Your own X history, from the "Download an archive of your data" export. Browsable offline.
import { e, icon, toast, ago } from '../ui.js';
import { idb, muted } from '../store.js';

let data = null;
let q = '';
let tab = 'tweets';

export async function load() {
  if (!data) data = (await idb.get('x', 'archive').catch(() => null)) || null;
  return data;
}

function parseYTD(text) {
  const i = text.indexOf('=');
  return JSON.parse(i >= 0 && text.trimStart().startsWith('window') ? text.slice(i + 1) : text);
}

async function importFiles(files) {
  const next = (await load()) || { tweets: [], likes: [], imported: 0 };
  let n = 0;
  for (const f of files) {
    const text = await f.text();
    let arr;
    try { arr = parseYTD(text); } catch { toast(`Couldn't read ${f.name}`); continue; }
    if (!Array.isArray(arr)) continue;
    if (arr[0]?.tweet) {
      next.tweets = arr.map(({ tweet: t }) => ({
        id: t.id_str || t.id, text: t.full_text || t.text || '', date: new Date(t.created_at).toISOString(),
        likes: +t.favorite_count || 0, rts: +t.retweet_count || 0, reply: !!t.in_reply_to_status_id_str,
      })).sort((a, b) => b.date.localeCompare(a.date));
      n += next.tweets.length;
    } else if (arr[0]?.like) {
      next.likes = arr.map(({ like: l }) => ({ id: l.tweetId, text: l.fullText || '', url: l.expandedUrl || '' }));
      n += next.likes.length;
    } else toast(`${f.name} isn't tweets.js or like.js`);
  }
  next.imported = Date.now();
  await idb.put('x', 'archive', next);
  data = next;
  toast(`Imported ${n.toLocaleString()} items`);
}

export async function onThisDay() {
  const d = await load();
  if (!d?.tweets?.length) return [];
  const now = new Date();
  const md = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return d.tweets.filter((t) => t.date.slice(5, 10) === md && t.date.slice(0, 4) !== String(now.getFullYear()) && !t.reply && !muted(t.text));
}

const tweetRow = (t) => `<a class="row tweet" href="https://x.com/i/status/${e(t.id)}" target="_blank" rel="noopener">
  <div class="grow"><div class="tw-text">${e(t.text)}</div>
  <div class="muted tiny">${t.date ? e(new Date(t.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })) : ''}${t.likes ? ` · ♥ ${t.likes}` : ''}${t.rts ? ` · ↻ ${t.rts}` : ''}</div></div></a>`;

export async function renderX() {
  const d = await load();
  const head = `<a class="back" href="#/x">${icon('back')} X</a><h1 class="page-title">My X archive</h1>`;
  const openX = `<a class="btn ghost" href="https://x.com/home" target="_blank" rel="noopener">${icon('out')} Open X for live posts</a>`;
  const importer = `<label class="btn">Import archive files<input type="file" id="xfile" accept=".js,.json,application/javascript,application/json" multiple hidden></label>`;
  if (!d) {
    return `${head}<div class="card pad">
      <p>Browse your own posts and likes offline, with search and “on this day.”</p>
      <ol class="small steps">
        <li>In X: Settings → Your account → <b>Download an archive of your data</b>. X emails you when it's ready (can take a day).</li>
        <li>Save the .zip to Files, then tap it to unzip.</li>
        <li>Tap Import below and pick <code>data/tweets.js</code> (and <code>data/like.js</code> if you want likes).</li>
      </ol>${importer}</div>${openX}
      <p class="muted tiny">Live posts from X need X's paid developer access, so Homebase links to X for those.</p>`;
  }
  const src = tab === 'likes' ? d.likes : d.tweets.filter((t) => tab === 'replies' ? t.reply : !t.reply);
  const ql = q.toLowerCase();
  const list = src.filter((t) => !muted(t.text) && (!ql || t.text.toLowerCase().includes(ql)));
  return `${head}
    <input class="input" id="xq" type="search" placeholder="Search ${d.tweets.length.toLocaleString()} posts and ${d.likes.length.toLocaleString()} likes" value="${e(q)}">
    <div class="chips">${['tweets', 'replies', 'likes'].map((t) => `<button class="chip ${tab === t ? 'on' : ''}" data-xtab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    <div class="card list">${list.slice(0, 150).map(tweetRow).join('') || '<div class="row muted small">Nothing matches.</div>'}</div>
    ${list.length > 150 ? `<p class="muted tiny center">Showing 150 of ${list.length.toLocaleString()}. Search to narrow it down.</p>` : ''}
    <div class="btnrow">${importer}${openX}</div>
    <p class="muted tiny">Imported ${e(ago(d.imported))}. <button class="link" data-xclear>Delete archive from phone</button></p>`;
}

export function mountX(root, rerender) {
  root.querySelector('#xfile')?.addEventListener('change', async (ev) => { await importFiles([...ev.target.files]); rerender(); });
  const input = root.querySelector('#xq');
  let t;
  input?.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => { q = input.value; await rerender(); const i = document.getElementById('xq'); i?.focus(); i?.setSelectionRange(q.length, q.length); }, 250);
  });
  root.querySelectorAll('[data-xtab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.xtab; rerender(); }));
  root.querySelector('[data-xclear]')?.addEventListener('click', async () => {
    if (!confirm('Delete your imported X archive from this phone?')) return;
    await idb.del('x', 'archive');
    data = null;
    rerender();
  });
}

export { tweetRow };
