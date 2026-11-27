const prefix = 'opora-handoff:';

export function readSession(key) {
  try {
    return JSON.parse(sessionStorage.getItem(prefix + key));
  } catch {
    return null;
  }
}

export function writeSession(key, value) {
  try {
    sessionStorage.setItem(prefix + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const example = JSON.parse(document.getElementById('example-data').textContent);

export const byId = id => document.getElementById(id);

// A page restored from history can contain an earlier version of the draft.
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
