// Private lane, phone side. This phone makes its own key pair: the private half never leaves the
// phone (it can't even be exported), only the public half goes to GitHub. Locked files on the public
// site can then only be opened here. The passcode is a simple app lock on top.
import { idb } from './store.js';

const REPO = 'Kyrob321/homebase';
const PASS = 'homebase.passcode';
const OPEN = 'homebase.unlocked';
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');

export const supported = () => !!(window.crypto?.subtle && window.indexedDB);
const record = () => idb.get('kv', 'privkey').catch(() => null);

let keysCache = null;
async function pairedKeys() {
  try {
    const r = await fetch(`config/private-keys.json?t=${Date.now()}`, { cache: 'no-store' });
    keysCache = (await r.json()).keys || [];
  } catch { /* offline: keep what we knew */ }
  return keysCache;
}

// 'none' | 'waiting' | 'paired'
export async function status() {
  const rec = await record();
  if (!rec) return { state: 'none' };
  if (rec.confirmed) { pairedKeys().then((k) => { if (k && !k.some((x) => x.kid === rec.kid)) idb.put('kv', 'privkey', { ...rec, confirmed: false }); }); return { state: 'paired', kid: rec.kid }; }
  const keys = await pairedKeys();
  if (keys?.some((k) => k.kid === rec.kid)) {
    await idb.put('kv', 'privkey', { ...rec, confirmed: true });
    return { state: 'paired', kid: rec.kid };
  }
  return { state: 'waiting', kid: rec.kid, url: requestUrl(rec) };
}

function requestUrl(rec) {
  const body = `Sent from Homebase to pair this phone with the Private lane. Tap Submit; nothing secret is in here, only this phone's public key.\n\n-----BEGIN HOMEBASE KEY-----\n${rec.spki.match(/.{1,64}/g).join('\n')}\n-----END HOMEBASE KEY-----`;
  return `https://github.com/${REPO}/issues/new?${new URLSearchParams({ title: `Pair phone: ${rec.kid}`, body })}`;
}

export async function pair() {
  let rec = await record();
  if (!rec) {
    const keys = await crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      false, // the private key can never be exported from this phone
      ['encrypt', 'decrypt'],
    );
    const spki = await crypto.subtle.exportKey('spki', keys.publicKey);
    const kid = hex(await crypto.subtle.digest('SHA-256', spki)).slice(0, 16);
    rec = { privateKey: keys.privateKey, kid, spki: b64(spki), created: Date.now(), confirmed: false };
    await idb.put('kv', 'privkey', rec);
  }
  window.open(requestUrl(rec), '_blank', 'noopener');
}

export async function unpair() {
  const rec = await record();
  if (!rec) return;
  window.open(`https://github.com/${REPO}/issues/new?${new URLSearchParams({ title: `Unpair phone: ${rec.kid}`, body: 'Sent from Homebase. Tap Submit to stop locking new private data for this phone.' })}`, '_blank', 'noopener');
  await idb.del('kv', 'privkey');
  clearPasscode();
}

// ---- passcode (app lock)
async function hashCode(code, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, base, 256));
}
export const hasPasscode = () => !!localStorage.getItem(PASS);
export const isLocked = () => hasPasscode() && sessionStorage.getItem(OPEN) !== '1';
export function lock() { sessionStorage.removeItem(OPEN); }
export async function setPasscode(code) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem(PASS, JSON.stringify({ salt: b64(salt), hash: await hashCode(code, salt) }));
  sessionStorage.setItem(OPEN, '1');
}
export function clearPasscode() { localStorage.removeItem(PASS); sessionStorage.removeItem(OPEN); }
export async function unlock(code) {
  const p = JSON.parse(localStorage.getItem(PASS) || 'null');
  if (!p) return true;
  const ok = (await hashCode(code, unb64(p.salt))) === p.hash;
  if (ok) sessionStorage.setItem(OPEN, '1');
  return ok;
}

// ---- opening locked files
const opened = new Map();
export async function openSealed(path) {
  if (isLocked()) return { locked: true };
  const rec = await record();
  if (!rec) return { error: 'not paired' };
  let box;
  try {
    const r = await fetch(`${path}?t=${Math.floor(Date.now() / 60000)}`);
    if (!r.ok) return { missing: true };
    box = await r.json();
  } catch {
    return opened.get(path) || { missing: true };
  }
  const wrapped = box.kids?.[rec.kid];
  if (!wrapped) return { notYet: true };
  try {
    const raw = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, rec.privateKey, unb64(wrapped));
    const aes = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, aes, unb64(box.ct));
    const out = { data: JSON.parse(new TextDecoder().decode(plain)), sealed: box.sealed };
    opened.set(path, out);
    return out;
  } catch {
    return { error: "couldn't open" };
  }
}
