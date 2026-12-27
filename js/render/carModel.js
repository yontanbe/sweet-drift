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

/* Each builder returns where the wheels, driver and topper go:
   front/rear: [halfTrack, z, radius, tyreWidth]; seat/deck: [y, z]. */
const BUILDERS = {
  // Open-wheel formula car.
  chocolate(g, color, number) {
    profile(g, [[-1.8, 0.95], [-1.1, 1.3], [-0.75, 1.42], [-0.5, 0.95], [0.3, 0.92], [1.2, 0.78], [2.45, 0.55]], 0.36, 0.86, paint(color));
    for (const s of [-1, 1]) {
      profile(g, [[-1.35, 0.72], [-0.7, 0.95], [0.3, 0.88], [0.75, 0.6]], 0.34, 0.6, paint(color), s * 0.68);
      for (const z of [-0.75, -0.25, 0.25]) box(g, 0.34, 0.12, 0.36, candy(CHOCOLATE), s * 0.7, 0.98, z, 0.05);
      box(g, 0.12, 0.34, 0.62, candy(LICORICE), s * 1.55, 0.42, 2.3, 0.04);
      tube(g, [[s * 0.35, 0.65, 1.5], [s * 1.15, 0.58, 1.45]], 0.05, chrome());
      tube(g, [[s * 0.35, 0.72, -1.25], [s * 1.1, 0.68, -1.3]], 0.06, chrome());
    }
    box(g, 3.1, 0.1, 0.55, paint(color), 0, 0.3, 2.32, 0.05);
    box(g, 2.7, 0.08, 0.26, candy(CREAM), 0, 0.45, 2.18, 0.03);
    box(g, 0.2, 0.06, 1.9, candy(CREAM), 0, 0.93, 0.95, 0.03).rotation.x = 0.1;
    wing(g, color, 2.2, 1.68, -2.0, 0.8);
    exhaust(g, -0.2, 0.62, -1.95);
    exhaust(g, 0.2, 0.62, -1.95);
    plate(g, number, 1.0, 0.64, -0.3);
    return { front: [1.42, 1.45, 0.58, 0.48], rear: [1.4, -1.3, 0.74, 0.68], seat: [0.62, -0.2], nose: [0.55, 2.5], gun: [1.02, 1.05, 0.1], deck: [1.3, -1.15] };
  },
  // Hot rod with an exposed candy engine.
  cupcake(g, color, number) {
    profile(g, [[-2.0, 1.1], [-1.5, 1.45], [-0.95, 1.2], [-0.5, 1.02], [0.2, 0.98]], 0.45, 1.7, paint(color));
    profile(g, [[0.1, 0.98], [1.0, 0.94], [1.9, 0.86], [2.15, 0.7]], 0.45, 0.95, paint(color));
    for (const z of [0.55, 0.95, 1.35]) {
      for (const s of [-1, 1]) {
        ball(g, 0.19, candy(CREAM), s * 0.24, 1.04, z);
        ball(g, 0.09, candy(0xd90429), s * 0.24, 1.24, z);
        tube(g, [[s * 0.42, 0.86, z], [s * 0.72, 0.72, z - 0.1], [s * 0.76, 0.5, z - 0.55]], 0.08, chrome());
      }
    }
    for (const s of [-1, 1]) {
      tube(g, [[s * 0.82, 0.48, 0.9], [s * 0.95, 0.46, -0.3], [s * 0.95, 0.55, -1.0]], 0.13, cane());
      exhaust(g, s * 0.62, 0.66, -2.1, 0.6);
    }
    box(g, 1.05, 0.7, 0.14, chrome(), 0, 0.72, 2.2, 0.06);
    for (let x = -0.36; x <= 0.37; x += 0.18) box(g, 0.07, 0.6, 0.08, candy(LICORICE), x, 0.72, 2.28, 0.02);
    headlights(g, 0.72, 0.8, 1.95, 0.2);
    plate(g, number, 0.87, 0.85, -0.9);
    return { front: [1.15, 1.6, 0.5, 0.36], rear: [1.38, -1.25, 0.86, 0.76], seat: [0.72, -0.55], nose: [0.66, 2.34], gun: [1.1, 1.25, -0.4], deck: [1.4, -1.6] };
  },
  // Rally car built of wafer layers, with a roll cage.
  wafer(g, color, number) {
    profile(g, [[-2.05, 0.95], [-1.2, 1.08], [0.2, 1.02], [0.9, 0.98], [1.7, 0.86], [2.2, 0.62]], 0.4, 1.9, paint(color));
    for (const y of [0.55, 0.72]) box(g, 1.96, 0.07, 3.9, candy(WAFER, { rough: 0.6 }), 0, y, -0.02, 0.06);
    box(g, 0.34, 0.05, 1.3, candy(CREAM), -0.28, 1.06, 1.1, 0.02).rotation.x = 0.07;
    box(g, 0.34, 0.05, 1.3, candy(CREAM), 0.28, 1.06, 1.1, 0.02).rotation.x = 0.07;
    box(g, 0.66, 0.22, 0.7, candy(WAFER, { rough: 0.6 }), 0, 1.08, 1.05, 0.1);
    for (const s of [-1, 1]) {
      tube(g, [[s * 0.8, 1.0, 0.55], [s * 0.66, 2.05, -0.05], [s * 0.66, 2.05, -0.95], [s * 0.8, 1.0, -1.35]], 0.07, cane());
      box(g, 0.22, 0.3, 0.9, candy(LICORICE), s * 0.95, 0.5, 0.0, 0.08);
      exhaust(g, s * 0.55, 0.5, -2.1);
    }
    tube(g, [[-0.66, 2.05, -0.05], [0.66, 2.05, -0.05]], 0.07, cane());
    tube(g, [[-0.66, 2.05, -0.95], [0.66, 2.05, -0.95]], 0.07, cane());
    box(g, 2.0, 0.24, 0.3, candy(LICORICE), 0, 0.5, 2.22, 0.1);
    for (const x of [-0.6, -0.2, 0.2, 0.6]) ball(g, 0.14, candy(0xfff6c0, { emissive: 0xffe680, glow: 0.9 }), x, 0.82, 2.22);
    wing(g, color, 2.1, 1.55, -1.95, 0.95);
    plate(g, number, 0.97, 0.8, -0.3);
    return { front: [1.2, 1.4, 0.66, 0.5], rear: [1.22, -1.35, 0.66, 0.54], seat: [0.68, -0.45], nose: [0.52, 2.4], gun: [1.12, 1.25, -0.2], deck: [1.05, -1.55] };
  },
  // Sleek glossy sports car.
  gum(g, color, number) {
    profile(g, [[-2.15, 1.05], [-1.5, 1.14], [-0.8, 0.94], [0.2, 0.86], [1.0, 0.84], [1.8, 0.66], [2.35, 0.46]], 0.34, 1.75, paint(color), 0, 0.3);
    for (const s of [-1, 1]) {
      profile(g, [[0.6, 0.6], [1.0, 1.06], [1.45, 1.14], [1.9, 0.9], [2.2, 0.55]], 0.5, 0.5, paint(color), s * 0.92, 0.18);
      profile(g, [[-2.05, 0.8], [-1.75, 1.22], [-1.25, 1.34], [-0.75, 1.1], [-0.5, 0.65]], 0.5, 0.55, paint(color), s * 0.92, 0.18);
      box(g, 0.06, 0.04, 1.0, chrome(), s * 1.12, 0.68, 0.1, 0.02);
      exhaust(g, s * 0.5, 0.55, -2.2);
      ball(g, 0.14, candy(color), s * 1.02, 1.15, 0.62);
    }
    const screen = mesh(new THREE.CylinderGeometry(0.72, 0.82, 0.5, 20, 1, true, -1.1, 2.2), glass(), 0, 1.05, -0.02);
    g.add(screen);
    box(g, 0.26, 0.05, 1.5, candy(CREAM), 0, 0.88, 1.1, 0.02).rotation.x = 0.13;
    box(g, 1.9, 0.08, 0.4, candy(LICORICE), 0, 0.34, 2.25, 0.04);
    headlights(g, 0.66, 0.66, 1.98, 0.15);
    wing(g, color, 2.15, 1.48, -1.98, 1.05);
    plate(g, number, 1.2, 0.76, -0.1);
    return { front: [1.22, 1.35, 0.62, 0.46], rear: [1.25, -1.3, 0.7, 0.6], seat: [0.55, -0.45], nose: [0.56, 2.38], gun: [1.1, 1.2, -0.3], deck: [1.15, -1.45] };
  },
  // Tube-frame buggy with jelly panels.
  jelly(g, color, number) {
    const jello = once(`jelly${color}`, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.82, emissive: color, emissiveIntensity: 0.12 }));
    box(g, 1.5, 0.22, 3.4, candy(LICORICE), 0, 0.62, 0, 0.1);
    profile(g, [[0.55, 1.2], [1.1, 1.14], [1.75, 0.96], [2.0, 0.78]], 0.62, 1.4, jello, 0, 0.22);
    profile(g, [[-1.85, 1.0], [-1.6, 1.3], [-0.95, 1.28], [-0.75, 0.9]], 0.62, 1.5, jello, 0, 0.22);
    for (const s of [-1, 1]) {
      box(g, 0.28, 0.42, 1.3, jello, s * 0.74, 0.92, -0.1, 0.12);
      tube(g, [[s * 0.72, 0.7, 0.95], [s * 0.68, 1.9, 0.3], [s * 0.68, 2.0, -0.85], [s * 0.7, 0.8, -1.7]], 0.09, candy(CREAM));
      tube(g, [[s * 0.7, 0.66, 1.9], [s * 0.82, 0.66, 2.2], [0, 0.66, 2.3]], 0.08, chrome());
      // Coil-over suspension.
      for (const z of [1.35, -1.3]) tube(g, [[s * 0.55, 1.15, z * 0.85], [s * 1.15, 0.75, z]], 0.09, candy(0xffd23f));
      exhaust(g, s * 0.38, 0.95, -1.95);
    }
    tube(g, [[-0.68, 1.97, -0.3], [0.68, 1.97, -0.3]], 0.08, candy(CREAM));
    for (const x of [-0.38, 0, 0.38]) ball(g, 0.15, candy(0xfff6c0, { emissive: 0xffe680, glow: 0.9 }), x, 2.14, -0.3);
    headlights(g, 0.45, 0.98, 1.85, 0.13);
    plate(g, number, 0.9, 0.95, -0.1);
    return { front: [1.35, 1.4, 0.76, 0.54], rear: [1.38, -1.3, 0.82, 0.66], seat: [0.75, -0.25], nose: [0.72, 2.36], gun: [1.05, 1.3, -0.1], deck: [1.32, -1.35] };
  },
  // Low, wide endurance prototype.
  licorice(g, color, number) {
    profile(g, [[-2.3, 0.82], [-1.2, 0.86], [0.2, 0.72], [1.4, 0.62], [2.45, 0.42]], 0.3, 1.6, candy(LICORICE), 0, 0.2);
    for (const s of [-1, 1]) {
      profile(g, [[-2.3, 0.86], [-1.7, 1.2], [-1.15, 1.26], [-0.55, 0.86], [0.3, 0.7], [0.95, 1.02], [1.45, 1.1], [1.95, 0.84], [2.4, 0.46]], 0.3, 0.62, paint(color), s * 1.06, 0.2);
      box(g, 0.05, 0.06, 2.6, candy(CREAM), s * 1.39, 0.52, -0.1, 0.02);
      headlights(g, 1.06, 0.66, 2.22, 0.13);
      exhaust(g, s * 0.4, 0.55, -2.35);
    }
    profile(g, [[-2.1, 0.9], [-1.5, 1.45], [-0.95, 1.6], [-0.65, 0.95]], 0.7, 0.3, paint(color), 0, 0.08);
    box(g, 2.9, 0.08, 0.4, candy(color), 0, 0.3, 2.3, 0.04);
    wing(g, color, 2.9, 1.5, -2.1, 0.9);
    plate(g, number, 1.4, 0.75, -0.1);
    return { front: [1.15, 1.4, 0.55, 0.46], rear: [1.15, -1.45, 0.64, 0.6], seat: [0.42, -0.2], nose: [0.42, 2.52], gun: [1.12, 1.2, -0.1], deck: [1.3, -1.2] };
  },
  // Long-hood muscle car with a blower sticking out.
  muscle(g, color, number) {
    profile(g, [[-2.25, 1.12], [-1.4, 1.22], [-0.7, 1.0], [0.2, 0.98], [1.6, 1.0], [2.4, 0.9]], 0.42, 1.95, paint(color), 0, 0.14);
    for (const x of [-0.3, 0.3]) box(g, 0.26, 0.04, 1.9, candy(CREAM), x, 1.03, 1.35, 0.02);
    box(g, 0.8, 0.34, 0.95, chrome(), 0, 1.18, 1.35, 0.12);
    box(g, 0.62, 0.3, 0.5, candy(LICORICE), 0, 1.46, 1.35, 0.1);
    for (const x of [-0.2, 0.2]) ball(g, 0.14, candy(0xd90429, { rough: 0.05 }), x, 1.68, 1.35);
    for (const s of [-1, 1]) {
      for (const z of [0.5, 0.15, -0.2]) tube(g, [[s * 0.92, 0.82, z], [s * 1.2, 0.7, z - 0.05], [s * 1.2, 0.5, z - 0.6]], 0.09, chrome());
      exhaust(g, s * 0.7, 0.55, -2.35, 0.55);
    }
    box(g, 2.1, 0.3, 0.3, chrome(), 0, 0.5, 2.38, 0.1);
    headlights(g, 0.68, 0.82, 2.3, 0.17);
    wing(g, color, 2.2, 1.62, -2.05, 1.15);
    plate(g, number, 1.0, 0.82, -0.3);
    return { front: [1.22, 1.55, 0.58, 0.5], rear: [1.32, -1.35, 0.82, 0.8], seat: [0.7, -0.55], deck: [1.2, -1.55], nose: [0.55, 2.55], gun: [1.12, 1.2, 0.1] };
  },
  // Lifted monster truck on giant wheels.
  monster(g, color, number) {
    profile(g, [[-1.85, 1.95], [-1.0, 2.0], [0.4, 1.92], [1.3, 1.9], [1.95, 1.7]], 1.3, 1.9, paint(color), 0, 0.2);
    box(g, 1.2, 0.3, 3.0, candy(LICORICE), 0, 1.15, 0, 0.1);
    for (const s of [-1, 1]) {
      for (const z of [1.45, -1.4]) {
        tube(g, [[s * 0.4, 1.4, z * 0.6], [s * 1.0, 1.1, z]], 0.13, candy(0xffd23f));
        tube(g, [[s * 0.55, 1.75, z * 0.8], [s * 1.15, 1.15, z]], 0.09, cane());
        const arch = mesh(new THREE.TorusGeometry(1.18, 0.2, 10, 24, Math.PI).rotateY(Math.PI / 2), candy(0xff6fae), s * 1.0, 1.15, z);
        g.add(arch);
      }
      exhaust(g, s * 0.7, 2.25, -1.85, 0.5);
    }
    box(g, 1.7, 0.45, 0.25, chrome(), 0, 1.5, 2.0, 0.1);
    headlights(g, 0.62, 1.78, 1.95, 0.19);
    for (const x of [-0.55, -0.18, 0.18, 0.55]) ball(g, 0.14, candy(0xfff6c0, { emissive: 0xffe680, glow: 0.9 }), x, 2.1, -0.95);
    plate(g, number, 0.97, 1.65, -0.5);
    return { front: [1.58, 1.45, 1.1, 0.8], rear: [1.58, -1.4, 1.1, 0.8], seat: [1.7, -0.35], deck: [2.05, -1.35], nose: [1.42, 2.15], gun: [1.12, 2.15, 0.3] };
  },
  // Ice-cream van with a giant cone on the roof.
  icecream(g, color, number) {
    box(g, 1.9, 1.75, 2.3, paint(color), 0, 1.45, -0.95, 0.3);
    profile(g, [[0.2, 1.3], [1.0, 1.28], [1.8, 1.1], [2.25, 0.8]], 0.48, 1.85, paint(color), 0, 0.2);
    box(g, 1.96, 0.3, 2.36, candy(CREAM), 0, 1.15, -0.95, 0.06);
    for (const s of [-1, 1]) {
      box(g, 0.06, 0.6, 1.2, glass(), s * 0.96, 1.85, -0.9, 0.02);
      box(g, 0.3, 0.1, 1.35, cane(), s * 1.05, 2.22, -0.9, 0.05);
      exhaust(g, s * 0.6, 0.55, -2.15);
    }
    const cone = mesh(new THREE.ConeGeometry(0.45, 1.0, 18).rotateX(Math.PI), candy(0xd9903f, { rough: 0.7, coat: 0.1 }), 0, 2.8, -1.25);
    g.add(cone);
    ball(g, 0.55, candy(0xff8fc4), 0, 3.45, -1.25);
    ball(g, 0.42, candy(CREAM), 0, 3.95, -1.25);
    ball(g, 0.16, candy(0xd90429, { rough: 0.05 }), 0, 4.4, -1.25);
    headlights(g, 0.66, 0.85, 2.12, 0.18);
    plate(g, number, 0.98, 1.6, -1.75);
    return { front: [1.15, 1.45, 0.62, 0.48], rear: [1.15, -1.35, 0.7, 0.56], seat: [1.05, 0.0], deck: [2.33, -0.25], nose: [0.62, 2.38], gun: [1.12, 1.55, 0.4] };
  },
  // Soda-bottle rocket.
  rocket(g, color, number) {
    const hull = mesh(new THREE.CapsuleGeometry(0.66, 2.6, 10, 24).rotateX(Math.PI / 2), paint(color), 0, 0.9, 0.1);
    g.add(hull);
    g.add(mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.0, 26, 1, true).rotateX(Math.PI / 2), cane(), 0, 0.9, -0.3));
    g.add(mesh(new THREE.ConeGeometry(0.4, 0.8, 20).rotateX(Math.PI / 2), candy(0xd90429, { rough: 0.05 }), 0, 0.9, 2.4));
    g.add(mesh(new THREE.CylinderGeometry(0.45, 0.72, 0.8, 22, 1, true).rotateX(Math.PI / 2), chrome(), 0, 0.9, -2.1));
    ball(g, 0.4, candy(0xff7a2f, { emissive: 0xff5a00, glow: 1.6 }), 0, 0.9, -2.15);
    for (const s of [-1, 1]) {
      box(g, 0.9, 0.1, 0.9, paint(color), s * 0.95, 0.85, -1.5, 0.05).rotation.z = s * 0.2;
      tube(g, [[s * 0.5, 0.75, 1.4], [s * 1.0, 0.6, 1.5]], 0.07, chrome());
    }
    box(g, 0.1, 1.0, 0.8, paint(color), 0, 1.85, -1.65, 0.04);
    plate(g, number, 0.74, 0.95, 0.7);
    return { front: [1.15, 1.5, 0.52, 0.34], rear: [1.12, -1.2, 0.72, 0.6], seat: [0.95, -0.35], deck: [1.55, -1.1], nose: [0.55, 2.1], gun: [1.05, 1.15, 0.2] };
  },
  // Six-wheeled marshmallow tank.
  tank(g, color, number) {
    box(g, 2.2, 0.8, 4.2, candy(0xfff3f8, { rough: 0.55 }), 0, 0.95, 0, 0.4);
    box(g, 2.26, 0.22, 4.26, paint(color), 0, 0.95, 0, 0.3);
    for (const s of [-1, 1]) {
      for (const z of [-1.5, -0.8, 0.9, 1.6]) {
        g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 16), candy(z > 0 ? 0xffc2dc : CREAM, { rough: 0.55 }), s * 0.72, 1.55, z));
      }
      exhaust(g, s * 0.75, 1.0, -2.2, 0.6);
      box(g, 0.2, 0.55, 3.4, paint(color), s * 1.18, 1.2, 0, 0.08);
    }
    box(g, 2.4, 0.4, 0.3, chrome(), 0, 0.7, 2.18, 0.12);
    headlights(g, 0.75, 1.1, 2.12, 0.2);
    plate(g, number, 1.3, 1.2, -0.2);
    return { front: [1.4, 1.55, 0.6, 0.6], mid: [1.4, 0.05, 0.6, 0.6], rear: [1.4, -1.45, 0.6, 0.6], seat: [1.1, -0.35], deck: [1.4, -1.65], nose: [0.82, 2.38], gun: [1.18, 1.6, 0.3] };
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

export function buildCar(look, number = 1) {
  const group = new THREE.Group();
  const parts = new THREE.Group();
  const color = COLORS[look.color];
  const spec = BUILDERS[BODIES[look.body].id](parts, color, number);
  const decor = DECOR[look.decor].id;
  // The topper sits further back when sweets take the deck.
  topper(parts, TOPPERS[look.topper].id, decor === 'none' ? spec.deck : [spec.deck[0], spec.deck[1] - 0.55]);
  decorate(parts, decor, spec.deck, spec.gun[0] - 0.05);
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
  const face = buildFace(look.face, paint(color), spec.seat, spec.nose);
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
  group.userData = { wheels, chassis, face };
  return group;
}

// Frees per-car geometry; materials are shared and stay cached.
// Eye geometries are module-level too: disposing them only makes three.js upload them again.
export function disposeCar(model) {
  model.traverse((o) => o.geometry?.dispose());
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
