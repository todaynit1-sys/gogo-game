// 공용 3D 무대 — 해질녘 옥상. 게임마다 이 위에 자기 경기장과 말을 올린다.
// 각 게임의 *3d.js 가 불러 쓴다. (게임 규칙 파일은 이 파일을 직접 불러오지 않는다)

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
import { bodyColors, personStyle } from "../avatar.js?v=5";
export { THREE };

// 블렌더로 만든 모델 묶음 (tools/blender/make_kit.py → public/models/kit.glb). 못 불러오면 예전처럼 코드로 만든 모양을 쓴다.
let KIT = null;
const FACE_MATS = new Set(["ink", "white", "blush", "shade", "tape", "sock", "gold", "pink", "eye", "iris", "hairshine"]);
try {
  const { GLTFLoader } = await import("https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync("/models/kit.glb?v=3");
  KIT = {};
  for (const o of gltf.scene.children) KIT[o.name] = o;
  // 얼굴의 눈·볼 같은 작은 부품은 그림자를 만들지 않는다(그리는 횟수 절약)
  gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = !FACE_MATS.has(o.material && o.material.name); o.receiveShadow = true; } });
} catch { KIT = null; }
// 모델 하나 꺼내기(같은 모양·재질을 나눠 쓰는 복사본). 없으면 null
export function kit(name) { return KIT && KIT[name] ? KIT[name].clone(true) : null; }
const tintCache = new Map();      // 재질 이름|색 → 재질 (색마다 하나만)
// 사람 모델 색 바꾸기: 재질 "body"(윗옷)·"dark"(바지)·"skin"·"hair"·"hairshine" 를 색별로 하나씩 만들어 갈아 끼운다
// 노을·밤 조명에서도 얼굴·옷이 어둡게 가라앉지 않게 제 색으로 살짝 빛나게 한다(블렌더 미리보기와 같은 값)
const EMIT = { skin: 0.22, body: 0.1, dark: 0.06, hair: 0.06 };
function recolor(o, cols) {
  o.traverse((m) => {
    if (!m.isMesh || !m.material) return;
    const nm = m.material.name, col = cols[nm];
    if (col == null) return;
    const key = nm + "|" + col;
    if (!tintCache.has(key)) { const c = m.material.clone(); c.color.set(col); if (EMIT[nm] && c.emissive) c.emissive.set(col).multiplyScalar(EMIT[nm]); tintCache.set(key, c); }
    m.material = tintCache.get(key);
  });
  return o;
}

// 색을 흰색 쪽으로 k 만큼 (머리 윤기 색)
function lighten(hex, k) {
  const n = parseInt(String(hex).replace("#", ""), 16) || 0, f = (v) => Math.round(v + (255 - v) * k);
  return (f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255);
}

export const LW = 960, LH = 540;      // 2D 화면 크기(점수판·이름표를 얹을 좌표)
export const mat = (color, rough = 0.85, extra) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
export const basic = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export function mesh(geo, m, x = 0, y = 0, z = 0, cast = true, recv = true) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = recv; return o; }
export function canvasTex(w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const mkRng = (seed) => { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const BLOB_G = () => new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
export function blob(r, opacity = 0.3) { const m = new THREE.Mesh(BLOB_G(), basic(0x241a3a, { transparent: true, opacity, depthWrite: false })); m.scale.set(r, 1, r); m.position.y = 0.04; return m; }

// 옥상 무대 만들기. roofW×roofD 크기의 옥상, 둘레에 난간·화분·줄전구·구경꾼, 멀리 도시.
// sky: "dusk"(노을) | "night"(달밤) | "day"(낮)
export function createStage({ touch = false, roofW = 26, roofD = 22, sky = "dusk", fans = true, floor = 0xdcb692 } = {}) {
  const rng = mkRng(20261121 + roofW * 7 + roofD);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  const k = touch ? 1 : 1.5;
  renderer.setPixelRatio(1); renderer.setSize(Math.round(LW * k), Math.round(LH * k), false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const SKY = {
    dusk: { g: ["#7a86c4", "#f0a48a", "#ffc98f", "#ffe2ad"], fog: 0xf6b98c, hemi: [0xffdcb8, 0x86709c, 1.15], sun: [0xffb070, 3.1], lit: 0.4, glow: 0x7a5a30, far: 0xe7a785 },
    night: { g: ["#161a4a", "#2c2f78", "#5a4f9e", "#8d6fae"], fog: 0x3a3a7c, hemi: [0xaab4ff, 0x3a2f5c, 1.25], sun: [0xcfd6ff, 1.7], lit: 0.7, glow: 0xb08a40, far: 0x2a2c66 },
    day: { g: ["#4aa3f0", "#8ccbff", "#c9ecff", "#f2fbff"], fog: 0xcfeaff, hemi: [0xffffff, 0x9fb0c8, 1.5], sun: [0xfff2d6, 2.6], lit: 0.1, glow: 0x30281a, far: 0xb8d8ee },
  }[sky] || null;
  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); SKY.g.forEach((col, i) => g.addColorStop([0, 0.35, 0.6, 1][i], col)); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  scene.fog = new THREE.Fog(SKY.fog, 38, 110);
  const cam = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 240);

  scene.add(new THREE.HemisphereLight(...SKY.hemi));
  const sun = new THREE.DirectionalLight(...SKY.sun);
  sun.position.set(-17, 11, -9); sun.castShadow = true;
  sun.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048);
  const ext = Math.max(roofW, roofD) * 0.62;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 70 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  const disc = new THREE.Mesh(new THREE.SphereGeometry(sky === "night" ? 5 : 7, 20, 14), basic(sky === "night" ? 0xf4f1dc : 0xfff3cc, { fog: false }));
  disc.position.set(-120, sky === "day" ? 70 : 34, -70); scene.add(disc);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "rgba(255,240,200,.9)"); g.addColorStop(1, "rgba(255,200,140,0)"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(disc.position); glow.scale.set(80, 80, 1); scene.add(glow);

  // 옥상 바닥과 난간
  const hw = roofW / 2, hd = roofD / 2, wall = mat(0xedcfa6), cap = mat(0xc99a72), post = mat(0x39406e, 0.6), wood = mat(0xa9744c);
  scene.add(mesh(box(roofW, 2, roofD), mat(floor), 0, -1, 0, false));
  for (const [w, d, x, z] of [[0.6, roofD, -hw + 0.3, 0], [0.6, roofD, hw - 0.3, 0], [roofW, 0.6, 0, -hd + 0.3], [roofW, 0.6, 0, hd - 0.3]]) {
    scene.add(mesh(box(w, 1.1, d), wall, x, 0.55, z), mesh(box(w + 0.2, 0.14, d + 0.2), cap, x, 1.17, z));
  }
  const groove = mat(0xc9a27e);
  for (let z = -hd + 2; z < hd; z += 3) scene.add(mesh(box(roofW - 1.2, 0.02, 0.06), groove, 0, 0.005, z, false));

  // 화분
  const greens = [mat(0x5fae5a, 0.9, { flatShading: true }), mat(0x3f8f5a, 0.9, { flatShading: true }), mat(0x86c56a, 0.9, { flatShading: true })];
  const potM = mat(0xc9653e), ico = new THREE.IcosahedronGeometry(1, 1), potG = new THREE.CylinderGeometry(0.38, 0.27, 0.55, 12);
  let plantN = 0;
  const plant = (x, z, s = 1) => {
    const k = kit(["plant_a", "plant_c", "plant_b"][plantN++ % 3]);
    if (k) { k.position.set(x, 0, z); k.scale.setScalar(s * 1.05); k.rotation.y = rng() * 6.28; scene.add(k); return; }
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
    g.add(mesh(potG, potM, 0, 0.28, 0));
    for (let i = 0; i < 4; i++) { const m = mesh(ico, greens[i % 3], (rng() - 0.5) * 0.5, 0.75 + rng() * 0.45, (rng() - 0.5) * 0.5); m.scale.setScalar(0.3 + rng() * 0.22); g.add(m); }
    scene.add(g);
  };
  for (const sx of [-1, 1]) { plant(sx * (hw - 1.3), -hd + 1.3, 1.5); plant(sx * (hw - 1.2), hd - 1.4, 1.3); plant(sx * (hw - 1.2), -hd * 0.3, 1); }

  // 먼 쪽 벤치와 구경꾼
  const fanList = [];
  if (fans) {
    for (let x0 = -hw + 4.4; x0 <= hw - 4.3; x0 += 3.7) {
      const z0 = -hd + 1.5;
      const kb = kit("bench");
      if (kb) { kb.position.set(x0, 0, z0); scene.add(kb); }
      else scene.add(mesh(box(3, 0.12, 0.6), wood, x0, 0.42, z0), mesh(box(0.1, 0.42, 0.1), wood, x0 - 1.3, 0.21, z0), mesh(box(0.1, 0.42, 0.1), wood, x0 + 1.3, 0.21, z0));
      for (let j = 0; j < 3; j++) {
        if (rng() < 0.18) continue;
        const f = makeFan(rng, x0 - 1 + j + (rng() - 0.5) * 0.15, 0.48, z0 + 0.02, (rng() - 0.5) * 0.4);
        scene.add(f.c.g); fanList.push(f);
      }
    }
  }
  // 줄전구와 깃발
  const bulbG = new THREE.SphereGeometry(0.1, 8, 6), bulbM = basic(0xfff2b8, { fog: false }), flagG = new THREE.ConeGeometry(0.19, 0.38, 3);
  const flagM = [0xff5d73, 0xffc93c, 0x4fa798, 0xfff8ea, 0x7b8fc0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
  const corners = [[-hw + 0.9, -hd + 0.9], [hw - 0.9, -hd + 0.9], [hw - 0.9, hd - 0.9], [-hw + 0.9, hd - 0.9]], wire = new THREE.LineBasicMaterial({ color: 0x4a4466 });
  for (const [x, z] of corners) { const kp = kit("pole"); if (kp) { kp.position.set(x, 0, z); scene.add(kp); } else scene.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.1, 8), post, x, 2.05, z)); }
  for (let c = 0; c < 3; c++) {      // 가까운 쪽(카메라 앞)은 비워 둔다
    const [x0, z0] = corners[(c + 3) % 4], [x1, z1] = corners[c], len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 0.95), pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = 4 - Math.sin(t * Math.PI) * 0.95;
      pts.push(new THREE.Vector3(x, y, z));
      if (i && i < n) { if (i % 2) { const b = new THREE.Mesh(bulbG, bulbM); b.position.set(x, y - 0.1, z); scene.add(b); } else { const f = new THREE.Mesh(flagG, flagM[((i / 2) | 0) % 5]); f.position.set(x, y - 0.22, z); f.rotation.set(Math.PI, c === 1 ? 0 : Math.PI / 2, 0); f.scale.set(1, 1, 0.08); scene.add(f); } }
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire));
  }

  // 먼 도시
  const winTex = (base, lit) => { const t = canvasTex(64, 128, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let y = 6; y < h - 6; y += 14) for (let x = 6; x < w - 8; x += 14) { c.fillStyle = rng() < lit ? "#ffe9a8" : "rgba(60,50,90,.35)"; c.fillRect(x, y, 8, 9); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 3); return t; };
  const tint = sky === "night" ? ["#5a5a96", "#4a4a86", "#6a5a96", "#54609a", "#48487c"] : sky === "day" ? ["#f1e4d0", "#e3d2c4", "#d4dcea", "#f6ead2", "#d9c9d2"] : ["#eeb690", "#dc9c88", "#c98d95", "#f3cba2", "#b98aa0"];
  const cityM = tint.map((c, i) => { const t = winTex(c, SKY.lit + (i % 2) * 0.1); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: SKY.glow, roughness: 0.9 }); });
  const r0 = Math.hypot(hw, hd) + 9;
  const BL = [["bldg_a", 7, 6, 22], ["bldg_b", 9, 7, 15], ["bldg_c", 6, 6, 30], ["bldg_d", 11, 8, 11]], baseM = mat(sky === "night" ? 0x4a4a86 : 0xc98d7c, 0.95);
  if (KIT && KIT.bldg_a) KIT.bldg_a.traverse((o) => { if (o.isMesh && o.material.name === "win_on") o.material.emissiveIntensity = sky === "night" ? 3.2 : sky === "day" ? 0.25 : 1.8; });
  // 바로 뒤 낮은 옥상: 옥탑·물탱크·실외기·파라솔 (배경 살림)
  if (kit("hut")) {
    const ny = -1.3, nz = -hd - 6.2, nw = Math.max(20, roofW * 0.85);
    scene.add(mesh(box(nw, 3, 10), mat(0xcfa888), 0, ny - 1.5, nz, false), mesh(box(nw + 0.4, 0.5, 10.4), mat(0xb98a6c), 0, ny - 0.1, nz, false));
    const put = (name, x, z, ry = 0, s = 1) => { const o = kit(name); if (!o) return; o.position.set(x, ny + 0.15, nz + z); o.rotation.y = ry; o.scale.setScalar(s); scene.add(o); };
    put("hut", -nw * 0.24, -1.2); put("tank", nw * 0.26, -1.0, 0.4); put("ac", nw * 0.02, -2.6); put("ac", nw * 0.02 + 1.7, -2.6);
    put("parasol", -nw * 0.02, 2.2, 0.3); put("crate", nw * 0.42, 2.6, 0.3); put("crate", nw * 0.42 - 1.05, 2.9, -0.2); put("crate", nw * 0.42 - 0.5, 2.7, 0.5, 0.8);
    put("plant_a", -nw * 0.44, 2.8, 0, 1.4); put("plant_b", nw * 0.13, 3.2, 0, 1.3); put("plant_c", -nw * 0.1, -3.4, 0, 1.2);
  }
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2 + rng() * 0.08, r = r0 + rng() * 34, w = 4 + rng() * 6, d = 4 + rng() * 6, top = -6 + rng() * (r > r0 + 18 ? 24 : 12);
    const kbd = kit(BL[i % 4][0]);
    if (kbd) {
      const [, bw, bd, bh] = BL[i % 4], s = 0.85 + rng() * 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r, ry = ((rng() * 4) | 0) * (Math.PI / 2) + (rng() - 0.5) * 0.5;
      kbd.scale.setScalar(s); kbd.position.set(x, top - bh * s, z); kbd.rotation.y = ry;
      kbd.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      const base = mesh(box(bw * s, 50, bd * s), baseM, x, top - bh * s - 25, z, false, false); base.rotation.y = ry;
      scene.add(kbd, base);
      continue;
    }
    const b = mesh(box(w, top + 46, d), cityM[i % 5], Math.cos(a) * r, (top - 46) / 2, Math.sin(a) * r, false, false);
    b.rotation.y = rng() * 0.6; scene.add(b);
  }
  scene.add(mesh(new THREE.CircleGeometry(170, 24).rotateX(-Math.PI / 2), basic(SKY.far), 0, -40, 0, false, false));
  if (sky !== "night") { const cloudM = basic(sky === "day" ? 0xffffff : 0xffe4d0, { fog: false, transparent: true, opacity: 0.85 }); for (let i = 0; i < 9; i++) { const a = rng() * 6.28, c = new THREE.Mesh(ico, cloudM); c.position.set(Math.cos(a) * 115, 34 + rng() * 26, Math.sin(a) * 115); c.scale.set(10 + rng() * 12, 2.4 + rng() * 2, 6 + rng() * 5); scene.add(c); } }

  const v3 = new THREE.Vector3();
  const S = {
    renderer, scene, cam, sun, cheer: false, lastT: 0, dt: 0,
    // 매 장면: 구경꾼을 움직이고 그린 캔버스를 돌려준다
    render(t) {
      S.dt = Math.min(0.1, Math.max(0, t - S.lastT)); S.lastT = t;
      for (const f of fanList) fanTick(f, t, S.cheer);
      renderer.render(scene, cam);
      return renderer.domElement;
    },
    // 3D 위치 → 2D 화면 좌표 (이름표 등을 얹을 때)
    project(x, y, z) { v3.set(x, y, z).project(cam); return [((v3.x + 1) / 2) * LW, ((1 - v3.y) / 2) * LH]; },
    dispose() {
      try {
        scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) for (const x of Array.isArray(m) ? m : [m]) { if (x.map) x.map.dispose(); x.dispose(); } });
        renderer.dispose(); renderer.forceContextLoss();
      } catch {}
    },
  };
  return S;
}

// ── 사람 캐릭터 (2등신 꼬마) ──
// 블렌더 부위(p_head·p_torso·p_armL/R·p_legL/R + hair_* + 모자·소품)를 관절 자리에 모아 조립한다.
// 피부·머리 색·머리 모양은 avatar.js 의 personStyle(look) 그대로 → 2D 초상화와 같은 사람.
const HAIR_KIT = ["hair_short", "hair_spiky", "hair_bob", "hair_twin", "hair_pony", "hair_curly", "hair_under", "hair_under", "hair_topbun"];      // 6·7 은 모자 밑 머리
const ACC_KIT = [null, "acc_glasses", "acc_sun", "hat_phones", "acc_band", "hat_cat", "hat_flower", "hat_ribbon", "hat_crown"];
const TOP_ACC = new Set(["hat_cat", "hat_crown"]);      // 모자와 겹치는 머리 위 소품
const GOBLIN = { skin: "#a990e8", hair: "#3a2a5e" };
// 사람 한 명의 모양 정하기. opts.cap 야구 모자, opts.goblin 도깨비(새총 과녁)
export function personLook(look, opts = {}) {
  const l = look || {}, ps = personStyle(l), hs = (ps.hairStyle | 0) % HAIR_KIT.length;
  const hat = opts.goblin ? "hat_horn" : opts.cap || hs === 6 ? "p_cap" : hs === 7 ? "hat_beanie" : null;
  let acc = opts.goblin ? null : ACC_KIT[(l.a | 0) % ACC_KIT.length];
  if (hat && TOP_ACC.has(acc)) acc = null;
  return { skin: opts.goblin ? GOBLIN.skin : ps.skin, hair: opts.goblin ? GOBLIN.hair : ps.hair, hairKit: opts.goblin ? "hair_spiky" : HAIR_KIT[hs], hat, acc };
}

// 블렌더 모델이 없을 때: 상자·공으로 만든 사람 (모양·재질은 처음 한 번만 만든다)
let FB = null;
const fbMat = (col) => { const k = "fb|" + col; if (!tintCache.has(k)) tintCache.set(k, mat(col, 0.6)); return tintCache.get(k); };
function fbPerson(body, cols) {
  if (!FB) FB = {
    torso: new THREE.CylinderGeometry(0.16, 0.2, 0.34, 12), hip: new THREE.SphereGeometry(0.19, 12, 8), head: new THREE.SphereGeometry(0.36, 18, 14),
    hair: new THREE.SphereGeometry(0.39, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), eye: new THREE.SphereGeometry(0.06, 8, 6),
    sleeve: new THREE.CylinderGeometry(0.075, 0.065, 0.12, 8).translate(0, -0.05, 0), arm: new THREE.CylinderGeometry(0.05, 0.047, 0.16, 8).translate(0, -0.17, 0), hand: new THREE.SphereGeometry(0.064, 8, 6).translate(0, -0.25, 0),
    leg: new THREE.CylinderGeometry(0.085, 0.06, 0.26, 8).translate(0, -0.13, 0), shoe: new THREE.SphereGeometry(0.085, 8, 6).scale(0.85, 0.68, 1.3).translate(0, -0.245, 0.03),
    ink: basic(0x2b2d4e), shoeM: mat(0x2b2d6e, 0.5),
  };
  const b = fbMat(cols.body), d = fbMat(cols.dark), s = fbMat(cols.skin), h = fbMat(cols.hair);
  body.add(mesh(FB.torso, b, 0, 0.42, 0, true, false), mesh(FB.hip, d, 0, 0.27, 0, true, false));
  const head = new THREE.Group(); head.position.y = 0.6;
  head.add(mesh(FB.head, s, 0, 0.33, 0, true, false), mesh(FB.hair, h, 0, 0.35, -0.02, true, false));
  for (const e of [-1, 1]) { const eye = new THREE.Mesh(FB.eye, FB.ink); eye.position.set(e * 0.13, 0.3, 0.31); eye.scale.set(0.8, 1.2, 0.5); head.add(eye); }
  const limb = (x, y, parts) => { const g = new THREE.Group(); g.position.set(x, y, 0); for (const [geo, m] of parts) g.add(mesh(geo, m, 0, 0, 0, true, false)); body.add(g); return g; };
  const armL = limb(0.215, 0.55, [[FB.sleeve, b], [FB.arm, s], [FB.hand, s]]), armR = limb(-0.215, 0.55, [[FB.sleeve, b], [FB.arm, s], [FB.hand, s]]);
  const legL = limb(0.095, 0.3, [[FB.leg, d], [FB.shoe, FB.shoeM]]), legR = limb(-0.095, 0.3, [[FB.leg, d], [FB.shoe, FB.shoeM]]);
  body.add(head);
  return { head, armL, armR, legL, legR, hy: 0.6 };
}
function kitPerson(body, pl, cols) {
  const part = (n) => { const o = kit(n); if (o) recolor(o, cols); return o; };
  const torso = part("p_torso"), head = part("p_head"), armL = part("p_armL"), armR = part("p_armR"), legL = part("p_legL"), legR = part("p_legR");
  body.add(torso, head, armL, armR, legL, legR);
  for (const n of [pl.hairKit, pl.hat, pl.acc]) if (n) { const o = part(n); if (o) { o.position.set(0, 0, 0); head.add(o); } }
  return { head, armL, armR, legL, legR, hy: head.position.y };
}
function fbRacket() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8), mat(0x39406e, 0.6), 0, 0.25, 0, true, false));
  const head = mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 22), mat(0xff5d73, 0.5), 0, 0.84, 0, true, false); head.scale.set(1, 1.2, 1);
  g.add(head); return g;
}

// 사람 캐릭터. 앞(+z)을 보는 모양. opts: { r 크기(기본 0.66 → 키 약 1.3), cap 야구 모자, racket 라켓(오른손), ring 발밑 고리 색, goblin }
// 돌려주는 것: { g(자리·방향), body(크기·기울기), arm(라켓 든 오른팔, 없으면 null), shadow, ring, parts(관절), px, pz, run, yaw }
export function makeMochi(look, opts = {}) {
  const r = opts.r || 0.66, k = r / 0.66, c = bodyColors(look || {}), g = new THREE.Group(), body = new THREE.Group();
  body.scale.setScalar(k);
  const pl = personLook(look, opts), cols = { body: c.body, dark: c.dark, skin: pl.skin, hair: pl.hair, hairshine: lighten(pl.hair, 0.42) };
  const parts = KIT && KIT.p_torso ? kitPerson(body, pl, cols) : fbPerson(body, cols);
  let arm = null;
  if (opts.racket) { arm = parts.armR; const rk = kit("racket") || fbRacket(); rk.position.set(0, -0.17, 0.02); rk.rotation.x = Math.PI * 0.75; rk.scale.setScalar(0.7); arm.add(rk); }
  g.add(body);
  const shadow = blob(r * 0.72, 0.28);
  let ring = null;
  const rr = opts.ringR || r;      // 고리 크기(게임 판정 크기 그대로). 캐릭터만 크게 보이게 할 때 따로 준다
  if (opts.ring != null) { ring = new THREE.Mesh(new THREE.RingGeometry(rr * 0.95, rr * 1.17, 28).rotateX(-Math.PI / 2), basic(opts.ring, { transparent: true, opacity: 0.95, depthWrite: false })); ring.position.y = 0.05; }
  const ch = { g, body, arm, shadow, ring, parts, k, px: 0, pz: 0, run: 0, yaw: 0 };
  poseMochi(ch);
  return ch;
}
export function addMochi(scene, c) { scene.add(c.g, c.shadow); if (c.ring) scene.add(c.ring); }
export function removeMochi(scene, c) { scene.remove(c.g, c.shadow); if (c.ring) scene.remove(c.ring); }

// 자세 잡기 (매 장면 불러도 되게 새 객체를 만들지 않는다). o 는 재사용하는 객체를 넘길 것.
//   t 시간, seed 사람마다 다르게, run 0~1 달리기(없으면 c.run), air 0~1 점프, sit 앉기, kick 0~1 오른발 차기,
//   arms: 0 보통 · 1 만세(응원) · 2 앞으로 뻗기(잡기·운전) · 3 머리 위로(강타·블로킹) · 4 버둥버둥(날아갈 때)
//   swing: 오른팔 앞뒤 각도를 직접(라켓·투구), swingZ 오른팔 벌림, nod 고개 숙임
const P0 = {};
export function poseMochi(c, o = P0) {
  const P = c.parts; if (!P) return;
  const t = o.t || 0, seed = o.seed || 0, run = o.run != null ? o.run : c.run || 0;
  const sw = Math.sin(t * 13 + seed) * run, br = Math.sin(t * 2.3 + seed * 1.7);
  let lL = sw * 0.8, lR = -sw * 0.8, aL = -sw * 0.9, aR = sw * 0.9, zL = 0.1 + br * 0.03 + run * 0.12, zR = -zL;
  const air = o.air || 0, sit = o.sit || 0, arms = o.arms || 0;
  if (sit) { lL = lR = -1.45; aL = aR = -0.5; zL = 0.15; zR = -0.15; }
  if (air) { lL += (-0.6 - lL) * air; lR += (0.4 - lR) * air; aL += (-0.4 - aL) * air; aR += (-0.4 - aR) * air; zL += (1.8 - zL) * air; zR += (-1.8 - zR) * air; }
  let tilt = Math.sin(t * 13 + seed) * 0.06 * run;      // 뛸 때 고개가 좌우로 살랑
  if (arms === 1) { const w = Math.sin(t * 10 + seed) * 0.5; aL = aR = -0.3; zL = 2.4 + w; zR = -2.4 + w; tilt = Math.sin(t * 5 + seed) * 0.16; }      // 만세: 팔을 크게 흔들고 고개도 갸웃갸웃
  else if (arms === 2) { aL = aR = -1.35; zL = 0.18; zR = -0.18; }
  else if (arms === 3) { aL = aR = -2.9; zL = 0.75; zR = -0.75; }
  else if (arms === 4) { const w = Math.sin(t * 22 + seed); aL = -1 + w * 0.8; aR = -1 - w * 0.8; zL = 1.6 + w * 0.4; zR = -1.6 + w * 0.4; lL = w * 0.9; lR = -w * 0.9; }
  if (o.kick) { const kk = o.kick; lR = lR * (1 - kk) - 1.35 * kk; lL = lL * (1 - kk) + 0.35 * kk; }
  if (o.swing != null) { aR = o.swing; zR = o.swingZ != null ? o.swingZ : -0.35; }
  P.legL.rotation.x = lL; P.legR.rotation.x = lR;
  P.armL.rotation.set(aL, 0, zL); P.armR.rotation.set(aR, 0, zR);
  // 고개는 살짝 들어(-0.06) 위에서 내려다보는 카메라에도 얼굴이 보이게, 뛸 때는 통통 끄덕
  P.head.rotation.set((o.nod || 0) + br * 0.03 - 0.06, 0, tilt);
  P.head.position.y = P.hy + br * 0.006 + Math.abs(Math.sin(t * 13 + seed)) * 0.022 * run;
}
// 자리 옮기고 걷고 뛰는 움직임. face: 바라볼 각도(라디안, 없으면 움직이는 방향), lift: 띄울 높이
const MP = { t: 0, seed: 0, run: 0 };
export function moveMochi(c, x, z, t, dt, { face = null, lift = 0, seed = 0 } = {}) {
  const dx = x - c.px, dz = z - c.pz, moved = Math.hypot(dx, dz) > 0.004;
  if (moved && face == null) face = Math.atan2(dx, dz);
  c.px = x; c.pz = z;
  c.run += ((moved ? 1 : 0) - c.run) * Math.min(1, dt * 12);
  if (face != null) { let d = face - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * Math.min(1, dt * 14); }
  const ph = Math.abs(Math.sin(t * 13 + seed)), hop = ph * 0.1 * c.run;
  c.g.position.set(x, hop + lift, z); c.g.rotation.y = c.yaw;
  if (c.k) { const q = (1 - ph) * c.run * (lift ? 0 : 1); c.body.scale.set(c.k * (1 + 0.05 * q), c.k * (1 - 0.07 * q), c.k * (1 + 0.05 * q)); }      // 발이 닿을 때 말랑하게 눌림
  c.body.rotation.z = Math.sin(t * 13 + seed) * 0.05 * c.run;
  c.body.rotation.x = 0.12 * c.run;      // 달릴 때 살짝 앞으로
  MP.t = t; MP.seed = seed; MP.run = c.run; poseMochi(c, MP);
  c.shadow.position.x = x; c.shadow.position.z = z;
  if (c.ring) { c.ring.position.x = x; c.ring.position.z = z; }
  return 0;
}

// 구경꾼: 벤치에 앉은 사람. 응원하면 만세 + 폴짝
const FAN_COLS = ["ff9db5", "9bd88a", "ffd66b", "8ecbff", "c3a6ff", "ffb067", "8fe0d2", "fff8ee", "c08a62"];
export function makeFan(rng, x, seatY, z, yaw = 0, k = 0.74) {
  const look = { c: 0, f: (rng() * 6) | 0, h: [0, 1, 2, 3, 4, 5, 6, 7, 8][(rng() * 9) | 0], m: 0, a: rng() < 0.25 ? [1, 3, 5, 6, 7][(rng() * 5) | 0] : 0,      /* 소품은 가끔, 귀여운 것만 */ hex: FAN_COLS[(rng() * FAN_COLS.length) | 0], sk: 1 + ((rng() * 5) | 0), hc: 1 + ((rng() * (rng() < 0.8 ? 4 : 7)) | 0) };
  const c = makeMochi(look, { r: 0.66 * k });
  const y = seatY - 0.13 * k;      // 엉덩이(바지 아래) 높이 0.13
  c.g.position.set(x, y, z); c.g.rotation.y = yaw;
  return { c, y, ph: rng() * 6.28, sp: 2.4 + rng() * 1.6, cheerK: 0 };
}
const FP = { t: 0, seed: 0, run: 0, sit: 1, arms: 0, nod: 0 };
export function fanTick(f, t, cheer) {
  f.cheerK += ((cheer ? 1 : 0) - f.cheerK) * 0.15;
  const on = f.cheerK > 0.5;
  f.c.g.position.y = f.y + (on ? Math.abs(Math.sin(t * 8 + f.ph)) * 0.28 : Math.abs(Math.sin(t * f.sp + f.ph)) * 0.015);
  FP.t = t; FP.seed = f.ph; FP.arms = on ? 1 : 0; FP.nod = on ? -0.15 : Math.sin(t * 0.7 + f.ph) * 0.08;
  poseMochi(f.c, FP);
}
