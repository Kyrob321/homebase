// Locks private data so only your paired phone(s) can open it.
// Usage: node scripts/seal.mjs <plain.json> <out.sealed.json>
// Each paired phone made its own key pair and only uploaded the public half
// (config/private-keys.json). This script needs no secret: anyone can lock, only the phone can open.
// Format: a random AES-256-GCM key encrypts the data; that key is wrapped with RSA-OAEP (SHA-256)
// once per paired phone.
import { readFile, writeFile } from 'node:fs/promises';
import { webcrypto as crypto } from 'node:crypto';

const b64 = (buf) => Buffer.from(buf).toString('base64');
const unb64 = (s) => Uint8Array.from(Buffer.from(s, 'base64'));

export async function seal(plainText, keys) {
  if (!keys.length) throw new Error('no paired phones in config/private-keys.json');
  const aes = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(plainText));
  const raw = await crypto.subtle.exportKey('raw', aes);
  const wrapped = {};
  for (const k of keys) {
    const pub = await crypto.subtle.importKey('spki', unb64(k.spki), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
    wrapped[k.kid] = b64(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pub, raw));
  }
  return { v: 1, sealed: new Date().toISOString(), kids: wrapped, iv: b64(iv), ct: b64(ct) };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [, , input, output] = process.argv;
  if (!input || !output) { console.error('usage: node scripts/seal.mjs <plain.json> <out.sealed.json>'); process.exit(2); }
  const keys = JSON.parse(await readFile(new URL('../config/private-keys.json', import.meta.url), 'utf8')).keys || [];
  const plain = await readFile(input, 'utf8');
  JSON.parse(plain); // must be valid JSON
  await writeFile(output, JSON.stringify(await seal(plain, keys)));
  console.log(`sealed ${input} -> ${output} for ${keys.length} phone(s)`);
}
