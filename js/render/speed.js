// Speed feel: tyre marks, exhaust flames, screen streaks and the final colour grade.
import * as THREE from 'three';

const MARKS = 900;

export function createSkidMarks(scene) {
  const geo = new THREE.PlaneGeometry(0.55, 1.5).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0x2a0d05, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const marks = new THREE.InstancedMesh(geo, material, MARKS);
  marks.frustumCulled = false;
  marks.count = 0;
  scene.add(marks);
  const o = new THREE.Object3D();
  let next = 0;
  return {
    add(x, y, z, heading) {
      o.position.set(x, y + 0.1, z);
      o.rotation.y = heading;
      o.updateMatrix();
      marks.setMatrixAt(next, o.matrix);
      next = (next + 1) % MARKS;
      marks.count = Math.max(marks.count, next || MARKS);
      marks.instanceMatrix.needsUpdate = true;
    },
    clear() {
      next = 0;
      marks.count = 0;
    },
  };
}

const outer = new THREE.ConeGeometry(0.36, 2.6, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -1);
const inner = new THREE.ConeGeometry(0.16, 1.2, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.6);
const flameMaterial = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const outerMaterial = flameMaterial(0xff3d9a);
const innerMaterial = flameMaterial(0xffe066);

export function createFlames() {
  const group = new THREE.Group();
  for (const x of [-0.42, 0.42]) {
    const jet = new THREE.Group();
    jet.add(new THREE.Mesh(outer, outerMaterial), new THREE.Mesh(inner, innerMaterial));
    jet.position.set(x, 0.62, -2.25);
    group.add(jet);
  }
  group.visible = false;
  return group;
}

export function flicker(group, on, time) {
  group.visible = on;
  if (!on) return;
  group.children.forEach((jet, i) => jet.scale.set(1, 1, 1 + Math.sin(time * 40 + i * 2) * 0.25 + Math.random() * 0.2));
}

// Streaks racing outward from the screen edges, drawn on a 2D canvas over the game.
export function createStreaks(canvas) {
  const g = canvas.getContext('2d');
  let drawn = false;
  return function draw(strength) {
    if (strength <= 0.01) {
      if (drawn) g.clearRect(0, 0, canvas.width, canvas.height);
      drawn = false;
      return;
    }
    if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
    }
    const { width: w, height: h } = canvas;
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round';
    const reach = Math.hypot(w, h) / 2;
    for (let i = 0; i < 46 * strength; i++) {
      const a = Math.random() * Math.PI * 2;
      const from = reach * (0.55 + Math.random() * 0.35);
      const to = from + reach * 0.18 * (0.4 + Math.random()) * strength;
      g.strokeStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.35 * strength})`;
      g.lineWidth = 1 + Math.random() * 3;
      g.beginPath();
      g.moveTo(w / 2 + Math.cos(a) * from, h / 2 + Math.sin(a) * from);
      g.lineTo(w / 2 + Math.cos(a) * to, h / 2 + Math.sin(a) * to);
      g.stroke();
    }
    drawn = true;
  };
}

// Richer colour and a soft vignette, applied after tone mapping.
export const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 v;
    void main(){
      vec3 c = texture2D(tDiffuse, v).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.18);
      c = (c - 0.5) * 1.07 + 0.5;
      c *= 1.0 - 0.28 * smoothstep(0.42, 0.85, distance(v, vec2(0.5)));
      gl_FragColor = vec4(c, 1.0);
    }`,
};
