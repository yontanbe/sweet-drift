import { sanitizeCar } from './parts.js';

// New fields go at the end, so links shared before they existed still open.
const KEYS = ['body', 'wheels', 'topper', 'color', 'sprinkles', 'face', 'weapon', 'decor'];

export function encodeShare(car, timeMs) {
  return `#c=${KEYS.map((k) => car[k]).join('.')}&t=${Math.round(timeMs)}`;
}

export function decodeShare(hash) {
  const m = /^#c=(\d{1,2}(?:\.\d{1,2}){4,7})&t=(\d{4,7})$/.exec(hash || '');
  if (!m) return null;
  const values = m[1].split('.').map(Number);
  const raw = Object.fromEntries(KEYS.map((k, i) => [k, values[i] ?? 0]));
  const car = sanitizeCar(raw);
  if (KEYS.some((k) => car[k] !== raw[k])) return null;
  return { car, timeMs: Number(m[2]) };
}

export function formatTime(seconds) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const m = Math.floor(cs / 6000);
  const s = Math.floor(cs / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
