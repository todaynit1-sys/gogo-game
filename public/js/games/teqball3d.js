// 테크볼의 3D 무대 — 한낮 옥상 코트, 휘어진 탁자와 투명 네트, 진짜 무늬 축구공.
// teqball.js 가 필요할 때만 불러온다. render(보기, {me, t, touch}) 가 그린 캔버스를 돌려준다.

import { THREE, createStage, makeMochi, addMochi, removeMochi, moveMochi, poseMochi, mat, basic, box, mesh, blob, canvasTex } from "./stage3d.js?v=8";
import { parseLook } from "../avatar.js?v=9";

const TW = 1.05, TL = 1.95, NETY = 0.79, BR = 0.12, top = (z) => 0.62 - 0.155 * (z / TL) * (z / TL);
let S = null;

// 축구공 무늬: 정이십면체 꼭짓점 12곳은 검은 오각형, 면 20곳은 흰 육각형, 사이는 이음새
function ballTexture() {
  const p = (1 + Math.sqrt(5)) / 2, pent = [], hex = [], un = (a) => { const n = Math.hypot(...a); return a.map((v) => v / n); };
  for (const a of [-1, 1]) for (const b of [-p, p]) pent.push(un([0, a, b]), un([a, b, 0]), un([b, 0, a]));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) hex.push(un([a, b, c])); hex.push(un([0, a / p, b * p]), un([a / p, b * p, 0]), un([a * p, 0, b / p])); }
  return canvasTex(256, 128, (c, w, h) => {
    const im = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const th = ((y + 0.5) / h) * Math.PI, ph = ((x + 0.5) / w) * Math.PI * 2, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      let a = 9, b = 9, black = false;
      const test = (list, bias, isP) => { for (const q of list) { const g = Math.acos(Math.min(1, d[0] * q[0] + d[1] * q[1] + d[2] * q[2])) + bias; if (g < a) { b = a; a = g; black = isP; } else if (g < b) b = g; } };
      test(pent, 0.055, true); test(hex, 0, false);
      const col = black ? [38, 40, 66] : b - a < 0.035 ? [120, 124, 150] : [255, 255, 255];
      im.data.set([...col, 255], (y * w + x) * 4);
    }
    c.putImageData(im, 0, 0);
  });
}

function build(touch) {
  const st = createStage({ touch, roofW: 18, roofD: 17, sky: "day", floor: 0xd9c3a4 }), sc = st.scene;
  // 바닥 코트
  const floor = canvasTex(512, 640, (c, w, h) => {
    c.fillStyle = "#2f8f83"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#e58a4e"; c.fillRect(34, 34, w - 68, h - 68);
    c.strokeStyle = "#fff8ea"; c.lineWidth = 7; c.strokeRect(34, 34, w - 68, h - 68);
    const k = h / 12.4;      // 서브선: 탁자 끝에서 1.55 뒤
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(w / 2 - 90, h / 2 + s * (TL + 1.55) * k); c.lineTo(w / 2 + 90, h / 2 + s * (TL + 1.55) * k); c.stroke(); }
  });
  floor.anisotropy = 4;
  const fl = mesh(new THREE.PlaneGeometry(9.4, 12.4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.92 }), 0, 0.022, 0, false); sc.add(fl);

  // 휘어진 탁자
  const bend = (geo, dy) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + top(p.getZ(i)) + dy); geo.computeVertexNormals(); return geo; };
  const face = canvasTex(256, 480, (c, w, h) => { c.fillStyle = "#1f3f8f"; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, "rgba(120,190,255,.35)"); g.addColorStop(1, "rgba(120,190,255,0)"); c.fillStyle = g; c.fillRect(0, 0, w, h); c.strokeStyle = "#fff"; c.lineWidth = 9; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = "#fff"; c.fillRect(0, h / 2 - 3, w, 6); });
  face.anisotropy = 4;
  const edge = mat(0xffc93c, 0.5), under = mat(0x2b2d6e, 0.6), faceM = new THREE.MeshStandardMaterial({ map: face, roughness: 0.38 });
  sc.add(mesh(bend(new THREE.BoxGeometry(TW * 2, 0.06, TL * 2, 1, 1, 28), -0.03), [edge, edge, faceM, under, edge, edge]));
  const steel = mat(0xe9edf5, 0.35);
  for (const x of [-0.68, 0.68]) {      // 활처럼 휜 다리
    const cv = new THREE.CatmullRomCurve3([[1.5, 0.04], [1.15, 0.12], [0.6, 0.42], [0, 0.55], [-0.6, 0.42], [-1.15, 0.12], [-1.5, 0.04]].map(([z, y]) => new THREE.Vector3(x, y, z)));
    sc.add(mesh(new THREE.TubeGeometry(cv, 30, 0.045, 8), steel));
  }
  for (const z of [-1.15, 1.15]) sc.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.36, 8).rotateZ(Math.PI / 2), steel, 0, 0.12, z));
  // 투명 네트
  const h = NETY - top(0);
  sc.add(mesh(box(TW * 2 + 0.06, h, 0.03), new THREE.MeshStandardMaterial({ color: 0xd8f1ff, transparent: true, opacity: 0.45, roughness: 0.1 }), 0, top(0) + h / 2, 0, true, false), mesh(box(TW * 2 + 0.08, 0.025, 0.04), basic(0xffffff), 0, NETY, 0, false, false));
  for (const x of [-1, 1]) sc.add(mesh(box(0.04, h + 0.04, 0.06), edge, x * (TW + 0.03), top(0) + h / 2, 0));
  // 경기장 울타리(낮은 광고판 자리)
  const cols = [0x4fa798, 0xff8a5c, 0x7b8fc0, 0xffc93c];
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) sc.add(mesh(box(0.14, 0.5, 2.1), mat(cols[(i + (s > 0 ? 2 : 0)) % 4]), s * 5.3, 0.27, -4.5 + i * 2.25));

  const ball = mesh(new THREE.SphereGeometry(BR * 1.12, 24, 18), new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.45 }), 0, 1, 0, true, false), bs = blob(0.15, 0.4), bt = blob(0.13, 0.4);
  sc.add(ball, bs, bt);
  const trail = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(ball.geometry, basic(0xffe08a, { transparent: true, opacity: 0.34 - i * 0.05, depthWrite: false })); m.scale.setScalar(0.92 - i * 0.1); m.visible = false; sc.add(m); trail.push(m); }
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.36, 32).rotateX(-Math.PI / 2), basic(0xffe45c, { transparent: true, opacity: 0.95, depthWrite: false })); mark.position.y = 0.06; sc.add(mark);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(64, 64, (c) => { c.strokeStyle = "#fff"; c.lineWidth = 7; c.beginPath(); c.arc(32, 32, 24, 0, 7); c.stroke(); }), transparent: true, depthWrite: false, color: 0xfff2b0 })); spark.visible = false; sc.add(spark);
  // 감아차기: 공 둘레를 도는 보라 고리 둘, 소용돌이 꼬리, 준비한 사람을 도는 별빛
  const swirlM = basic(0x9a5bff, { transparent: true, opacity: 0.85, depthWrite: false }), swirlG = new THREE.TorusGeometry(0.24, 0.022, 6, 26, 4.6), swirl = [0, 1].map(() => { const m = new THREE.Mesh(swirlG, swirlM); m.visible = false; sc.add(m); return m; });
  const starTex = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(205,165,255,.95)"); g.addColorStop(1, "rgba(130,70,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const star = () => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false })); f.visible = false; sc.add(f); return f; };
  const tail = [0, 1, 2, 3, 4, 5, 6].map(star), auras = [0, 1].map(() => [0, 1, 2, 3].map(star));
  return { swirl, tail, auras, st, ball, bs, bt, trail, mark, spark, sparkT: 9, big: false, hist: [], hc: -1, chars: [null, null], keys: ["", ""], camX: 0, lt: 0, q: new THREE.Quaternion(), ax: new THREE.Vector3(), lb: [0, 0, 0] };
}

const PO = { t: 0, seed: 0, run: 0, air: 0, arms: 0, kick: 0, nod: 0 };
const arc = (k) => (k < 0 || k > 1 ? 0 : Math.sin(k * Math.PI));
export function render(v, env) {
  if (!S) S = build(!!env.touch);
  const { st } = S, t = env.t, dt = Math.min(0.1, Math.max(0, t - S.lt)); S.lt = t;
  const f = env.me === 1 ? -1 : 1;      // 언제나 내가 앞쪽에 보이게 판을 통째로 돌린다
  for (let i = 0; i < 2; i++) {
    const key = v.seats[i].look + "|" + i;
    if (S.keys[i] !== key) { if (S.chars[i]) removeMochi(st.scene, S.chars[i]); S.chars[i] = makeMochi(parseLook(v.seats[i].look, i), { r: 0.6 }); addMochi(st.scene, S.chars[i]); S.keys[i] = key; }
    const c = S.chars[i], p = v.p[i], back = (i === 0 ? 1 : -1) * f > 0 ? Math.PI : 0;
    moveMochi(c, p.x * f, p.z * f, t, dt, { face: back, seed: i * 2 });
    // 몸 부위마다 다른 동작
    const a = p.at, ac = p.ac, k = arc(a / (ac === 4 ? 34 : 24)), won = v.over && v.over.w === i;
    PO.t = t; PO.seed = i * 2; PO.run = c.run * (1 - k); PO.kick = 0; PO.air = 0; PO.arms = 0; PO.nod = 0;
    let lift = 0, roll2 = 0, tilt = 0.12 * c.run;
    if (ac === 0) { PO.kick = k; tilt = -0.18 * k; }
    else if (ac === 1) { PO.kick = k * 0.85; tilt = 0.12 * k; lift = 0.05 * k; }
    else if (ac === 2) { PO.air = 0.45 * k; tilt = -0.42 * k; }
    else if (ac === 3) { PO.air = 0.4 * k; PO.nod = a < 9 ? -0.35 * (a / 9) : 0.45 * k; tilt = a < 9 ? -0.15 : 0.28 * k; lift = 0.3 * k; }
    else if (ac === 4) { PO.kick = Math.min(1, k * 1.5); PO.air = 0.5 * k; tilt = -0.45 * k; roll2 = 1.15 * k; lift = 0.5 * k; }
    if (won) { PO.arms = 1; lift = Math.abs(Math.sin(t * 7)) * 0.4; }
    c.body.rotation.x = tilt; c.body.rotation.z += roll2; c.g.position.y += lift;
    if (p.dv || p.rc) {      // 몸을 던져 엎드린 자세 → 천천히 일어남
      const lie = p.dv ? 1 : p.rc / 22;
      if (lie > 0.4) c.g.rotation.y = Math.atan2(p.dx * f, p.dz * f);
      c.body.rotation.x = 1.25 * lie; c.body.rotation.z = 0; PO.arms = 1; PO.run = 0; PO.kick = 0.5 * lie; PO.air = 0;      // 손은 못 쓰니 다리를 뻗는다
    }
    S.auras[i].forEach((m, q) => {
      m.visible = p.fi > 0; if (!m.visible) return;
      if (q === 3) { const w = 1.8 + Math.sin(t * 12) * 0.2; m.position.set(p.x * f, 0.7, p.z * f); m.scale.set(w, w, 1); m.material.opacity = 0.4; }
      else { const a2 = t * 7 + q * 2.094, w = 0.36 + Math.sin(t * 20 + q) * 0.07; m.position.set(p.x * f + Math.cos(a2) * 0.65, 0.25 + ((t * 1.3 + q * 0.33) % 1) * 1.1, p.z * f + Math.sin(a2) * 0.65); m.scale.set(w, w, 1); m.material.opacity = 0.95; }
    });
    poseMochi(c, PO);
  }

  // 공: 움직인 만큼 구르고, 탁자 위와 바닥에 그림자
  const b = v.b, bx = b.x * f, bz = b.z * f, dx = bx - S.lb[0], dz = bz - S.lb[2], roll = Math.hypot(dx, dz);
  if (roll > 1e-4) { S.ax.set(dz / roll, 0, -dx / roll); S.q.setFromAxisAngle(S.ax, Math.min(1, roll / BR) * 0.55); S.ball.quaternion.premultiply(S.q); }
  S.lb = [bx, b.y, bz];
  S.ball.position.set(bx, b.y, bz);
  const on = Math.abs(b.x) < TW && Math.abs(b.z) < TL && b.y > top(b.z);
  S.bs.visible = !on; S.bs.position.x = bx; S.bs.position.z = bz; const g = 0.14 + Math.min(0.14, b.y * 0.06); S.bs.scale.set(g, 1, g);
  S.bt.visible = on; S.bt.position.set(bx, top(b.z) + 0.012, bz); S.bt.rotation.x = 0.31 * (bz / (TL * TL)); S.bt.scale.set(g, 1, g);
  S.hist.unshift([bx, b.y, bz]); if (S.hist.length > 14) S.hist.length = 14;
  const hot = v.ph === 1 && !!v.sb, fast = v.ph === 1 && v.hk === 2 && !hot;
  S.swirl.forEach((m, i) => { m.visible = hot; if (hot) { const w = 1 + (v.fz | 0) * 0.05; m.position.set(bx, b.y, bz); m.rotation.set(1.1 + i * 0.9, i * 1.3, t * 24 * (i ? -1 : 1)); m.scale.set(w, w, w); } });
  S.tail.forEach((m, i) => { const h = S.hist[i * 2 + 1]; m.visible = !!(hot && h); if (m.visible) { const w = 0.55 - i * 0.06; m.position.set(h[0], h[1], h[2]); m.scale.set(w, w, 1); m.material.opacity = 0.9 - i * 0.11; } });
  S.trail.forEach((m, i) => { const h = S.hist[(i + 1) * 2]; m.visible = !!(fast && h); if (h) m.position.set(h[0], h[1], h[2]); });
  S.mark.visible = !!v.lm;
  if (v.lm) { const k = 1 + Math.sin(t * 10) * 0.1; S.mark.position.x = v.lm[0] * f; S.mark.position.z = v.lm[1] * f; S.mark.scale.set(v.sb ? k * 1.5 : k, 1, v.sb ? k * 1.5 : k); S.mark.material.color.set(v.sb ? 0xff3b2e : v.lm[2] ? 0xffe45c : 0xffffff); S.mark.material.opacity = v.sb || v.lm[2] ? 0.95 : 0.4; }
  if (S.hc !== v.hc) { if (S.hc >= 0) { S.sparkT = 0; S.big = v.hk === 2; S.spark.position.set(bx, b.y, bz); S.spark.material.color.set(S.big ? 0xff9a3c : 0xffffff); } S.hc = v.hc; }
  S.sparkT += dt; const k = S.sparkT / 0.3; S.spark.visible = k < 1; if (k < 1) { const s = (S.big ? 1.9 : 0.8) * (0.3 + k); S.spark.scale.set(s, s, 1); S.spark.material.opacity = 1 - k; }

  // 카메라: 내 뒤 위쪽에서 탁자 전체가 보이게
  const mine = v.p[env.me] || v.p[0];
  S.camX += (mine.x * f * 0.35 - S.camX) * Math.min(1, dt * 4);
  st.cam.fov = 35; st.cam.position.set(S.camX, 5.4, 10.2); st.cam.lookAt(S.camX * 0.5, 0.62, 0.95); st.cam.updateProjectionMatrix();
  st.cheer = v.ph === 2 && v.pw >= 0 || !!v.over;
  return st.render(t);
}
export function dispose() { if (S) S.st.dispose(); S = null; }
