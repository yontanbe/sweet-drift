// The cars are the characters: the windshield is a pair of huge eyes, the bumper is a mouth.
import * as THREE from 'three';
import { candy, mesh, roundedBox } from './materials.js';

// cover: how far each upper lid comes down (0 open); tilt: positive frowns.
const MOODS = [
  { cover: [0.34, 0.34], tilt: 0.24, iris: 0x1f6dff, mouth: 'smirk' }, // determined
  { cover: [0.1, 0.1], tilt: -0.08, iris: 0x1fb866, mouth: 'grin' }, // happy
  { cover: [0.46, 0.14], tilt: 0.16, iris: 0x9b3dff, mouth: 'smirk' }, // cheeky
  { cover: [0.5, 0.5], tilt: 0, iris: 0x9a4f1c, mouth: 'smile' }, // cool
  { cover: [0, 0], tilt: -0.18, iris: 0x00b4d8, mouth: 'wow' }, // amazed
];
const HEIGHT = 0.86;

// Rounded windscreen outline, wider at the bottom.
function screenShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h * 0.3);
  s.quadraticCurveTo(-w / 2, -h / 2, -w * 0.32, -h / 2);
  s.lineTo(w * 0.32, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h * 0.3);
  s.quadraticCurveTo(w * 0.48, h / 2, w * 0.22, h / 2);
  s.quadraticCurveTo(0, h * 0.54, -w * 0.22, h / 2);
  s.quadraticCurveTo(-w * 0.48, h / 2, -w / 2, -h * 0.3);
  return s;
}

function slab(w, h, depth) {
  const g = new THREE.ExtrudeGeometry(screenShape(w, h), { depth, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -depth / 2);
  return g;
}

const frameGeo = slab(1.66, HEIGHT + 0.18, 0.16);
const screenGeo = slab(1.48, HEIGHT, 0.1);
const irisGeo = new THREE.CircleGeometry(0.23, 36);
const pupilGeo = new THREE.CircleGeometry(0.125, 32);
const ringGeo = new THREE.RingGeometry(0.225, 0.265, 36);
const glintGeo = new THREE.CircleGeometry(0.06, 16);
const lidGeo = roundedBox(0.76, 1, 0.14, 0.06);

function add(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = mesh(geometry, material, x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

function mouth(group, kind, [y, z]) {
  const dark = candy(0x3a0618, { rough: 0.5, coat: 0.2 });
  const lip = candy(0xd91c4e, { rough: 0.12 });
  const tooth = candy(0xffffff, { rough: 0.1 });
  const m = new THREE.Group();
  m.position.set(0, y, z);
  if (kind === 'wow') {
    add(m, new THREE.SphereGeometry(0.25, 24, 16), dark, 0, 0, 0, 1.2, 1, 0.35);
    add(m, new THREE.TorusGeometry(0.27, 0.065, 12, 32), lip, 0, 0, 0.06, 1.2, 1, 1);
    add(m, roundedBox(0.24, 0.09, 0.05, 0.02), tooth, 0, 0.17, 0.09);
  } else {
    const wide = kind === 'grin' ? 0.62 : 0.52;
    const deep = kind === 'grin' ? 0.62 : kind === 'smile' ? 0.3 : 0.46;
    const inner = add(m, new THREE.CircleGeometry(wide, 36, Math.PI, Math.PI), dark, 0, 0.1, 0.05, 1, deep, 1);
    const teeth = add(m, roundedBox(wide * 1.55, 0.1, 0.06, 0.02), tooth, 0, 0.055, 0.075);
    const tongue = add(m, new THREE.SphereGeometry(0.17, 18, 12), candy(0xff6f8f), 0, 0.1 - wide * deep * 0.66, 0.06, 1.35, deep + 0.15, 0.25);
    const curve = add(m, new THREE.TorusGeometry(wide, 0.06, 12, 40, Math.PI), lip, 0, 0.1, 0.07, 1, deep, 1);
    curve.rotation.z = Math.PI;
    const top = add(m, new THREE.CapsuleGeometry(0.05, wide * 2 - 0.1, 4, 8), lip, 0, 0.11, 0.08);
    top.rotation.z = Math.PI / 2;
    if (kind === 'smirk') m.rotation.z = 0.1;
    for (const part of [inner, teeth, tongue]) part.renderOrder = 1;
  }
  group.add(m);
}

export function buildFace(moodIndex, paint, [y, z], nose) {
  const mood = MOODS[moodIndex] || MOODS[0];
  const group = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, y, z);
  head.rotation.x = -0.22;
  group.add(head);

  add(head, frameGeo, paint, 0, 0, -0.08);
  add(head, screenGeo, candy(0xf4fbff, { rough: 0.03 }), 0, 0, 0.02);

  const eyes = [-1, 1].map((side, i) => {
    const gaze = new THREE.Group();
    gaze.position.set(side * 0.31, -0.07, 0.115);
    add(gaze, irisGeo, candy(mood.iris, { rough: 0.05, emissive: mood.iris, glow: 0.12 }), 0, 0, 0);
    add(gaze, ringGeo, candy(0x0c2244, { rough: 0.2 }), 0, 0, 0.002);
    add(gaze, pupilGeo, candy(0x050308, { rough: 0.02 }), 0, 0, 0.006);
    add(gaze, glintGeo, candy(0xffffff, { emissive: 0xffffff, glow: 1 }), 0.075, 0.085, 0.012);
    add(gaze, glintGeo, candy(0xffffff, { emissive: 0xffffff, glow: 0.8 }), -0.06, -0.06, 0.012, 0.45, 0.45, 1);
    head.add(gaze);
    const lid = add(head, lidGeo, paint, side * 0.36, 0, 0.15);
    lid.rotation.z = side * mood.tilt;
    return { gaze, lid, side, cover: mood.cover[i], now: mood.cover[i] };
  });
  mouth(group, mood.mouth, nose);

  const pose = (eye) => {
    const drop = 0.07 + eye.now * HEIGHT;
    eye.lid.scale.y = drop;
    eye.lid.position.y = HEIGHT / 2 + 0.06 - drop / 2;
  };
  eyes.forEach(pose);

  let blink = 1 + Math.random() * 3;
  let shut = 0;
  let clock = 0;
  // Eyes follow the wheel, narrow on turbo and gunfire, spin when dizzy, and blink.
  group.userData.animate = ({ steer = 0, boosting = false, stun = 0, reload = 0 }, dt) => {
    clock += dt;
    if ((blink -= dt) <= 0) {
      shut = 0.13;
      blink = 2 + Math.random() * 3.5;
    }
    shut -= dt;
    for (const [i, eye] of eyes.entries()) {
      const angry = boosting || reload > 0;
      const target = shut > 0 ? 1 : angry ? Math.max(0.36, eye.cover) : eye.cover;
      eye.now += (target - eye.now) * Math.min(1, dt * 30);
      eye.lid.rotation.z = eye.side * (angry ? 0.28 : mood.tilt);
      pose(eye);
      const x = eye.side * 0.31;
      if (stun > 0) eye.gaze.position.set(x + Math.cos(clock * 16 + i * 3) * 0.11, -0.07 + Math.sin(clock * 16 + i * 3) * 0.11, 0.115);
      else eye.gaze.position.set(x - steer * 0.11, -0.07, 0.115);
    }
  };
  return group;
}
