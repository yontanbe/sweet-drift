import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRace, stepRace } from './logic/race.js';
import { decodeShare, encodeShare, formatTime } from './logic/share.js';
import { createTrack } from './logic/track.js';
import { animateCar, buildCar, disposeCar } from './render/carModel.js';
import { createBursts, createItemViews, createParticles, createShieldBubble } from './render/effects.js';
import { SPRINKLE_COLORS, candy, mesh } from './render/materials.js';
import { buildSpectacle } from './render/spectacle.js';
import { GradeShader, createFlames, createSkidMarks, createStreaks, flicker } from './render/speed.js';
import { buildWorld, createSky } from './render/world.js';
import { $, createHud, loadCar, recordBest, setupGarage, setupKids, showResults } from './ui.js';

function fatal(text) {
  $('fatal').hidden = false;
  $('fatal').firstElementChild.textContent = text;
}

function createRenderer() {
  try {
    return new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  } catch {
    fatal('הדפדפן הזה לא תומך בגרפיקה תלת־ממדית (WebGL). נסו Chrome, Safari או Firefox עדכניים.');
    return null;
  }
}

function start(renderer) {
  const input = createInput({
    onPause: () => setPaused(!paused),
    isActive: () => document.body.dataset.screen === 'race' && !paused,
  });
  const lite = input.touch;
  renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1.25 : 2));
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;

  const pmrem = new THREE.PMREMGenerator(renderer);
  // Reflections come from the same sky the player sees, over pink ground, with a soft studio panel.
  const envScene = new THREE.Scene();
  envScene.add(createSky(60));
  envScene.add(new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: 0xd88fb4 })));
  for (const [x, y, z, power] of [[14, 16, 10, 7], [-18, 8, -6, 3]]) {
    const panel = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.9).multiplyScalar(power) }));
    panel.position.set(x, y, z);
    envScene.add(panel);
  }
  const env = pmrem.fromScene(envScene, 0.02).texture;

  function makeScene() {
    const scene = new THREE.Scene();
    scene.environment = env;
    scene.environmentIntensity = 0.7;
    scene.add(new THREE.HemisphereLight(0xbcd4ff, 0xd97fb0, 0.3));
    const sun = new THREE.DirectionalLight(0xffe6c0, 2.1);
    sun.position.set(40, 60, 30);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 220 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);
    // Cool pink rim light from behind gives the cars a film-like outline.
    const rim = new THREE.DirectionalLight(0xff9ad5, 1.3);
    rim.position.set(-30, 22, -45);
    scene.add(rim);
    return { scene, sun };
  }

  const track = createTrack();
  const world = makeScene();
  const scenery = buildWorld(world.scene, track);
  const particles = createParticles(world.scene);
  const spectacle = buildSpectacle(world.scene, track);
  const skids = createSkidMarks(world.scene);
  const streaks = createStreaks($('streaks'));
  let shake = 0;
  const items = createItemViews(world.scene);
  const bursts = createBursts(world.scene);

  // Showroom: a layered cake podium for the title and garage screens.
  const show = makeScene();
  show.scene.background = new THREE.Color(0xffb6d5);
  show.scene.fog = new THREE.Fog(0xffb6d5, 25, 60);
  show.scene.add(mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.6, 56), candy(0xfff3e0), 0, -0.3, 0));
  show.scene.add(mesh(new THREE.CylinderGeometry(5.2, 5.2, 1, 56), candy(0xff6fae), 0, -1.1, 0));
  show.scene.add(mesh(new THREE.CylinderGeometry(40, 40, 1, 56), candy(0xc9a7ff, { rough: 0.6 }), 0, -2.1, 0));
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    show.scene.add(mesh(new THREE.SphereGeometry(0.28, 16, 12), candy(SPRINKLE_COLORS[i % 6]), Math.cos(a) * 4.7, -0.5, Math.sin(a) * 4.7));
    if (i % 3 === 0) show.scene.add(mesh(new THREE.SphereGeometry(1.1, 18, 12), candy(SPRINKLE_COLORS[(i / 3) % 5]), Math.cos(a) * 17, -1.3, Math.sin(a) * 17));
  }

  const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 2500);
  const renderPass = new RenderPass(world.scene, camera);
  let composer = null;
  if (!lite) {
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, target);
    composer.addPass(renderPass);
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.42, 0.55, 1.0));
    composer.addPass(new OutputPass());
    composer.addPass(new ShaderPass(GradeShader));
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
  }
  addEventListener('resize', resize);
  resize();

  const audio = createAudio();
  const hud = createHud(track);
  const car = loadCar();
  let challenge = decodeShare(location.hash);
  let showCar;
  let race = null;
  let models = [];
  let paused = false;
  let finishTimer = 0;
  let resultsTimer = 0;
  let best = null;
  let time = 0;
  const camPos = new THREE.Vector3();
  let camDir = 0;
  let kids = false;

  function setShowCar(look) {
    if (showCar) {
      show.scene.remove(showCar);
      disposeCar(showCar);
    }
    showCar = buildCar(look, 1);
    show.scene.add(showCar);
  }

  function setScreen(name) {
    document.body.dataset.screen = name;
    if (name === 'title') {
      setShowCar(challenge ? challenge.car : car);
      $('challenge').hidden = !challenge;
      if (challenge) $('challenge').textContent = `אתגר מחבר: לנצח את הזמן ${formatTime(challenge.timeMs / 1000)}`;
    } else if (name === 'garage') {
      setShowCar(car);
    }
    if (name === 'title' || name === 'garage') clearRace();
  }

  function clearRace() {
    for (const m of models) {
      world.scene.remove(m);
      disposeCar(m);
    }
    models = [];
    race = null;
    paused = false;
    $('paused').hidden = true;
    audio.engine(0, false);
    streaks(0);
  }

  function startRace() {
    audio.unlock();
    clearRace();
    race = createRace(track, { ...car });
    models = race.cars.map((c) => {
      const m = buildCar(c.look, c.ai ? c.id + 2 : 1);
      m.rotation.order = 'YXZ';
      const bubble = createShieldBubble();
      m.add(bubble);
      m.userData.bubble = bubble;
      m.userData.flames = createFlames();
      m.add(m.userData.flames);
      world.scene.add(m);
      return m;
    });
    items.reset(race);
    particles.clear();
    bursts.clear();
    skids.clear();
    shake = 0;
    input.clear();
    finishTimer = 0;
    hud.banner('3', 1);
    setScreen('race');
    camDir = race.player.heading;
    placeCamera(1);
  }

  function setPaused(value) {
    if (document.body.dataset.screen !== 'race') return;
    paused = value;
    $('paused').hidden = !paused;
    input.clear();
    if (paused) audio.engine(0, false);
    else audio.unlock();
  }

  // Physics runs at 60Hz; blend the last two steps so faster screens stay smooth.
  function pose(c) {
    const a = Math.min(1, (race.carry || 0) * 60);
    const p = c.prev || c;
    return {
      x: p.x + (c.x - p.x) * a,
      y: p.y + (c.y - p.y) * a,
      z: p.z + (c.z - p.z) * a,
      heading: p.heading + Math.atan2(Math.sin(c.heading - p.heading), Math.cos(c.heading - p.heading)) * a,
    };
  }

  function placeCamera(blend) {
    const me = { ...race.player, ...pose(race.player) };
    let dir = me.moveDir + Math.atan2(Math.sin(me.heading - me.moveDir), Math.cos(me.heading - me.moveDir)) * 0.5;
    camDir += Math.atan2(Math.sin(dir - camDir), Math.cos(dir - camDir)) * Math.min(1, blend);
    dir = camDir;
    // 1 while the countdown starts (camera in front, facing the player), 0 just before go.
    const intro = Math.max(0, Math.min(1, (-race.time - 0.5) / 2));
    const swing = intro * intro * (3 - 2 * intro);
    dir += swing * Math.PI * 0.88;
    const fx = Math.sin(dir);
    const fz = Math.cos(dir);
    const back = 11 - swing * 4.8;
    const want = new THREE.Vector3(me.x - fx * back, me.y + 5.2 - swing * 2.4, me.z - fz * back);
    camPos.lerp(want, intro > 0 ? 1 : blend);
    camera.position.copy(camPos);
    if (shake > 0) camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake));
    const ahead = 7 * (1 - swing);
    camera.lookAt(me.x + fx * ahead, me.y + 1.6 - swing * 0.3, me.z + fz * ahead);
    const portrait = camera.aspect < 1 ? 14 : 0;
    const fov = 62 + portrait + Math.min(1, Math.abs(me.speed) / 52) * 13 + (me.boosting ? 13 : 0);
    camera.fov += (fov - camera.fov) * Math.min(1, blend * 1.5);
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  function handle(event) {
    // After the finish the player's car drives itself; its bumps are silent.
    const mine = event.car === race.player && (!race.player.finished || event.type === 'finish');
    if (event.type === 'count') {
      hud.banner(String(event.n));
      audio.play('count');
    } else if (event.type === 'go') {
      hud.banner('צאו! 🍭');
      audio.play('go');
    } else if (event.type === 'finish') {
      particles.emit(event.car.x, event.car.y + 3, event.car.z, { count: 90, spread: 12, up: 9, ttl: 1.8 });
      if (mine) {
        hud.banner('סיום!', 3);
        audio.play('finish');
        finishTimer = 2.6;
      }
    } else if (mine && event.type === 'lap') {
      hud.banner(event.car.dist >= track.length * 2 ? 'הקפה אחרונה!' : 'הקפה 2', 1.4);
      audio.play('lap');
    } else if (mine && (event.type === 'hit' || event.type === 'slip')) {
      bursts.add(event.car.x, event.car.y + 1.6, event.car.z, 6, true);
      particles.emit(event.car.x, event.car.y + 1.5, event.car.z, { count: 18, spread: 11, up: 8, ttl: 0.8 });
      hud.banner(event.type === 'hit' ? 'אאוץ׳!' : 'מחליקים!', 0.9);
      shake = 1.2;
      audio.play('hit');
    } else if (event.type === 'fire') {
      const c = event.car;
      const m = models[race.cars.indexOf(c)];
      const [gx, gy, gz] = m.userData.gun;
      const sin = Math.sin(c.heading);
      const cos = Math.cos(c.heading);
      for (const side of [-1, 1]) {
        const x = c.x + cos * gx * side + sin * (gz + 1.5);
        const z = c.z - sin * gx * side + cos * (gz + 1.5);
        bursts.add(x, c.y + gy, z, 1.7 + Math.random());
        particles.emit(x, c.y + gy, z, { count: 3, hex: 0xffc43a, spread: 6, up: 3, ttl: 0.2 });
      }
      m.userData.recoil = 1;
      if (mine) {
        audio.play('fire');
        shake = Math.max(shake, 0.14);
      }
    } else if (event.type === 'hit' || event.type === 'blocked') {
      bursts.add(event.car.x, event.car.y + 1.6, event.car.z, 8, true);
      if (event.type === 'hit') audio.play('boom');
      particles.emit(event.car.x, event.car.y + 1.5, event.car.z, { count: 18, spread: 11, up: 8, ttl: 0.8 });
    } else if (mine && (event.type === 'pickup' || event.type === 'use')) {
      audio.play(event.type);
    }
  }

  function updateRace(dt) {
    for (const event of stepRace(race, { ...input.read(), kids }, dt)) handle(event);
    race.cars.forEach((c, i) => {
      const m = models[i];
      const at = pose(c);
      m.position.set(at.x, at.y, at.z);
      // Guns kick the nose up; a hit car spins right around.
      const recoil = (m.userData.recoil = Math.max(0, (m.userData.recoil || 0) - dt * 9));
      const spin = c.stun > 0.45 ? time * 18 : 0;
      m.rotation.set((c.airborne ? -c.vy * 0.015 : 0) - recoil * 0.035, at.heading - (c.drifting ? c.steer * 0.22 : 0) + spin, 0);
      m.userData.bubble.visible = c.shield > 0;
      animateCar(m, c, dt);
      flicker(m.userData.flames, c.boosting, time + i);
      if (c.drifting) {
        for (const s of [-1.2, 1.2]) {
          skids.add(at.x + Math.cos(c.heading) * s - Math.sin(c.heading) * 1.4, at.y, at.z - Math.sin(c.heading) * s - Math.cos(c.heading) * 1.4, c.moveDir);
        }
      }
      const back = [c.x - Math.sin(c.heading) * 2.2, c.y + 0.5, c.z - Math.cos(c.heading) * 2.2];
      if (c.drifting) particles.emit(...back, { count: 2, hex: c.boost > 0.6 ? 0xff4f9a : 0x5fe0ff, spread: 5, ttl: 0.35 });
      if (c.boosting) particles.emit(...back, { count: 4, spread: 3, ttl: 0.5 });
      else if (c.offroad && Math.abs(c.speed) > 8 && !c.airborne) particles.emit(...back, { count: 1, hex: 0xfff1f7, spread: 4, ttl: 0.5 });
    });
    items.update(race, time);
    particles.update(dt);
    bursts.update(dt);
    hud.update(race, dt);
    spectacle.update(time, race.time);
    shake = Math.max(0, shake - dt * 2.5);
    const fast = race.player.speed / race.player.stats.maxSpeed;
    streaks(race.player.finished ? 0 : race.player.boosting ? 1 : Math.max(0, (fast - 0.82) * 2));
    placeCamera(1 - Math.exp(-11 * dt));
    // A rival right behind you would fill the screen; hide it while it is that close to the lens.
    race.cars.forEach((c, i) => {
      models[i].visible = c === race.player || Math.hypot(c.x - camera.position.x, c.z - camera.position.z) > 6.5;
    });
    const me = race.player;
    world.sun.position.set(me.x + 40, me.y + 60, me.z + 30);
    world.sun.target.position.set(me.x, me.y, me.z);
    audio.engine(me.speed, !me.finished);
    if (finishTimer > 0 && (finishTimer -= dt) <= 0) {
      showResults(race, challenge);
      best = recordBest(car, race.player.finishTime * 1000);
      $('share-note').textContent = '';
      resultsTimer = 0;
      document.body.dataset.screen = 'results';
    }
  }

  function updateShowroom(screen, dt) {
    const portrait = camera.aspect < 1;
    camera.fov = 45;
    const dist = portrait ? 17 : 12.5;
    camera.position.set(0, dist * 0.36, dist);
    camera.lookAt(0, screen === 'title' && !portrait ? 0.9 : 0.8, 0);
    if (screen === 'garage') {
      // Shift the car out from behind the panel: left on wide screens, up on tall ones.
      camera.setViewOffset(innerWidth, innerHeight, portrait ? 0 : -Math.min(420, innerWidth * 0.5) / 2, portrait ? innerHeight * 0.27 : 0, innerWidth, innerHeight);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    // Sway around a front three-quarter view so the face stays in sight.
    showCar.rotation.y = 0.35 + Math.sin(time * 0.5) * 0.8;
    animateCar(showCar, {}, dt);
  }

  $('play').addEventListener('click', startRace);
  $('garage-race').addEventListener('click', startRace);
  $('again').addEventListener('click', startRace);
  $('open-garage').addEventListener('click', () => {
    audio.unlock();
    setScreen('garage');
  });
  $('result-garage').addEventListener('click', () => setScreen('garage'));
  $('garage-back').addEventListener('click', () => setScreen('title'));
  $('quit').addEventListener('click', () => setScreen('title'));
  $('resume').addEventListener('click', () => setPaused(false));
  $('pause').addEventListener('click', () => setPaused(true));
  $('mute').addEventListener('click', () => {
    $('mute').textContent = audio.toggle() ? '🔇' : '🔊';
  });
  $('share').addEventListener('click', async () => {
    const url = location.origin + location.pathname + encodeShare(best.car, best.timeMs);
    try {
      if (navigator.share && lite) await navigator.share({ title: 'Sweet Drift', text: 'נראה אם תנצחו את הזמן שלי!', url });
      else {
        await navigator.clipboard.writeText(url);
        $('share-note').textContent = 'הקישור הועתק. שלחו אותו לחברים!';
      }
    } catch (error) {
      if (error.name !== 'AbortError') $('share-note').textContent = url;
    }
  });
  addEventListener('hashchange', () => {
    challenge = decodeShare(location.hash);
    if (document.body.dataset.screen === 'title') setScreen('title');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.suspend();
      if (race && !race.player.finished) setPaused(true);
    } else if (!paused) {
      audio.resume();
    }
  });

  setupGarage(car, setShowCar);
  setupKids((value) => (kids = value));
  setScreen('title');

  let last = performance.now();
  function frame(dt) {
    const screen = document.body.dataset.screen;
    let scene = show.scene;
    if (race) {
      scene = world.scene;
      if (!paused) {
        time += dt;
        updateRace(dt);
        scenery.update(time, dt);
        if (screen === 'results' && (resultsTimer += dt) > 1) {
          resultsTimer = 0;
          showResults(race, challenge);
        }
      }
    } else {
      time += dt;
      updateShowroom(screen, dt);
    }
    renderPass.scene = scene;
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    frame(dt);
  });

  // For testing from the console.
  window.__game = { frame, startRace, setScreen, get race() { return race; } };
}

const renderer = createRenderer();
if (renderer) start(renderer);
