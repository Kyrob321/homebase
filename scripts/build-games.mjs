// Prepares games/ for the Arcade: copies are cloned in by the deploy workflow (or by hand),
// then this writes games/games.json and a files.json per game so the phone can save them for offline.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const GAMES = [
  { id: 'dingerverse', name: 'Dingerverse', tagline: 'Home-run derby where every homer becomes a ride', color: '#7b3fe4', query: '?gift=6th8cbrf' },
  { id: 'blitz', name: 'Blacktop Blitz', tagline: '7-on-7 street football', color: '#ff7a00' },
];

const root = new URL('../games/', import.meta.url).pathname;
const SKIP = /(^|\/)(\.git|\.github|node_modules)(\/|$)|(^|\/)files\.json$|\.md$/;

async function walk(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (SKIP.test(p)) continue;
    if (ent.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

async function processDir(dir) {
  const files = await walk(dir);
  let bytes = 0;
  const cdn = new Set();
  for (const f of files) {
    bytes += (await stat(f)).size;
    if (/\.(html|js|css)$/.test(f)) {
      const src = await readFile(f, 'utf8');
      for (const m of src.matchAll(/https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com)[^\s'"`)]+/g)) {
        if (!m[0].endsWith('/')) cdn.add(m[0]);
      }
      // three.js add-ons imported through the import map, plus what they import in turn.
      for (const m of src.matchAll(/from\s+'three\/addons\/([^']+)'/g)) {
        cdn.add(`https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/${m[1]}`);
        if (m[1].includes('GLTFLoader')) cdn.add('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/utils/BufferGeometryUtils.js');
      }
    }
  }
  return { rel: files.map((f) => relative(dir, f)).sort(), bytes, cdn: [...cdn] };
}

const list = [];
for (const g of GAMES) {
  const dir = join(root, g.id);
  let info;
  try { info = await processDir(dir); } catch { console.log(`skip ${g.id}: not present`); continue; }
  const version = process.env[`VERSION_${g.id.toUpperCase()}`] || String(info.bytes);
  await writeFile(join(dir, 'files.json'), JSON.stringify({ version, files: info.rel, cdn: info.cdn }));
  list.push({ ...g, path: `games/${g.id}/`, icon: `games/${g.id}/icons/icon-192.png`, version, bytes: info.bytes, count: info.rel.length + info.cdn.length });
  console.log(`${g.id}: ${info.rel.length} files, ${info.cdn.length} CDN files, ${(info.bytes / 1048576).toFixed(1)} MB`);
}

// Weekly games Claude built (arcade/<slug>/ with meta.json): this week's game and the ones you kept.
const arcadeRoot = new URL('../arcade/', import.meta.url).pathname;
for (const ent of await readdir(arcadeRoot, { withFileTypes: true }).catch(() => [])) {
  if (!ent.isDirectory()) continue;
  const dir = join(arcadeRoot, ent.name);
  let meta;
  try { meta = JSON.parse(await readFile(join(dir, 'meta.json'), 'utf8')); } catch { continue; }
  const info = await processDir(dir);
  const version = `${meta.week || ''}-${info.bytes}`;
  await writeFile(join(dir, 'files.json'), JSON.stringify({ version, files: info.rel, cdn: info.cdn }));
  list.push({ id: ent.name, name: meta.name, tagline: meta.tagline, color: meta.color || '#4f7cff', path: `arcade/${ent.name}/`, icon: `arcade/${ent.name}/${info.rel.includes('icon.png') ? 'icon.png' : 'icon.svg'}`, version, bytes: info.bytes, count: info.rel.length, weekly: true, status: meta.status || 'new', week: meta.week || '' });
  console.log(`weekly ${ent.name}: ${meta.status || 'new'}, ${info.rel.length} files`);
}
await writeFile(join(root, 'games.json'), JSON.stringify({ games: list }, null, 1));
