// X part of the hourly sync: recent posts from the accounts in config/x.json.
// X only allows this through its official API, which X charges for. It runs only when an
// X_BEARER_TOKEN secret is set; otherwise the X page shows your archive and an "Open X" button.
import { readFile } from 'node:fs/promises';
import { thumbScore } from './youtube.mjs';

const log = (...a) => console.log(...a);
const API = 'https://api.x.com/2';

export async function syncX({ http, previous, root }) {
  const cfg = JSON.parse(await readFile(new URL('config/x.json', root), 'utf8'));
  const prev = await previous('x.json');
  const token = process.env.X_BEARER_TOKEN;
  const handles = (cfg.accounts || []).map((h) => h.replace(/^@/, '')).filter(Boolean);
  if (!token || !handles.length) {
    log(token ? 'x: no accounts listed' : 'x: no X_BEARER_TOKEN secret, skipping');
    return prev ? { ...prev, stale: true } : { updated: null, enabled: false, accounts: [] };
  }
  const due = !prev?.accounts?.length || new Date().getUTCHours() % (cfg.everyHours || 1) === 0 || process.env.GITHUB_EVENT_NAME !== 'schedule';
  if (!due) return prev;
  const auth = { headers: { authorization: `Bearer ${token}` } };
  const get = async (path) => {
    const r = await http(`${API}${path}`, auth);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.detail || j.title || `HTTP ${r.status}`);
    return j;
  };
  const known = new Map();
  for (const a of prev?.accounts || []) for (const p of a.posts || []) known.set(p.id, p);
  const out = [];
  try {
    const users = (await get(`/users/by?usernames=${handles.join(',')}&user.fields=profile_image_url,name`)).data || [];
    for (const u of users) {
      const old = prev?.accounts?.find((a) => a.id === u.id);
      try {
        const q = new URLSearchParams({
          max_results: String(Math.max(5, Math.min(cfg.perAccount || 10, 100))), exclude: 'replies,retweets',
          'tweet.fields': 'created_at,public_metrics,attachments', expansions: 'attachments.media_keys', 'media.fields': 'url,preview_image_url,type',
          ...(old?.posts?.[0] ? { since_id: old.posts[0].id } : {}),
        });
        const j = await get(`/users/${u.id}/tweets?${q}`);
        const media = new Map((j.includes?.media || []).map((m) => [m.media_key, m]));
        const fresh = [];
        for (const t of j.data || []) {
          if (known.has(t.id)) continue;
          const m = media.get(t.attachments?.media_keys?.[0]);
          const image = m?.url || m?.preview_image_url || '';
          fresh.push({
            id: t.id, text: t.text, date: t.created_at, likes: t.public_metrics?.like_count || 0, reposts: t.public_metrics?.retweet_count || 0,
            image, flag: image ? await thumbScore(http, { id: t.id }, image) : null,
          });
        }
        const posts = [...fresh, ...(old?.posts || [])].sort((a, b) => b.date.localeCompare(a.date)).slice(0, cfg.keep || 20);
        out.push({ id: u.id, handle: u.username, name: u.name, avatar: u.profile_image_url || '', posts });
        log(`x @${u.username}: ${fresh.length} new posts`);
      } catch (e) {
        log(`x @${u.username} FAILED: ${e.message}`);
        if (old) out.push({ ...old, stale: true });
      }
    }
  } catch (e) {
    log(`x FAILED: ${e.message}`);
    return prev ? { ...prev, stale: true } : { updated: null, enabled: true, error: e.message, accounts: [] };
  }
  return { updated: new Date().toISOString(), enabled: true, accounts: out };
}
