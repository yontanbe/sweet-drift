import { sanitizeCar } from './parts.js';

const KEYS = ['body', 'wheels', 'topper', 'color', 'sprinkles', 'face'];

export function encodeShare(car, timeMs) {
  return `#c=${KEYS.map((k) => car[k]).join('.')}&t=${Math.round(timeMs)}`;
}

export function decodeShare(hash) {
  const m = /^#c=(\d)\.(\d)\.(\d)\.(\d)\.(\d)(?:\.(\d))?&t=(\d{4,7})$/.exec(hash || '');
  if (!m) return null;
  const raw = Object.fromEntries(KEYS.map((k, i) => [k, Number(m[i + 1] ?? 0)]));
  const car = sanitizeCar(raw);
  if (KEYS.some((k) => car[k] !== raw[k])) return null;
  return { car, timeMs: Number(m[7]) };
}

export function formatTime(seconds) {
  const cs = Math.max(0, Math.round(seconds * 100));
  const m = Math.floor(cs / 6000);
  const s = Math.floor(cs / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
}
