import * as THREE from 'three';

/* ---------- helpers ---------- */
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }
};

/* ---------- state ---------- */
const LANES = [-3, 0, 3];
const SPAWN_Z = -152;
const COLORS = [0xf2f2f2, 0x8d99ae, 0x3a86ff, 0xffbe0b, 0xfb5607, 0x8338ec, 0x06d6a0, 0x2b2d42, 0xff6b9a];
const state = {
  mode: 'menu',
  time: 0,
  speed: 26,
  distance: 0,
  coins: 0,
  best: parseInt(store.get('sabqSahelBest', '0'), 10) || 0,
  muted: store.get('sabqSahelMuted', '0') === '1',
  shake: 0
};

/* ---------- renderer / scene / camera ---------- */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

function getCamCfg() {
  const a = window.innerWidth / Math.max(1, window.innerHeight);
  if (a < 0.75) return { fov: 70, y: 5.6, z: 12.2, lookZ: -14 };
  if (a < 1.2) return { fov: 64, y: 4.9, z: 10.8, lookZ: -13 };
  return { fov: 58, y: 4.3, z: 9.2, lookZ: -12 };
}
let camCfg = getCamCfg();

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffd3a1, 48, 168);

const camera = new THREE.PerspectiveCamera(camCfg.fov, window.innerWidth / window.innerHeight, 0.1, 800);
camera.position.set(0, camCfg.y, camCfg.z);

/* ---------- sky + sun ---------- */
const skyRig = new THREE.Group();
scene.add(skyRig);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(520, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      cTop: { value: new THREE.Color(0x1b5a97) },
      cMid: { value: new THREE.Color(0x74bdec) },
      cHor: { value: new THREE.Color(0xffd9a6) }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cHor; varying vec3 vDir;',
      'void main(){',
      '  float h = normalize(vDir).y;',
      '  vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.16, h));',
      '  col = mix(col, cTop, smoothstep(0.16, 0.62, h));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  })
);
sky.frustumCulled = false;
skyRig.add(sky);

const sunMesh = new THREE.Mesh(
  new THREE.SphereGeometry(20, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0xfff1c0, fog: false })
);
sunMesh.position.set(-150, 62, -440);
skyRig.add(sunMesh);

/* ---------- lights ---------- */
scene.add(new THREE.HemisphereLight(0xbfe3ff, 0xd9a86b, 0.95));

const sunLight = new THREE.DirectionalLight(0xffe2b8, 2.3);
sunLight.position.set(-18, 34, -34);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -26;
sunLight.shadow.camera.right = 26;
sunLight.shadow.camera.top = 26;
sunLight.shadow.camera.bottom = -26;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 110;
sunLight.shadow.camera.updateProjectionMatrix();
sunLight.shadow.bias = -0.0006;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);
scene.add(sunLight.target);

/* ---------- ground, sea, road ---------- */
const WORLD_LEN = 700;
const ROAD_CENTER_Z = -320;

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(760, WORLD_LEN),
  new THREE.MeshStandardMaterial({ color: 0xe0b981, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.03, ROAD_CENTER_Z);
ground.receiveShadow = true;
scene.add(ground);

const sea = new THREE.Mesh(
  new THREE.PlaneGeometry(320, WORLD_LEN),
  new THREE.MeshStandardMaterial({ color: 0x2e93b8, roughness: 0.32, metalness: 0.3 })
);
sea.rotation.x = -Math.PI / 2;
sea.position.set(-176, 0.005, ROAD_CENTER_Z);
scene.add(sea);

const foam = new THREE.Mesh(
  new THREE.PlaneGeometry(1.4, WORLD_LEN),
  new THREE.MeshBasicMaterial({ color: 0xe8f7fb })
);
foam.rotation.x = -Math.PI / 2;
foam.position.set(-16, 0.012, ROAD_CENTER_Z);
scene.add(foam);

const road = new THREE.Mesh(
  new THREE.PlaneGeometry(10.4, WORLD_LEN),
  new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.95 })
);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0.01, ROAD_CENTER_Z);
road.receiveShadow = true;
scene.add(road);

const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2efe4, roughness: 0.8 });
for (const lx of [-4.6, 4.6]) {
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, WORLD_LEN), lineMat);
  line.position.set(lx, 0.025, ROAD_CENTER_Z);
  scene.add(line);
}

/* ---------- lane dashes (instanced) ---------- */
const DASH_COUNT = 30;
const DASH_PERIOD = 8;
const DASH_SPAN = DASH_COUNT * DASH_PERIOD; // 240
const dashGeo = new THREE.BoxGeometry(0.16, 0.02, 3.0);
const dashes = new THREE.InstancedMesh(dashGeo, lineMat, DASH_COUNT * 2);
dashes.frustumCulled = false;
scene.add(dashes);
const dashZ = [];
const dashX = [];
for (let i = 0; i < DASH_COUNT; i++) {
  const z = 14 - i * DASH_PERIOD;
  dashZ.push(z, z);
  dashX.push(-1.5, 1.5);
}
const dummy = new THREE.Object3D();
function writeDashes() {
  for (let i = 0; i < dashZ.length; i++) {
    dummy.position.set(dashX[i], 0.026, dashZ[i]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashes.setMatrixAt(i, dummy.matrix);
  }
  dashes.instanceMatrix.needsUpdate = true;
}
writeDashes();

/* ---------- guardrail posts (instanced) + rails ---------- */
const POST_COUNT = 30;
const POST_SPAN = POST_COUNT * DASH_PERIOD;
const postGeo = new THREE.BoxGeometry(0.12, 0.72, 0.12);
const postMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.5, metalness: 0.55 });
const posts = new THREE.InstancedMesh(postGeo, postMat, POST_COUNT * 2);
posts.castShadow = true;
posts.frustumCulled = false;
scene.add(posts);
const postZ = [];
const postX = [];
for (let i = 0; i < POST_COUNT; i++) {
  const z = 14 - i * DASH_PERIOD;
  postZ.push(z, z);
  postX.push(-5.6, 5.6);
}
function writePosts() {
  for (let i = 0; i < postZ.length; i++) {
    dummy.position.set(postX[i], 0.36, postZ[i]);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
  posts.instanceMatrix.needsUpdate = true;
}
writePosts();
for (const rx of [-5.6, 5.6]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, WORLD_LEN), postMat);
  rail.position.set(rx, 0.72, ROAD_CENTER_Z);
  scene.add(rail);
}

/* ---------- palms ---------- */
const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.95 });
const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x2d8a4e, roughness: 0.85, flatShading: true });
const palmTrunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 3.4, 6);
const palmCrownGeo = new THREE.CylinderGeometry(0.18, 1.95, 0.62, 7, 1);
const palmCoconutGeo = new THREE.SphereGeometry(0.28, 8, 6);
const palmCoconutMat = new THREE.MeshStandardMaterial({ color: 0x5b3a1e, roughness: 0.9 });

function makePalm() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
  trunk.position.y = 1.7;
  trunk.castShadow = true;
  g.add(trunk);
  const crown = new THREE.Mesh(palmCrownGeo, palmLeafMat);
  crown.position.y = 3.55;
  crown.castShadow = true;
  g.add(crown);
  const nut = new THREE.Mesh(palmCoconutGeo, palmCoconutMat);
  nut.position.set(0.16, 3.12, 0.1);
  g.add(nut);
  return g;
}

const PALM_COUNT = 12;
const PALM_SPAN = 240;
const palms = [];
for (let i = 0; i < PALM_COUNT; i++) {
  const p = makePalm();
  const side = i % 2 === 0 ? 1 : -1;
  p.position.set(side * (7.6 + Math.random() * 3.4), 0, 20 - i * 20);
  p.rotation.y = Math.random() * Math.PI * 2;
  const s = 0.85 + Math.random() * 0.35;
  p.scale.setScalar(s);
  scene.add(p);
  palms.push(p);
}

/* ---------- dunes ---------- */
const duneMat = new THREE.MeshStandardMaterial({ color: 0xd8ad74, roughness: 1, flatShading: true });
const duneGeo = new THREE.SphereGeometry(22, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const DUNE_COUNT = 8;
const DUNE_SPAN = 300;
const dunes = [];
for (let i = 0; i < DUNE_COUNT; i++) {
  const d = new THREE.Mesh(duneGeo, duneMat);
  const side = i % 2 === 0 ? 1 : -1;
  d.position.set(side * (42 + Math.random() * 45), -1.5, 120 - i * (DUNE_SPAN / DUNE_COUNT));
  d.scale.set(1 + Math.random() * 0.7, 0.22 + Math.random() * 0.12, 1 + Math.random() * 0.8);
  manyShadowOff(d);
  scene.add(d);
  dunes.push(d);
}
function manyShadowOff(m) { m.castShadow = false; m.receiveShadow = false; }

/* ---------- cars ---------- */
const GEOM = {
  body: new THREE.BoxGeometry(1.8, 0.5, 3.6),
  cabin: new THREE.BoxGeometry(1.55, 0.5, 1.75),
  roof: new THREE.BoxGeometry(1.5, 0.1, 1.55),
  wheel: new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12),
  light: new THREE.BoxGeometry(0.36, 0.14, 0.06),
  bumper: new THREE.BoxGeometry(1.86, 0.18, 0.24),
  spoiler: new THREE.BoxGeometry(1.5, 0.07, 0.34)
};
const matGlass = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.12, metalness: 0.75 });
const matTire = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 });
const matHead = new THREE.MeshStandardMaterial({ color: 0xfff6cf, emissive: 0xffe9a8, emissiveIntensity: 1.3 });
const matTail = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff1a10, emissiveIntensity: 1.7 });
const matTrim = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.6, metalness: 0.4 });

function makeCar(color, isPlayer = false) {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.45 });

  const body = new THREE.Mesh(GEOM.body, bodyMat);
  body.position.y = 0.62;
  body.castShadow = true;
  car.add(body);

  const cabin = new THREE.Mesh(GEOM.cabin, matGlass);
  cabin.position.set(0, 1.08, 0.1);
  cabin.castShadow = true;
  car.add(cabin);

  const roof = new THREE.Mesh(GEOM.roof, bodyMat);
  roof.position.set(0, 1.36, 0.1);
  car.add(roof);

  for (const [wx, wz] of [[-0.95, -1.15], [0.95, -1.15], [-0.95, 1.15], [0.95, 1.15]]) {
    const w = new THREE.Mesh(GEOM.wheel, matTire);
    w.rotation.z = Math.PI / 2;
    w.position.set(wx, 0.34, wz);
    car.add(w);
  }

  for (const lx of [-0.58, 0.58]) {
    const head = new THREE.Mesh(GEOM.light, matHead);
    head.position.set(lx, 0.68, -1.81);
    car.add(head);
    const tail = new THREE.Mesh(GEOM.light, matTail);
    tail.position.set(lx, 0.68, 1.81);
    car.add(tail);
  }

  const fb = new THREE.Mesh(GEOM.bumper, matTrim);
  fb.position.set(0, 0.4, -1.78);
  car.add(fb);
  const rb = new THREE.Mesh(GEOM.bumper, matTrim);
  rb.position.set(0, 0.4, 1.78);
  car.add(rb);

  if (isPlayer) {
    const sp = new THREE.Mesh(GEOM.spoiler, matTrim);
    sp.position.set(0, 1.16, 1.66);
    sp.castShadow = true;
    car.add(sp);
  }

  car.userData.bodyMat = bodyMat;
  car.userData.speed = 15;
  return car;
}

/* ---------- player ---------- */
const player = makeCar(0xd93a3a, true);
player.position.set(0, 0, 0);
scene.add(player);
let playerX = 0;
let targetX = 0;

/* ---------- traffic / coins pools ---------- */
const traffic = [];
const trafficPool = [];
const coins = [];
const coinPool = [];

const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16);
coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshStandardMaterial({
  color: 0xffc928, metalness: 0.8, roughness: 0.25, emissive: 0x7a5200, emissiveIntensity: 0.7
});
function makeCoinMesh() {
  const m = new THREE.Mesh(coinGeo, coinMat);
  m.castShadow = false;
  return m;
}

function acquireCar() {
  return trafficPool.pop() || makeCar(0xffffff);
}
function spawnCar(lane, speed, z) {
  const c = acquireCar();
  c.userData.bodyMat.color.setHex(COLORS[Math.floor(Math.random() * COLORS.length)]);
  c.userData.speed = speed;
  c.position.set(lane, 0, z);
  c.rotation.set(0, 0, 0);
  scene.add(c);
  traffic.push(c);
}
function removeTrafficAt(i) {
  const c = traffic[i];
  scene.remove(c);
  trafficPool.push(c);
  traffic.splice(i, 1);
}
function acquireCoin() {
  return coinPool.pop() || makeCoinMesh();
}
function spawnCoin(x, z) {
  const c = acquireCoin();
  c.position.set(x, 1.05, z);
  c.rotation.set(0, 0, 0);
  scene.add(c);
  coins.push(c);
}
function removeCoinAt(i) {
  const c = coins[i];
  scene.remove(c);
  coinPool.push(c);
  coins.splice(i, 1);
}
function clearWorld() {
  while (traffic.length) removeTrafficAt(traffic.length - 1);
  while (coins.length) removeCoinAt(coins.length - 1);
}

/* ---------- audio ---------- */
let audio = null;
function ensureAudio() {
  if (audio) {
    if (audio.ctx.state === 'suspended') { try { audio.ctx.resume(); } catch (e) {} }
    return audio;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = state.muted ? 0 : 0.9;
    master.connect(ctx.destination);

    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 55;
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = 27.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    lp.Q.value = 3;
    const eg = ctx.createGain();
    eg.gain.value = 0;
    o1.connect(lp);
    o2.connect(lp);
    lp.connect(eg);
    eg.connect(master);
    o1.start();
    o2.start();

    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let lastN = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      lastN = (lastN + 0.04 * w) / 1.04;
      d[i] = lastN * 2.2;
    }
    const ns = ctx.createBufferSource();
    ns.buffer = buf;
    ns.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 650;
    bp.Q.value = 0.5;
    const ng = ctx.createGain();
    ng.gain.value = 0;
    ns.connect(bp);
    bp.connect(ng);
    ng.connect(master);
    ns.start();

    audio = { ctx, master, o1, o2, lp, eg, ng, bp };
  } catch (e) {
    audio = null;
  }
  return audio;
}

function updateAudio(playing) {
  if (!audio) return;
  const t = audio.ctx.currentTime;
  if (playing && !state.muted) {
    const r = clamp((state.speed - 24) / 30, 0, 1);
    audio.o1.frequency.setTargetAtTime(50 + r * 86, t, 0.06);
    audio.o2.frequency.setTargetAtTime(25 + r * 43, t, 0.06);
    audio.lp.frequency.setTargetAtTime(320 + r * 760, t, 0.06);
    audio.eg.gain.setTargetAtTime(0.05 + r * 0.035, t, 0.08);
    audio.ng.gain.setTargetAtTime(0.025 + r * 0.075, t, 0.1);
    audio.bp.frequency.setTargetAtTime(520 + r * 900, t, 0.1);
  } else {
    audio.eg.gain.setTargetAtTime(0, t, 0.12);
    audio.ng.gain.setTargetAtTime(0, t, 0.12);
  }
}

function playCoin() {
  if (!audio || state.muted) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(880, t);
  o.frequency.setValueAtTime(1320, t + 0.07);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.22, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
  o.connect(g);
  g.connect(audio.master);
  o.start(t);
  o.stop(t + 0.27);
}

function playCrash() {
  if (!audio || state.muted) return;
  const ctx = audio.ctx;
  const t = ctx.currentTime;

  const len = Math.floor(ctx.sampleRate * 0.45);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const p = 1 - i / len;
    d[i] = (Math.random() * 2 - 1) * p * p;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1200;
  const g = ctx.createGain();
  g.gain.value = 0.7;
  src.connect(f);
  f.connect(g);
  g.connect(audio.master);
  src.start(t);

  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.5, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
  o.connect(og);
  og.connect(audio.master);
  o.start(t);
  o.stop(t + 0.5);
}

/* ---------- HUD / screens ---------- */
const menuEl = $('menu');
const overEl = $('over');
const hudEl = $('hud');
const btnMute = $('btnMute');
const hDist = $('hDist');
const hCoins = $('hCoins');
const hSpeed = $('hSpeed');
let lastDistShown = -1;
let lastCoinsShown = -1;
let lastSpeedShown = -1;

function updateHud() {
  const d = Math.floor(state.distance);
  const sp = Math.round(state.speed * 3.6);
  if (d !== lastDistShown) { lastDistShown = d; hDist.textContent = d; }
  if (state.coins !== lastCoinsShown) { lastCoinsShown = state.coins; hCoins.textContent = state.coins; }
  if (sp !== lastSpeedShown) { lastSpeedShown = sp; hSpeed.textContent = sp; }
}
function updateMuteBtn() {
  btnMute.textContent = state.muted ? '🔇' : '🔊';
  btnMute.setAttribute('aria-label', state.muted ? 'تشغيل الصوت' : 'كتم الصوت');
}
$('menuBest').textContent = state.best;
$('oBest').textContent = state.best;
updateMuteBtn();

/* ---------- input ---------- */
let dragId = null;
let dragStartX = 0;
let dragStartTarget = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'playing') return;
  dragId = e.pointerId;
  dragStartX = e.clientX;
  dragStartTarget = targetX;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
});
canvas.addEventListener('pointermove', (e) => {
  if (dragId !== e.pointerId || state.mode !== 'playing') return;
  const scale = 6.4 / Math.min(window.innerWidth, 480);
  targetX = clamp(dragStartTarget + (e.clientX - dragStartX) * scale, -3.75, 3.75);
});
function endDrag(e) {
  if (dragId === e.pointerId) dragId = null;
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

const keys = Object.create(null);
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (state.mode === 'menu') startGame();
    else if (state.mode === 'over' && !overEl.classList.contains('hidden')) startGame();
  }
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
window.addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

$('btnStart').addEventListener('click', startGame);
$('btnRetry').addEventListener('click', startGame);
btnMute.addEventListener('click', () => {
  state.muted = !state.muted;
  store.set('sabqSahelMuted', state.muted ? '1' : '0');
  if (audio) audio.master.gain.value = state.muted ? 0 : 0.9;
  updateMuteBtn();
});

/* ---------- game flow ---------- */
let spawnTimer = 0.8;
let coinTimer = 2.0;

function startGame() {
  clearWorld();
  state.mode = 'playing';
  state.time = 0;
  state.distance = 0;
  state.coins = 0;
  state.speed = 26;
  state.shake = 0;
  playerX = 0;
  targetX = 0;
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
  spawnTimer = 0.8;
  coinTimer = 1.8;
  for (let i = 0; i < 4; i++) {
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    spawnCar(lane, 11 + Math.random() * 7, -48 - i * 34 - Math.random() * 8);
  }
  lastDistShown = -1;
  lastCoinsShown = -1;
  lastSpeedShown = -1;
  menuEl.classList.add('hidden');
  overEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  ensureAudio();
  updateHud();
  last = performance.now();
}

function crash() {
  if (state.mode !== 'playing') return;
  state.mode = 'over';
  state.shake = 1;
  dragId = null;
  playCrash();

  const dist = Math.floor(state.distance);
  const score = dist + state.coins * 20;
  const isBest = score > state.best;
  if (isBest) {
    state.best = score;
    store.set('sabqSahelBest', score);
  }
  $('oDist').textContent = dist;
  $('oCoins').textContent = state.coins;
  $('oScore').textContent = score;
  $('oBest').textContent = state.best;
  $('menuBest').textContent = state.best;
  $('newBest').classList.toggle('hidden', !isBest);

  window.setTimeout(() => {
    if (state.mode === 'over') overEl.classList.remove('hidden');
  }, 600);
}

/* ---------- spawning ---------- */
function trySpawnTraffic(dif) {
  const free = [];
  for (const lane of LANES) {
    let blocked = false;
    for (const c of traffic) {
      if (c.position.x === lane && c.position.z < -100 && c.position.z > SPAWN_Z - 8) {
        blocked = true;
        break;
      }
    }
    if (!blocked) free.push(lane);
  }
  if (free.length === 0) return;
  if (free.length === 1) {
    let nearOther = false;
    for (const c of traffic) {
      if (c.position.z < -132) { nearOther = true; break; }
    }
    if (nearOther) return;
  }
  const lane = free[Math.floor(Math.random() * free.length)];
  const speed = 10 + Math.random() * 9 + dif * 5;
  const z = SPAWN_Z - Math.random() * 6;
  spawnCar(lane, speed, z);
}

function updateSpawns(dt) {
  const dif = Math.min(1, state.time / 110);

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnTimer = (1.2 - dif * 0.66) + Math.random() * 0.25;
    trySpawnTraffic(dif);
  }

  coinTimer -= dt;
  if (coinTimer <= 0) {
    coinTimer = 2.0 + Math.random() * 1.8;
    const lane = LANES[Math.floor(Math.random() * LANES.length)];
    let blocked = false;
    for (const c of traffic) {
      if (c.position.x === lane && c.position.z < -100 && c.position.z > SPAWN_Z - 20) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      for (let i = 0; i < 3; i++) spawnCoin(lane, SPAWN_Z + 4 - i * 4.5);
    }
  }
}

function updateTraffic(dt) {
  for (let i = traffic.length - 1; i >= 0; i--) {
    const car = traffic[i];
    if (state.mode !== 'playing') continue;
    const rel = state.speed - car.userData.speed;
    car.position.z += rel * dt;
    if (car.position.z > 16) {
      removeTrafficAt(i);
      continue;
    }
    if (Math.abs(car.position.z) < 3.3 && Math.abs(car.position.x - playerX) < 1.55) {
      crash();
      break;
    }
  }
}

function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.rotation.y += dt * 3.2;
    if (state.mode !== 'playing') continue;
    c.position.z += state.speed * dt;
    if (c.position.z > 10) {
      removeCoinAt(i);
      continue;
    }
    if (Math.abs(c.position.z) < 2.4 && Math.abs(c.position.x - playerX) < 1.5) {
      state.coins += 1;
      playCoin();
      removeCoinAt(i);
    }
  }
}

/* ---------- scenery scrolling ---------- */
function updateScenery(dz) {
  if (!dz) return;

  for (let i = 0; i < dashZ.length; i++) {
    let z = dashZ[i] + dz;
    if (z > 15) z -= DASH_SPAN;
    dashZ[i] = z;
  }
  writeDashes();

  for (let i = 0; i < postZ.length; i++) {
    let z = postZ[i] + dz;
    if (z > 15) z -= POST_SPAN;
    postZ[i] = z;
  }
  writePosts();

  for (const p of palms) {
    p.position.z += dz;
    if (p.position.z > 26) {
      p.position.z -= PALM_SPAN;
      const side = Math.random() < 0.5 ? 1 : -1;
      p.position.x = side > 0 ? 7.6 + Math.random() * 3.4 : -(7.6 + Math.random() * 3.4);
      p.rotation.y = Math.random() * Math.PI * 2;
      const s = 0.85 + Math.random() * 0.35;
      p.scale.setScalar(s);
    }
  }

  for (const d of dunes) {
    d.position.z += dz;
    if (d.position.z > 150) {
      d.position.z -= DUNE_SPAN;
      const side = Math.random() < 0.5 ? 1 : -1;
      d.position.x = side * (42 + Math.random() * 45);
    }
  }
}

/* ---------- camera ---------- */
function updateCamera(dt, t) {
  const cfg = camCfg;
  const fovTarget = cfg.fov + (state.mode === 'playing' ? clamp((state.speed - 26) * 0.22, 0, 12) : 0);
  camera.fov += (fovTarget - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();

  state.shake *= Math.exp(-dt * 3.5);
  const speedShake = state.mode === 'playing' ? 0.006 + Math.max(0, state.speed - 30) * 0.0007 : 0;
  const amp = speedShake + state.shake * 0.35;
  const sx = (Math.random() - 0.5) * amp;
  const sy = (Math.random() - 0.5) * amp;

  camera.position.set(playerX * 0.5 + sx, cfg.y + sy, cfg.z);
  camera.lookAt(playerX * 0.4, 1.15, cfg.lookZ);
}

/* ---------- main loop ---------- */
let last = performance.now();
let hudTick = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0.016;
  if (dt > 0.05) dt = 0.05;
  const t = now / 1000;

  let stepSpeed = 0;

  if (state.mode === 'playing') {
    state.time += dt;
    state.speed = 26 + Math.min(state.time, 130) * 0.2;
    state.distance += state.speed * dt;
    stepSpeed = state.speed;

    const kdir = ((keys['ArrowRight'] || keys['KeyD']) ? 1 : 0) - ((keys['ArrowLeft'] || keys['KeyA']) ? 1 : 0);
    if (kdir !== 0 && dragId === null) {
      targetX = clamp(targetX + kdir * 9.5 * dt, -3.75, 3.75);
    }

    playerX += (targetX - playerX) * (1 - Math.exp(-dt * 11));
    player.position.x = playerX;
    const steer = clamp(targetX - playerX, -1.6, 1.6);
    player.rotation.z = -steer * 0.13;
    player.rotation.y = -steer * 0.11;
    player.position.y = Math.abs(Math.sin(t * 15)) * 0.012 * Math.min(1, state.speed / 40);

    updateSpawns(dt);
    updateTraffic(dt);
    updateCoins(dt);
    updateAudio(true);
  } else {
    if (state.mode === 'menu') stepSpeed = 14;
    updateTraffic(dt);
    updateCoins(dt);
    updateAudio(false);
    if (state.mode === 'over') {
      player.rotation.z += (0 - player.rotation.z) * Math.min(1, dt * 4);
    }
  }

  updateScenery(stepSpeed * dt);

  updateCamera(dt, t);

  skyRig.position.set(camera.position.x, 0, camera.position.z);
  sunLight.position.set(playerX - 18, 34, -34);
  sunLight.target.position.set(playerX, 0, -10);
  sunLight.target.updateMatrixWorld();

  hudTick += dt;
  if (hudTick > 0.08) {
    hudTick = 0;
    if (state.mode === 'playing') updateHud();
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  camera.aspect = w / Math.max(1, h);
  camCfg = getCamCfg();
  camera.fov = camCfg.fov;
  camera.updateProjectionMatrix();
});

document.addEventListener('visibilitychange', () => {
  last = performance.now();
});

requestAnimationFrame(frame);

/* ---------- service worker (offline-ish) ---------- */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
