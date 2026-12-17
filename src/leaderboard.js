import { CONFIG } from './config.js';

// Player profile kept on this device + shared high scores in Firebase Realtime Database.
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

let memId = null;
export const profile = {
  get id() {
    let v = get('tg_id') || memId;
    if (!v) {
      v = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      set('tg_id', v);
      memId = v;
    }
    return v;
  },
  get name() { return get('tg_name') || ''; },
  set name(v) { set('tg_name', v); },
  get best() { return Number(get('tg_best')) || 0; },
  set best(v) { set('tg_best', String(Math.floor(v))); },
  get char() { return get('tg_char') || 'boy'; },
  set char(v) { set('tg_char', v); },
};

// Test pages (?test=...) keep scores on the device, unless &online is added.
const testOnly = /[?&]test\b/.test(location.search) && !/[?&]online\b/.test(location.search);
export const isOnline = () => !!CONFIG.FIREBASE_DB_URL && !testOnly;
const base = () => CONFIG.FIREBASE_DB_URL.replace(/\/+$/, '');

export function cleanName(s) {
  return String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

function withTimeout(promise, ms = 8000) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

// Save this device's best score (and current name) online.
export async function pushBest() {
  if (!isOnline() || !profile.name) return false;
  const body = { name: profile.name, score: Math.floor(profile.best), t: { '.sv': 'timestamp' } };
  const res = await withTimeout(fetch(`${base()}/scores/${profile.id}.json`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }));
  return res.ok;
}

// Other players' scores that went up since this device last saw the list,
// highest first. The very first look only remembers the list, so it says nothing.
export function takeNews(list) {
  let seen = null;
  try { seen = JSON.parse(get('tg_seen') || 'null'); } catch { seen = null; }
  const myId = profile.id;
  const news = seen ? list.filter((r) => r.id !== myId && r.score > (seen[r.id] || 0)) : [];
  const now = {};
  for (const r of list) now[r.id] = r.score;
  set('tg_seen', JSON.stringify(now));
  return news.sort((a, b) => b.score - a.score);
}

export function localList() {
  return profile.best > 0 ? [{ id: profile.id, name: profile.name || 'Εσύ', score: profile.best }] : [];
}

export async function fetchTop(limit = 30) {
  if (!isOnline()) return { online: false, list: localList() };
  const res = await withTimeout(fetch(`${base()}/scores.json`, { cache: 'no-store' }));
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = (await res.json()) || {};
  const list = Object.entries(data)
    .filter(([, v]) => v && typeof v.score === 'number' && typeof v.name === 'string')
    .map(([id, v]) => ({ id, name: cleanName(v.name) || '?', score: Math.floor(v.score) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return { online: true, list };
}
