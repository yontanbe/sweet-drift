import * as THREE from 'three';
import { ZONES, sampleAt } from '../logic/track.js';
import { SPRINKLE_COLORS, candy, canvasTexture, mesh, roundedBox, stripeTexture, swirlTexture } from './materials.js';

// Deterministic scatter so the world looks the same every visit.
function makeRandom(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function createSky(radius = 1500) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 p;
      uniform float time;
      float hash(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 q){
        vec2 i = floor(q), f = fract(q);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 q){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 6; i++) { v += a * noise(q); q = mat2(1.6, 1.2, -1.2, 1.6) * q; a *= 0.5; }
        return v;
      }
      void main(){
        vec3 d = normalize(p);
        float h = d.y;
        vec3 sunDir = normalize(vec3(0.4, 0.42, 0.3));
        float toSun = max(dot(d, sunDir), 0.0);
        // Deep blue overhead, hazy warm pink at the horizon.
        vec3 c = mix(vec3(1.0, 0.72, 0.66), vec3(0.42, 0.66, 0.97), smoothstep(0.0, 0.2, h));
        c = mix(c, vec3(0.07, 0.22, 0.68), smoothstep(0.15, 0.85, h));
        c += vec3(1.0, 0.6, 0.3) * pow(toSun, 6.0) * 0.28;
        // Cumulus: fractal noise on a flat layer, lit from the sun side.
        vec2 q = d.xz / (max(h, 0.0) + 0.16) * 1.25 + vec2(time * 0.008, time * 0.003);
        float n = fbm(q);
        float cover = smoothstep(0.48, 0.72, n) * smoothstep(0.01, 0.13, h);
        float lit = clamp((n - fbm(q + sunDir.xz * 0.16)) * 3.5 + 0.55, 0.0, 1.0);
        vec3 cloud = mix(vec3(0.62, 0.55, 0.78), vec3(1.0, 0.95, 0.91), lit);
        cloud = mix(cloud, cloud * 0.86, smoothstep(0.66, 0.9, n));
        cloud += vec3(1.0, 0.75, 0.45) * pow(toSun, 10.0) * 0.45 * (1.0 - cover * 0.5);
        c = mix(c, cloud, cover * 0.96);
        c = pow(c, vec3(2.2));
        c += vec3(1.0, 0.86, 0.6) * (pow(toSun, 900.0) * 6.0 + pow(toSun, 80.0) * 0.5) * (1.0 - cover);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), material);
}

// Fine grain that catches the light, so road and frosting are not perfectly flat.
function grainTexture(seed, repeatX, repeatY) {
  return canvasTexture(256, 256, (g, w, h) => {
    const r = makeRandom(seed);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const tone = Math.floor(r() * 255);
      g.fillStyle = `rgba(${tone},${tone},${tone},.5)`;
      g.beginPath();
      g.arc(r() * w, r() * h, 1 + r() * 3, 0, 7);
      g.fill();
    }
  }, repeatX, repeatY);
}

// Flat ribbon that follows the track between two lateral offsets.
function ribbon(track, from, to, lift, material, vScale, start = 0, end = track.samples.length) {
  const pos = [];
  const uv = [];
  const index = [];
  const n = track.samples.length;
  for (let k = start; k <= end; k++) {
    const p = track.samples[k % n];
    const v = (k === n ? track.length : p.s) / vScale;
    pos.push(p.x + p.lx * from, p.y + lift, p.z + p.lz * from, p.x + p.lx * to, p.y + lift, p.z + p.lz * to);
    uv.push(0, v, 1, v);
    if (k < end) {
      const a = (k - start) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  material.side = THREE.DoubleSide;
  m.receiveShadow = true;
  return m;
}

function roadTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    const r = makeRandom(7);
    g.fillStyle = '#a5643c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,30,12,.28)';
    g.lineWidth = 3;
    for (let x = -h; x < w; x += 64) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + h, h);
      g.moveTo(x + h, 0);
      g.lineTo(x, h);
      g.stroke();
    }
    for (let i = 0; i < 240; i++) {
      g.fillStyle = `#${SPRINKLE_COLORS[i % SPRINKLE_COLORS.length].toString(16).padStart(6, '0')}`;
      g.save();
      g.translate(r() * w, r() * h);
      g.rotate(r() * 6.3);
      g.fillRect(-7, -2, 14, 4);
      g.restore();
    }
    g.fillStyle = '#ffe9c9';
    for (let y = 0; y < h; y += 128) g.fillRect(w / 2 - 6, y, 12, 62);
    g.fillRect(12, 0, 10, h);
    g.fillRect(w - 22, 0, 10, h);
  });
}

function segDistance(px, pz, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}

function riverLine(track) {
  const p = sampleAt(track, ((ZONES.bridgeStart + ZONES.bridgeEnd) / 2) * track.length);
  return [{ x: p.x + p.lx * 70, z: p.z + p.lz * 70 }, { x: p.x - p.lx * 70, z: p.z - p.lz * 70 }];
}

function terrain(track, river) {
  const size = 1100;
  const seg = 220;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];
  const palette = [0xffd3e8, 0xff9ecb, 0x8fe8b8, 0xcfa8ff].map((c) => new THREE.Color(c));
  const color = new THREE.Color();
  const coarse = track.samples.filter((_, i) => i % 3 === 0);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let best = Infinity;
    let roadY = 0;
    let lowest = Infinity;
    for (const p of coarse) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) {
        best = d;
        roadY = p.y;
      }
      if (d < 500) lowest = Math.min(lowest, p.y);
    }
    const d = Math.sqrt(best);
    const hills = Math.max(0, 9 + 11 * Math.sin(x * 0.018) * Math.cos(z * 0.022) + 5 * Math.sin((x + z) * 0.047));
    const blend = THREE.MathUtils.smoothstep(d, 18, 60);
    const near = Math.min(roadY, lowest) - 0.8;
    let y = near + (hills - near) * blend;
    const wet = segDistance(x, z, river[0], river[1]);
    if (wet < 72) y = THREE.MathUtils.lerp(-9, y, THREE.MathUtils.smoothstep(wet, 52, 72));
    pos.setY(i, y);
    const band = (Math.sin(x * 0.011 + 2) + Math.sin(z * 0.013) + 2) / 4 * 2.99;
    color.copy(palette[Math.floor(band)]).lerp(palette[Math.floor(band) + 1], band % 1);
    colors.push(color.r, color.g, color.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const frosting = canvasTexture(512, 512, (g, w, h) => {
    const r = makeRandom(99);
    g.fillStyle = '#f4f4f4';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,.8)' : 'rgba(190,150,180,.18)';
      g.beginPath();
      g.arc(r() * w, r() * h, 3 + r() * 16, 0, 6.3);
      g.fill();
    }
    for (let i = 0; i < 130; i++) {
      g.fillStyle = `#${SPRINKLE_COLORS[i % 5].toString(16).padStart(6, '0')}`;
      g.save();
      g.translate(r() * w, r() * h);
      g.rotate(r() * 6.3);
      g.fillRect(-6, -2, 12, 4);
      g.restore();
    }
  }, 34, 34);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: frosting, roughness: 0.6, bumpMap: grainTexture(9, 90, 90), bumpScale: 2.5 }));
  m.receiveShadow = true;
  return m;
}

function instanced(geometry, material, items, colors) {
  const m = new THREE.InstancedMesh(geometry, material, items.length);
  const o = new THREE.Object3D();
  items.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    o.scale.setScalar(it.scale || 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (colors) m.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  });
  m.castShadow = true;
  return m;
}

export function buildWorld(scene, track) {
  const rand = makeRandom(1234);
  const river = riverLine(track);
  const n = track.samples.length;
  const hw = track.halfWidth;
  const sky = createSky();
  scene.add(sky);
  scene.fog = new THREE.Fog(0xf3b5d8, 280, 1150);
  scene.add(terrain(track, river));

  // Road, shoulders and candy-striped kerbs.
  const road = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.42, bumpMap: grainTexture(5, 3, 3), bumpScale: 1.6 });
  const from = Math.round(ZONES.bridgeStart * n);
  const to = Math.round(ZONES.bridgeEnd * n);
  scene.add(ribbon(track, -hw, hw, 0.02, road, 22, 0, from));
  scene.add(ribbon(track, -hw, hw, 0.02, road, 22, to, n));
  const sodaMap = canvasTexture(512, 512, (g, w, h) => {
    const r = makeRandom(21);
    g.fillStyle = '#1fa9e8';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.75)';
    g.lineWidth = 4;
    for (let i = 0; i < 90; i++) {
      g.beginPath();
      g.arc(r() * w, r() * h, 4 + r() * 14, 0, 6.3);
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    for (let y = 0; y < h; y += 128) g.fillRect(w / 2 - 6, y, 12, 62);
    g.fillRect(12, 0, 14, h);
    g.fillRect(w - 26, 0, 14, h);
  });
  const soda = new THREE.MeshStandardMaterial({ map: sodaMap, roughness: 0.3 });
  scene.add(ribbon(track, -hw, hw, 0.03, soda, 22, from, to));
  const kerb = new THREE.MeshStandardMaterial({ map: stripeTexture('#ffffff', '#ff3d7f', 1, 1), roughness: 0.35 });
  scene.add(ribbon(track, hw, hw + 1.6, 0.14, kerb, 3));
  scene.add(ribbon(track, -hw - 1.6, -hw, 0.14, kerb, 3));

  // Flowing chocolate.
  const flow = canvasTexture(256, 256, (g) => {
    g.fillStyle = '#6a3018';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#8d4a28';
    g.lineWidth = 10;
    for (let y = 16; y < 256; y += 42) {
      g.beginPath();
      for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin((x / 256) * Math.PI * 4 + y) * 9);
      g.stroke();
    }
  }, 6, 6);
  const mid = { x: (river[0].x + river[1].x) / 2, z: (river[0].z + river[1].z) / 2 };
  const lake = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ map: flow, roughness: 0.12, clearcoat: 1 }));
  lake.position.set(mid.x, -3.6, mid.z);
  scene.add(lake);

  // Bridge posts and soda bubbles.
  for (let k = from; k <= to; k += 4) {
    const p = track.samples[k];
    for (const side of [-1, 1]) {
      const x = p.x + p.lx * side * (hw + 1.8);
      const z = p.z + p.lz * side * (hw + 1.8);
      scene.add(mesh(new THREE.CylinderGeometry(0.35, 0.35, p.y + 9, 10), candy(k % 8 ? 0xffffff : 0xff3d7f), x, (p.y - 7) / 2, z));
      scene.add(mesh(new THREE.SphereGeometry(0.75, 14, 10), candy(0x8a4fff, { emissive: 0x8a4fff, glow: 0.7 }), x, p.y + 1.6, z));
    }
  }
  const bubbleGeo = new THREE.BufferGeometry();
  const bubbles = [];
  for (let i = 0; i < 260; i++) {
    const p = track.samples[from + Math.floor(rand() * (to - from))];
    const l = (rand() - 0.5) * 34;
    bubbles.push(p.x + p.lx * l, rand() * 9, p.z + p.lz * l);
  }
  bubbleGeo.setAttribute('position', new THREE.Float32BufferAttribute(bubbles, 3));
  const fizz = new THREE.Points(bubbleGeo, new THREE.PointsMaterial({ color: 0xcdf6ff, size: 0.45, transparent: true, opacity: 0.75 }));
  scene.add(fizz);

  // Scenery scattered beside the road, never on it.
  const gate0 = track.samples[0];
  const clear = (x, z, r) => Math.hypot(x - gate0.x, z - gate0.z) > 48 && track.samples.every((p, i) => i % 4 || (p.x - x) ** 2 + (p.z - z) ** 2 > r * r)
    && segDistance(x, z, river[0], river[1]) > 68;
  const scatter = (count, minOff, maxOff, zone = [0, 1]) => {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 8; tries++) {
      const k = Math.floor((zone[0] + rand() * (zone[1] - zone[0])) * n) % n;
      const p = track.samples[k];
      const off = (rand() < 0.5 ? -1 : 1) * (minOff + rand() * (maxOff - minOff));
      const x = p.x + p.lx * off;
      const z = p.z + p.lz * off;
      if (clear(x, z, hw + 7)) out.push({ x, y: p.y - 0.8, z, ry: rand() * 6.3, scale: 0.7 + rand() * 0.9 });
    }
    return out;
  };

  // Lollipops: sticks plus swirled heads.
  const lollies = [...scatter(90, 19, 34, [0.22, 0.52]), ...scatter(60, 20, 70)];
  scene.add(instanced(new THREE.CylinderGeometry(0.35, 0.35, 9, 8).translate(0, 4.5, 0), candy(0xffffff), lollies));
  const headGeo = new THREE.CylinderGeometry(3.4, 3.4, 0.9, 28).rotateX(Math.PI / 2).translate(0, 11.5, 0);
  [['#ff4f9a', '#ffffff'], ['#3ddc97', '#ffffff'], ['#ffd23f', '#ff7a2f'], ['#8a4fff', '#2ec5ff']].forEach(([a, b], c) => {
    const face = new THREE.MeshPhysicalMaterial({ map: swirlTexture(a, b), roughness: 0.2, clearcoat: 1 });
    scene.add(instanced(headGeo, [candy(a), face, face], lollies.filter((_, i) => i % 4 === c)));
  });

  // Gumdrops.
  const dome = new THREE.SphereGeometry(2.2, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.4, 1);
  scene.add(instanced(dome, new THREE.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1 }), scatter(220, 17, 75), SPRINKLE_COLORS.slice(0, 5)));

  // Cupcake trees.
  const cakes = scatter(70, 22, 65, [0.7, 1.15]);
  scene.add(instanced(new THREE.CylinderGeometry(3, 2.2, 3.4, 14).translate(0, 1.7, 0), candy(0xffa552, { rough: 0.6 }), cakes));
  scene.add(instanced(new THREE.SphereGeometry(3.4, 18, 12).scale(1, 0.8, 1).translate(0, 4.6, 0), new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1 }), cakes, [0xff8fc4, 0xfff3e0, 0xa9e8ff]));
  scene.add(instanced(new THREE.SphereGeometry(0.9, 14, 10).translate(0, 7.8, 0), candy(0xd90429, { rough: 0.1 }), cakes));

  // Candy canes marking the outside of bends.
  const canes = [];
  for (let k = 0; k < n; k += 9) {
    const p = track.samples[k];
    const q = track.samples[(k + 14) % n];
    const turn = Math.atan2(Math.sin(q.heading - p.heading), Math.cos(q.heading - p.heading));
    if (Math.abs(turn) < 0.25) continue;
    const off = Math.sign(-turn) * (hw + 3.4);
    canes.push({ x: p.x + p.lx * off, y: p.y - 0.3, z: p.z + p.lz * off, ry: Math.atan2(-p.lx * off, -p.lz * off) - Math.PI / 2 });
  }
  const hook = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 4, 0], [0.3, 5.1, 0], [1.2, 5.4, 0], [1.9, 4.6, 0]].map((p) => new THREE.Vector3(...p)));
  const caneMat = new THREE.MeshPhysicalMaterial({ map: stripeTexture('#ffffff', '#e5383b', 9, 1), roughness: 0.2, clearcoat: 1 });
  scene.add(instanced(new THREE.TubeGeometry(hook, 30, 0.38, 10), caneMat, canes));

  // Giant donuts over the road.
  for (const f of [0.18, 0.46, 0.8]) {
    const p = sampleAt(track, f * track.length);
    const arch = new THREE.Group();
    arch.add(mesh(new THREE.TorusGeometry(hw + 4, 2.3, 20, 56), candy(0xd9903f, { rough: 0.65, coat: 0.2 })));
    const icing = mesh(new THREE.TorusGeometry(hw + 4, 2.45, 20, 56, Math.PI), candy(f > 0.4 ? 0xff6fae : 0x7ad7ff));
    icing.position.z = 0.1;
    arch.add(icing);
    for (let i = 0; i < 46; i++) {
      const a = rand() * Math.PI;
      const s = mesh(new THREE.CapsuleGeometry(0.17, 0.8, 2, 6), candy(SPRINKLE_COLORS[i % 6]), Math.cos(a) * (hw + 4), Math.sin(a) * (hw + 4), (rand() < 0.5 ? -1 : 1) * 2.45);
      s.rotation.z = rand() * 6.3;
      arch.add(s);
    }
    arch.position.set(p.x, p.y, p.z);
    arch.rotation.y = p.heading;
    scene.add(arch);
  }

  // Start / finish gate.
  const start = track.samples[0];
  const gate = new THREE.Group();
  for (const side of [-1, 1]) {
    gate.add(mesh(new THREE.CylinderGeometry(0.9, 0.9, 12, 16), caneMat, side * (hw + 2.4), 6, 0));
    gate.add(mesh(new THREE.SphereGeometry(1.7, 20, 14), candy(0xd90429, { rough: 0.1 }), side * (hw + 2.4), 13, 0));
  }
  const banner = canvasTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#ff3d7f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = '900 108px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SWEET DRIFT', w / 2, h / 2 + 4);
  });
  const sign = mesh(roundedBox(hw * 2 + 4, 3, 0.8, 0.3), candy(0xff3d7f), 0, 10.4, 0);
  gate.add(sign);
  // The banner faces the grid (local -z) and its back.
  for (const side of [-1, 1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 + 2, 2.7), new THREE.MeshBasicMaterial({ map: banner }));
    face.position.set(0, 10.4, side * 0.45);
    face.rotation.y = side < 0 ? Math.PI : 0;
    gate.add(face);
  }
  gate.position.set(start.x, start.y, start.z);
  gate.rotation.y = start.heading;
  scene.add(gate);
  const checker = canvasTexture(256, 32, (g) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#3a1630' : '#ffffff';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
  });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: checker }));
  line.position.set(start.x, start.y + 0.08, start.z);
  line.rotation.y = start.heading;
  scene.add(line);

  // Jump pad.
  const jp = sampleAt(track, ZONES.jump * track.length - 3);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 7).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: stripeTexture('#ffd23f', '#ff4f9a', 8, 1), emissive: 0xffb020, emissiveIntensity: 0.35 }));
  pad.position.set(jp.x, jp.y + 0.12, jp.z);
  pad.rotation.y = jp.heading;
  scene.add(pad);

  // Ice-cream mountains on the horizon.
  const scoops = [0xff9ecb, 0xfff1d6, 0xaef0d1, 0xc9a7ff];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + rand() * 0.2;
    const r = 760 + rand() * 90;
    const s = 30 + rand() * 26;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    scene.add(mesh(new THREE.ConeGeometry(s, s * 2.2, 18).rotateX(Math.PI), candy(0xe0a060, { rough: 0.8, coat: 0 }), x, s, z));
    scene.add(mesh(new THREE.SphereGeometry(s * 1.05, 22, 16), candy(scoops[i % 4], { rough: 0.6 }), x, s * 2.3, z));
    scene.add(mesh(new THREE.SphereGeometry(s * 0.16, 14, 10), candy(0xd90429), x, s * 3.4, z));
  }

  return {
    update(time, dt) {
      flow.offset.y = time * 0.04;
      sky.material.uniforms.time.value = time;
      const p = bubbleGeo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, (p.getY(i) + dt * 2.5) % 9);
      p.needsUpdate = true;
    },
  };
}
