import { angleDiff, createCar, stepCar } from './car.js';
import { WEAPONS, statsFor } from './parts.js';
import { ITEM_ROWS, sampleAt, wrapIndex } from './track.js';

export const LAPS = 3;
export const COUNTDOWN = 3;
const STEP = 1 / 60;
const ITEMS = ['nitro', 'syrup', 'shield'];
const REFILL = 0.24; // ammo per second
const MERCY = 1.3; // seconds of safety after being hit

export const RIVALS = [
  { name: 'טופי', car: { body: 1, wheels: 1, topper: 0, color: 1, sprinkles: 0, face: 0, weapon: 1, decor: 1 } },
  { name: 'מרשמלו', car: { body: 2, wheels: 2, topper: 1, color: 7, sprinkles: 1, face: 2, weapon: 2, decor: 2 } },
  { name: 'קרמל', car: { body: 3, wheels: 3, topper: 2, color: 5, sprinkles: 0, face: 4, weapon: 3, decor: 3 } },
  { name: 'ליקריץ', car: { body: 4, wheels: 0, topper: 3, color: 2, sprinkles: 1, face: 1, weapon: 0, decor: 4 } },
  { name: 'סוכריונת', car: { body: 5, wheels: 1, topper: 0, color: 3, sprinkles: 0, face: 3, weapon: 1, decor: 5 } },
  { name: 'שוקו', car: { body: 6, wheels: 2, topper: 1, color: 8, sprinkles: 1, face: 0, weapon: 2, decor: 6 } },
  { name: 'פיסטוק', car: { body: 7, wheels: 3, topper: 2, color: 3, sprinkles: 0, face: 2, weapon: 3, decor: 0 } },
  { name: 'דובדבני', car: { body: 8, wheels: 0, topper: 3, color: 6, sprinkles: 1, face: 4, weapon: 0, decor: 1 } },
  { name: 'לימונדה', car: { body: 9, wheels: 1, topper: 0, color: 4, sprinkles: 0, face: 1, weapon: 1, decor: 2 } },
  { name: 'אוכמנית', car: { body: 10, wheels: 2, topper: 1, color: 1, sprinkles: 1, face: 3, weapon: 2, decor: 3 } },
  { name: 'וניל', car: { body: 0, wheels: 3, topper: 2, color: 7, sprinkles: 0, face: 0, weapon: 3, decor: 4 } },
];

// The player starts last on the grid; rivals are in front.
export function createRace(track, playerCar, { rivals = RIVALS, random = Math.random } = {}) {
  const entrants = [...rivals.map((r, i) => ({ ...r, ai: true, skill: 0.89 + (0.11 * i) / Math.max(1, rivals.length - 1) })),
    { name: 'אני', car: playerCar, ai: false, skill: 1 }];
  const cars = entrants.map((e, i) => {
    const row = Math.floor(i / 2);
    const lane = i % 2 ? -4 : 4;
    const car = createCar(track, -10 - row * 7, lane, statsFor(e.car));
    return Object.assign(car, { id: i, name: e.name, look: e.car, ai: e.ai, skill: e.skill, lane, itemWait: 0, ammo: 1, reload: 0, mercy: 0, aim: 2 + i * 0.35 });
  });
  const boxes = [];
  for (const f of ITEM_ROWS) {
    const p = sampleAt(track, f * track.length);
    for (const lane of [-5, 0, 5]) {
      boxes.push({ x: p.x + p.lx * lane, y: p.y, z: p.z + p.lz * lane, wait: 0 });
    }
  }
  return { track, cars, player: cars[cars.length - 1], boxes, shots: [], puddles: [], time: -COUNTDOWN, random };
}

export function standings(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.dist - a.dist;
  });
}

export function lapOf(race, car) {
  return Math.max(1, Math.min(LAPS, Math.floor(car.dist / race.track.length) + 1));
}

function aiInput(race, car) {
  const { track } = race;
  const ahead = (m) => track.samples[wrapIndex(track, car.idx + Math.round(m / track.spacing))];
  const target = ahead(10 + car.speed * 0.45);
  const lane = car.lane * 0.8;
  const want = Math.atan2(target.x + target.lx * lane - car.x, target.z + target.lz * lane - car.z);
  const diff = angleDiff(want, car.heading);
  const bend = Math.abs(angleDiff(ahead(50).heading, ahead(5).heading));
  return {
    throttle: true,
    brake: bend > 1.1 && car.speed > car.stats.maxSpeed * 0.8,
    steer: Math.max(-1, Math.min(1, -diff * 2.8)),
    drift: bend > 0.5,
    boost: bend < 0.25 && car.boost > 0.5,
  };
}

function hit(race, car, effect, events, type = 'hit') {
  if (car.mercy > 0 || car.finished) return;
  car.mercy = MERCY;
  if (car.shield > 0) {
    car.shield = 0;
    events.push({ type: 'blocked', car });
    return;
  }
  if (type === 'hit') car.stun = effect[0];
  else car.slip = effect[0];
  car.speed *= effect[1];
  events.push({ type, car });
}

function fire(race, car, events) {
  const gun = WEAPONS[car.look.weapon];
  if (car.reload > 0 || car.ammo < gun.cost - 1e-9 || car.stun > 0) return;
  car.reload = gun.cooldown;
  car.ammo = Math.max(0, car.ammo - gun.cost);
  for (const side of gun.spread) {
    race.shots.push({
      owner: car.id, kind: car.look.weapon, dist: car.dist + 3, lane: car.lateral, vlane: side,
      speed: Math.max(car.speed, 0) + gun.speed, life: 1, x: car.x, y: car.y, z: car.z,
    });
  }
  events.push({ type: 'fire', car });
}

function useItem(race, car, events) {
  const item = car.item;
  if (!item || car.stun > 0) return;
  car.item = null;
  if (item === 'shield') {
    car.shield = 8;
  } else if (item === 'nitro') {
    car.rush = 2.5;
  } else {
    race.puddles.push({ x: car.x - Math.sin(car.heading) * 5, y: car.y, z: car.z - Math.cos(car.heading) * 5, life: 18 });
  }
  events.push({ type: 'use', car, item });
}

// Metres from `from` forward to a car, around the loop.
function gapAhead(track, from, car) {
  return (((car.dist - from) % track.length) + track.length) % track.length;
}

function stepItems(race, dt, events) {
  const { track, cars } = race;
  for (const box of race.boxes) {
    box.wait = Math.max(0, box.wait - dt);
    if (box.wait > 0) continue;
    for (const car of cars) {
      if ((car.x - box.x) ** 2 + (car.z - box.z) ** 2 < 9 && Math.abs(car.y - box.y) < 3) {
        box.wait = 4;
        car.ammo = 1;
        if (!car.item) {
          car.item = ITEMS[Math.floor(race.random() * ITEMS.length)];
          car.itemWait = 1 + race.random() * 3;
          events.push({ type: 'pickup', car });
        }
        break;
      }
    }
  }
  for (const shot of race.shots) {
    const gun = WEAPONS[shot.kind];
    shot.life -= dt;
    shot.dist += shot.speed * dt;
    shot.lane += shot.vlane * dt;
    if (gun.homing) {
      const prey = cars.filter((c) => c.id !== shot.owner && gapAhead(track, shot.dist, c) < 30)
        .sort((a, b) => gapAhead(track, shot.dist, a) - gapAhead(track, shot.dist, b))[0];
      if (prey) shot.lane += Math.sign(prey.lateral - shot.lane) * Math.min(Math.abs(prey.lateral - shot.lane), 34 * dt);
    }
    const p = sampleAt(track, shot.dist);
    shot.x = p.x + p.lx * shot.lane;
    shot.y = p.y;
    shot.z = p.z + p.lz * shot.lane;
    for (const car of cars) {
      if (car.id !== shot.owner && shot.life > 0 && Math.abs(car.y - shot.y) < 3 && (car.x - shot.x) ** 2 + (car.z - shot.z) ** 2 < 6) {
        shot.life = 0;
        hit(race, car, gun.hit, events);
      }
    }
  }
  race.shots = race.shots.filter((s) => s.life > 0);
  for (const puddle of race.puddles) {
    puddle.life -= dt;
    for (const car of cars) {
      if (puddle.life > 0 && !car.airborne && (car.x - puddle.x) ** 2 + (car.z - puddle.z) ** 2 < 9) {
        puddle.life = 0;
        hit(race, car, [1.2, 0.7], events, 'slip');
      }
    }
  }
  race.puddles = race.puddles.filter((p) => p.life > 0);
}

function inSights(race, car) {
  return race.cars.some((c) => c !== car && !c.finished && c.mercy <= 0
    && gapAhead(race.track, car.dist, c) > 3 && gapAhead(race.track, car.dist, c) < 35 && Math.abs(c.lateral - car.lateral) < 3.5);
}

// Rivals shoot when someone is in their sights, with a breather between bursts.
function aiShoots(race, car) {
  car.aim -= STEP;
  if (car.aim > 0) return false;
  if (!inSights(race, car)) return false;
  car.aim = 2.5 + race.random() * 3;
  return true;
}

function collide(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= 3.4 || d === 0 || Math.abs(a.y - b.y) > 2) continue;
      const push = (3.4 - d) / 2 / d;
      a.x -= dx * push;
      a.z -= dz * push;
      b.x += dx * push;
      b.z += dz * push;
      const mid = (a.speed + b.speed) / 2;
      a.speed += (mid - a.speed) * 0.1;
      b.speed += (mid - b.speed) * 0.1;
    }
  }
}

function tick(race, playerInput, events) {
  const before = race.time;
  race.time += STEP;
  if (race.time < 0) {
    if (Math.ceil(-race.time) !== Math.ceil(-before)) events.push({ type: 'count', n: Math.ceil(-race.time) });
    return;
  }
  if (before < 0) events.push({ type: 'go' });

  for (const car of race.cars) {
    let input = car.ai || car.finished ? aiInput(race, car) : { ...playerInput, assist: true };
    // Kids mode: the child only steers; gas, turbo, guns and items work by themselves.
    const kid = !car.ai && !car.finished && !!playerInput.kids;
    if (kid) input = { ...input, guard: true, throttle: !input.brake, boost: input.boost || aiInput(race, car).boost, fire: input.fire || inSights(race, car) };
    car.prev = { x: car.x, y: car.y, z: car.z, heading: car.heading };
    const base = car.stats;
    car.reload = Math.max(0, car.reload - STEP);
    car.mercy = Math.max(0, car.mercy - STEP);
    car.ammo = Math.min(1, car.ammo + REFILL * STEP);
    if (car.ai ? aiShoots(race, car) : input.fire && !car.finished) fire(race, car, events);
    if (car.ai) {
      // Gentle rubber band so the race stays close.
      const gap = race.player.dist - car.dist;
      const band = gap > 60 ? 1.07 : gap < -80 ? 0.93 : 1;
      car.stats = { ...base, maxSpeed: base.maxSpeed * car.skill * band };
    }
    if ((car.ai || kid) && car.item) {
      car.itemWait -= STEP;
      if (car.itemWait <= 0) useItem(race, car, events);
    } else if (!car.ai && input.useItem && !car.finished) {
      useItem(race, car, events);
    }
    const lapBefore = Math.floor(car.dist / race.track.length);
    stepCar(car, input, race.track, STEP);
    car.stats = base;
    if (car.finished) continue;
    if (car.dist >= LAPS * race.track.length) {
      car.finished = true;
      car.finishTime = race.time;
      events.push({ type: 'finish', car });
    } else if (!car.ai && Math.floor(car.dist / race.track.length) > lapBefore && car.dist > race.track.length) {
      events.push({ type: 'lap', car });
    }
  }
  collide(race.cars);
  stepItems(race, STEP, events);
}

// Advances in fixed steps; a long stall (background tab) is capped, not simulated in one jump.
export function stepRace(race, playerInput, dt) {
  const events = [];
  race.carry = (race.carry || 0) + Math.min(Math.max(dt, 0), 0.1);
  // A press is latched until a physics step consumes it; fast screens have frames with none.
  race.pendingItem ||= !!playerInput.useItem;
  while (race.carry >= STEP - 1e-9) {
    race.carry -= STEP;
    tick(race, { ...playerInput, useItem: race.pendingItem }, events);
    race.pendingItem = false;
  }
  return events;
}
