import * as THREE from 'three';

const cache = new Map();

// Glossy "hard candy" surface; cached so identical colours share one material.
export function candy(color, { rough = 0.28, coat = 1, emissive = 0, glow = 0 } = {}) {
  const key = `${color}|${rough}|${coat}|${emissive}|${glow}`;
  if (!cache.has(key)) {
    cache.set(key, new THREE.MeshPhysicalMaterial({
      color, roughness: rough, clearcoat: coat, clearcoatRoughness: 0.15,
      emissive, emissiveIntensity: glow,
    }));
  }
  return cache.get(key);
}

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function roundedBox(w, h, d, r) {
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  const shape = new THREE.Shape();
  shape.absarc(hw, hd, r, 0, Math.PI / 2);
  shape.absarc(-hw, hd, r, Math.PI / 2, Math.PI);
  shape.absarc(-hw, -hd, r, Math.PI, Math.PI * 1.5);
  shape.absarc(hw, -hd, r, Math.PI * 1.5, Math.PI * 2);
  const bevel = Math.min(r, h / 2) * 0.6;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: h - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 4, curveSegments: 8,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -h / 2 + bevel, 0);
  return g;
}

export function canvasTexture(w, h, paint, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}

// Swirled disc for lollipops and mints.
export function swirlTexture(a, b) {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = a;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = b;
    g.lineWidth = 22;
    g.beginPath();
    for (let t = 0; t < Math.PI * 7; t += 0.1) {
      const r = t * 6;
      g.lineTo(128 + Math.cos(t) * r, 128 + Math.sin(t) * r);
    }
    g.stroke();
  });
}

export function stripeTexture(a, b, repeatX = 1, repeatY = 6) {
  return canvasTexture(64, 64, (g) => {
    g.fillStyle = a;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = b;
    for (const off of [-64, 0, 64]) {
      g.beginPath();
      g.moveTo(off, 0);
      g.lineTo(off + 32, 0);
      g.lineTo(off + 96, 64);
      g.lineTo(off + 64, 64);
      g.fill();
    }
  }, repeatX, repeatY);
}

export const SPRINKLE_COLORS = [0xff4f9a, 0x2ec5ff, 0xffd23f, 0x3ddc97, 0x8a4fff, 0xffffff];
