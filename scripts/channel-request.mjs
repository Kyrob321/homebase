// Handles "Add channel: …" / "Remove channel: …" requests opened from Homebase (Tune → Your channels).
// The workflow only runs this for issues opened by the repo owner. The title is untrusted text:
// it is parsed here and never run as a command.
import { readFile, writeFile } from 'node:fs/promises';
import { resolveHandle } from './youtube.mjs';
import { channelFeed, parseYouTube } from '../js/sources/youtube.js';

const CONFIG = new URL('../config/youtube.json', import.meta.url);
const UA = 'Mozilla/5.0 (personal feed reader)';
const http = (url, opts = {}) => fetch(url, { ...opts, headers: { 'user-agent': UA, 'accept-language': 'en-US,en', ...(opts.headers || {}) } });

const title = (process.env.ISSUE_TITLE || '').trim();
const m = title.match(/^(add|remove) channel:\s*(\S+)\s*$/i);
if (!m) { console.log('Not a channel request.'); process.exit(0); }
const verb = m[1].toLowerCase();
const input = m[2];

const say = async (text, ok) => {
  await writeFile('channel-result.md', `${ok ? '✅' : '⚠️'} ${text}\n\n---\n_Handled automatically by Homebase._\n`);
  console.log(text);
};

// Work out which channel the text points at: @handle, /channel/UC…, or any video link from the channel.
async function identify(text) {
  if (/^@[\w.-]+$/.test(text)) return { handle: text };
  let url;
  try { url = new URL(text); } catch { return { handle: `@${text.replace(/^@/, '')}` }; }
  if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) throw new Error("that isn't a YouTube link");
  const p = url.pathname;
  let mm;
  if ((mm = p.match(/^\/(@[\w.-]+)/))) return { handle: mm[1] };
  if ((mm = p.match(/^\/channel\/(UC[\w-]{22})/))) return { channel: mm[1] };
  const vid = url.hostname.endsWith('youtu.be') ? p.slice(1) : url.searchParams.get('v') || (p.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/) || [])[1];
  if (vid && /^[\w-]{11}$/.test(vid)) {
    const html = await (await http(`https://www.youtube.com/watch?v=${vid}`)).text();
    const id = (html.match(/"channelId":"(UC[\w-]{22})"/) || [])[1];
    if (id) return { channel: id };
    throw new Error("couldn't find the channel for that video");
  }
  // /c/Name, /user/Name and similar: read the page for its channel id.
  const html = await (await http(url.href)).text();
  const id = (html.match(/"externalId":"(UC[\w-]{22})"/) || [])[1];
  if (id) return { channel: id };
  throw new Error("couldn't find a channel at that link");
}

const cfg = JSON.parse(await readFile(CONFIG, 'utf8'));
const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

try {
  if (verb === 'remove') {
    const before = cfg.channels.length;
    cfg.channels = cfg.channels.filter((c) => !(same(c.handle, input) || same(c.channel, input) || same(c.playlist, input) || same(c.name, input)));
    if (cfg.channels.length === before) { await say(`Couldn't find **${input}** in your channels, so nothing changed.`, false); process.exit(0); }
    await writeFile(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
    await say(`Removed **${input}**. Homebase is republishing now (about 3 minutes).`, true);
  } else {
    const who = await identify(input);
    const id = who.channel || (await resolveHandle(http, who.handle));
    const feed = parseYouTube(await (await http(channelFeed(id))).text());
    if (!feed.title && !feed.entries.length) throw new Error('YouTube returned no videos for that channel');
    const dupe = cfg.channels.find((c) => same(c.channel, id) || (who.handle && same(c.handle, who.handle)) || same(c.name, feed.title));
    if (dupe) { await say(`**${feed.title || input}** is already in your channels.`, true); process.exit(0); }
    cfg.channels.push({ ...(who.handle ? { handle: who.handle } : {}), channel: id, name: feed.title || who.handle || id });
    await writeFile(CONFIG, JSON.stringify(cfg, null, 2) + '\n');
    await say(`Added **${feed.title}** (${feed.entries.length} recent videos). Homebase is republishing now; new videos show up in about 3 minutes, filtered like everything else.`, true);
  }
} catch (e) {
  await say(`Couldn't ${verb} **${input}**: ${e.message}. Try pasting the channel's page link (youtube.com/@name).`, false);
}
