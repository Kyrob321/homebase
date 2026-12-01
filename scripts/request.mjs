// Owner-only requests opened from Homebase (besides channels, see channel-request.mjs):
//   "Pair phone: <kid>"  (body holds the phone's public key)  -> config/private-keys.json
//   "Unpair phone: <kid>"                                      -> removes it
//   "Keep game: <slug>" / "Trash game: <slug>"                 -> arcade/<slug>
//   "Game idea: <text>"                                        -> left open for the Friday build
//   "Weekly games: on|off"                                     -> config/arcade.json autoBuild
// Titles and bodies are untrusted text: parsed here, never run.
import { readFile, writeFile, rm, stat } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';

const ROOT = new URL('..', import.meta.url);
const title = (process.env.ISSUE_TITLE || '').trim();
const body = (process.env.ISSUE_BODY || '').replace(/\\r?\\n/g, '\n');
const done = async (text, ok, keepOpen = false) => {
  await writeFile('channel-result.md', `${ok ? '✅' : '⚠️'} ${text}\n\n---\n_Handled automatically by Homebase._\n`);
  if (keepOpen) await writeFile('keep-open', '1');
  console.log(text);
};

let m;
if ((m = title.match(/^pair phone:\s*([0-9a-f]{16})\s*$/i))) {
  const kid = m[1].toLowerCase();
  const spki = (body.match(/-----BEGIN HOMEBASE KEY-----\s*([A-Za-z0-9+/=\s]+?)\s*-----END HOMEBASE KEY-----/) || [])[1]?.replace(/\s+/g, '');
  if (!spki) { await done("Couldn't find the phone's key in this request. Try Pair this phone again.", false); process.exit(0); }
  const der = Uint8Array.from(Buffer.from(spki, 'base64'));
  const real = Buffer.from(await crypto.subtle.digest('SHA-256', der)).toString('hex').slice(0, 16);
  try { await crypto.subtle.importKey('spki', der, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']); }
  catch { await done("That key isn't valid. Try Pair this phone again.", false); process.exit(0); }
  if (real !== kid) { await done('The key and its name do not match, so nothing was changed.', false); process.exit(0); }
  const f = new URL('config/private-keys.json', ROOT);
  const cfg = JSON.parse(await readFile(f, 'utf8'));
  if (!cfg.keys.some((k) => k.kid === kid)) cfg.keys.push({ kid, spki, added: new Date().toISOString() });
  await writeFile(f, JSON.stringify(cfg, null, 2) + '\n');
  await done(`Paired phone ${kid}. Private cards (like the macro ring) will appear after the next update, usually within a few hours.`, true);
} else if ((m = title.match(/^unpair phone:\s*([0-9a-f]{16})\s*$/i))) {
  const f = new URL('config/private-keys.json', ROOT);
  const cfg = JSON.parse(await readFile(f, 'utf8'));
  cfg.keys = cfg.keys.filter((k) => k.kid !== m[1].toLowerCase());
  await writeFile(f, JSON.stringify(cfg, null, 2) + '\n');
  await done(`Unpaired phone ${m[1]}. Nothing new will be locked for it.`, true);
} else if ((m = title.match(/^(keep|trash) game:\s*([a-z0-9-]{3,60})\s*$/i))) {
  const verb = m[1].toLowerCase();
  const dir = new URL(`arcade/${m[2]}/`, ROOT);
  const exists = await stat(dir).then(() => true, () => false);
  if (!exists) { await done(`There's no game called ${m[2]} anymore.`, false); process.exit(0); }
  if (verb === 'trash') {
    await rm(dir, { recursive: true, force: true });
    await done(`Trashed ${m[2]}. It's gone from the Arcade after the update (about 3 minutes).`, true);
  } else {
    const mf = new URL('meta.json', dir);
    const meta = JSON.parse(await readFile(mf, 'utf8'));
    meta.status = 'kept';
    meta.kept = new Date().toISOString();
    await writeFile(mf, JSON.stringify(meta, null, 2) + '\n');
    await done(`Kept ${meta.name}. It's on your shelf in the Arcade for good.`, true);
  }
} else if ((m = title.match(/^weekly games:\s*(on|off)\s*$/i))) {
  const f = new URL('config/arcade.json', ROOT);
  const cfg = JSON.parse(await readFile(f, 'utf8'));
  cfg.autoBuild = m[1].toLowerCase() === 'on';
  await writeFile(f, JSON.stringify(cfg, null, 2) + '\n');
  await done(cfg.autoBuild ? 'Weekly game builds are **on**. A new game arrives each Friday afternoon.' : 'Weekly game builds are **off**. No new games get made until you turn it back on.', true);
} else if ((m = title.match(/^game idea:\s*(.{3,200})$/i))) {
  await done(`Got it: "${m[1].trim()}". It goes into Friday's build. Leave this open; Claude closes it when the game is ready.`, true, true);
} else {
  console.log('Not a Homebase request this script handles.');
}
