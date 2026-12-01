// Tiny RSS reader with no dependencies, so the same code runs in Node (sync job) and the browser.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

export function decode(s) {
  return String(s || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}

const cdata = (s) => String(s || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
const esc = (t) => t.replace(':', '\\:');

function tag(chunk, name) {
  const m = chunk.match(new RegExp(`<${esc(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(name)}>`, 'i'));
  return m ? cdata(m[1]).trim() : '';
}

function tags(chunk, name) {
  const re = new RegExp(`<${esc(name)}(?:\\s[^>]*)?>([\\s\\S]*?)</${esc(name)}>`, 'gi');
  return [...chunk.matchAll(re)].map((m) => decode(cdata(m[1]).trim())).filter(Boolean);
}

function attr(chunk, name, a) {
  const m = chunk.match(new RegExp(`<${esc(name)}\\s[^>]*?\\b${a}\\s*=\\s*"([^"]*)"`, 'i'));
  return m ? decode(m[1]) : '';
}

export const textOf = (html) =>
  decode(String(html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function firstImg(html) {
  const m = String(html || '').match(/<img[^>]+src\s*=\s*"([^"]+)"/i);
  return m ? decode(m[1]) : '';
}

export function parseFeed(xml) {
  xml = String(xml || '');
  const head = xml.split(/<item[\s>]/i)[0];
  const channel = {
    title: decode(tag(head, 'title')),
    link: decode(tag(head, 'link')),
    image: attr(head, 'itunes:image', 'href') || decode(tag(tag(head, 'image'), 'url')),
    author: decode(tag(head, 'itunes:author')),
  };
  const items = xml.split(/<item[\s>]/i).slice(1).map((raw) => {
    const c = raw.split(/<\/item>/i)[0];
    const content = tag(c, 'content:encoded');
    const descHtml = decode(tag(c, 'description'));
    const encType = attr(c, 'enclosure', 'type');
    return {
      title: decode(tag(c, 'title')),
      link: decode(tag(c, 'link')),
      guid: decode(tag(c, 'guid')),
      date: tag(c, 'pubDate') || tag(c, 'dc:date'),
      author: decode(tag(c, 'dc:creator') || tag(c, 'author')),
      categories: tags(c, 'category'),
      html: content ? decode(content) : '',
      desc: descHtml,
      image:
        attr(c, 'media:content', 'url') || attr(c, 'media:thumbnail', 'url') || attr(c, 'itunes:image', 'href') ||
        (encType.startsWith('image') ? attr(c, 'enclosure', 'url') : '') || firstImg(content) || firstImg(descHtml),
      audio: encType.startsWith('audio') || /\.(mp3|m4a|aac)(\?|$)/i.test(attr(c, 'enclosure', 'url')) ? attr(c, 'enclosure', 'url') : '',
      audioType: encType,
      duration: tag(c, 'itunes:duration'),
    };
  });
  return { channel, items };
}

export function isoDate(d) {
  const t = Date.parse(d);
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
}

export function durationSecs(v) {
  if (!v) return 0;
  if (/^\d+$/.test(v)) return +v;
  return v.split(':').reduce((acc, p) => acc * 60 + (+p || 0), 0);
}
