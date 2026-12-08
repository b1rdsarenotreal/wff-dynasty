// Saves live in IndexedDB (room for decades of results); older saves in
// localStorage are moved over on first load. Writes are batched so a long
// simulation saves once at the end.
import { createLeague, SAVE_VERSION, migrateLeague } from './engine/league.js?v=20261207160738';

const OLD_KEY = 'wff-dynasty-save';
const DB = 'wff-dynasty';
const STORE = 'saves';
const SLOT = 'current';

let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB is not available'));
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Storage is blocked by another tab'));
    }).catch(e => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

function idb(mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const tx = d.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error || req?.error);
    tx.onabort = () => reject(tx.error || new Error('Save was aborted'));
  }));
}

let onError = () => {};
export function onSaveError(fn) {
  onError = fn;
}

export async function loadLeague() {
  try {
    const stored = await idb('readonly', s => s.get(SLOT));
    if (stored && stored.version === SAVE_VERSION) return migrateLeague(stored);
  } catch (e) {
    console.warn('IndexedDB load failed', e);
  }
  // Move an older localStorage save across.
  try {
    const raw = localStorage.getItem(OLD_KEY);
    if (raw) {
      const l = JSON.parse(raw);
      if (l && l.version === SAVE_VERSION) {
        migrateLeague(l);
        if (await writeNow(l, { quiet: true })) {
          try {
            localStorage.removeItem(OLD_KEY);
          } catch {}
        }
        return l;
      }
    }
  } catch (e) {
    console.warn('Could not read the old save', e);
  }
  return null;
}

async function writeNow(league, { quiet = false } = {}) {
  try {
    await idb('readwrite', s => s.put(JSON.parse(JSON.stringify(league)), SLOT));
    return true;
  } catch (e) {
    console.warn('IndexedDB save failed, trying localStorage', e);
    try {
      localStorage.setItem(OLD_KEY, JSON.stringify(league));
      return true;
    } catch (e2) {
      if (!quiet) onError(e2);
      return false;
    }
  }
}

let pending = null;
let timer = null;
/** Queue a save (batched); failures are reported through onSaveError. */
export function saveLeague(league) {
  pending = league;
  clearTimeout(timer);
  timer = setTimeout(flushSave, 250);
  return true;
}
export function flushSave() {
  clearTimeout(timer);
  if (!pending) return Promise.resolve(true);
  const l = pending;
  pending = null;
  return writeNow(l);
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushSave());
  addEventListener('pagehide', () => flushSave());
}

export function newLeague(seed) {
  const l = createLeague(seed || Math.floor(Math.random() * 2147483647));
  saveLeague(l);
  return l;
}

export function exportLeague(league) {
  const blob = new Blob([JSON.stringify(league)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `wff-dynasty-${league.year}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function importLeague(file) {
  return file.text().then(txt => {
    const l = JSON.parse(txt);
    if (!l || l.version !== SAVE_VERSION || !l.nations) throw new Error('Not a WFF Dynasty save file.');
    migrateLeague(l);
    saveLeague(l);
    return l;
  });
}
