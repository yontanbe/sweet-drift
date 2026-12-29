import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BODIES, WHEELS, DEFAULT_CAR, sanitizeCar, statsFor } from '../js/logic/parts.js';
import { createTrack } from '../js/logic/track.js';
import { createCar, stepCar } from '../js/logic/car.js';
import { LAPS, createRace, lapOf, standings, stepRace } from '../js/logic/race.js';
import { decodeShare, encodeShare, formatTime } from '../js/logic/share.js';

const track = createTrack();
const idle = { throttle: false, brake: false, steer: 0, drift: false, boost: false };

test('every part is balanced', () => {
  for (const part of [...BODIES, ...WHEELS]) assert.equal(part.pts.reduce((a, b) => a + b), 0, part.id);
});

test('bad stored car falls back to defaults', () => {
  for (const bad of [null, undefined, 'x', 7, { body: 99, wheels: -1, color: 1.5 }]) {
    assert.deepEqual(sanitizeCar(bad), { ...DEFAULT_CAR });
  }
});

test('share link round trips and rejects junk', () => {
  const car = { body: 10, wheels: 2, topper: 1, color: 8, sprinkles: 0, face: 4, weapon: 3, decor: 6 };
  assert.deepEqual(decodeShare(encodeShare(car, 187654.4)), { car, timeMs: 187654 });
  // Links made before cars had faces still work.
  assert.equal(decodeShare('#c=1.1.1.1.1&t=180000').car.face, 0);
  for (const bad of ['', '#', '#c=99.0.0.0.0&t=100000', '#c=0.0.0.0.0&t=1', '#c=<script>&t=100000', '#c=0.0.0&t=100000']) {
    assert.equal(decodeShare(bad), null, bad);
  }
});

test('time format', () => {
  assert.equal(formatTime(0), '0:00.00');
  assert.equal(formatTime(65.239), '1:05.24');
});

test('track is about a minute long', () => {
  assert.ok(track.length > 1800 && track.length < 2800, String(track.length));
});

test('a huge frame time cannot teleport a car', () => {
  const race = createRace(track, DEFAULT_CAR);
  for (let i = 0; i < 400; i++) stepRace(race, { ...idle, throttle: true }, 1 / 60);
  const { x, z, dist } = race.player;
  stepRace(race, { ...idle, throttle: true }, 30);
  assert.ok(Math.hypot(race.player.x - x, race.player.z - z) < 8);
  assert.ok(race.player.dist - dist < 8);
});

test('driving backwards over the start line counts no lap', () => {
  const car = createCar(track, 5, 0, statsFor(DEFAULT_CAR));
  car.heading += Math.PI;
  car.moveDir = car.heading;
  for (let i = 0; i < 90; i++) stepCar(car, { ...idle, throttle: true }, track, 1 / 60);
  assert.ok(car.dist < 0, String(car.dist));
  assert.equal(lapOf({ track }, car), 1);
});

test('an item press survives a frame too short for a physics step', () => {
  const race = createRace(track, DEFAULT_CAR);
  for (let i = 0; i < 200; i++) stepRace(race, idle, 1 / 60);
  race.player.item = 'shield';
  stepRace(race, { ...idle, useItem: true }, 1 / 240);
  for (let i = 0; i < 6; i++) stepRace(race, idle, 1 / 240);
  assert.equal(race.player.item, null);
  assert.ok(race.player.shield > 0);
});

const running = () => {
  const race = createRace(track, DEFAULT_CAR, { random: () => 0.5 });
  for (let i = 0; i < 200; i++) stepRace(race, idle, 1 / 60);
  race.cars.forEach((c, i) => Object.assign(c, createCar(track, 1400 + i * 40, 0, c.stats), { dist: 1400 + i * 40, aim: 999 }));
  race.shots = [];
  return race;
};
const put = (car, dist, lane) => Object.assign(car, createCar(track, dist, lane, car.stats), { dist });

test('holding fire shoots at the weapon rate and runs out of ammo', () => {
  const race = running();
  let shots = 0;
  for (let i = 0; i < 60 * 4; i++) shots += stepRace(race, { ...idle, fire: true }, 1 / 60).filter((e) => e.type === 'fire' && e.car === race.player).length;
  assert.ok(shots >= 40 && shots <= 60, String(shots));
  assert.ok(race.player.ammo < 0.2);
});

test('a shot stuns the car ahead, and mercy time stops a stun lock', () => {
  const race = running();
  const [target] = race.cars;
  put(race.player, 900, 0);
  put(target, 915, 0);
  let hits = 0;
  for (let i = 0; i < 60; i++) hits += stepRace(race, { ...idle, fire: true }, 1 / 60).filter((e) => e.type === 'hit' && e.car === target).length;
  assert.equal(hits, 1);
});

test('rockets home on the nearest car ahead across the start line, not one behind', () => {
  const race = running();
  const [behind, ahead] = race.cars;
  put(behind, track.length - 12, -6);
  put(ahead, track.length + 15, 6);
  race.shots.push({ owner: 99, kind: 3, dist: track.length - 2, lane: 0, vlane: 0, speed: 0, life: 1, x: 0, y: 0, z: 0 });
  stepRace(race, idle, 1 / 60);
  assert.ok(race.shots[0].lane > 0, String(race.shots[0].lane));
});

test('right turns right and left turns left', () => {
  for (const steer of [1, -1]) {
    const car = createCar(track, 30, 0, statsFor(DEFAULT_CAR));
    for (let i = 0; i < 90; i++) stepCar(car, { ...idle, throttle: true }, track, 1 / 60);
    for (let i = 0; i < 30; i++) stepCar(car, { ...idle, throttle: true, steer }, track, 1 / 60);
    // The left normal is positive, so steering right moves to negative lateral.
    assert.equal(Math.sign(car.lateral), -steer);
  }
});

test('a short tap is a small correction and the assist straightens out', () => {
  const car = createCar(track, 30, 0, statsFor(DEFAULT_CAR));
  const drive = (steer, frames) => {
    for (let i = 0; i < frames; i++) stepCar(car, { ...idle, throttle: true, steer, assist: true }, track, 1 / 60);
  };
  drive(0, 120);
  drive(1, 9);
  drive(0, 60);
  assert.ok(Math.abs(car.lateral) < 5, String(car.lateral));
  assert.ok(Math.abs(car.heading - track.samples[car.idx].heading) < 0.1);
});

test('nothing moves during the countdown', () => {
  const race = createRace(track, DEFAULT_CAR);
  const x = race.cars[0].x;
  const events = [];
  for (let i = 0; i < 170; i++) events.push(...stepRace(race, { ...idle, throttle: true }, 1 / 60));
  assert.equal(race.cars[0].x, x);
  assert.deepEqual(events.map((e) => e.n), [2, 1]);
});

test('rivals finish a full race in a sensible time', () => {
  let seed = 1;
  const race = createRace(track, DEFAULT_CAR, { random: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) });
  for (let i = 0; i < 60 * 330; i++) stepRace(race, idle, 1 / 60);
  const rivals = race.cars.filter((c) => c.ai);
  for (const car of rivals) {
    assert.ok(car.finished, `${car.name} stuck at ${Math.round(car.dist)} of ${Math.round(LAPS * track.length)}`);
    assert.ok(car.finishTime > 90 && car.finishTime < 260, `${car.name} ${car.finishTime}`);
  }
  assert.equal(standings(race).at(-1), race.player);
});

test('kids mode: with no keys at all the car drives, uses items and finishes', () => {
  let seed = 1;
  const race = createRace(track, DEFAULT_CAR, { random: () => ((seed = (seed * 16807) % 2147483647) / 2147483647) });
  const events = [];
  for (let i = 0; i < 60 * 330; i++) events.push(...stepRace(race, { ...idle, kids: true }, 1 / 60));
  assert.ok(race.player.finished, `stuck at ${Math.round(race.player.dist)}`);
  const mine = (type) => events.filter((e) => e.type === type && e.car === race.player).length;
  assert.ok(mine('fire') > 0, 'never fired');
  assert.ok(mine('use') > 0, 'never used an item');
  assert.ok(race.player.finishTime < 260, String(race.player.finishTime));
});

test('kids mode: holding one direction keeps the car on the road and moving', () => {
  for (const steer of [1, -1]) {
    const race = createRace(track, DEFAULT_CAR, { rivals: [] });
    for (let i = 0; i < 60 * 20; i++) stepRace(race, { ...idle, steer, kids: true }, 1 / 60);
    assert.ok(Math.abs(race.player.lateral) <= track.halfWidth, String(race.player.lateral));
    assert.ok(race.player.speed > 20, String(race.player.speed));
  }
});
