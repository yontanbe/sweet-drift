// The cars are the characters: big eyes on the windshield, a mouth on the nose.
import * as THREE from 'three';
import { candy, mesh, roundedBox } from './materials.js';

// lid: elevation of each upper eyelid (higher is more open); brow: tilt, positive frowns.
const MOODS = [
  { lid: [0.38, 0.38], brow: 0.32, lift: 0, iris: 0x2b7fff, mouth: 'smirk' }, // determined
  { lid: [0.85, 0.85], brow: -0.12, lift: 0.08, iris: 0x2fbf71, mouth: 'grin' }, // happy
  { lid: [0.2, 0.7], brow: 0.22, lift: 0.02, iris: 0x9b4dff, mouth: 'smirk' }, // cheeky
  { lid: [0.08, 0.08], brow: 0, lift: -0.03, iris: 0x8a4b1f, mouth: 'smile' }, // cool
  { lid: [1.15, 1.15], brow: -0.25, lift: 0.14, iris: 0x00a9c9, mouth: 'wow' }, // amazed
];
const CLOSED = -1.45;
const R = 0.34;

const eyeball = new THREE.SphereGeometry(R, 24, 18);
const irisGeo = new THREE.SphereGeometry(0.17, 20, 14);
const pupilGeo = new THREE.SphereGeometry(0.095, 16, 12);
const glintGeo = new THREE.SphereGeometry(0.038, 10, 8);
const lidGeo = new THREE.SphereGeometry(R * 1.08, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);

function add(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = mesh(geometry, material, x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = false;
  parent.add(m);
  return m;
}

function mouth(group, kind, [y, z]) {
  const dark = candy(0x3a0a1c, { rough: 0.4 });
  const lip = candy(0xc81e4a, { rough: 0.15 });
  const m = new THREE.Group();
  m.position.set(0, y, z);
  if (kind === 'wow') {
    add(m, new THREE.SphereGeometry(0.19, 20, 14), dark, 0, 0, 0, 1, 1.15, 0.35);
    add(m, new THREE.TorusGeometry(0.2, 0.045, 10, 28), lip, 0, 0, 0.05, 1, 1.15, 1);
  } else {
    const wide = kind === 'grin' ? 0.42 : 0.34;
    if (kind === 'grin') {
      add(m, new THREE.CircleGeometry(wide, 28, Math.PI, Math.PI), dark, 0, 0.08, 0.05);
      add(m, roundedBox(wide * 1.5, 0.1, 0.06, 0.02), candy(0xffffff), 0, 0.03, 0.06);
      add(m, new THREE.SphereGeometry(0.13, 16, 10), candy(0xff6f8f), 0, -0.2, 0.05, 1.3, 0.6, 0.25);
    }
    const arc = kind === 'smile' ? 0.55 : 0.8;
    const curve = add(m, new THREE.TorusGeometry(wide, 0.05, 10, 30, Math.PI * arc), lip, 0, kind === 'grin' ? 0.08 : 0.2, 0.06);
    curve.rotation.z = Math.PI * (1.5 - arc / 2) + (kind === 'smirk' ? 0.22 : 0);
  }
  group.add(m);
}

export function buildFace(moodIndex, paint, seat, nose) {
  const mood = MOODS[moodIndex] || MOODS[0];
  const group = new THREE.Group();
  const [y, z] = [seat[0] + 0.55, seat[1] + 0.45];

  // Windshield cowl that carries the eyes.
  add(group, roundedBox(1.42, 0.92, 0.34, 0.16), paint, 0, y, z - 0.2);
  add(group, roundedBox(1.26, 0.76, 0.12, 0.06), candy(0xbfeaff, { rough: 0.05 }), 0, y, z - 0.02);

  const eyes = [-1, 1].map((side, i) => {
    const eye = new THREE.Group();
    eye.position.set(side * 0.33, y, z + 0.06);
    add(eye, eyeball, candy(0xffffff, { rough: 0.08 }), 0, 0, 0, 1, 1.08, 0.55);
    const gaze = new THREE.Group();
    add(gaze, irisGeo, candy(mood.iris, { rough: 0.05 }), 0, 0, 0.14, 1, 1, 0.45);
    add(gaze, pupilGeo, candy(0x07040a, { rough: 0.02 }), 0, 0, 0.205, 1, 1, 0.4);
    add(gaze, glintGeo, candy(0xffffff, { emissive: 0xffffff, glow: 1 }), 0.06, 0.07, 0.245);
    eye.add(gaze);
    const lid = add(eye, lidGeo, paint, 0, 0, 0, 1, 1.08, 0.66);
    lid.rotation.x = -mood.lid[i];
    const brow = add(eye, roundedBox(0.52, 0.11, 0.16, 0.05), candy(0x3a1a12), 0, R * 1.22 + mood.lift, 0.14);
    brow.rotation.z = side * mood.brow;
    group.add(eye);
    return { gaze, lid, open: mood.lid[i] };
  });
  mouth(group, mood.mouth, nose);

  let blink = 1 + Math.random() * 3;
  let shut = 0;
  let clock = 0;
  // Eyes follow the wheel, narrow on turbo, spin when dizzy, and blink.
  group.userData.animate = ({ steer = 0, boosting = false, stun = 0 }, dt) => {
    clock += dt;
    if ((blink -= dt) <= 0) {
      shut = 0.14;
      blink = 2 + Math.random() * 3.5;
    }
    shut -= dt;
    for (const [i, eye] of eyes.entries()) {
      const target = shut > 0 ? CLOSED : boosting ? 0.12 : eye.open;
      eye.lid.rotation.x += (-target - eye.lid.rotation.x) * Math.min(1, dt * 28);
      if (stun > 0) eye.gaze.position.set(Math.cos(clock * 16 + i * 3) * 0.08, Math.sin(clock * 16 + i * 3) * 0.08, 0);
      else eye.gaze.position.set(-steer * 0.09, 0, 0);
    }
  };
  return group;
}
