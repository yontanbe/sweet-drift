import * as THREE from 'three';
import { SPRINKLE_COLORS, candy, canvasTexture, mesh, roundedBox } from './materials.js';

const MAX = 700;

export function createParticles(scene) {
  const pos = new Float32Array(MAX * 3).fill(-999);
  const col = new Float32Array(MAX * 3);
  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dot = canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.55, '#fff');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, map: dot, vertexColors: true, transparent: true, depthWrite: false }));
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  const color = new THREE.Color();

  return {
    emit(x, y, z, { count = 1, hex, spread = 3, up = 3, ttl = 0.6 } = {}) {
      for (let i = 0; i < count; i++) {
        const k = next;
        next = (next + 1) % MAX;
        pos.set([x, y, z], k * 3);
        vel.set([(Math.random() - 0.5) * spread, Math.random() * up, (Math.random() - 0.5) * spread], k * 3);
        color.setHex(hex ?? SPRINKLE_COLORS[Math.floor(Math.random() * SPRINKLE_COLORS.length)]);
        col.set([color.r, color.g, color.b], k * 3);
        life[k] = ttl * (0.6 + Math.random() * 0.8);
      }
    },
    update(dt) {
      for (let k = 0; k < MAX; k++) {
        if (life[k] <= 0) continue;
        life[k] -= dt;
        vel[k * 3 + 1] -= 9 * dt;
        for (let a = 0; a < 3; a++) pos[k * 3 + a] += vel[k * 3 + a] * dt;
        if (life[k] <= 0) pos[k * 3 + 1] = -999;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    clear() {
      life.fill(0);
      pos.fill(-999);
      geo.attributes.position.needsUpdate = true;
    },
  };
}

// Draws item boxes, gum shots and syrup puddles from race state.
export function createItemViews(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const mark = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.font = '900 100px system-ui';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('?', 64, 70);
  });
  const boxGeo = roundedBox(2, 2, 2, 0.4);
  const boxMat = new THREE.MeshPhysicalMaterial({ color: 0xff5fb0, transparent: true, opacity: 0.6, roughness: 0.05, clearcoat: 1, emissive: 0xff2f90, emissiveIntensity: 0.5 });
  const markMat = new THREE.SpriteMaterial({ map: mark });
  const shotGeo = new THREE.SphereGeometry(1, 18, 14);
  const puddleGeo = new THREE.CircleGeometry(2.6, 24).rotateX(-Math.PI / 2);
  const puddleMat = new THREE.MeshPhysicalMaterial({ color: 0xd98a00, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.9 });
  let boxes = [];
  const pools = { shots: [], puddles: [] };

  function sync(pool, list, make) {
    while (pool.length < list.length) {
      const m = make();
      pool.push(m);
      root.add(m);
    }
    pool.forEach((m, i) => {
      m.visible = i < list.length;
      if (m.visible) m.position.set(list[i].x, list[i].y, list[i].z);
    });
  }

  return {
    reset(race) {
      for (const b of boxes) root.remove(b);
      boxes = race.boxes.map((b) => {
        const g = new THREE.Group();
        g.add(mesh(boxGeo, boxMat));
        const s = new THREE.Sprite(markMat);
        s.scale.setScalar(1.6);
        g.add(s);
        g.position.set(b.x, b.y + 1.6, b.z);
        root.add(g);
        return g;
      });
    },
    update(race, time) {
      race.boxes.forEach((b, i) => {
        boxes[i].visible = b.wait <= 0;
        boxes[i].children[0].rotation.set(time, time * 1.3, 0);
        boxes[i].position.y = b.y + 1.6 + Math.sin(time * 3 + i) * 0.25;
      });
      sync(pools.shots, race.shots, () => mesh(shotGeo, candy(0xff4fd0, { emissive: 0xff1fb0, glow: 0.8 })));
      for (const m of pools.shots) if (m.visible) m.position.y += 1.2;
      sync(pools.puddles, race.puddles, () => new THREE.Mesh(puddleGeo, puddleMat));
      for (const m of pools.puddles) if (m.visible) m.position.y += 0.1;
    },
  };
}

const bubbleGeometry = new THREE.SphereGeometry(3, 24, 18);
const bubbleMaterial = new THREE.MeshPhysicalMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.28, roughness: 0, clearcoat: 1, emissive: 0x2ec5ff, emissiveIntensity: 0.3, depthWrite: false });

export function createShieldBubble() {
  const m = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
  m.position.y = 1.2;
  m.visible = false;
  return m;
}
