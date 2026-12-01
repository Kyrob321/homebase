// Daily snap: once a day, a back-camera + front-camera photo saved privately on this phone.
import { e, icon, toast } from '../ui.js';
import { get, idb } from '../store.js';

const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Each day gets its own surprise "snap time", the same all day on this phone.
export function snapTime(d = new Date()) {
  const { from, to } = get().snapWindow;
  let h = 2166136261;
  for (const c of day(d)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const minsIn = ((h >>> 0) % Math.max(60, (to - from) * 60));
  const t = new Date(d);
  t.setHours(from, 0, 0, 0);
  return new Date(t.getTime() + minsIn * 60e3);
}

export async function today() {
  return idb.get('snaps', day()).catch(() => null);
}

export async function status() {
  const snap = await today();
  const at = snapTime();
  const now = Date.now();
  const open = now >= at.getTime();
  const left = at.getTime() + 2 * 3600e3 - now;
  return { snap, at, open, urgent: open && left > 0 && !snap, left };
}

const urls = [];
const url = (blob) => { const u = URL.createObjectURL(blob); urls.push(u); return u; };
const freeUrls = () => { while (urls.length) URL.revokeObjectURL(urls.pop()); };

export function snapThumb(s, cls = '') {
  if (!s) return '';
  return `<div class="snap ${cls}" data-snap="${e(s.day)}">
    <img src="${url(s.back)}" alt="">
    <img class="inset" src="${url(s.front)}" alt="">
  </div>`;
}

let draft = null;

export async function renderSnaps() {
  freeUrls();
  const st = await status();
  const keys = (await idb.keys('snaps').catch(() => [])).sort().reverse();
  const all = (await Promise.all(keys.slice(0, 60).map((k) => idb.get('snaps', k)))).filter(Boolean);
  const msg = st.snap ? `Today's snap is in${st.snap.late ? ' (late)' : ''}.`
    : st.urgent ? `It's snap time. ${Math.max(1, Math.round(st.left / 60e3))} min left to be on time.`
    : st.open ? 'You missed snap time today, but you can still post a late one.'
    : 'Snap time is a surprise. Check back later today.';
  return `<a class="back" href="#/more">${icon('back')} More</a>
    <h1 class="page-title">Daily snap</h1>
    <div class="card pad snap-today ${st.urgent ? 'urgent' : ''}">
      ${draft ? `<div class="snap big">${draft.back ? `<img src="${url(draft.back)}">` : '<div class="ph">Back camera</div>'}${draft.front ? `<img class="inset" src="${url(draft.front)}">` : ''}</div>
        <input class="input" id="snapCap" placeholder="Add a caption (optional)" maxlength="140" value="${e(draft.caption || '')}">
        <div class="btnrow"><button class="btn" data-sn="save" ${draft.back && draft.front ? '' : 'disabled'}>Save snap</button><button class="btn ghost" data-sn="cancel">Cancel</button></div>`
      : st.snap ? `${snapThumb({ ...st.snap, day: 'today' }, 'big')}${st.snap.caption ? `<p>${e(st.snap.caption)}</p>` : ''}<p class="muted small">${e(msg)}</p>`
      : `<p>${e(msg)}</p><button class="btn" data-sn="start">${icon('camera')} Take today's snap</button>
         <p class="muted tiny">Takes a photo with the back camera, then a selfie. Saved only on this phone.</p>`}
    </div>
    ${all.filter((s) => s.day !== day()).length ? `<h2>Memories</h2><div class="snap-grid">${all.filter((s) => s.day !== day()).map((s) =>
      `<div>${snapThumb(s)}<div class="muted tiny center">${e(new Date(s.day + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</div></div>`).join('')}</div>` : ''}
    <input type="file" accept="image/*" capture="environment" id="snapBack" hidden>
    <input type="file" accept="image/*" capture="user" id="snapFront" hidden>`;
}

async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
}

export function mountSnaps(root, rerender) {
  const back = root.querySelector('#snapBack');
  const front = root.querySelector('#snapFront');
  back.onchange = async () => {
    if (!back.files[0]) return;
    draft = { back: await shrink(back.files[0]) };
    rerender();
    toast('Now the selfie');
    setTimeout(() => document.getElementById('snapFront')?.click(), 400);
  };
  front.onchange = async () => {
    if (!front.files[0] || !draft) return;
    draft.front = await shrink(front.files[0]);
    rerender();
  };
  root.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-sn]');
    if (!b) return;
    if (b.dataset.sn === 'start') back.click();
    if (b.dataset.sn === 'cancel') { draft = null; rerender(); }
    if (b.dataset.sn === 'save' && draft?.back && draft?.front) {
      const st = await status();
      await idb.put('snaps', day(), { day: day(), back: draft.back, front: draft.front, caption: root.querySelector('#snapCap')?.value || '', time: Date.now(), late: st.open && !st.urgent });
      draft = null;
      toast('Snap saved');
      rerender();
    }
  });
  root.querySelectorAll('.snap').forEach((s) => s.addEventListener('click', () => s.classList.toggle('swap')));
}
