// 통통 배구의 3D 무대 — 옆에서 보는 옥상 코트
import { THREE, createStage, makeMochi, addMochi, removeMochi, poseMochi, mat, basic, box, mesh, canvasTex, blob } from "./stage3d.js?v=8";

const K = 1 / 60, GROUND = 470, PR = 40, NET_H = 165 * K, X = (x) => (x - 480) * K, Y = (y) => (GROUND - y) * K;
const SKY = ["day", "dusk", "night", "dusk"], FLOOR = [0xf1d49a, 0xe9b77c, 0x8f93c4, 0xdba266], EDGE = [0x3f9fd8, 0xd9774f, 0x5a5fa8, 0x3f8f86];
let S = null;
const VP = { t: 0, seed: 0, run: 0, air: 0, arms: 0 };      // poseMochi 옵션 (재사용)

function build(touch, thi) {
  const st = createStage({ touch, roofW: 21, roofD: 15, sky: SKY[thi] || "dusk" }), sc = st.scene;
  sc.add(mesh(box(16.6, 0.02, 7.2), mat(EDGE[thi], 0.95), 0, 0.012, 0, false), mesh(box(16, 0.02, 6.4), mat(FLOOR[thi], 0.95), 0, 0.022, 0, false));
  const line = mat(0xfff8ea, 0.8);
  for (const [w, d, x, z] of [[16, 0.08, 0, -3.2], [16, 0.08, 0, 3.2], [0.08, 6.4, -8, 0], [0.08, 6.4, 8, 0], [0.08, 6.4, -2.7, 0], [0.08, 6.4, 2.7, 0]]) sc.add(mesh(box(w, 0.02, d), line, x, 0.034, z, false));
  // 네트
  const post = mat(0x8a5a3c, 0.7);
  for (const z of [-3.4, 3.4]) sc.add(mesh(new THREE.CylinderGeometry(0.09, 0.1, NET_H + 0.15, 10), post, 0, (NET_H + 0.15) / 2, z));
  const netTex = canvasTex(256, 128, (c, w, h) => { c.strokeStyle = "rgba(255,255,255,.95)"; c.lineWidth = 2.5; for (let x = 0; x <= w; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y <= h; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } });
  const net = new THREE.Mesh(new THREE.PlaneGeometry(6.8, NET_H - 0.5), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 1 }));
  net.rotation.y = Math.PI / 2; net.position.set(0, 0.5 + (NET_H - 0.5) / 2, 0); net.castShadow = true; sc.add(net);
  sc.add(mesh(box(0.14, 0.16, 6.8), line, 0, NET_H, 0));
  // 양 끝 그물 울타리 (공이 튕겨 나오는 벽)
  const fenceM = basic(0xffffff, { map: netTex, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  for (const x of [-8.45, 8.45]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 12.4), fenceM); f.rotation.y = Math.PI / 2; f.position.set(x, 6.2, 0); sc.add(f);
    for (const z of [-3.4, 3.4]) sc.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 12.4, 8), mat(0x39406e, 0.6), x, 6.2, z));
  }
  // 공
  const ballTex = canvasTex(128, 64, (c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, 128, 64); c.fillStyle = "#ffb703"; c.fillRect(0, 22, 128, 9); c.fillStyle = "#3d6fd6"; c.fillRect(0, 36, 128, 9); });
  const ball = mesh(new THREE.SphereGeometry(0.4, 22, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.45 }), 0, 3, 0, true, false);
  const bShadow = blob(0.4, 0.3), trail = [];
  for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(ball.geometry, basic(0xff8a50, { transparent: true, opacity: 0.3 - i * 0.045, depthWrite: false })); t.scale.setScalar(0.9 - i * 0.1); sc.add(t); trail.push(t); }
  // 불꽃: 공을 감싸는 빛, 불꼬리, 기술을 쓸 사람을 감싸는 기운 (모두 미리 만들어 두고 켜고 끈다)
  const fireTex = canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, "rgba(255,255,225,1)"); g.addColorStop(0.35, "rgba(255,200,70,.95)"); g.addColorStop(0.7, "rgba(255,90,30,.55)"); g.addColorStop(1, "rgba(255,40,20,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const fire = () => { const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, transparent: true, depthWrite: false })); f.visible = false; sc.add(f); return f; };
  const glow = fire(), flames = [], auras = [];
  for (let i = 0; i < 7; i++) flames.push(fire());
  for (let i = 0; i < 4; i++) auras.push([fire(), fire(), fire(), fire()]);
  sc.add(ball, bShadow);
  st.cam.fov = 30; st.cam.updateProjectionMatrix();
  st.cam.position.set(0, 5.262, 24.0); st.cam.lookAt(0, 5.262, 0);      // z=0 면이 2D 좌표의 0.7배로 화면에 딱 겹친다 (volley.js 의 ZOOM)
  return { st, ball, bShadow, trail, glow, flames, auras, hist: [], chars: [], keys: [], thi };
}

// s: 경기 상태, o: { t, touch, thi, looks[] }
export function render(s, o) {
  if (S && S.thi !== o.thi) { S.st.dispose(); S = null; }
  if (!S) S = build(!!o.touch, o.thi);
  const { st } = S, t = o.t, b = s.b;
  s.p.forEach((p, i) => {
    const key = JSON.stringify(o.looks[i]);
    if (S.keys[i] !== key) { if (S.chars[i]) removeMochi(st.scene, S.chars[i]); S.chars[i] = makeMochi(o.looks[i], { r: PR * K }); addMochi(st.scene, S.chars[i]); S.keys[i] = key; }
    const c = S.chars[i], x = X(p.x), y = Math.max(0, Y(p.y + PR)), air = y > 0.04, dir = p.team === 0 ? 1 : -1;
    let sq = air ? Math.max(-0.16, Math.min(0.16, -p.vy / 5200)) : Math.sin(s.tick * 0.12 + i) * 0.025;
    const slide = p.dv > 0, up = p.tt > 0 || (s.ph === 1 && o.blocking && o.blocking(p));
    if (slide) sq = -0.4; else if (p.rc > 0) sq = -0.4 + (11 - p.rc) * 0.035;
    const moved = Math.abs(x - c.px) > 0.004; c.px = x;
    c.run += ((moved && !air ? 1 : 0) - c.run) * Math.min(1, st.dt * 12);
    c.g.position.set(x, y, 0);
    c.g.rotation.y = slide ? p.dd * 1.35 : dir * 0.85 + Math.max(-0.5, Math.min(0.5, (X(b.x) - x) * 0.12));
    c.g.rotation.z = 0;
    const k0 = PR * K / 0.66, sqk = slide ? 0 : sq * 0.4;      // 찌그러짐은 살짝만, 나머지는 자세로
    c.body.scale.set((1 - sqk * 0.8) * k0, (1 + sqk) * k0, (1 - sqk * 0.8) * k0);
    // 자세: 공중이면 점프(강타면 두 팔 머리 위), 슬라이딩이면 앞으로 몸을 던짐, 착지 직후는 웅크림
    VP.t = t; VP.seed = i; VP.run = c.run; VP.air = air ? 1 : 0; VP.arms = slide ? 2 : p.sm > 0 || up ? 3 : 0;
    poseMochi(c, VP);
    c.body.rotation.x = slide ? 1.15 : p.sm > 0 ? -0.45 : p.rc > 0 ? 0.3 : 0;
    c.body.position.y = slide ? 0.12 : 0;
    // 불꽃 준비: 몸 둘레를 도는 불씨 셋과 등 뒤의 빛
    S.auras[i].forEach((f, k) => {
      f.visible = p.fi > 0; if (!f.visible) return;
      if (k === 3) { const q = 2.3 + Math.sin(t * 12) * 0.2; f.position.set(x, y + 0.7, -0.5); f.scale.set(q, q, 1); f.material.opacity = 0.55; }
      else { const a = t * 7 + k * 2.094, q = 0.5 + Math.sin(t * 20 + k) * 0.1; f.position.set(x + Math.cos(a) * 0.85, y + 0.35 + ((t * 1.3 + k * 0.33) % 1) * 1.1, Math.sin(a) * 0.6); f.scale.set(q, q * 1.4, 1); f.material.opacity = 0.95; }
    });
    const sh = Math.max(0.3, 0.64 - y * 0.06); c.shadow.scale.set(sh, 1, sh); c.shadow.position.set(x, 0.04, 0);
  });
  for (let i = s.p.length; i < S.chars.length; i++) if (S.chars[i]) { removeMochi(st.scene, S.chars[i]); S.chars[i] = null; S.keys[i] = ""; for (const f of S.auras[i]) f.visible = false; }
  const bx = X(b.x), by = Y(b.y);
  S.ball.position.set(bx, by, 0); S.ball.rotation.z = -(s.tick * 0.02 + b.x * 0.02) * 2; S.ball.rotation.x = 0.4;
  const bs = Math.max(0.16, 0.42 - by * 0.03); S.bShadow.scale.set(bs, 1, bs); S.bShadow.position.set(bx, 0.045, 0); S.bShadow.material.opacity = Math.max(0.1, 0.34 - by * 0.025);
  S.hist.unshift([bx, by]); if (S.hist.length > 14) S.hist.length = 14;
  const fast = Math.hypot(b.vx, b.vy) > 800;
  S.trail.forEach((m, k) => { const h = S.hist[(k + 1) * 2]; m.visible = !!(fast && h && !s.fb); if (h) m.position.set(h[0], h[1], 0); });
  const hot = !!s.fb && s.ph === 1, big = 1.7 + Math.sin(t * 40) * 0.12 + (s.fz | 0) * 0.07;
  S.glow.visible = hot; if (hot) { S.glow.position.set(bx, by, 0.1); S.glow.scale.set(big, big, 1); }
  S.flames.forEach((m, k) => { const h = S.hist[(k + 1) * 2 - 1]; m.visible = !!(hot && h); if (m.visible) { const q = 1.35 - k * 0.15; m.position.set(h[0], h[1] + k * 0.04, -0.05 * k); m.scale.set(q, q, 1); m.material.opacity = 0.85 - k * 0.1; } });
  st.cheer = s.ph === 2 || s.ph === 3;
  return { cv: st.render(t) };
}
export function dispose() { if (S) { S.st.dispose(); S = null; } }
