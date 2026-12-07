import { createLeague, SAVE_VERSION, migrateLeague } from './engine/league.js?v=20261207134036';

const KEY = 'wff-dynasty-save';

export function loadLeague() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const l = JSON.parse(raw);
      if (l && l.version === SAVE_VERSION) return migrateLeague(l);
    }
  } catch (e) {
    console.warn('Could not load save', e);
  }
  return null;
}

export function saveLeague(league) {
  try {
    localStorage.setItem(KEY, JSON.stringify(league));
    return true;
  } catch (e) {
    console.warn('Could not save', e);
    return false;
  }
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
