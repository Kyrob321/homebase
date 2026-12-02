// Handles "Add podcasts" requests opened from Homebase (Listen → shows you follow on Spotify).
// The workflow only runs this for issues opened by the repo owner. The body is untrusted text:
// each line "Show name | spotifyShowId" is parsed and checked; nothing in it is ever run.
import { readFile, writeFile } from 'node:fs/promises';

const title = (process.env.ISSUE_TITLE || '').trim();
if (!/^add podcasts?$/i.test(title)) { console.log('Not a podcast request.'); process.exit(0); }

const CONFIG = new URL('../config/podcasts.json', import.meta.url);
const cfg = JSON.parse(await readFile(CONFIG, 'utf8'));
const norm = (t) => String(t || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const added = [], skipped = [];
// A Spotify show link -> its name, read from the public show page.
async function spotifyName(id) {
  try {
    const r = await fetch(`https://open.spotify.com/show/${id}`, { headers: { 'user-agent': 'Mozilla/5.0 (personal feed reader)', 'accept-language': 'en-US,en' } });
    const t = (await r.text()).match(/<title>([^<]+)<\/title>/)?.[1] || '';
    return t.replace(/\s*\|\s*Podcast on Spotify.*$/i, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").trim();
  } catch { return ''; }
}
const lines = String(process.env.ISSUE_BODY || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
const wanted = [];
let inList = false;
for (const line of lines) {
  let m;
  if ((m = line.match(/^(.{1,120}?)\s*\|\s*([A-Za-z0-9]{22})$/))) { wanted.push([m[1], m[2]]); continue; }
  if ((m = line.match(/open\.spotify\.com\/(?:[\w-]+\/)?show\/([A-Za-z0-9]{22})/))) { wanted.push([await spotifyName(m[1]), m[1]]); continue; }
  if (/^shows?:$/i.test(line)) { inList = true; continue; }
  if (inList && line.length <= 120) wanted.push([line, '']);
}
for (const [name, id] of wanted) {
  if (!name) { skipped.push(`a Spotify link I couldn't read (${id})`); continue; }
  const clean = name.replace(/[<>`]/g, '').trim();
  if (cfg.shows.some((s) => (id && s.spotify === id) || norm(s.search) === norm(clean))) { skipped.push(clean); continue; }
  cfg.shows.push({ search: clean, ...(id ? { spotify: id } : {}) });
  added.push(clean);
  if (added.length >= 60) break;
}
await writeFile(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
const text = added.length
  ? `Added ${added.length} show${added.length === 1 ? '' : 's'}: ${added.map((x) => `**${x}**`).join(', ')}.${skipped.length ? ` Already there: ${skipped.join(', ')}.` : ''} Homebase is republishing now; new episodes show up in about 3 minutes. Shows with no public feed are listed under "Only on Spotify".`
  : `Nothing new to add${skipped.length ? ` (already there: ${skipped.join(', ')})` : ''}.`;
await writeFile('channel-result.md', `${added.length ? '✅' : '⚠️'} ${text}\n\n---\n_Handled automatically by Homebase._\n`);
console.log(text);
