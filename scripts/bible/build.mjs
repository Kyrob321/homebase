// Packs the free Bible sources (see fetch.sh) into small per-book JSON files under bible/.
// Usage: node scripts/bible/build.mjs <source-folder>
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';

const SRC = process.argv[2] || '.bible-src';
const OUT = new URL('../../bible/', import.meta.url).pathname;

// name, short name, OpenBible code
const BOOKS = [
  ['Genesis', 'Gen', 'Gen'], ['Exodus', 'Exod', 'Exod'], ['Leviticus', 'Lev', 'Lev'], ['Numbers', 'Num', 'Num'], ['Deuteronomy', 'Deut', 'Deut'],
  ['Joshua', 'Josh', 'Josh'], ['Judges', 'Judg', 'Judg'], ['Ruth', 'Ruth', 'Ruth'], ['1 Samuel', '1 Sam', '1Sam'], ['2 Samuel', '2 Sam', '2Sam'],
  ['1 Kings', '1 Kgs', '1Kgs'], ['2 Kings', '2 Kgs', '2Kgs'], ['1 Chronicles', '1 Chr', '1Chr'], ['2 Chronicles', '2 Chr', '2Chr'], ['Ezra', 'Ezra', 'Ezra'],
  ['Nehemiah', 'Neh', 'Neh'], ['Esther', 'Esth', 'Esth'], ['Job', 'Job', 'Job'], ['Psalms', 'Ps', 'Ps'], ['Proverbs', 'Prov', 'Prov'],
  ['Ecclesiastes', 'Eccl', 'Eccl'], ['Song of Solomon', 'Song', 'Song'], ['Isaiah', 'Isa', 'Isa'], ['Jeremiah', 'Jer', 'Jer'], ['Lamentations', 'Lam', 'Lam'],
  ['Ezekiel', 'Ezek', 'Ezek'], ['Daniel', 'Dan', 'Dan'], ['Hosea', 'Hos', 'Hos'], ['Joel', 'Joel', 'Joel'], ['Amos', 'Amos', 'Amos'],
  ['Obadiah', 'Obad', 'Obad'], ['Jonah', 'Jonah', 'Jonah'], ['Micah', 'Mic', 'Mic'], ['Nahum', 'Nah', 'Nah'], ['Habakkuk', 'Hab', 'Hab'],
  ['Zephaniah', 'Zeph', 'Zeph'], ['Haggai', 'Hag', 'Hag'], ['Zechariah', 'Zech', 'Zech'], ['Malachi', 'Mal', 'Mal'],
  ['Matthew', 'Matt', 'Matt'], ['Mark', 'Mark', 'Mark'], ['Luke', 'Luke', 'Luke'], ['John', 'John', 'John'], ['Acts', 'Acts', 'Acts'],
  ['Romans', 'Rom', 'Rom'], ['1 Corinthians', '1 Cor', '1Cor'], ['2 Corinthians', '2 Cor', '2Cor'], ['Galatians', 'Gal', 'Gal'], ['Ephesians', 'Eph', 'Eph'],
  ['Philippians', 'Phil', 'Phil'], ['Colossians', 'Col', 'Col'], ['1 Thessalonians', '1 Thess', '1Thess'], ['2 Thessalonians', '2 Thess', '2Thess'],
  ['1 Timothy', '1 Tim', '1Tim'], ['2 Timothy', '2 Tim', '2Tim'], ['Titus', 'Titus', 'Titus'], ['Philemon', 'Phlm', 'Phlm'], ['Hebrews', 'Heb', 'Heb'],
  ['James', 'Jas', 'Jas'], ['1 Peter', '1 Pet', '1Pet'], ['2 Peter', '2 Pet', '2Pet'], ['1 John', '1 John', '1John'], ['2 John', '2 John', '2John'],
  ['3 John', '3 John', '3John'], ['Jude', 'Jude', 'Jude'], ['Revelation', 'Rev', 'Rev'],
];
const OB = Object.fromEntries(BOOKS.map((b, i) => [b[2], i + 1]));
const slug = (n) => n.toLowerCase().replace(/ /g, '-');

const json = async (f) => JSON.parse(await readFile(join(SRC, f), 'utf8'));
const write = async (f, data) => { await mkdir(join(OUT, f, '..'), { recursive: true }); await writeFile(join(OUT, f), JSON.stringify(data)); };

// verses list -> book -> chapters -> verses
function byBook(verses, clean = (t) => t) {
  const out = BOOKS.map(() => []);
  for (const v of verses) {
    const ch = (out[v.book - 1][v.chapter - 1] ||= []);
    ch[v.verse - 1] = clean(String(v.text || '').trim());
  }
  return out;
}
const fill = (books) => books.map((chs) => [...chs].map((vs) => [...(vs || [])].map((t) => t ?? '')));

await rm(OUT, { recursive: true, force: true });

// KJV with Strong's: keep word{H1234} tags, drop the tense/voice/mood codes {(H8804)}.
const kjv = fill(byBook((await json('kjv_strongs.json')).verses, (t) => t.replace(/\{\([HG]\d+\)\}/g, '').replace(/\s+/g, ' ')));
const counts = kjv.map((b) => b.map((c) => c.length));
for (let i = 0; i < 66; i++) await write(`kjv/${i + 1}.json`, kjv[i]);

// WEB
const web = fill(byBook((await json('web.json')).verses));
for (let i = 0; i < 66; i++) await write(`web/${i + 1}.json`, web[i]);

// BSB (scrollmapper: books -> chapters -> verses)
const bsbSrc = await json('BSB.json');
for (let i = 0; i < 66; i++) {
  const chs = bsbSrc.books[i].chapters.map((c) => { const a = []; for (const v of c.verses) a[v.verse - 1] = String(v.text || '').trim(); return [...a].map((t) => t ?? ''); });
  await write(`bsb/${i + 1}.json`, chs);
}

// Strong's: number -> [lemma, transliteration, definition, KJV usage, derivation]
for (const [lang, file] of [['g', 'greek.js'], ['h', 'hebrew.js']]) {
  const src = await readFile(join(SRC, file), 'utf8');
  const obj = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  const out = {};
  for (const [k, e] of Object.entries(obj)) {
    const n = +k.slice(1);
    out[n] = [e.lemma || '', e.translit || e.xlit || '', (e.strongs_def || '').trim(), (e.kjv_def || '').trim(), (e.derivation || '').trim()];
  }
  await write(`lex/${lang}.json`, out);
}

// Cross-references: per verse, the best-voted links (at most 12, votes > 0).
const parseRef = (s) => { const m = s.match(/^(\w+)\.(\d+)\.(\d+)$/); return m && OB[m[1]] ? [OB[m[1]], +m[2], +m[3]] : null; };
const xr = BOOKS.map(() => ({}));
for (const line of (await readFile(join(SRC, 'cross_references.txt'), 'utf8')).split('\n').slice(1)) {
  const [from, to, votes] = line.split('\t');
  if (!to || !(+votes > 0)) continue;
  const f = parseRef(from); const [a, b = a] = to.split('-'); const t1 = parseRef(a), t2 = parseRef(b);
  if (!f || !t1 || !t2) continue;
  const key = `${f[1]}.${f[2]}`;
  (xr[f[0] - 1][key] ||= []).push([t1[0], t1[1], t1[2], t2[0] === t1[0] && t2[1] === t1[1] ? t2[2] : t1[2], +votes]);
}
for (let i = 0; i < 66; i++) {
  const o = {};
  for (const [k, list] of Object.entries(xr[i])) o[k] = list.sort((x, y) => y[4] - x[4]).slice(0, 12).map((r) => r.slice(0, 4));
  await write(`xref/${i + 1}.json`, o);
}

// Matthew Henry Concise: { intro, ch: [ { outline: [], s: [[label, text]] } ] }
const md = (t) => t.replace(/^---[\s\S]*?---\s*/, '').replace(/\r/g, '');
const dirs = await readdir(join(SRC, 'mhcc'));
for (let i = 0; i < 66; i++) {
  const dir = slug(BOOKS[i][0]);
  if (!dirs.includes(dir)) throw new Error(`commentary missing ${dir}`);
  const intro = md(await readFile(join(SRC, 'mhcc', dir, '_index.md'), 'utf8')).replace(/^# .*\n+/, '').trim();
  const ch = [];
  for (let c = 1; c <= counts[i].length; c++) {
    let t;
    try { t = md(await readFile(join(SRC, 'mhcc', dir, `${dir === 'psalms' ? 'psalm' : 'chapter'}-${c}.md`), 'utf8')); } catch { ch.push(null); continue; }
    const outline = [], s = [];
    let cur = null;
    for (const line of t.split('\n')) {
      const h = line.match(/^##\s+(.*)/);
      if (h) { cur = /outline/i.test(h[1]) ? 'outline' : (s.push([h[1].trim(), '']), 'sec'); continue; }
      if (/^#\s/.test(line) || !line.trim()) { if (cur === 'sec' && s.length) s.at(-1)[1] += '\n\n'; continue; }
      const li = line.match(/^[-*]\s+(.*)/);
      if (cur === 'outline' && li) { outline.push(li[1].trim()); continue; }
      if (cur !== 'sec') { s.push(['', '']); cur = 'sec'; } // text with no "Verses" heading of its own
      if (cur === 'sec') s.at(-1)[1] += (s.at(-1)[1] && !s.at(-1)[1].endsWith('\n\n') ? ' ' : '') + line.trim();
    }
    ch.push({ outline, s: s.map(([a, b]) => [a, b.replace(/\n{3,}/g, '\n\n').trim()]).filter(([, b]) => b) });
  }
  await write(`mhc/${i + 1}.json`, { intro, ch });
}

await write('books.json', BOOKS.map(([n, a], i) => ({ n, a, c: counts[i].length, v: counts[i] })));
await write('credits.json', {
  kjv: 'King James Version (1769) with Strong\'s numbers. Public domain.',
  bsb: 'Berean Standard Bible. Public domain (berean.bible).',
  web: 'World English Bible. Public domain.',
  lex: 'Strong\'s Hebrew and Greek dictionaries, from Open Scriptures (openscriptures.org), CC BY-SA.',
  xref: 'Cross-references from OpenBible.info, CC BY.',
  mhc: 'Matthew Henry\'s Concise Commentary. Public domain.',
});
// manifest: every file and a version, so the phone can save the whole Bible for offline and notice updates
const { createHash } = await import('node:crypto');
const files = [], hash = createHash('sha1');
let bytes = 0;
for (const dir of ['', 'kjv/', 'bsb/', 'web/', 'lex/', 'xref/', 'mhc/']) {
  for (const f of (await readdir(join(OUT, dir), { withFileTypes: true })).filter((x) => x.isFile()).map((x) => x.name).sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b))) {
    const buf = await readFile(join(OUT, dir, f));
    files.push(dir + f); bytes += buf.length; hash.update(buf);
  }
}
await write('manifest.json', { version: hash.digest('hex').slice(0, 10), bytes, files });
console.log('bible data written to', OUT, files.length, 'files', (bytes / 1048576).toFixed(1), 'MB');
