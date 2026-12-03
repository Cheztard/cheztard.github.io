import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import GUI from 'lil-gui';

// ---------- config ----------
const CFG = {
  bg: 0xe1e1e1,
  loop: 4,            // seconds, idle rock period = MP4 length
  idleTilt: 0.06,     // rad, idle rock amplitude
  maxTilt: 0.22,      // rad, max tilt from mouse / gyro
  idleAfter: 2.5,     // seconds without input before idle takes over
  rec: { w: 1920, h: 1080, fps: 24, bitrate: 20e6 },
};

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(CFG.bg);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;

const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 100);

// ---------- camera presets + post ----------
const PRESETS = {
  front: { side: 0, orbit: 0, tilt: -2, roll: 0, zoom: 1, lens: 40, aim: 1.28, blur: 0.15, focus: 'centre' },
  video: { side: 0, orbit: 12, tilt: -22, roll: -14, zoom: 0.4, lens: 75, aim: 0.9, blur: 0.6, focus: 'centre' },
  donut: { side: 0, orbit: 75, tilt: -2, roll: 0, zoom: 0.32, lens: 110, aim: 1.1, blur: 1.2, focus: 'donut' },
  roll: { side: 2.9, orbit: 55, tilt: 6, roll: -6, zoom: 0.4, lens: 55, aim: 1.1, blur: 3, focus: 'donut' },
};
const CAM = { ...PRESETS.front };

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bokeh = new BokehPass(scene, camera, { focus: 14, aperture: 0, maxblur: 0.03 });
composer.addPass(bokeh);
composer.addPass(new OutputPass());

const key = new THREE.DirectionalLight(0xffffff, 2.6);
key.position.set(-3, 7, 10);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 6;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -5, near: 1, far: 30 });
scene.add(key);
scene.add(new THREE.HemisphereLight(0xffffff, 0xbdbdbd, 0.45));

// ---------- procedural textures ----------
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

function terrazzo(base, count, seed, repeat) {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      const x = r() * w, y = r() * h;
      const s = r() < 0.92 ? 1 + r() * 3.2 : 4 + r() * 5;
      const v = 70 + r() * 90 | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      const n = 5 + (r() * 3 | 0);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, rr = s * (0.6 + r() * 0.6);
        // draw wrapped so speckles tile
        k ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.fill();
    }
  }, repeat);
}

function marble(seed) {
  return canvasTex(1024, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#f4f4f3'; g.fillRect(0, 0, w, h);
    g.filter = 'blur(3px)';
    for (let i = 0; i < 22; i++) {
      let x = r() * w, y = r() * h, a = r() * Math.PI * 2;
      g.strokeStyle = `rgba(140,140,145,${0.12 + r() * 0.22})`;
      g.lineWidth = 1.5 + r() * 4;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 90; k++) {
        a += (r() - 0.5) * 0.6; x += Math.cos(a) * 9; y += Math.sin(a) * 5;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.filter = 'none';
  });
}

// ---------- materials ----------
const M = {
  white: new THREE.MeshStandardMaterial({ color: 0xf3f3f1, roughness: 0.5 }),
  matte: new THREE.MeshStandardMaterial({ color: 0xf1f1ef, roughness: 0.85 }),
  beam: new THREE.MeshStandardMaterial({ map: terrazzo('#f1f1ee', 2600, 7, [1, 3.7]), roughness: 0.75 }),
  speck: new THREE.MeshStandardMaterial({ map: terrazzo('#efefec', 1800, 11, [2, 1]), roughness: 0.8 }),
  concrete: new THREE.MeshStandardMaterial({ map: terrazzo('#dededb', 3500, 19, [3, 1]), roughness: 0.95 }),
  marble: new THREE.MeshStandardMaterial({ map: marble(3), roughness: 0.3 }),
  frosted: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, opacity: 0.8 }),
  red: new THREE.MeshStandardMaterial({ color: 0xcc0a12, roughness: 0.38 }),
  ink: new THREE.MeshStandardMaterial({ color: 0x3d3d3d, roughness: 0.55 }),
};

function mesh(geo, mat, parent, pos = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ---------- layout (world units, beam centre at y = 0) ----------
const BEAM_R = 0.33, BEAM_LEN = 7.6;
const CONE_R = 0.75, CONE_H = 1.35, CONE_TOP = -BEAM_R + 0.02;
const TIP = CONE_TOP - CONE_H;              // balance point
const TOP = BEAM_R - TIP;                   // beam top, in rig space
const DOME_R = 2.9;

// base dome (static)
mesh(new THREE.SphereGeometry(DOME_R, 96, 48), M.matte, scene, [0, TIP - DOME_R, 0]);

// rig pivots on the cone tip
const rig = new THREE.Group();
rig.position.y = TIP;
scene.add(rig);

const cone = mesh(new THREE.ConeGeometry(CONE_R, CONE_H, 96), M.white, rig, [0, CONE_H / 2, 0]);
cone.rotation.x = Math.PI;

const beamGeo = new THREE.CapsuleGeometry(BEAM_R, BEAM_LEN - BEAM_R * 2, 16, 64);
{ // capsule UVs bunch the straight part into one step; map v linearly along the length
  const pos = beamGeo.attributes.position, uv = beamGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / BEAM_LEN + 0.5);
}
const beam = mesh(beamGeo, M.beam, rig, [0, -TIP, 0]);
beam.rotation.z = Math.PI / 2;

// wobble pivots: each lags behind the beam with a damped spring
const pivots = [];
function pivot(parent, pos, k, c, gain, parentPivot = null) {
  const g = new THREE.Group();
  g.position.set(...pos);
  parent.add(g);
  const p = { g, phi: 0, w: 0, acc: 0, k, c, gain, parent: parentPivot };
  pivots.push(p);
  return p;
}

// left stack: terrazzo ball, marble sphere, frosted C
const XL = -3.05, SB = 0.4, MB = 0.8;
mesh(new THREE.SphereGeometry(SB, 64, 32), M.speck, rig, [XL, TOP + SB, 0]);
const pL1 = pivot(rig, [XL, TOP + SB * 2, 0], 60, 4, 0.35);
mesh(new THREE.SphereGeometry(MB, 96, 48), M.marble, pL1.g, [0, MB, 0]).rotation.set(0.4, 0.8, 0.2);
const pL2 = pivot(pL1.g, [0, MB * 2, 0], 45, 2.5, 0.5, pL1);
{
  const RO = 0.62, RI = 0.47, a0 = THREE.MathUtils.degToRad(50), a1 = THREE.MathUtils.degToRad(318);
  const s = new THREE.Shape();
  s.absarc(0, 0, RO, a0, a1, false);
  s.absarc(0, 0, RI, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 64 });
  geo.translate(0, 0, -0.1);
  mesh(geo, M.frosted, pL2.g, [0, RO + 0.02, 0]);
}

// centre stack: bowl, ball, plaque with logo
const BOWL = 0.84, BALL = 0.28;
const bowlGeo = new THREE.SphereGeometry(BOWL, 96, 48, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const bowl = mesh(bowlGeo, M.white, rig, [0, TOP + BOWL, 0]);
const cap = mesh(new THREE.CircleGeometry(BOWL, 96), M.white, bowl);
cap.rotation.x = -Math.PI / 2;
const pC1 = pivot(rig, [0, TOP + BOWL, 0], 55, 3.5, 0.4);
mesh(new THREE.SphereGeometry(BALL, 48, 24), M.white, pC1.g, [0, BALL, 0]);
const pC2 = pivot(pC1.g, [0, BALL * 2, 0], 40, 2.2, 0.6, pC1);
const PL = { w: 2.7, h: 1.08, d: 0.28 };
mesh(new RoundedBoxGeometry(PL.w, PL.h, PL.d, 6, 0.05), M.white, pC2.g, [0, PL.h / 2, 0]);

// right stack: concrete ring, hourglass, squiggle
const XR = 3.08, TR = 0.55, TT = 0.18;
// donut rolls along the beam; the hourglass rides upright on top of it
const carrier = new THREE.Group();
carrier.position.set(XR, TOP, 0);
rig.add(carrier);
const donut = mesh(new THREE.TorusGeometry(TR, TT, 48, 128), M.concrete, carrier, [0, TR + TT, 0]);
const pR1 = pivot(carrier, [0, (TR + TT) * 2 - 0.03, 0], 70, 5, 0.12);   // seated slightly into the ring
const HG = [[0, 0], [0.16, 0], [0.27, 0.04], [0.33, 0.1], [0.34, 0.26], [0.14, 0.62], [0.32, 1.12], [0.31, 1.15], [0, 1.15]]
  .map(([x, y]) => new THREE.Vector2(x, y));
mesh(new THREE.LatheGeometry(HG, 96), M.white, pR1.g);
const pR2 = pivot(pR1.g, [0, 1.15, 0], 30, 1.6, 0.7, pR1);
{
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    pts.push(new THREE.Vector3(0.2 * Math.sin(u * Math.PI * 4) * Math.min(1, u * 5), u * 1.15, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const RS = 0.075;
  mesh(new THREE.TubeGeometry(curve, 200, RS, 24), M.white, pR2.g);
  mesh(new THREE.SphereGeometry(RS, 24, 12), M.white, pR2.g, pts[0].toArray());
  mesh(new THREE.SphereGeometry(RS, 24, 12), M.white, pR2.g, pts[60].toArray());
}

// focus targets for depth of field
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
const FOCUS = { centre: null, donut, bowl, 'left stack': pL1.g, plaque: pC2.g };

// ---------- wordmark (from SVG) ----------
// the SVG is an auto-trace with small bumps; resample + smooth the outlines so the bevel reads clean
function smoothPts(src, step = 1, iters = 18) {
  const pts = src.slice();
  if (pts.length > 1 && pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop();
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(a.distanceTo(b) / step));
    for (let k = 0; k < n; k++) out.push(a.clone().lerp(b, k / n));
  }
  let cur = out;
  for (let it = 0; it < iters; it++) {
    cur = cur.map((p, i) => {
      const a = cur[(i - 1 + cur.length) % cur.length], b = cur[(i + 1) % cur.length];
      return new THREE.Vector2((a.x + 2 * p.x + b.x) / 4, (a.y + 2 * p.y + b.y) / 4);
    });
  }
  return cur;
}
function smoothShape(shape) {
  const s = new THREE.Shape(smoothPts(shape.getPoints(6)));
  s.holes = shape.holes.map(h => new THREE.Path(smoothPts(h.getPoints(6))));
  return s;
}

fetch('./assets/geo-mild-wordmark.svg').then(r => r.text()).then(txt => {
  const { paths } = new SVGLoader().parse(txt);
  for (const p of paths) {
    const isGeo = p.userData.style.fill.toUpperCase() === '#ED1C24';
    const raw = SVGLoader.createShapes(p);
    const shapes = isGeo ? raw.map(smoothShape) : raw;   // smoothing shrinks small shapes (the i dot), so only the round GEO letters get it
    const depth = isGeo ? 32 : 6;
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth, curveSegments: 4,
      bevelEnabled: true, bevelThickness: isGeo ? 2 : 0.6, bevelSize: isGeo ? 1.2 : 0.4, bevelSegments: 3,
    });
    geo.scale(0.01, -0.01, -0.01);          // svg units -> world, flip y (and z to keep winding)
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -b.min.z);
    if (isGeo) {
      geo.translate(0, 0, -(b.max.z - b.min.z) / 2);
      mesh(geo, M.red, pC2.g, [0, PL.h - 0.03, 0]);
    } else {
      const hgt = b.max.y - b.min.y;
      mesh(geo, M.ink, pC2.g, [0, (PL.h - hgt) / 2, PL.d / 2]);
    }
  }
});

// ---------- input ----------
let inputTarget = 0, lastInput = -1e9, gyroOn = false;
const now = () => performance.now() / 1000;

addEventListener('pointermove', e => {
  if (e.target.closest && e.target.closest('.lil-gui')) return;
  if (gyroOn && e.pointerType !== 'mouse') return;
  const nx = (e.clientX / innerWidth) * 2 - 1;
  inputTarget = -THREE.MathUtils.clamp(nx, -1, 1) * CFG.maxTilt;
  lastInput = now();
});

function onOrient(e) {
  if (e.gamma == null) return;
  const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
  let tilt = e.gamma;
  if (ang === 90) tilt = e.beta; else if (ang === -90 || ang === 270) tilt = -e.beta;
  inputTarget = -THREE.MathUtils.clamp(tilt / 30, -1, 1) * CFG.maxTilt;
  lastInput = now();
  gyroOn = true;
}

const gyroBtn = document.getElementById('gyro');
if (typeof DeviceOrientationEvent !== 'undefined') {
  if (typeof DeviceOrientationEvent.requestPermission === 'function' && matchMedia('(pointer: coarse)').matches) {
    gyroBtn.style.display = 'block';           // iOS needs a tap
    gyroBtn.onclick = async () => {
      try {
        if (await DeviceOrientationEvent.requestPermission() === 'granted') {
          addEventListener('deviceorientation', onOrient);
          gyroBtn.style.display = 'none';
        }
      } catch (err) { console.warn(err); }
    };
  } else {
    addEventListener('deviceorientation', onOrient);
  }
}

// ---------- simulation ----------
const S = { th: 0, om: 0, blend: 0, x: 0, v: 0 };
const ROLL = { g: 4.9, k: 3, c: 1.2 };   // rolling accel, pull back to spot, damping
const BEAM_K = 16, BEAM_C = 3.2;

function idleTarget(t) { return CFG.idleTilt * Math.sin((t / CFG.loop) * Math.PI * 2); }

function step(dt, t, useInput) {
  const want = useInput && now() - lastInput < CFG.idleAfter ? 1 : 0;
  S.blend += (want - S.blend) * Math.min(1, dt * 3);
  const target = THREE.MathUtils.lerp(idleTarget(t), inputTarget, S.blend);
  const alpha = BEAM_K * (target - S.th) - BEAM_C * S.om;
  S.om += alpha * dt;
  S.th += S.om * dt;
  // donut: rolls downhill along the beam, gently pulled back to its spot
  const ax = -ROLL.g * Math.sin(S.th) - ROLL.k * S.x - ROLL.c * S.v;
  S.v += ax * dt;
  S.x += S.v * dt;
  pR1.extra = ax * 0.1;                   // hourglass sways slightly with the donut's acceleration
  for (const p of pivots) {
    const drive = alpha + (p.parent ? p.parent.acc : 0) + (p.extra || 0);
    p.acc = -p.k * p.phi - p.c * p.w - p.gain * drive;
    p.w += p.acc * dt;
    p.phi += p.w * dt;
  }
}

function apply() {
  rig.rotation.z = S.th;
  carrier.position.x = XR + S.x;
  donut.rotation.z = -S.x / (TR + TT);    // roll without slipping
  for (const p of pivots) p.g.rotation.z = p.phi;
  pR1.g.rotation.z = THREE.MathUtils.clamp(pR1.phi, -0.04, 0.04);   // base disc must stay on the donut
}

const target = new THREE.Vector3();
function placeCamera(t, aspect) {
  camera.aspect = aspect;
  camera.setFocalLength(CAM.lens);                         // updates fov + projection
  const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fit = Math.max(3.6 / halfV, 4.6 / (halfV * aspect));
  const ph = (t / CFG.loop) * Math.PI * 2;
  const push = 1 - 0.025 * (0.5 - 0.5 * Math.cos(ph));   // slow push in / out, loops
  const dist = fit * CAM.zoom * push;
  const yaw = THREE.MathUtils.degToRad(CAM.orbit) + 0.01 * Math.sin(ph);
  const el = THREE.MathUtils.degToRad(CAM.tilt);
  target.set(CAM.side, CAM.aim, 0);
  camera.position.set(
    CAM.side + Math.sin(yaw) * Math.cos(el) * dist,
    CAM.aim + Math.sin(el) * dist,
    Math.cos(yaw) * Math.cos(el) * dist,
  );
  camera.lookAt(target);
  camera.rotateZ(THREE.MathUtils.degToRad(CAM.roll));
  bokeh.enabled = CAM.blur > 0;
  bokeh.uniforms.focus.value = focusDistance(dist);
  bokeh.uniforms.aperture.value = CAM.blur * 0.002;
}

function focusDistance(dist) {
  const obj = FOCUS[CAM.focus];
  if (!obj) return dist;
  obj.getWorldPosition(_v);
  return _v.sub(camera.position).dot(camera.getWorldDirection(_d));   // depth along view axis
}

// ---------- slider panel ----------
const gui = new GUI({ title: 'Camera' });
gui.add(CAM, 'orbit', -80, 80, 1).name('Orbit °');
gui.add(CAM, 'tilt', -40, 40, 1).name('Tilt °');
gui.add(CAM, 'roll', -45, 45, 1).name('Roll °');
gui.add(CAM, 'zoom', 0.2, 1.6, 0.01).name('Zoom');
gui.add(CAM, 'lens', 18, 135, 1).name('Lens mm');
gui.add(CAM, 'aim', -1.5, 4, 0.01).name('Aim height');
gui.add(CAM, 'side', -4, 4, 0.01).name('Aim side');
gui.add(CAM, 'blur', 0, 4, 0.01).name('Blur');
gui.add(CAM, 'focus', Object.keys(FOCUS)).name('Focus on');
const setPreset = k => { Object.assign(CAM, PRESETS[k]); gui.controllersRecursive().forEach(c => c.updateDisplay()); };
gui.add({ front: () => setPreset('front') }, 'front').name('Front');
gui.add({ video: () => setPreset('video') }, 'video').name('Video angle');
gui.add({ donut: () => setPreset('donut') }, 'donut').name('Donut close-up');
gui.add({ roll: () => setPreset('roll') }, 'roll').name('Donut roll');
if (innerWidth < 700) gui.close();

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

// ---------- loop ----------
const SUB = 1 / 240;
let recording = false, simT = 0, last = now();

renderer.setAnimationLoop(() => {
  if (recording) return;
  const n = now(), dt = Math.min(0.1, n - last);
  last = n;
  for (let a = 0; a < dt; a += SUB) { simT += SUB; step(SUB, simT, true); }
  apply();
  placeCamera(simT, innerWidth / innerHeight);
  composer.render();
});

// ---------- MP4 recording (WebCodecs, frame by frame) ----------
const recBtn = document.getElementById('rec');
recBtn.onclick = async () => {
  if (recording) return;
  const { w, h, fps, bitrate } = CFG.rec;
  const config = { codec: 'avc1.640028', width: w, height: h, bitrate, framerate: fps };
  if (!('VideoEncoder' in window) || !(await VideoEncoder.isConfigSupported(config)).supported) {
    recBtn.textContent = 'MP4 needs Chrome / Edge';
    return;
  }
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  recording = true;
  recBtn.disabled = true;

  const prevRatio = renderer.getPixelRatio();
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(1);
  composer.setSize(w, h);

  // warm up idle motion so the loop is seamless
  Object.assign(S, { th: 0, om: 0, blend: 0 });
  pivots.forEach(p => Object.assign(p, { phi: 0, w: 0, acc: 0 }));
  S.x = S.v = 0;
  for (let t = -CFG.loop * 4; t < 0; t += SUB) step(SUB, t, false);

  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h }, fastStart: 'in-memory' });
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => console.error(e) });
  enc.configure(config);

  const frames = Math.round(CFG.loop * fps);
  let t = 0;
  for (let i = 0; i < frames; i++) {
    const ft = i / fps;
    while (t < ft) { step(SUB, t, false); t += SUB; }
    apply();
    placeCamera(ft, w / h);
    composer.render();
    const vf = new VideoFrame(renderer.domElement, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
    enc.encode(vf, { keyFrame: i % fps === 0 });
    vf.close();
    recBtn.textContent = `Rendering ${Math.round((i / frames) * 100)}%`;
    if (enc.encodeQueueSize > 4) await new Promise(r => enc.addEventListener('dequeue', r, { once: true }));
    else await new Promise(r => setTimeout(r));
  }
  await enc.flush();
  muxer.finalize();

  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([muxer.target.buffer], { type: 'video/mp4' }));
  a.download = `geo-mild-balance-${w}x${h}.mp4`;
  a.click();

  renderer.setPixelRatio(prevRatio);
  resize();
  simT = 0; last = now();
  recBtn.textContent = 'Record MP4';
  recBtn.disabled = false;
  recording = false;
};

// for headless checks
window.__ready = true;
window.__cam = CAM;
