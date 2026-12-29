import { ZONES, project, sampleAt, wrapIndex } from './track.js';

export const WALL = 7; // soft barrier this far past the road edge
const TURN = 2.1;
const STEER_IN = 5; // full lock after a fifth of a second
const STEER_OUT = 10;
const GRAVITY = 32;

export function angleDiff(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

// `dist` is distance along the lap; negative means behind the start line.
export function createCar(track, dist, lane, stats) {
  const p = sampleAt(track, dist);
  return {
    stats,
    x: p.x + p.lx * lane,
    z: p.z + p.lz * lane,
    y: p.y,
    vy: 0,
    heading: p.heading,
    moveDir: p.heading,
    speed: 0,
    idx: wrapIndex(track, Math.round(dist / track.spacing)),
    dist,
    lateral: lane,
    steer: 0,
    wheel: 0,
    drifting: false,
    airborne: false,
    offroad: false,
    boost: 0.25,
    boosting: false,
    rush: 0, // seconds of forced boost
    stun: 0,
    slip: 0,
    shield: 0,
    item: null,
    finished: false,
    finishTime: 0,
  };
}

export function stepCar(car, input, track, dt) {
  const { maxSpeed, accel, grip } = car.stats;
  car.stun = Math.max(0, car.stun - dt);
  car.slip = Math.max(0, car.slip - dt);
  car.shield = Math.max(0, car.shield - dt);
  car.rush = Math.max(0, car.rush - dt);

  // Keys are on/off, so the wheel travels toward them instead of jumping.
  const want = car.stun > 0 ? 0 : Math.max(-1, Math.min(1, input.steer || 0));
  const rate = (want !== 0 && want * car.wheel >= 0 ? STEER_IN : STEER_OUT) * dt;
  car.wheel += Math.max(-rate, Math.min(rate, want - car.wheel));
  const steer = car.wheel;
  car.steer = steer;
  // Once empty, the meter needs a little charge before turbo restarts.
  const enough = car.boost > (car.boosting ? 0.01 : 0.1);
  car.boosting = car.stun <= 0 && (car.rush > 0 || (!!input.boost && enough));
  if (car.boosting && car.rush <= 0) car.boost = Math.max(0, car.boost - dt * 0.42);

  let top = maxSpeed;
  if (car.boosting) top *= 1.38;
  if (car.offroad && !car.boosting && !car.airborne) top *= 0.55;

  if (car.stun > 0) {
    car.speed *= Math.exp(-2.5 * dt);
  } else if (input.brake) {
    car.speed = Math.max(-12, car.speed - 45 * dt);
  } else if (input.throttle || car.boosting) {
    if (car.speed < top) {
      car.speed = Math.min(top, car.speed + accel * (car.boosting ? 2.4 : 1) * (1.15 - 0.6 * Math.max(0, car.speed) / top) * dt);
    }
  } else {
    car.speed *= Math.exp(-0.7 * dt);
  }
  if (car.speed > top) car.speed = Math.max(top, car.speed - 30 * dt);

  car.drifting = !!input.drift && Math.abs(steer) > 0.2 && car.speed > maxSpeed * 0.45 && !car.airborne;
  if (car.drifting && !car.boosting) car.boost = Math.min(1, car.boost + dt * 0.3);

  const speedFactor = Math.min(1, Math.abs(car.speed) / 14) * Math.sign(car.speed || 1);
  // Gentler at high speed, so straights stay steady.
  const calm = 1 - 0.3 * Math.min(1, Math.abs(car.speed) / maxSpeed);
  car.heading -= steer * TURN * calm * (car.drifting ? 1.5 : 1) * speedFactor * dt;
  if (input.assist && want === 0 && !car.airborne && car.speed > 5) {
    // For children the hands-off line also eases back to the middle of the road.
    const home = input.guard ? Math.max(-0.35, Math.min(0.35, car.lateral * 0.04)) : 0;
    const off = angleDiff(track.samples[car.idx].heading - home, car.heading);
    if (Math.abs(off) < 1) car.heading += off * Math.min(1, 3.4 * dt);
  }
  const hold = car.slip > 0 ? 0.6 : car.drifting ? grip * 0.6 : grip * 1.6;
  car.moveDir += angleDiff(car.heading, car.moveDir) * Math.min(1, hold * dt);
  if (car.slip > 0) car.heading += Math.sin(car.slip * 11) * 2.2 * dt;

  car.x += Math.sin(car.moveDir) * car.speed * dt;
  car.z += Math.cos(car.moveDir) * car.speed * dt;

  const prevIdx = car.idx;
  const { idx, lateral } = project(track, car.x, car.z, car.idx);
  const p = track.samples[idx];
  // With the guard on, the wall is the edge of the road and touching it costs no speed.
  const limit = input.guard ? track.halfWidth - 1 : track.halfWidth + WALL;
  if (Math.abs(lateral) > limit) {
    const over = lateral - Math.sign(lateral) * limit;
    car.x -= p.lx * over;
    car.z -= p.lz * over;
    if (!input.guard) car.speed *= Math.exp(-2 * dt);
    car.moveDir += angleDiff(p.heading, car.moveDir) * Math.min(1, 4 * dt);
  }
  car.lateral = Math.max(-limit, Math.min(limit, lateral));
  car.offroad = Math.abs(car.lateral) > track.halfWidth;

  const n = track.samples.length;
  let di = idx - prevIdx;
  if (di > n / 2) di -= n;
  if (di < -n / 2) di += n;
  car.dist += di * track.spacing;
  car.idx = idx;

  const jumpIdx = Math.round(ZONES.jump * n);
  if (!car.airborne && di > 0 && prevIdx < jumpIdx && idx >= jumpIdx && car.speed > 18) {
    car.airborne = true;
    car.vy = car.speed * 0.3;
  }
  // Blend toward the neighbouring sample so slopes don't step.
  const along = Math.max(-1, Math.min(1, ((car.x - p.x) * p.tx + (car.z - p.z) * p.tz) / track.spacing));
  const next = track.samples[wrapIndex(track, idx + Math.sign(along))];
  const ground = p.y + (next.y - p.y) * Math.abs(along);
  if (car.airborne) {
    car.vy -= GRAVITY * dt;
    car.y += car.vy * dt;
    if (car.y <= ground) {
      car.y = ground;
      car.vy = 0;
      car.airborne = false;
    }
  } else {
    car.y = ground;
  }
}
