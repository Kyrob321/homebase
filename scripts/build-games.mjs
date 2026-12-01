// Prepares games/ for the Arcade: copies are cloned in by the deploy workflow (or by hand),
// then this writes games/games.json and a files.json per game so the phone can save them for offline.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const GAMES = [
  { id: 'dingerverse', name: 'Dingerverse', tagline: 'Home-run derby where every homer becomes a ride', color: '#7b3fe4' },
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

const list = [];
for (const g of GAMES) {
  const dir = join(root, g.id);
  let files;
  try { files = await walk(dir); } catch { console.log(`skip ${g.id}: not present`); continue; }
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
  const version = process.env[`VERSION_${g.id.toUpperCase()}`] || String(bytes);
  const rel = files.map((f) => relative(dir, f)).sort();
  await writeFile(join(dir, 'files.json'), JSON.stringify({ version, files: rel, cdn: [...cdn] }));
  list.push({ ...g, path: `games/${g.id}/`, icon: `games/${g.id}/icons/icon-192.png`, version, bytes, count: rel.length + cdn.size });
  console.log(`${g.id}: ${rel.length} files, ${cdn.size} CDN files, ${(bytes / 1048576).toFixed(1)} MB`);
}
await writeFile(join(root, 'games.json'), JSON.stringify({ games: list }, null, 1));
