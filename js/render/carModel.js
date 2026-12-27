import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BODIES, COLORS, DECOR, TOPPERS, WEAPONS, WHEELS } from '../logic/parts.js';
import { buildFace } from './face.js';
import { SPRINKLE_COLORS, candy, canvasTexture, mesh, roundedBox, stripeTexture, swirlTexture } from './materials.js';

const CHOCOLATE = 0x5a2b17;
const CREAM = 0xfff3e0;
const WAFER = 0xe8ad5a;
const LICORICE = 0x1d1018;

const shared = new Map();
function once(key, make) {
  if (!shared.has(key)) shared.set(key, make());
  return shared.get(key);
}
const mapped = (key, texture) => once(key, () => new THREE.MeshPhysicalMaterial({ map: texture(), roughness: 0.2, clearcoat: 1 }));
const rubber = () => candy(LICORICE, { rough: 0.55, coat: 0.3 });
const chrome = () => once('chrome', () => new THREE.MeshStandardMaterial({ color: 0xf4f6ff, metalness: 0.9, roughness: 0.18 }));
const glass = () => once('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.45 }));
const cane = () => mapped('cane', () => stripeTexture('#ffffff', '#e5383b', 6, 1));

// Metallic candy paint for the big body panels.
const paint = (color) => once(`paint${color}`, () => new THREE.MeshPhysicalMaterial({
  color, metalness: 0.35, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6,
}));

function box(g, w, h, d, material, x, y, z, r = 0.1) {
  const m = mesh(roundedBox(w, h, d, Math.min(r, w / 2 - 0.001, d / 2 - 0.001)), material, x, y, z);
  g.add(m);
  return m;
}

function ball(g, r, material, x, y, z) {
  const m = mesh(new THREE.SphereGeometry(r, 16, 12), material, x, y, z);
  g.add(m);
  return m;
}

function tube(g, points, radius, material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2);
  g.add(mesh(new THREE.TubeGeometry(curve, 28, radius, 8), material));
}

// A car body from its side view: `top` is a smooth line of [z, height] from tail to nose.
function profile(g, top, floor, width, material, x = 0, bevel = 0.16) {
  const shape = new THREE.Shape();
  shape.moveTo(top[0][0], floor);
  shape.lineTo(top[0][0], top[0][1]);
  shape.splineThru(top.slice(1).map((p) => new THREE.Vector2(...p)));
  shape.lineTo(top[top.length - 1][0], floor);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 6,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  g.add(mesh(geo, material, x));
}

// A smooth body from cross-sections [z, halfWidth, bottom, top], tail to nose.
function loft(g, sections, material, x = 0, round = 3) {
  const rings = 44;
  const sides = 40;
  const z0 = sections[0][0];
  const z1 = sections[sections.length - 1][0];
  const spline = (z, k) => {
    let i = 0;
    while (i < sections.length - 2 && z > sections[i + 1][0]) i++;
    const a = sections[Math.max(0, i - 1)][k];
    const b = sections[i][k];
    const c = sections[i + 1][k];
    const d = sections[Math.min(sections.length - 1, i + 2)][k];
    const t = (z - sections[i][0]) / (sections[i + 1][0] - sections[i][0]);
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  };
  const pos = [];
  const index = [];
  const lip = Math.min(0.32, (z1 - z0) * 0.18);
  for (let r = 0; r <= rings; r++) {
    // Denser rings at both ends, where the surface curves hardest.
    const z = z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos((r / rings) * Math.PI));
    const edge = Math.max(0, Math.min(1, Math.min(z - z0, z1 - z) / lip));
    const shrink = 0.5 + 0.5 * Math.sqrt(1 - (1 - edge) ** 2);
    const hw = spline(z, 1) * shrink;
    const bottom = spline(z, 2);
    const top = spline(z, 3);
    const mid = (bottom + top) / 2;
    const hh = ((top - bottom) / 2) * shrink;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      pos.push(hw * Math.sign(c) * Math.abs(c) ** (2 / round), mid + hh * Math.sign(sn) * Math.abs(sn) ** (2 / round), z);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < sides; i++) {
      const a = r * sides + i;
      const b = r * sides + ((i + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  for (const [ring, z, flip] of [[0, z0, true], [rings, z1, false]]) {
    const centre = pos.length / 3;
    pos.push(0, (spline(z, 2) + spline(z, 3)) / 2, z);
    for (let i = 0; i < sides; i++) {
      const a = ring * sides + i;
      const b = ring * sides + ((i + 1) % sides);
      index.push(centre, flip ? b : a, flip ? a : b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  g.add(mesh(geo, material, x));
}

// Icing poured over a roof, with drips running down.
function icing(g, color, y, z, rx, rz) {
  const material = candy(color, { rough: 0.18 });
  const cap = mesh(new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2), material, 0, y, z);
  cap.scale.set(rx, 0.26, rz);
  g.add(cap);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const long = 0.08 + ((i * 7) % 5) * 0.07;
    g.add(mesh(new THREE.CapsuleGeometry(0.085, long, 4, 10), material, Math.sin(a) * rx * 0.94, y - long / 2, z + Math.cos(a) * rz * 0.94));
  }
}

// Big round button candies studded along both flanks.
function studs(g, half, y, from, to) {
  for (let i = 0; i < 6; i++) {
    for (const s of [-1, 1]) {
      const stud = ball(g, 0.15, candy(SPRINKLE_COLORS[(i + (s > 0 ? 2 : 0)) % 5], { rough: 0.06 }), s * half, y, from + ((to - from) * i) / 5);
      stud.scale.x = 0.55;
    }
  }
}

// A giant wrapped sweet lying along the car.
function wrapped(g, color, x, y, z) {
  const skin = mapped(`wrap${color}`, () => stripeTexture(`#${color.toString(16).padStart(6, '0')}`, '#ffffff', 4, 2));
  const body = mesh(new THREE.SphereGeometry(0.34, 22, 16), skin, x, y, z);
  body.scale.set(1, 1, 1.45);
  g.add(body);
  for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.27, 0.38, 14, 1, true).rotateX(s * -Math.PI / 2), candy(color, { rough: 0.1 }), x, y, z + s * 0.64));
}

function wing(g, color, width, y, z, postFrom) {
  box(g, width, 0.12, 0.62, paint(color), 0, y, z, 0.06);
  box(g, width, 0.07, 0.24, candy(CREAM), 0, y + 0.16, z - 0.26, 0.03);
  for (const x of [-width / 2, width / 2]) box(g, 0.12, 0.55, 0.8, candy(LICORICE), x, y + 0.02, z, 0.05);
  for (const x of [-width * 0.22, width * 0.22]) box(g, 0.1, y - postFrom, 0.22, chrome(), x, (y + postFrom) / 2, z + 0.08, 0.04);
}

function exhaust(g, x, y, z, length = 0.5) {
  const pipe = mesh(new THREE.CylinderGeometry(0.15, 0.13, length, 14, 1, true).rotateX(Math.PI / 2), chrome(), x, y, z);
  g.add(pipe);
  g.add(mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 16), chrome(), x, y, z - length / 2));
  ball(g, 0.11, candy(0xff7a2f, { emissive: 0xff5a00, glow: 1.4 }), x, y, z - length / 2 + 0.08);
}

function headlights(g, x, y, z, r = 0.17) {
  for (const s of [-1, 1]) {
    ball(g, r, candy(0xfff6c0, { emissive: 0xffe680, glow: 0.9 }), s * x, y, z);
    g.add(mesh(new THREE.TorusGeometry(r, 0.04, 8, 18), chrome(), s * x, y, z + r * 0.6));
  }
}

function plate(g, number, x, y, z) {
  const material = once(`plate${number}`, () => new THREE.MeshBasicMaterial({
    transparent: true,
    map: canvasTexture(128, 128, (c) => {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(64, 64, 60, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#2a0f30';
      c.font = '900 76px system-ui, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(number), 64, 70);
    }),
  }));
  for (const s of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.58), material);
    disc.position.set(s * x, y, z);
    disc.rotation.y = s * Math.PI / 2;
    g.add(disc);
  }
}

/* Each builder returns where things go: front/mid/rear: [halfTrack, z, radius, tyreWidth];
   face, nose, deck: [y, z]; gun: [x, y, z]. */
const BUILDERS = {
  // Open-wheel formula car.
  chocolate(g, color, number) {
    loft(g, [[-1.85, 0.55, 0.42, 1.12], [-1.1, 0.72, 0.36, 1.22], [-0.2, 0.7, 0.34, 1.05], [0.8, 0.52, 0.36, 0.92], [1.7, 0.42, 0.34, 0.8], [2.35, 0.44, 0.3, 0.72]], paint(color));
    for (const s of [-1, 1]) {
      wrapped(g, 0x7b3f20, s * 0.92, 0.62, -0.25);
      box(g, 0.14, 0.4, 0.68, candy(LICORICE), s * 1.6, 0.42, 2.22, 0.06);
      tube(g, [[s * 0.35, 0.62, 1.5], [s * 1.2, 0.58, 1.45]], 0.06, chrome());
    }
    box(g, 3.2, 0.13, 0.55, paint(color), 0, 0.26, 2.2, 0.06);
    wing(g, color, 2.3, 1.72, -2.05, 0.9);
    for (const x of [-0.24, 0.24]) exhaust(g, x, 0.66, -2.0);
    studs(g, 0.7, 0.7, -1.4, 0.3);
    plate(g, number, 0.73, 0.82, -1.0);
    return { front: [1.45, 1.45, 0.6, 0.5], rear: [1.45, -1.3, 0.78, 0.72], face: [1.45, 0.0], nose: [0.55, 2.38], deck: [1.22, -1.05], gun: [1.12, 1.08, 0.25] };
  },
  // Hot rod with a cupcake engine.
  cupcake(g, color, number) {
    loft(g, [[-2.05, 0.82, 0.55, 1.3], [-1.2, 0.98, 0.42, 1.5], [-0.3, 0.88, 0.42, 1.12], [0.6, 0.62, 0.45, 1.0], [2.15, 0.56, 0.42, 0.92]], paint(color));
    for (const z of [0.75, 1.3]) {
      for (const s of [-1, 1]) {
        const x = s * 0.3;
        g.add(mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.24, 14), candy(WAFER, { rough: 0.6 }), x, 1.05, z));
        ball(g, 0.23, candy(s > 0 ? 0xff8fc4 : CREAM, { rough: 0.25 }), x, 1.24, z);
        ball(g, 0.1, candy(0xd90429, { rough: 0.05 }), x, 1.5, z);
        tube(g, [[s * 0.5, 0.86, z], [s * 0.84, 0.72, z - 0.1], [s * 0.9, 0.5, z - 0.55]], 0.09, chrome());
      }
    }
    for (const s of [-1, 1]) {
      tube(g, [[s * 0.9, 0.46, 0.9], [s * 1.02, 0.46, -0.3], [s * 1.02, 0.6, -1.0]], 0.14, cane());
      exhaust(g, s * 0.55, 0.7, -2.2, 0.6);
    }
    studs(g, 0.95, 0.9, -1.8, -0.3);
    plate(g, number, 1.02, 1.12, -1.2);
    return { front: [1.15, 1.6, 0.52, 0.38], rear: [1.42, -1.25, 0.9, 0.8], face: [1.58, -0.2], nose: [0.66, 2.18], deck: [1.5, -1.45], gun: [1.14, 1.25, -0.3] };
  },
  // Rally car built of wafer, with a candy-cane roll cage.
  wafer(g, color, number) {
    loft(g, [[-2.05, 0.9, 0.42, 1.12], [-0.9, 1.0, 0.38, 1.18], [0.4, 0.96, 0.38, 1.08], [1.4, 0.9, 0.4, 0.98], [2.2, 0.82, 0.38, 0.84]], paint(color), 0, 4);
    for (const y of [0.58, 0.76]) box(g, 2.04, 0.08, 3.5, candy(WAFER, { rough: 0.6 }), 0, y, -0.1, 0.06);
    for (const s of [-1, 1]) {
      tube(g, [[s * 0.92, 1.0, 0.3], [s * 0.86, 2.2, -0.35], [s * 0.86, 2.2, -1.05], [s * 0.92, 1.0, -1.6]], 0.09, cane());
      exhaust(g, s * 0.55, 0.55, -2.15);
    }
    for (const z of [-0.35, -1.05]) tube(g, [[-0.86, 2.2, z], [0.86, 2.2, z]], 0.09, cane());
    for (const x of [-0.6, -0.2, 0.2, 0.6]) ball(g, 0.16, candy(0xfff6c0, { emissive: 0xffe680, glow: 1 }), x, 2.36, -0.35);
    wing(g, color, 2.2, 1.6, -2.05, 1.05);
    studs(g, 0.99, 0.95, -1.5, 1.4);
    plate(g, number, 1.04, 0.8, -0.2);
    return { front: [1.22, 1.4, 0.68, 0.52], rear: [1.24, -1.35, 0.68, 0.56], face: [1.52, 0.2], nose: [0.6, 2.23], deck: [1.15, -1.45], gun: [1.14, 1.25, 0.0] };
  },
  // Bubbly glossy sports car.
  gum(g, color, number) {
    loft(g, [[-2.15, 0.78, 0.42, 1.08], [-1.3, 1.04, 0.34, 1.22], [-0.3, 0.9, 0.34, 1.0], [0.8, 0.9, 0.34, 1.02], [1.5, 0.98, 0.34, 1.02], [2.35, 0.72, 0.34, 0.78]], paint(color), 0, 2.6);
    loft(g, [[-1.6, 0.4, 1.0, 1.3], [-0.9, 0.68, 0.9, 1.85], [-0.2, 0.66, 0.9, 1.7], [0.1, 0.55, 0.9, 1.2]], paint(color), 0, 2.2);
    for (const s of [-1, 1]) {
      exhaust(g, s * 0.5, 0.58, -2.22);
      headlights(g, 0.66, 0.92, 2.02, 0.15);
    }
    icing(g, CREAM, 1.74, -0.75, 0.6, 0.62);
    wing(g, color, 2.2, 1.55, -2.05, 1.05);
    studs(g, 1.0, 0.7, -1.6, 1.5);
    plate(g, number, 1.06, 0.88, -0.4);
    return { front: [1.24, 1.35, 0.64, 0.48], rear: [1.28, -1.3, 0.72, 0.62], face: [1.45, 0.25], nose: [0.55, 2.38], deck: [1.22, -1.5], gun: [1.14, 1.2, 0.2] };
  },
  // Tube-frame buggy with a see-through jelly body.
  jelly(g, color, number) {
    const jello = once(`jelly${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.84, emissive: color, emissiveIntensity: 0.16 }));
    box(g, 1.5, 0.24, 3.6, candy(LICORICE), 0, 0.64, 0, 0.1);
    loft(g, [[0.2, 0.74, 0.68, 1.3], [1.1, 0.8, 0.68, 1.2], [2.15, 0.6, 0.68, 0.98]], jello, 0, 2.4);
    loft(g, [[-1.95, 0.6, 0.68, 1.15], [-1.3, 0.85, 0.68, 1.55], [-0.5, 0.78, 0.68, 1.2]], jello, 0, 2.4);
    for (const [x, y, z, c] of [[-0.3, 0.95, 1.1, 0xff4f6a], [0.25, 0.92, 0.7, 0xffd23f], [0, 1.1, -1.35, 0xffffff], [0.35, 0.95, -0.95, 0x8a4fff]]) ball(g, 0.19, candy(c), x, y, z);
    for (const s of [-1, 1]) {
      tube(g, [[s * 0.82, 0.7, 0.9], [s * 0.84, 2.1, 0.05], [s * 0.84, 2.15, -0.9], [s * 0.76, 0.8, -1.8]], 0.1, candy(CREAM));
      for (const z of [1.35, -1.3]) tube(g, [[s * 0.55, 1.15, z * 0.85], [s * 1.15, 0.78, z]], 0.11, candy(0xffd23f));
      exhaust(g, s * 0.38, 0.95, -2.05);
    }
    tube(g, [[-0.84, 2.13, -0.4], [0.84, 2.13, -0.4]], 0.09, candy(CREAM));
    for (const x of [-0.45, 0, 0.45]) ball(g, 0.18, candy(0xfff6c0, { emissive: 0xffe680, glow: 1 }), x, 2.32, -0.4);
    plate(g, number, 0.88, 1.0, -1.2);
    return { front: [1.38, 1.4, 0.8, 0.56], rear: [1.4, -1.3, 0.86, 0.68], face: [1.55, 0.2], nose: [0.8, 2.18], deck: [1.5, -1.35], gun: [1.12, 1.35, -0.1] };
  },
  // Low, wide endurance prototype with swollen fenders.
  licorice(g, color, number) {
    loft(g, [[-2.3, 0.7, 0.34, 0.86], [-1.0, 0.8, 0.3, 0.9], [0.6, 0.78, 0.3, 0.82], [2.45, 0.66, 0.28, 0.64]], candy(LICORICE, { rough: 0.15 }));
    for (const s of [-1, 1]) {
      loft(g, [[-2.3, 0.3, 0.45, 0.95], [-1.45, 0.42, 0.4, 1.4], [-0.4, 0.34, 0.34, 0.86], [0.6, 0.34, 0.34, 0.92], [1.4, 0.42, 0.34, 1.24], [2.42, 0.28, 0.3, 0.66]], paint(color), s * 1.02, 2.4);
      headlights(g, 1.02, 0.72, 2.32, 0.15);
      exhaust(g, s * 0.4, 0.58, -2.38);
    }
    loft(g, [[-2.1, 0.12, 0.8, 1.2], [-1.3, 0.2, 0.8, 1.85], [-0.6, 0.16, 0.8, 1.25]], paint(color), 0, 2.2);
    box(g, 2.9, 0.1, 0.42, paint(color), 0, 0.26, 2.28, 0.05);
    wing(g, color, 2.9, 1.62, -2.2, 0.9);
    studs(g, 1.42, 0.62, -1.0, 0.8);
    plate(g, number, 1.47, 0.95, -0.2);
    return { front: [1.2, 1.4, 0.58, 0.48], rear: [1.2, -1.45, 0.66, 0.62], face: [1.3, 0.1], nose: [0.46, 2.48], deck: [1.0, -0.8], gun: [1.05, 1.42, -0.05] };
  },
  // Long-hood muscle car with a blower sticking out.
  muscle(g, color, number) {
    loft(g, [[-2.3, 0.9, 0.55, 1.3], [-1.3, 1.08, 0.42, 1.38], [-0.3, 0.96, 0.42, 1.12], [1.0, 0.96, 0.45, 1.14], [2.45, 0.92, 0.4, 1.02]], paint(color), 0, 4);
    for (const x of [-0.3, 0.3]) box(g, 0.26, 0.05, 1.5, candy(CREAM), x, 1.15, 1.45, 0.02);
    box(g, 0.86, 0.4, 0.9, chrome(), 0, 1.3, 1.35, 0.14);
    box(g, 0.66, 0.32, 0.5, candy(LICORICE), 0, 1.62, 1.35, 0.12);
    for (const x of [-0.22, 0.22]) ball(g, 0.17, candy(0xd90429, { rough: 0.04 }), x, 1.88, 1.35);
    for (const s of [-1, 1]) {
      for (const z of [0.7, 0.3, -0.1]) tube(g, [[s * 0.9, 0.95, z], [s * 1.25, 0.82, z - 0.05], [s * 1.25, 0.55, z - 0.6]], 0.1, chrome());
      exhaust(g, s * 0.7, 0.6, -2.42, 0.55);
    }
    headlights(g, 0.72, 0.95, 2.42, 0.18);
    wing(g, color, 2.3, 1.78, -2.1, 1.3);
    studs(g, 1.06, 1.1, -2.0, -0.4);
    plate(g, number, 1.12, 0.82, -0.9);
    return { front: [1.26, 1.55, 0.6, 0.52], rear: [1.38, -1.35, 0.86, 0.84], face: [1.56, -0.35], nose: [0.66, 2.48], deck: [1.38, -1.55], gun: [1.18, 1.3, 0.2] };
  },
  // Lifted monster truck on giant wheels.
  monster(g, color, number) {
    loft(g, [[-1.95, 0.82, 1.45, 2.2], [-1.0, 1.0, 1.32, 2.35], [0.3, 0.94, 1.32, 2.12], [2.1, 0.86, 1.35, 2.02]], paint(color), 0, 3.4);
    box(g, 1.2, 0.3, 3.0, candy(LICORICE), 0, 1.15, 0, 0.1);
    for (const s of [-1, 1]) {
      for (const z of [1.45, -1.4]) {
        tube(g, [[s * 0.4, 1.4, z * 0.6], [s * 1.0, 1.1, z]], 0.14, candy(0xffd23f));
        g.add(mesh(new THREE.TorusGeometry(1.2, 0.24, 12, 28, Math.PI).rotateY(Math.PI / 2), candy(0xff6fae), s * 1.02, 1.15, z));
      }
      exhaust(g, s * 0.7, 2.45, -1.9, 0.5);
    }
    headlights(g, 0.66, 1.9, 2.08, 0.19);
    icing(g, 0xff8fc4, 2.3, -1.15, 0.8, 0.7);
    studs(g, 0.98, 1.85, -0.9, 0.9);
    plate(g, number, 1.04, 1.7, -1.3);
    return { front: [1.62, 1.45, 1.15, 0.84], rear: [1.62, -1.4, 1.15, 0.84], face: [2.55, 0.1], nose: [1.62, 2.13], deck: [2.45, -1.15], gun: [1.14, 2.3, 0.5] };
  },
  // Ice-cream van with a giant cone on the roof.
  icecream(g, color, number) {
    loft(g, [[-2.15, 0.88, 0.5, 2.35], [-1.2, 1.02, 0.45, 2.55], [-0.2, 0.96, 0.45, 2.4], [0.1, 0.9, 0.45, 1.4]], paint(color), 0, 4);
    loft(g, [[-0.1, 0.92, 0.45, 1.4], [1.3, 0.94, 0.45, 1.3], [2.25, 0.82, 0.45, 1.05]], paint(color), 0, 3);
    icing(g, CREAM, 2.5, -1.15, 0.92, 0.92);
    for (const s of [-1, 1]) {
      box(g, 0.08, 0.6, 1.2, glass(), s * 1.0, 1.85, -1.0, 0.02);
      box(g, 0.34, 0.1, 1.4, cane(), s * 1.1, 2.22, -1.0, 0.05);
      exhaust(g, s * 0.6, 0.6, -2.3);
    }
    g.add(mesh(new THREE.ConeGeometry(0.5, 1.1, 20).rotateX(Math.PI), mapped('waffle', () => stripeTexture('#e8ad5a', '#b9772f', 8, 5)), 0, 3.25, -1.3));
    ball(g, 0.64, candy(0xff8fc4, { rough: 0.3 }), 0, 3.98, -1.3);
    ball(g, 0.5, candy(0xaef0d1, { rough: 0.3 }), 0, 4.6, -1.3);
    ball(g, 0.19, candy(0xd90429, { rough: 0.04 }), 0, 5.15, -1.3);
    headlights(g, 0.66, 0.95, 2.15, 0.19);
    studs(g, 1.02, 1.0, -1.8, 1.5);
    plate(g, number, 1.06, 1.5, -1.85);
    return { front: [1.18, 1.45, 0.64, 0.5], rear: [1.18, -1.35, 0.72, 0.58], face: [1.82, 0.28], nose: [0.72, 2.28], deck: [2.65, -0.45], gun: [1.14, 1.5, 0.6] };
  },
  // Soda-bottle rocket.
  rocket(g, color, number) {
    loft(g, [[-2.2, 0.42, 0.55, 1.35], [-1.4, 0.78, 0.3, 1.6], [0.4, 0.74, 0.34, 1.45], [1.6, 0.56, 0.45, 1.25], [2.35, 0.46, 0.45, 1.15]], paint(color), 0, 2);
    g.add(mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.7, 30, 1, true).rotateX(Math.PI / 2), cane(), 0, 0.95, -0.7));
    g.add(mesh(new THREE.ConeGeometry(0.3, 0.75, 20).rotateX(Math.PI / 2), candy(0xd90429, { rough: 0.04 }), 0, 1.12, 2.5));
    g.add(mesh(new THREE.CylinderGeometry(0.45, 0.72, 0.75, 24, 1, true).rotateX(Math.PI / 2), chrome(), 0, 0.95, -2.35));
    ball(g, 0.42, candy(0xff7a2f, { emissive: 0xff5a00, glow: 1.8 }), 0, 0.95, -2.4);
    for (const s of [-1, 1]) {
      wrapped(g, 0xff3d7f, s * 0.98, 0.95, -1.0);
      tube(g, [[s * 0.5, 0.75, 1.4], [s * 1.0, 0.6, 1.5]], 0.08, chrome());
    }
    box(g, 0.12, 1.1, 0.85, paint(color), 0, 1.95, -1.75, 0.05);
    studs(g, 0.76, 0.95, -0.1, 1.2);
    plate(g, number, 0.84, 1.15, 0.2);
    return { front: [1.18, 1.5, 0.54, 0.36], rear: [1.18, -1.2, 0.76, 0.62], face: [1.72, 0.1], nose: [0.68, 2.3], deck: [1.55, -1.15], gun: [1.08, 1.45, 0.3] };
  },
  // Six-wheeled marshmallow tank.
  tank(g, color, number) {
    loft(g, [[-2.2, 1.0, 0.55, 1.45], [-1.0, 1.14, 0.45, 1.55], [1.0, 1.14, 0.45, 1.45], [2.2, 1.0, 0.5, 1.3]], candy(0xfff3f8, { rough: 0.45 }), 0, 4);
    box(g, 2.36, 0.24, 4.0, paint(color), 0, 0.98, 0, 0.35);
    for (const s of [-1, 1]) {
      for (const z of [-1.5, -0.85]) g.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.55, 18), candy(z < -1 ? 0xffc2dc : CREAM, { rough: 0.55 }), s * 0.72, 1.8, z));
      exhaust(g, s * 0.75, 1.0, -2.35, 0.6);
      box(g, 0.24, 0.55, 3.2, paint(color), s * 1.22, 1.3, 0, 0.1);
    }
    headlights(g, 0.78, 1.14, 2.18, 0.2);
    studs(g, 1.36, 1.32, -1.3, 1.3);
    plate(g, number, 1.38, 1.05, -0.2);
    return { front: [1.44, 1.55, 0.62, 0.62], mid: [1.44, 0.05, 0.62, 0.62], rear: [1.44, -1.45, 0.62, 0.62], face: [1.88, 0.15], nose: [0.82, 2.23], deck: [1.55, -1.6], gun: [1.22, 1.75, 0.3] };
  },
};

// Candy blasters on both flanks; the shape says which weapon the car carries.
function weapon(g, kind, [x, y, z]) {
  for (const s of [-1, 1]) {
    const at = s * x;
    box(g, 0.3, 0.26, 0.7, candy(LICORICE), at, y, z, 0.1);
    if (kind === 'gumgun') {
      for (const [dx, dy] of [[-0.08, 0.06], [0.08, 0.06], [0, -0.08]]) {
        g.add(mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.0, 10).rotateX(Math.PI / 2), chrome(), at + dx, y + dy, z + 0.75));
      }
      ball(g, 0.27, candy(0xff4fd0, { rough: 0.05 }), at, y + 0.3, z - 0.15);
    } else if (kind === 'jawbreaker') {
      g.add(mesh(new THREE.CylinderGeometry(0.24, 0.19, 1.1, 18, 1, true).rotateX(Math.PI / 2), cane(), at, y, z + 0.8));
      g.add(mesh(new THREE.TorusGeometry(0.24, 0.06, 10, 20), chrome(), at, y, z + 1.35));
      ball(g, 0.19, candy(0x2ec5ff, { emissive: 0x2ec5ff, glow: 0.6 }), at, y, z + 1.3);
    } else if (kind === 'popcorn') {
      g.add(mesh(new THREE.CylinderGeometry(0.34, 0.12, 0.8, 16, 1, true).rotateX(Math.PI / 2), mapped('popbox', () => stripeTexture('#ffffff', '#e5383b', 8, 1)), at, y, z + 0.7));
      for (const [dx, dy] of [[-0.12, 0.08], [0.12, 0.1], [0, -0.1], [0, 0.18]]) ball(g, 0.12, candy(0xfff0b0, { rough: 0.6, coat: 0 }), at + dx, y + dy, z + 1.1);
    } else {
      g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8).rotateX(Math.PI / 2), candy(CREAM), at, y + 0.2, z + 0.4));
      g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 22).rotateX(Math.PI / 2), mapped('lolly', () => swirlTexture('#ffd23f', '#ff4f9a')), at, y + 0.2, z + 1.05));
      g.add(mesh(new THREE.ConeGeometry(0.14, 0.3, 12).rotateX(-Math.PI / 2), candy(0xff7a2f, { emissive: 0xff5a00, glow: 1 }), at, y + 0.2, z - 0.3));
    }
  }
}

// Sweets piled onto the car. `deck` is the flat spot behind the eyes.
function decorate(g, kind, [y, z], side) {
  if (kind === 'gummies') {
    for (const [x, c] of [[-0.5, 0x3ddc97], [0.5, 0xff4f6a]]) {
      const fur = candy(c, { rough: 0.15 });
      g.add(mesh(new THREE.CapsuleGeometry(0.22, 0.2, 4, 10), fur, x, y + 0.3, z));
      ball(g, 0.23, fur, x, y + 0.75, z);
      for (const e of [-0.16, 0.16]) ball(g, 0.09, fur, x + e, y + 0.96, z);
      for (const e of [-0.08, 0.08]) ball(g, 0.035, candy(LICORICE), x + e, y + 0.8, z + 0.21);
    }
  } else if (kind === 'donuts') {
    [0xff6fae, 0x7b3f20, 0x7ad7ff].forEach((c, i) => {
      const ring = mesh(new THREE.TorusGeometry(0.42 - i * 0.07, 0.17 - i * 0.02, 12, 24).rotateX(Math.PI / 2), candy(c), 0, y + 0.18 + i * 0.3, z - 0.1);
      ring.rotation.z = (i - 1) * 0.12;
      g.add(ring);
    });
  } else if (kind === 'lollies') {
    [-0.6, 0, 0.6].forEach((x, i) => {
      tube(g, [[x * 0.4, y, z], [x, y + 1.0 + (i === 1 ? 0.3 : 0), z - 0.35]], 0.05, candy(CREAM));
      const head = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 22).rotateX(Math.PI / 2), mapped(`lollyd${i}`, () => swirlTexture(['#ff4f9a', '#3ddc97', '#8a4fff'][i], '#ffffff')), x, y + 1.15 + (i === 1 ? 0.3 : 0), z - 0.4);
      g.add(head);
    });
  } else if (kind === 'scoops') {
    [[-0.34, 0.25, 0xff9ecb], [0.34, 0.25, 0xaef0d1], [0, 0.68, 0x7b3f20]].forEach(([x, dy, c]) => ball(g, 0.38, candy(c, { rough: 0.45 }), x, y + dy, z));
    ball(g, 0.13, candy(0xd90429, { rough: 0.05 }), 0, y + 1.13, z);
  } else if (kind === 'marsh') {
    [[-0.45, 0.2, 0], [0.1, 0.2, -0.2], [0.5, 0.2, 0.15], [-0.1, 0.55, 0.05], [0.3, 0.55, -0.1]].forEach(([x, dy, dz], i) => {
      const m = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 16), candy(i % 2 ? 0xffc2dc : CREAM, { rough: 0.6, coat: 0.1 }), x, y + dy, z + dz);
      m.rotation.set((i % 3) * 0.3, i, (i % 2) * 0.35);
      g.add(m);
    });
  } else if (kind === 'spikes') {
    // Candy-corn thorns down both flanks and along the tail.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const spike = mesh(new THREE.ConeGeometry(0.17, 0.62, 10), candy(i % 2 ? 0xff7a2f : 0xffd23f), s * side, y - 0.35, z + i * 0.55 - 0.2);
        spike.rotation.z = -s * 1.15;
        g.add(spike);
      }
    }
    for (const x of [-0.5, 0, 0.5]) {
      const spike = mesh(new THREE.ConeGeometry(0.18, 0.75, 10), candy(0xffffff), x, y + 0.3, z - 0.2);
      spike.rotation.x = -0.45;
      g.add(spike);
    }
  }
}

// Licorice tyre with a candy hub that matches the chosen wheel type.
function wheel(kind, radius, width) {
  const g = new THREE.Group();
  const edge = Math.min(width * 0.32, radius * 0.3);
  g.add(mesh(new THREE.CylinderGeometry(radius, radius, width - edge * 2, 28, 1, true).rotateZ(Math.PI / 2), rubber()));
  for (const s of [-1, 1]) {
    const x = s * (width / 2 - edge);
    g.add(mesh(new THREE.TorusGeometry(radius - edge, edge, 10, 28).rotateY(Math.PI / 2), rubber(), x));
    const face = s * (width / 2 - edge * 0.4);
    const rim = radius * 0.64;
    const disc = (material, r, offset) => g.add(mesh(new THREE.CylinderGeometry(r, r, 0.08, 24).rotateZ(Math.PI / 2), material, face + s * offset));
    if (kind === 'donut') {
      disc(candy(CREAM), rim, 0);
      g.add(mesh(new THREE.TorusGeometry(rim * 0.66, rim * 0.28, 10, 24).rotateY(Math.PI / 2), candy(0xff6fae), face + s * 0.05));
    } else if (kind === 'lollipop') {
      disc(mapped('lolly', () => swirlTexture('#ffd23f', '#ff4f9a')), rim, 0.02);
    } else if (kind === 'mint') {
      disc(mapped('mint', () => swirlTexture('#ffffff', '#e5383b')), rim, 0.02);
    } else {
      disc(candy(WAFER, { rough: 0.6 }), rim, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ball(g, rim * 0.14, candy(CHOCOLATE), face + s * 0.05, Math.sin(a) * rim * 0.62, Math.cos(a) * rim * 0.62);
      }
    }
    ball(g, rim * 0.2, chrome(), face + s * 0.07, 0, 0);
  }
  return g;
}

function topper(g, kind, [y, z]) {
  if (kind === 'cherry') {
    ball(g, 0.34, candy(0xd90429, { rough: 0.08 }), 0, y + 0.3, z);
    tube(g, [[0, y + 0.6, z], [0.08, y + 0.95, z - 0.08], [0.24, y + 1.1, z - 0.18]], 0.035, candy(0x3a7d2c));
  } else if (kind === 'cream') {
    for (let i = 0; i < 4; i++) {
      const ring = mesh(new THREE.TorusGeometry(0.36 - i * 0.08, 0.15 - i * 0.02, 10, 22), candy(CREAM, { rough: 0.45 }), 0, y + 0.1 + i * 0.17, z);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
    }
    g.add(mesh(new THREE.ConeGeometry(0.11, 0.34, 12), candy(CREAM), 0, y + 0.86, z));
  } else if (kind === 'cane') {
    tube(g, [[0, y, z], [0, y + 1.1, z], [0, y + 1.45, z - 0.15], [0, y + 1.35, z - 0.45], [0, y + 1.1, z - 0.5]], 0.09, cane());
  }
}

// One mesh per material, so a full grid stays cheap to draw.
function bake(group) {
  group.updateMatrixWorld(true);
  const byMaterial = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const source = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    source.applyMatrix4(o.matrixWorld);
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) geo.setAttribute(name, source.getAttribute(name));
    if (!byMaterial.has(o.material)) byMaterial.set(o.material, []);
    byMaterial.get(o.material).push(geo);
    source.dispose();
    o.geometry.dispose();
  });
  const out = new THREE.Group();
  for (const [material, list] of byMaterial) {
    out.add(mesh(mergeGeometries(list), material));
    list.forEach((geo) => geo.dispose());
  }
  return out;
}

const blobGeometry = new THREE.PlaneGeometry(4.6, 6.2).rotateX(-Math.PI / 2);

export function buildCar(look, number = 1) {
  const group = new THREE.Group();
  const parts = new THREE.Group();
  const color = COLORS[look.color];
  const spec = BUILDERS[BODIES[look.body].id](parts, color, number);
  const decor = DECOR[look.decor].id;
  // The topper sits further back when sweets take the deck.
  topper(parts, TOPPERS[look.topper].id, decor === 'none' ? spec.deck : [spec.deck[0], spec.deck[1] - 0.55]);
  // Sweets are oversized on purpose, so they read from the chase camera.
  const sweets = new THREE.Group();
  sweets.scale.setScalar(1.35);
  sweets.position.set(0, spec.deck[0], spec.deck[1]);
  decorate(sweets, decor, [0, 0], (spec.gun[0] - 0.05) / 1.35);
  parts.add(sweets);
  weapon(parts, WEAPONS[look.weapon].id, spec.gun);
  if (look.sprinkles) {
    const geo = new THREE.CapsuleGeometry(0.03, 0.14, 2, 6);
    for (let i = 0; i < 40; i++) {
      const s = mesh(geo.clone(), candy(SPRINKLE_COLORS[i % SPRINKLE_COLORS.length]),
        ((i * 0.618) % 1 - 0.5) * 1.3, spec.deck[0] + 0.02, spec.deck[1] + ((i * 0.381) % 1 - 0.5) * 0.8);
      s.rotation.set(Math.PI / 2, 0, i * 2.4);
      parts.add(s);
    }
  }
  const chassis = bake(parts);
  group.add(chassis);
  // Not baked: the eyes move. It rides on the chassis so it leans with the body.
  const face = buildFace(look.face, paint(color), spec.face, spec.nose);
  chassis.add(face);

  const wheels = [];
  const axles = [[true, spec.front], [false, spec.rear], ...(spec.mid ? [[false, spec.mid]] : [])];
  for (const [front, [half, z, radius, width]] of axles) {
    const template = bake(wheel(WHEELS[look.wheels].id, radius, width));
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * half, radius, z);
      const spin = s === 1 ? template : template.clone();
      pivot.add(spin);
      group.add(pivot);
      wheels.push({ pivot, spin, front, radius });
    }
    group.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, half * 2, 8).rotateZ(Math.PI / 2), chrome(), 0, radius, z));
  }
  // Soft contact shadow grounds the car even where real shadows are off.
  const blob = new THREE.Mesh(blobGeometry, once('blob', () => new THREE.MeshBasicMaterial({
    map: canvasTexture(128, 128, (c) => {
      const grad = c.createRadialGradient(64, 64, 8, 64, 64, 64);
      grad.addColorStop(0, 'rgba(40,5,30,.62)');
      grad.addColorStop(0.65, 'rgba(40,5,30,.34)');
      grad.addColorStop(1, 'rgba(40,5,30,0)');
      c.fillStyle = grad;
      c.fillRect(0, 0, 128, 128);
    }),
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  })));
  blob.userData.shared = true;
  blob.position.y = 0.09;
  group.add(blob);
  group.userData = { wheels, chassis, face, blob, gun: spec.gun };
  return group;
}

// Frees per-car geometry; materials are shared and stay cached.
// Eye geometries are module-level too: disposing them only makes three.js upload them again.
export function disposeCar(model) {
  model.traverse((o) => {
    if (!o.userData.shared) o.geometry?.dispose();
  });
}

export function animateCar(model, state, dt) {
  const { speed = 0, steer = 0, drifting = false } = state;
  const { wheels, chassis, face } = model.userData;
  face.userData.animate(state, dt);
  for (const w of wheels) {
    w.spin.rotation.x += (speed / w.radius) * dt;
    if (w.front) w.pivot.rotation.y += (-steer * 0.4 - w.pivot.rotation.y) * Math.min(1, dt * 12);
  }
  const lean = steer * Math.min(1, speed / 30) * (drifting ? 0.09 : 0.045);
  chassis.rotation.z += (lean - chassis.rotation.z) * Math.min(1, dt * 8);
}
