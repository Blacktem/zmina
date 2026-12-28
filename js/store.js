// Стан живе лише в пам'яті цього пристрою (localStorage). Нічого не надсилається в мережу.
import { normalize } from './core.js';

const KEY = 'zmina.v1';

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    return normalize(raw ? JSON.parse(raw) : {});
  } catch {
    // Пошкоджений запис не затираємо: відкладаємо, щоб його можна було врятувати.
    try { if (raw) localStorage.setItem(KEY + '.broken', raw); } catch { /* сховище недоступне */ }
    return normalize({});
  }
}

export let state = load();

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}
export function replace(next) { state = normalize(next); return save(); }
export const snapshot = () => JSON.stringify(state);
export const onExternalChange = fn => addEventListener('storage', e => { if (e.key === KEY) { state = load(); fn(); } });
