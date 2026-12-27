// Race-day dressing: grandstands with a crowd, start lights, balloons, rainbow, billboards.
import * as THREE from 'three';
import { sampleAt } from '../logic/track.js';
import { SPRINKLE_COLORS, candy, canvasTexture, mesh, roundedBox, stripeTexture } from './materials.js';

function crowd(spots) {
  const body = new THREE.CapsuleGeometry(0.55, 0.5, 4, 10).translate(0, 0.8, 0);
  const head = new THREE.SphereGeometry(0.52, 12, 10).translate(0, 1.95, 0);
  const ear = new THREE.SphereGeometry(0.2, 8, 6);
  const geometries = [body, head, ear.clone().translate(-0.38, 2.4, 0), ear.clone().translate(0.38, 2.4, 0)];
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 });
  const meshes = geometries.map((g) => {
    const m = new THREE.InstancedMesh(g, material, spots.length);
    spots.forEach((_, i) => m.setColorAt(i, new THREE.Color(SPRINKLE_COLORS[i % 5])));
    m.frustumCulled = false;
    return m;
  });
  const o = new THREE.Object3D();
  const move = (time) => {
    spots.forEach((s, i) => {
      o.position.set(s.x, s.y + Math.max(0, Math.sin(time * 6 + i * 1.7)) * 0.45, s.z);
      o.rotation.y = s.ry;
      o.updateMatrix();
      for (const m of meshes) m.setMatrixAt(i, o.matrix);
    });
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { meshes, move };
}

function grandstand(scene, track, dist, side, spots) {
  const p = sampleAt(track, dist);
  const group = new THREE.Group();
  const length = 26;
  const inner = track.halfWidth + 7.5;
  for (let row = 0; row < 4; row++) {
    const x = side * (inner + row * 2.2);
    group.add(mesh(roundedBox(2.2, 1.4 + row * 1.3, length, 0.2), candy(row % 2 ? 0xfff3e0 : 0xff6fae), x, (1.4 + row * 1.3) / 2 - 1, 0));
    for (let i = 0; i < 13; i++) {
      const z = -length / 2 + 1.2 + i * 1.95;
      spots.push({
        x: p.x + p.lx * x + p.tx * z,
        y: p.y + 0.4 + row * 1.3,
        z: p.z + p.lz * x + p.tz * z,
        ry: Math.atan2(-p.lx * side, -p.lz * side),
      });
    }
  }
  // Striped awning on candy-cane posts.
  const roofX = side * (inner + 4);
  const awning = new THREE.MeshPhysicalMaterial({ map: stripeTexture('#ffffff', '#ff3d7f', 1, 10), roughness: 0.3, clearcoat: 1 });
  const roof = mesh(new THREE.BoxGeometry(10, 0.5, length + 2), awning, roofX, 10, 0);
  roof.rotation.z = side * 0.14;
  group.add(roof);
  for (const z of [-length / 2, 0, length / 2]) {
    group.add(mesh(new THREE.CylinderGeometry(0.28, 0.28, 11, 10), candy(0xffffff), side * (inner + 8.4), 4.5, z));
  }
  group.position.set(p.x, p.y, p.z);
  group.rotation.y = p.heading;
  scene.add(group);
}

function billboard(text, color) {
  return new THREE.MeshBasicMaterial({
    map: canvasTexture(512, 160, (g, w, h) => {
      g.fillStyle = color;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#fff';
      g.lineWidth = 14;
      g.strokeRect(10, 10, w - 20, h - 20);
      g.fillStyle = '#fff';
      g.font = '900 76px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 4, w - 50);
    }),
  });
}

export function buildSpectacle(scene, track) {
  const hw = track.halfWidth;
  const spots = [];
  for (const [dist, side] of [[-20, 1], [-20, -1], [18, 1], [18, -1]]) grandstand(scene, track, dist, side, spots);
  const fans = crowd(spots);
  scene.add(...fans.meshes);

  // Start lights hanging from the gate, facing the grid.
  const start = track.samples[0];
  const rig = new THREE.Group();
  const lamps = [-3, 0, 3].map((x) => {
    rig.add(mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.6, 24).rotateX(Math.PI / 2), candy(0x1d1018), x, 7.9, -0.3));
    const material = new THREE.MeshStandardMaterial({ color: 0x3a2030, emissive: 0x000000, emissiveIntensity: 2 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 14), material);
    lamp.position.set(x, 7.9, -0.55);
    lamp.scale.z = 0.5;
    rig.add(lamp);
    return material;
  });
  rig.position.set(start.x, start.y, start.z);
  rig.rotation.y = start.heading;
  scene.add(rig);

  // Billboards along the outside of the lap.
  const signs = [['SWEET DRIFT', '#ff3d7f'], ['GUMMY POWER', '#8a4fff'], ['CHOCO SPEED', '#7b3f20'], ['FIZZ UP!', '#1fa9e8']]
    .map(([t, c]) => billboard(t, c));
  [0.08, 0.15, 0.27, 0.4, 0.52, 0.68, 0.76, 0.93].forEach((f, i) => {
    const p = sampleAt(track, f * track.length);
    const side = i % 2 ? 1 : -1;
    const group = new THREE.Group();
    group.add(mesh(roundedBox(10.6, 3.6, 0.5, 0.2), candy(0xffffff), 0, 3.6, 0));
    for (const z of [-1, 1]) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.1), signs[i % signs.length]);
      face.position.set(0, 3.6, z * 0.27);
      face.rotation.y = z < 0 ? Math.PI : 0;
      group.add(face);
    }
    for (const x of [-4, 4]) group.add(mesh(new THREE.CylinderGeometry(0.25, 0.25, 4, 8), candy(0xff3d7f), x, 0.8, 0));
    const off = side * (hw + 7);
    group.position.set(p.x + p.lx * off, p.y, p.z + p.lz * off);
    group.rotation.y = p.heading - side * 0.5;
    scene.add(group);
  });

  // Hot-air balloons shaped like giant gumballs.
  const balloons = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const skin = new THREE.MeshPhysicalMaterial({ map: stripeTexture(`#${SPRINKLE_COLORS[i % 5].toString(16).padStart(6, '0')}`, '#ffffff', 8, 1), roughness: 0.3, clearcoat: 1 });
    g.add(mesh(new THREE.SphereGeometry(9, 24, 18), skin, 0, 12, 0));
    g.add(mesh(new THREE.CylinderGeometry(2, 1.5, 3, 12), candy(0xd9903f, { rough: 0.7, coat: 0.1 })));
    const a = (i / 9) * Math.PI * 2;
    g.position.set(Math.cos(a) * (240 + (i % 3) * 70), 50 + (i % 4) * 14, Math.sin(a) * (230 + (i % 2) * 90));
    scene.add(g);
    balloons.push(g);
  }

  // Rainbow across the sky.
  [0xff4f6a, 0xff9a3c, 0xffe14d, 0x5fe08a, 0x55b8ff, 0x9b6bff].forEach((color, i) => {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(430 - i * 9, 4.6, 8, 120, Math.PI),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, fog: false, depthWrite: false }));
    arc.position.set(60, -20, 560);
    scene.add(arc);
  });

  return {
    update(time, raceTime) {
      fans.move(time);
      balloons.forEach((b, i) => { b.position.y = 50 + (i % 4) * 14 + Math.sin(time * 0.5 + i) * 4; });
      // One red lamp per countdown second, all green on go.
      const lit = raceTime >= 0 ? 3 : Math.min(3, Math.floor(raceTime + 3) + 1);
      const colour = raceTime >= 0 ? 0x2dff6a : 0xff2038;
      lamps.forEach((m, i) => m.emissive.setHex(i < lit ? colour : 0x000000));
    },
  };
}
