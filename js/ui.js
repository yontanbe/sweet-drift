import { BODIES, COLORS, DECOR, DEFAULT_CAR, FACES, TOPPERS, WEAPONS, WHEELS, sanitizeCar, statsFor } from './logic/parts.js';
import { LAPS, lapOf, standings } from './logic/race.js';
import { formatTime } from './logic/share.js';

export const $ = (id) => document.getElementById(id);
const STORE = 'sweet-drift-car';
const BEST = 'sweet-drift-best';
const ITEM_LABEL = { nitro: '🚀 ניטרו', syrup: '🍯 סירופ', shield: '🛡️ מגן' };

// Storage can be blocked or hold junk; neither may break the game.
export function loadCar() {
  try {
    return sanitizeCar(JSON.parse(localStorage.getItem(STORE)));
  } catch {
    return { ...DEFAULT_CAR };
  }
}

function saveCar(car) {
  try {
    localStorage.setItem(STORE, JSON.stringify(car));
  } catch {
    // Private mode: the car lasts for this visit only.
  }
}

// Keeps the fastest race and the car that drove it; returns whichever is best now.
export function recordBest(car, timeMs) {
  let best = null;
  try {
    const raw = JSON.parse(localStorage.getItem(BEST));
    if (Number.isFinite(raw?.timeMs)) best = { car: sanitizeCar(raw.car), timeMs: raw.timeMs };
  } catch {
    // Unreadable record: this race replaces it.
  }
  if (!best || timeMs < best.timeMs) {
    best = { car: { ...car }, timeMs };
    try {
      localStorage.setItem(BEST, JSON.stringify(best));
    } catch {
      // Private mode: share this race's time.
    }
  }
  return best;
}

export function setupGarage(car, onChange) {
  const groups = [
    ['face', 'אופי', FACES],
    ['body', 'גוף', BODIES.map((b) => b.name)],
    ['weapon', 'נשק ממתקים', WEAPONS.map((w) => w.name)],
    ['decor', 'ממתקים על המכונית', DECOR.map((d) => d.name)],
    ['wheels', 'גלגלים', WHEELS.map((w) => w.name)],
    ['topper', 'קישוט', TOPPERS.map((t) => t.name)],
    ['color', 'ציפוי', COLORS],
    ['sprinkles', 'סוכריות זרויות', ['בלי', 'עם']],
  ];
  const root = $('parts');
  const refresh = () => {
    for (const b of root.querySelectorAll('button')) b.setAttribute('aria-pressed', String(car[b.dataset.key] === Number(b.dataset.value)));
    const s = statsFor(car);
    const bars = [['מהירות', (s.maxSpeed - 42) / 14], ['תאוצה', (s.accel - 22) / 16], ['אחיזה', (s.grip - 3) / 6]];
    $('stats').innerHTML = bars.map(([name, v]) => `<div class="stat"><span>${name}</span><div><i style="width:${Math.round(Math.max(0.08, Math.min(1, v)) * 100)}%"></i></div></div>`).join('');
  };
  for (const [key, title, options] of groups) {
    const group = document.createElement('div');
    group.className = 'group';
    group.innerHTML = `<h3>${title}</h3><div class="options"></div>`;
    options.forEach((option, value) => {
      const button = document.createElement('button');
      button.dataset.key = key;
      button.dataset.value = value;
      if (key === 'color') {
        button.className = 'swatch';
        button.style.background = `#${option.toString(16).padStart(6, '0')}`;
        button.setAttribute('aria-label', `צבע ${value + 1}`);
      } else {
        button.textContent = option;
      }
      button.addEventListener('click', () => {
        car[key] = value;
        saveCar(car);
        refresh();
        onChange(car);
      });
      group.lastElementChild.append(button);
    });
    root.append(group);
  }
  refresh();
}

// Remembers the choice; `onChange` is told right away and on every press.
export function setupKids(onChange) {
  let kids = false;
  try {
    kids = localStorage.getItem('sweet-drift-kids') === '1';
  } catch {
    // Storage blocked: starts off each visit.
  }
  const apply = () => {
    $('kids').setAttribute('aria-pressed', String(kids));
    $('kids-note').hidden = !kids;
    document.body.classList.toggle('kids', kids);
    $('help').textContent = kids ? 'רק ימינה ושמאלה: ← → או A / D' : 'חצים / WASD לנהיגה · F לירי · רווח לדריפט · Shift לטורבו · E לפריט';
    onChange(kids);
  };
  $('kids').addEventListener('click', () => {
    kids = !kids;
    try {
      localStorage.setItem('sweet-drift-kids', kids ? '1' : '0');
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
    apply();
  });
  apply();
}

export function createHud(track) {
  const map = $('minimap').getContext('2d');
  const xs = track.samples.map((p) => p.x);
  const zs = track.samples.map((p) => p.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const scale = 190 / Math.max(Math.max(...xs) - minX, Math.max(...zs) - minZ);
  const at = (x, z) => [15 + (x - minX) * scale, 15 + (z - minZ) * scale];
  const path = new Path2D();
  track.samples.forEach((p, i) => (i ? path.lineTo(...at(p.x, p.z)) : path.moveTo(...at(p.x, p.z))));
  path.closePath();
  let bannerTimer = 0;

  return {
    banner(text, seconds = 1) {
      $('banner').textContent = text;
      bannerTimer = seconds;
    },
    update(race, dt) {
      const me = race.player;
      $('place').textContent = standings(race).indexOf(me) + 1;
      $('total').textContent = `/${race.cars.length}`;
      $('lap').textContent = Math.min(LAPS, lapOf(race, me));
      $('clock').textContent = formatTime(me.finished ? me.finishTime : race.time);
      $('item').textContent = ITEM_LABEL[me.item] || '';
      $('boost').firstElementChild.style.width = `${me.boost * 100}%`;
      $('ammo').firstElementChild.style.width = `${me.ammo * 100}%`;
      if (bannerTimer > 0 && (bannerTimer -= dt) <= 0) $('banner').textContent = '';

      map.clearRect(0, 0, 220, 220);
      map.lineJoin = 'round';
      map.lineWidth = 13;
      map.strokeStyle = '#ffffff';
      map.stroke(path);
      map.lineWidth = 6;
      map.strokeStyle = '#a5643c';
      map.stroke(path);
      for (const car of race.cars) {
        map.beginPath();
        map.arc(...at(car.x, car.z), car.ai ? 6 : 9, 0, Math.PI * 2);
        map.fillStyle = `#${COLORS[car.look.color].toString(16).padStart(6, '0')}`;
        map.fill();
        map.lineWidth = car.ai ? 2 : 4;
        map.strokeStyle = car.ai ? '#ffffff' : '#4a1350';
        map.stroke();
      }
    },
  };
}

export function showResults(race, challenge) {
  const order = standings(race);
  const me = race.player;
  const place = order.indexOf(me) + 1;
  $('result-title').textContent = place === 1 ? 'ניצחון מתוק! 🏆' : `מקום ${place}`;
  let sub = `הזמן שלך: ${formatTime(me.finishTime)}`;
  if (challenge) {
    const beat = me.finishTime * 1000 < challenge.timeMs;
    sub += beat ? ' · ניצחת את האתגר! 🎉' : ` · האתגר: ${formatTime(challenge.timeMs / 1000)}`;
  }
  $('result-sub').textContent = sub;
  $('result-list').replaceChildren(...order.map((car, i) => {
    const li = document.createElement('li');
    if (car === me) li.className = 'me';
    const name = document.createElement('span');
    name.textContent = `${i + 1}. ${car.name}`;
    const time = document.createElement('span');
    time.textContent = car.finished ? formatTime(car.finishTime) : 'עדיין במרוץ';
    li.append(name, time);
    return li;
  }));
}
