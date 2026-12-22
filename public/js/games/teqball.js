// 테크볼 — 휘어진 탁자를 사이에 두고 축구공을 발·무릎·가슴·머리로 주고받는 1대1 경기 (3D).
// 규칙·계산은 이 파일, 3D 무대는 teqball3d.js. 방장 브라우저가 계산하고 상대는 결과를 받아 그린다.
// 실제 규칙을 따른 것: 손·팔 금지, 한 번에 최대 3번 터치, 같은 부위 연속 터치 금지, 직전에 넘긴 부위로 또 넘기기 금지,
// 서브 기회 두 번(두 번째는 발 금지), 2점마다 서브 교대, 모서리에 맞으면(에지볼) 다시.

import { startHostGame, L, R, U, D, A, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { lazy3d } from "./lazy3d.js?v=1";
import { rr, label, gauge, jingle } from "./kit.js?v=9";

// 탁자 반폭·반길이, 네트 윗선, 공 반지름 (x 가로, y 높이, z 길이)
export const TW = 1.05, TL = 1.95, NETY = 0.79, BR = 0.12;
export const top = (z) => 0.62 - 0.155 * (z / TL) * (z / TL);      // 가운데가 높고 끝이 낮은 휘어진 윗면
const W = 960, H = 540, DT = 1 / 60, GR = 7.5, SPEED = 3.35, REACH = 1.05, REACH_Y = 1.95, START = 70;
const FULL = 100, ARM = 220, DIVE = 11;                          // 기술 게이지, C 를 누른 뒤 감아차기를 쓸 수 있는 시간, 몸을 던지는 시간(틱)
const sd = (i) => (i === 0 ? 1 : -1);                             // 0번은 z>0 쪽, 1번은 z<0 쪽
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 몸 부위: 0 발 · 1 무릎 · 2 가슴 · 3 머리 · 4 높은 발차기(발로 친다)
const PARTS = [{ n: "발", y: 0.4 }, { n: "무릎", y: 0.72 }, { n: "가슴", y: 1.0 }, { n: "머리", y: 1.4 }, { n: "시저스킥", y: 1.6 }];
const same = (a, b) => a >= 0 && b >= 0 && a % 4 === b % 4;      // 높은 발차기도 '발'
// 공 높이에 맞는 부위를 고른다. 규칙상 못 쓰는 부위는 뺀다
function choose(s, i, y, send) {
  let best = 0, bd = 99;
  for (let k = 0; k < 5; k++) {
    if (same(k, s.lp) || (send && same(k, s.rp[i])) || (k === 4 && !(send && s.tc > 0)) || (send && k === 2)) continue;
    const d = Math.abs(y - PARTS[k].y) + (!send && k === 3 ? 0.4 : 0);      // 띄울 때는 머리를 아껴 둔다(넘길 때 쓰게)
    if (d < bd) { bd = d; best = k; }
  }
  return [best, bd];
}

function serveSetup(s) {
  s.p.forEach((p, i) => { if (p.fi > 0) s.g[i] = Math.max(s.g[i], 80); });      // 못 쓴 기술은 돌려준다
  s.fz = 0; s.sb = 0;
  s.sv = (s.r0 + Math.floor((s.sc[0] + s.sc[1]) / 2)) % 2;       // 두 점마다 서브 교대
  for (let i = 0; i < 2; i++) Object.assign(s.p[i], { x: 0, z: sd(i) * (i === s.sv ? TL + 1.8 : TL + 1.25), sw: 0, sk: 0, au: 0, pa: 1, ac: -1, at: 99, pc: 1, fi: 0, dv: 0, dx: 0, dz: 0, rc: 0, hd: 0 });
  s.ph = 0; s.tm = 0; s.lh = -1; s.ow = s.sv; s.rt = 1; s.tc = 0; s.lp = -1; s.nc = 0; s.ct = 99;
  hold(s);
}
// 서브 준비: 첫 번째는 발 앞, 두 번째는 머리 위에서 통통
function hold(s) { const p = s.p[s.sv], side = sd(s.sv); s.b = { x: p.x, y: (s.sn ? 1.5 : 0.5) + Math.abs(Math.sin(s.tick * 0.07)) * 0.22, z: p.z - side * 0.36, vx: 0, vy: 0, vz: 0, ax: 0 }; }

function init(seats, opt) {
  const win = opt && opt.mode === 7 ? 7 : opt && opt.mode === 12 ? 12 : 5;
  const s = {
    tick: 0, seats: seats.slice(0, 2), win, sc: [0, 0], r0: Math.random() < 0.5 ? 0 : 1, sv: 0, sn: 0, ph: 0, tm: 0,
    p: [{}, {}], b: null, lh: -1, ow: 0, rt: 1, tc: 0, lp: -1, rp: [-1, -1], nc: 0, ct: 99, note: "", nt: 999, nw: -1, over: null,
    hc: 0, hk: 0, hp: 0, bc: 0, kc: 0, pc: 0, pw: -1, qc: 0, wc: 0, rl: 0,
    g: [0, 0], fz: 0, sb: 0, uc: 0, us: 0, dc: 0, rc: 0,      // 게이지, 멈칫, 감아차기 공(찬 사람+1), 준비·감아차기·몸 던지기·받아 낸 횟수
  };
  serveSetup(s);
  return s;
}

function say(s, text, who) { s.note = text; s.nt = 0; s.nw = who; }
const gain = (s, i, n) => { s.g[i] = Math.min(FULL, s.g[i] + n); };
function point(s, w, text) { s.sc[w]++; s.sb = 0; gain(s, 1 - w, 14); s.ph = 2; s.tm = 110; s.pw = w; s.pc++; s.sn = 0; say(s, text, w); }
function again(s, text) { s.sb = 0; s.ph = 2; s.tm = 80; s.pw = -1; say(s, text, -1); }
// lh 가 저지른 실수. 첫 서브면 한 번 더 기회를 준다
function fault(s, text) {
  if (s.rl === 1 && s.rt && !s.sn) { s.sn = 1; again(s, "서브 실패 · 한 번 더!"); return; }
  point(s, 1 - s.lh, s.rl === 1 && s.rt ? "두 번 다 실패!" : text);
}

// 상대 탁자로 보내기. q: 2 딱 좋아 / 1 보통 / 0 겨우
function send(s, i, q, m, serve, part, fit) {
  const b = s.b, side = sd(i), sup = s.p[i].fi > 0 && !serve, deep = m & U, short = m & D;
  let ax = ((m & R ? 1 : 0) - (m & L ? 1 : 0)) * side;
  if (sup) { ax = ax || (s.p[1 - i].x > 0 ? -1 : 1); q = Math.max(1, q); }      // 방향을 안 누르면 빈 쪽으로
  let tx = ax ? ax * TW * 0.7 : clamp(b.x * 0.25, -TW * 0.4, TW * 0.4), tz = -side * TL * (short ? 0.36 : deep ? 0.84 : 0.62);
  const sc = [0.52, 0.24, 0.1][q] * (serve ? 0.7 : 1) * (1 + Math.max(0, s.rl - 8) * 0.14), ang = Math.random() * 6.283, rad = Math.sqrt(Math.random()) * sc;      // 랠리가 길어지면 흔들린다
  tx += Math.cos(ang) * rad; tz += Math.sin(ang) * rad;
  tz = -side * Math.max(0.3, -side * tz);      // 노리는 곳은 언제나 네트 너머
  // 힘: 공을 띄워 놓고 높은 데서 칠수록 세다
  const pow = sup ? 1 : serve ? 0.1 : clamp((b.y - 0.55) / 0.95, 0, 1) * [0.4, 0.75, 1][Math.min(2, s.tc)] * [0.7, 0.9, 1][q] * (fit > 0.5 ? 0.35 : 1);      // 높이에 안 맞는 부위로는 세게 못 친다
  b.ax = sup ? ax * 9 : 0;      // 감아차기: 바깥으로 나갔다가 안으로 휘어 들어오고, 튀는 순간 옆으로 홱 꺾인다
  let T = sup ? 0.27 : serve ? 1.02 : ((short ? 1.02 : 0.98) - pow * 0.6) * (1 - Math.min(0.2, Math.max(0, s.rl - 6) * 0.015)), vx, vy, vz;
  for (let k = 0; k < 50; k++) {          // 네트를 넘을 만큼 띄운다
    vx = (tx - b.x) / T - b.ax * T / 2; vz = (tz - b.z) / T; vy = (top(tz) + BR - b.y + 0.5 * GR * T * T) / T;
    const tn = -b.z / vz, yn = b.y + vy * tn - 0.5 * GR * tn * tn;
    if (yn >= NETY + BR + (q ? 0.06 : 0.02)) break;
    T *= 1.04;
  }
  if (!q && !serve) vy *= 1 - Math.random() * 0.08;
  b.vx = vx; b.vy = vy; b.vz = vz;
  s.rt = 1; s.rl++; s.rp[i] = part; s.hk = pow > 0.62 ? 2 : 1;
  s.sb = 0; if (serve) return;
  gain(s, i, [4, 6, 7][q] + (pow > 0.62 ? 3 : 0));
  if (sup) { s.g[i] = 0; s.p[i].fi = 0; s.sb = i + 1; s.fz = 13; s.us++; say(s, "옥상 감아차기!", i); return; }
  if (pow > 0.8) { s.qc++; say(s, part === 4 ? "시저스킥!" : part === 3 ? "헤딩 스파이크!" : "스파이크!", i); }
}
// 내 쪽에 띄워 놓기
function control(s, i, q, m, fast) {
  const p = s.p[i], b = s.b, side = sd(i), ax = ((m & R ? 1 : 0) - (m & L ? 1 : 0)) * side;
  const ap = s.tc ? 2.3 : 2.1, vy = Math.sqrt(2 * GR * Math.max(0.35, ap - b.y)), T = vy / GR + Math.sqrt((2 * Math.max(0.2, ap - 1.4)) / GR);
  const sc = [0.6, 0.27, 0.1][q] * (1 + Math.max(0, fast - 3) * 0.16), ang = Math.random() * 6.283, rad = Math.sqrt(Math.random()) * sc;
  const tx = p.x * 0.8 + ax * 0.7 + Math.cos(ang) * rad, tz = side * clamp(side * p.z - 0.3, TL + 0.5, TL + 1.7) + Math.sin(ang) * rad;
  b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = vy; b.ax = 0; s.rt = 0; s.hk = 0; gain(s, i, [1, 2, 3][q]);
}
function touch(s, i, m, serve) {
  const p = s.p[i], b = s.b, going = serve || !(p.sk === 1) || s.tc >= 2;      // 세 번째 터치는 무조건 넘긴다
  const [part, fit] = serve ? [s.sn ? 3 : 0, 0] : choose(s, i, b.y, going), d = sweet(p, i, b), fast = Math.hypot(b.vx, b.vz);
  let q = d < 0.42 && fit < 0.3 ? 2 : d < 0.78 && fit < 0.5 ? 1 : 0;
  if (serve) q = 1; else if (p.au) q = d < 0.4 && fast < 6 ? 1 : 0;      // 누르고만 있으면 센 공은 어설프게 받는다
  const hot = s.sb === 2 - i, dive = p.dv > 0 || p.rc > 0;
  if (dive) q = 0; else if (hot) q = Math.max(0, q - 1);      // 감아차기는 한 단계 어설프게 받는다(미리 뛰어가 정확히 서면 괜찮다)
  if (going) send(s, i, q, m, serve, part, fit); else control(s, i, q, m, fast);
  if (hot && s.sb !== i + 1) { s.sb = 0; s.rc++; gain(s, i, 18); say(s, "받아 냈다!", i); } else if (dive && !s.sb) say(s, "몸을 던졌다!", i);
  s.lh = i; s.ow = i; s.lp = part; s.tc++; s.nc = 0; s.ct = 0; s.hc++; s.hp = part; p.ac = part; p.at = 0; p.sw = 20;
}
const sweet = (p, i, b) => Math.hypot(b.x - p.x, b.z - (p.z - sd(i) * 0.3));

// 공 한 칸 움직이기. 돌려주는 값: 0 없음 · 1 탁자 · 2 바닥 · 3 네트
function fly(b) {
  const pz = b.z, py = b.y, px = b.x; let ev = 0;
  b.vy -= GR * DT; b.vx += b.ax * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
  if (pz * b.z <= 0 && pz !== b.z && b.y < NETY + BR * 0.6 && b.y > 0.5 && Math.abs(b.x) < TW + 0.1) { b.z = (pz >= 0 ? 1 : -1) * 0.1; b.vz *= -0.18; b.vx *= 0.4; ev = 3; }
  if (Math.abs(b.x) < TW + 0.05 && Math.abs(b.z) < TL + 0.05 && b.y < top(b.z) + BR) {
    if (py >= top(clamp(pz, -TL, TL)) + BR - 0.06 && b.vy < 1) {      // 위에서 떨어짐: 휘어진 면의 기울기대로 튄다
      const sl = (-0.31 * b.z) / (TL * TL), n = Math.hypot(1, sl), ny = 1 / n, nz = -sl / n, vn = b.vy * ny + b.vz * nz;
      b.y = top(b.z) + BR;
      if (vn < 0) { b.vy -= 1.8 * vn * ny; b.vz -= 1.8 * vn * nz; b.vx *= 0.94; b.vz *= 0.94; if (b.ax) b.vx += Math.sign(b.ax) * 1.9; if (ev !== 3) ev = 1; }
    } else if (Math.abs(px) >= TW + 0.05) { b.x = Math.sign(px) * (TW + 0.06); b.vx *= -0.4; }      // 옆면에 부딪힘
    else if (Math.abs(pz) >= TL + 0.05) { b.z = Math.sign(pz) * (TL + 0.06); b.vz *= -0.4; }
  }
  if (b.y <= BR && b.vy < 0) { b.ax = 0; b.y = BR; b.vy = Math.abs(b.vy) > 0.9 ? -b.vy * 0.6 : 0; b.vx *= 0.8; b.vz *= 0.8; return 2; }
  return ev;
}
function ballStep(s, live) {
  const b = s.b, was = b.vy, ev = fly(b);
  if (!ev) return;
  if (ev === 3) { s.nc++; s.kc++; return; }
  if (was < -0.8) s.bc++;
  if (!live) return;
  const h = s.lh, o = 1 - h;
  if (ev === 1) {
    const t = b.z > 0 ? 0 : 1;
    if (t === h) { if (s.ow === h) fault(s, s.nc ? "네트!" : "내 탁자에 떨어졌어!"); }
    else if (s.ow === h) {      // 제대로 넘어감
      if (Math.abs(b.x) > TW - 0.015 || Math.abs(b.z) > TL - 0.015) { again(s, "에지볼! 다시"); return; }
      s.ow = o; s.rt = 0; s.tc = 0; s.lp = -1; s.ct = 99;
    } else point(s, h, "득점! 두 번 튀었어");
  } else if (s.ow === h) fault(s, s.rt ? (s.nc ? "네트!" : "아웃!") : "놓쳤어!");
  else point(s, h, "득점!");
}

function step(s, masks) {
  s.tick++; s.nt++; s.ct++;
  for (const p of s.p) p.at++;
  if (s.over) { s.over.t++; ballStep(s, false); return; }
  if (s.tick < START) { hold(s); return; }
  const b = s.b;
  for (let i = 0; i < 2; i++) {
    const p = s.p[i], m = masks[i] | 0, side = sd(i), serving = s.ph === 0 && s.sv === i;
    const ax = ((m & R ? 1 : 0) - (m & L ? 1 : 0)) * side, az = serving ? 0 : ((m & D ? 1 : 0) - (m & U ? 1 : 0)) * side;
    const n = Math.hypot(ax, az) || 1, sp = SPEED * DT, lim = serving ? 1.2 : 3.1;
    if (p.fi > 0 && !s.fz && s.ph === 1 && --p.fi === 0) s.g[i] = Math.max(s.g[i], 60);      // 못 쓰고 꺼지면 조금 돌려받는다
    if (m & C && !p.pc && s.g[i] >= FULL && s.ph < 2) { s.g[i] = 0; p.fi = ARM; s.uc++; say(s, "감아차기 준비!", i); }
    p.pc = m & C ? 1 : 0;
    const down = p.dv > 0 || p.rc > 0;      // 몸을 던지는 중 / 일어나는 중
    if (p.dv > 0) { p.x = clamp(p.x + p.dx, -3.3, 3.3); p.z = side * clamp(side * (p.z + p.dz), 0.35, TL + 3.6); if (--p.dv === 0) p.rc = 22; }
    else if (p.rc > 0) p.rc--;
    else p.x = clamp(p.x + (ax / n) * sp, -lim, lim); if (!down) p.z = side * clamp(side * (p.z + (az / n) * sp), 0.35, TL + 3.4);
    // 탁자에는 몸이 닿을 수 없다
    const ox = TW + 0.3 - Math.abs(p.x), oz = TL + 0.3 - Math.abs(p.z);
    if (ox > 0 && oz > 0) { if (ox < oz) p.x = Math.sign(p.x || 1) * (TW + 0.3); else p.z = side * (TL + 0.3); }
    const press = m & (A | B) ? 1 : 0;
    if (p.sw && ++p.sw > 30) p.sw = 0;
    if (down) { p.pa = press; continue; }
    const dive = press && (!p.pa || !p.hd) ? lunge(s, i, p.pa ? 0.9 : 1.3, p.pa ? 10 : 16) : null;      // 누르고만 있어도 위급하면 한 랠리에 한 번은 몸을 던진다
    if (dive) { if (p.pa) p.hd = 1; p.dv = DIVE; p.dx = dive[0]; p.dz = dive[1]; p.sw = 0; p.au = 0; p.sk = m & B && !(m & A) ? 1 : 0; p.pa = 1; s.dc++; continue; }
    if (press && !p.pa && s.ph < 2 && (!p.sw || p.sw >= 20)) { p.sw = 1; p.au = 0; p.sk = m & B && !(m & A) ? 1 : 0; }
    // 누르고만 있어도 공이 알맞게 오면 알아서 찬다
    else if ((press || p.fi > 0) && (!p.sw || p.sw >= 20) && s.ph === 1 && s.ow === i && !s.rt && ready(s, i)) { p.sw = 1; p.au = 1; p.sk = m & B && !(m & A) ? 1 : 0; }
    p.pa = press;
  }
  if (s.ph === 2) {
    ballStep(s, false);
    if (--s.tm <= 0) { if (s.pw >= 0 && s.sc[s.pw] >= s.win) s.over = { w: s.pw, t: 0 }; else { s.rl = 0; s.rp = [-1, -1]; serveSetup(s); } }
    return;
  }
  if (s.ph === 0) {
    hold(s); s.tm++;
    const p = s.p[s.sv];
    if (p.sw === 1 || s.tm > 420 || (p.pa && s.tm > 50)) { s.ph = 1; s.rl = 0; touch(s, s.sv, masks[s.sv] | 0, true); }
    return;
  }
  if (s.fz > 0) { s.fz--; return; }      // 감아찬 공은 잠깐 멈춰 돈다(예고)
  ballStep(s, true);
  if (s.ph !== 1 || s.rt) return;
  const i = s.ow, p = s.p[i];
  if (((p.sw >= 1 && p.sw <= 13) || p.dv > 0 || p.rc > 15) && (s.tc === 0 || s.ct >= 14) && b.y < REACH_Y && sweet(p, i, b) < (s.sb === 2 - i && !p.dv && !p.rc ? REACH * 0.7 : REACH)) touch(s, i, masks[i] | 0, false);
}
// 걸어서는 못 닿지만 몸을 던지면 닿는 공이면 던질 방향, 아니면 null
function lunge(s, i, far, soon) {
  if (s.ph !== 1 || s.fz || s.rt || s.ow !== i || (s.tc && s.ct < 14)) return null;
  const p = s.p[i], b = { ...s.b }; let best = null, bd = 99;
  for (let k = 1; k < 70; k++) {
    const ev = fly(b); if (ev === 1 || ev === 2) break;
    if (b.y > REACH_Y) continue;
    const d = sweet(p, i, b);
    if (k <= 24 && d - k * SPEED * DT * 0.6 < REACH * 0.92) return null;
    const go = Math.min(far, d - REACH * 0.4), left = d - go * Math.min(1, k / DIVE);      // k 틱 뒤에 공과 남는 거리
    if (k <= soon && left < bd) { bd = left; best = [((b.x - p.x) / d) * go / DIVE, ((b.z - p.z + sd(i) * 0.3) / d) * go / DIVE]; }
  }
  return bd < REACH * 0.88 ? best : null;
}
// 자동으로 찰 때: 받을 때는 공이 몸 가까이 왔거나 멀어지기 시작할 때, 띄운 공은 내려올 때
function ready(s, i) {
  const p = s.p[i], b = s.b, d = sweet(p, i, b);
  if (b.y > 1.5 || d > 0.72) return false;
  if (s.tc) return s.ct >= 14 && b.vy < 0 && b.y < 1.25;
  const dx = b.x - p.x, dz = b.z - (p.z - sd(i) * 0.3);
  return d < 0.4 || dx * b.vx + dz * b.vz > 0 || (b.vy < 0 && b.y < 0.5);
}

// ── 앞날 보기: 지금 공을 그대로 두면 지나갈 길 (받을 수 있게 된 다음부터) ──
function track(s) {
  const b = { ...s.b }, out = []; let open = !s.rt;
  for (let k = 1; k < 200; k++) {
    const ev = fly(b);
    if (ev === 2) { if (open) out.push([b.x, b.y, b.z, k, b.vy]); return { out, ok: open }; }
    if (ev === 1) { if (open) return { out, ok: true }; if ((b.z > 0 ? 0 : 1) === s.lh) return { out, ok: false }; open = true; }
    if (open) out.push([b.x, b.y, b.z, k, b.vy]);
  }
  return { out, ok: open };
}
// 서 있기 좋은 자리: 탁자를 벗어난 뒤 공이 허리 높이쯤 오는 곳
function meet(s, i, hy) {
  const tr = track(s); if (!tr.ok || !tr.out.length) return null;
  const side = sd(i), p = s.p[i]; let alt = null;
  for (const q of tr.out) {
    if (side * q[2] < TL + 0.2 && Math.abs(q[0]) < TW + 0.2) continue;
    alt = q;
    if (s.tc ? q[4] < 0 && q[1] < hy : q[1] < 1.45 && Math.hypot(q[0] - p.x, q[2] + side * 0.3 - p.z) - 0.45 < q[3] * SPEED * DT) return q;
  }
  return alt || tr.out[tr.out.length - 1];
}

// ── 봇 ──
const LV = {
  easy: { lag: 20, err: 0.62, set: 0.45, wit: 0.15, miss: 0.2, hy: 1.05, dv: 0.08, fi: 0.001, slow: 26 },
  normal: { lag: 10, err: 0.4, set: 0.65, wit: 0.5, miss: 0.11, hy: 1.25, dv: 0.4, fi: 0.02, slow: 21 },
  hard: { lag: 3, err: 0.14, set: 0.92, wit: 0.9, miss: 0.03, hy: 1.5, dv: 0.7, fi: 0.08, slow: 17 },
};
function go(p, i, x, z) {
  const side = sd(i); let m = 0;
  if (Math.abs(x - p.x) > 0.08) m |= (x - p.x) * side > 0 ? R : L;
  if (Math.abs(z - p.z) > 0.08) m |= (z - p.z) * side < 0 ? U : D;
  return m;
}
function bot(s, i, mem, level) {
  const lv = LV[level] || LV.normal, p = s.p[i], o = s.p[1 - i], side = sd(i), b = s.b;
  if (s.over || s.tick < START || s.ph === 2) { mem.st = 0; return 0; }
  const aim = () => {
    let m = 0;
    if (Math.random() < lv.wit) m |= (o.x > 0.25 ? -1 : o.x < -0.25 ? 1 : Math.random() < 0.5 ? -1 : 1) * side > 0 ? R : L;
    else if (Math.random() < 0.5) m |= Math.random() < 0.5 ? L : R;
    if (Math.random() < lv.wit * 0.4) m |= Math.abs(o.z) > TL + 1.6 ? D : U;
    return m;
  };
  if (s.ph === 0) {
    if (s.sv !== i) return go(p, i, 0, side * (TL + 1.25));
    mem.st = (mem.st | 0) + 1; return mem.st > 55 ? A | aim() : 0;
  }
  mem.st = 0;
  if ((s.lh === i && s.rt) || (s.ow !== i && !s.rt)) return go(p, i, 0, side * (TL + 1.25));            // 넘겼으면 제자리로
  if (mem.hc !== s.hc) { mem.hc = s.hc; mem.pt = -99; const a = Math.random() * 6.283, e = Math.random() * lv.err; mem.ex = Math.cos(a) * e; mem.ez = Math.sin(a) * e; mem.ld = 99; mem.whiff = Math.random() < lv.miss * (s.tc ? 0.4 : 1); mem.set = Math.random() < lv.set; mem.dive = Math.random() < lv.dv; }
  if (s.tick - mem.pt >= lv.lag) { mem.pt = s.tick; mem.q = meet(s, i, lv.hy); }
  if (s.sb === 2 - i && s.fz) mem.wait = lv.slow; else if (mem.wait > 0) { mem.wait--; return 0; }      // 감아찬 공에는 조금 늦게 반응한다
  if (!mem.q) return go(p, i, 0, side * (TL + 1.25));
  let m = go(p, i, mem.q[0] + mem.ex, mem.q[2] + side * 0.3 + mem.ez);
  if (s.g[i] >= FULL && s.ow === i && Math.random() < lv.fi) m |= C;
  if (mem.dive && !p.pa && !p.dv && !p.rc && lunge(s, i, 1.3, 16)) return m | (s.tc < 2 ? B : A);
  if (s.ow === i && !s.rt && !p.sw || (p.sw >= 20 && s.ow === i && !s.rt)) {
    const d = sweet(p, i, b), leave = d > mem.ld + 0.004;
    const now = s.tc ? s.ct >= 14 && b.vy < 0 && b.y < lv.hy + 0.1 && d < REACH * 0.95 : d < REACH * 0.95 && b.y < 1.6 && (d < 0.35 || leave || (b.vy < 0 && b.y < 0.5));
    if (now && !mem.whiff) m = s.tc < 2 && mem.set ? B : A | aim();
    mem.ld = d;
  }
  return m;
}

// ── 그리기: 3D 무대 위에 점수판과 글자를 2D 로 얹는다 ──
const stage = lazy3d("./teqball3d.js?v=5");
const mix = (a, b, t) => a + (b - a) * t;
function spot(v, me) {      // 다음에 공을 받을 자리
  if (v.ph !== 1) return null;
  const who = v.rt ? 1 - v.lh : v.ow, q = meet(v, who, 1.3);
  return q ? [q[0], q[2], who === me ? 1 : 0] : null;
}
function flat(ctx, v) {      // 3D 를 못 쓰는 기기: 위에서 본 간단한 그림
  ctx.fillStyle = "#8ccf9a"; ctx.fillRect(0, 0, W, H);
  const k = 46, X = (x) => W / 2 + x * k * 1.5, Y = (z) => H / 2 + 20 + z * k;
  ctx.fillStyle = "#2f6fb5"; ctx.fillRect(X(-TW), Y(-TL), TW * 2 * k * 1.5, TL * 2 * k);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.strokeRect(X(-TW), Y(-TL), TW * 2 * k * 1.5, TL * 2 * k);
  ctx.fillStyle = "#fff"; ctx.fillRect(X(-TW), Y(0) - 3, TW * 2 * k * 1.5, 6);
  const lm = spot(v, -1);
  if (lm) { ctx.strokeStyle = v.sb ? "#ff3b2e" : "#ffe45c"; ctx.lineWidth = v.sb ? 6 : 4; ctx.beginPath(); ctx.ellipse(X(lm[0]), Y(lm[1]), 20, 13, 0, 0, 7); ctx.stroke(); }
  v.p.forEach((p, i) => {
    if (p.fi > 0) { ctx.fillStyle = "rgba(150,90,255,.5)"; ctx.beginPath(); ctx.arc(X(p.x), Y(p.z), 33, 0, 7); ctx.fill(); }
    drawMochi(ctx, X(p.x), Y(p.z), 22, parseLook(v.seats[i].look, i), p.dv || p.rc ? { sq: -0.4 } : undefined);
  });
  const b = v.b;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(X(b.x), Y(b.z), 9, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(b.x), Y(b.z) - b.y * 22, 9 + b.y * 3, 0, 7); ctx.fill(); ctx.stroke();
  if (v.sb) { ctx.strokeStyle = "#9a5bff"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(X(b.x), Y(b.z) - b.y * 22, 16 + b.y * 3, v.tick * 0.5, v.tick * 0.5 + 4.4); ctx.stroke(); }
}
function draw(ctx, v, env) {
  const me = env.me >= 0 && env.me < 2 ? env.me : 0, m3 = stage.get();
  let view = v;
  if (env.prev && env.prev.p && env.alpha < 1) {
    const a = env.alpha, q = env.prev;
    view = { ...v, p: v.p.map((p, i) => ({ ...p, x: mix(q.p[i].x, p.x, a), z: mix(q.p[i].z, p.z, a) })), b: q.hc === v.hc && q.ph === v.ph ? { ...v.b, x: mix(q.b.x, v.b.x, a), y: mix(q.b.y, v.b.y, a), z: mix(q.b.z, v.b.z, a) } : v.b };
  }
  let ok = false;
  if (m3) { try { ctx.drawImage(m3.render({ ...view, lm: spot(v, me) }, { me, t: env.t, touch: env.touch }), 0, 0, W, H); ok = true; } catch (e) { console.warn(e); stage.fail(); } }
  if (!ok) flat(ctx, view);

  // 점수판
  ctx.fillStyle = "rgba(43,45,110,.84)"; rr(ctx, W / 2 - 190, 12, 380, 58, 29); ctx.fill();
  for (let i = 0; i < 2; i++) {
    const left = i === me, x = left ? W / 2 - 160 : W / 2 + 160, seat = v.seats[i];
    ctx.fillStyle = "#fff6e0"; ctx.beginPath(); ctx.arc(x, 41, 23, 0, 7); ctx.fill();
    drawMochi(ctx, x, 45, 17, parseLook(seat.look, i));
    label(ctx, String(v.sc[i]), left ? W / 2 - 104 : W / 2 + 104, 55, 38, "#ffd66b", null);
    label(ctx, seat.name, left ? W / 2 - 78 : W / 2 + 78, 34, 14, "#fff", null, left ? "left" : "right");
    // 남은 터치: 점 세 개
    const on = v.ph === 1 && v.ow === i && !v.rt;
    for (let k = 0; k < 3; k++) { ctx.fillStyle = on && k < v.tc ? "#ff8fa3" : on ? "#8ee6a8" : "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.arc((left ? W / 2 - 74 : W / 2 + 46) + k * 14, 53, 4.5, 0, 7); ctx.fill(); }
  }
  for (let i = 0; i < 2; i++) {
    const p = v.p[i], on = p.fi > 0;
    gauge(ctx, i === me ? 24 : W - 224, 24, 200, on ? Math.min(0.99, p.fi / ARM) : v.g[i] / FULL, on ? "감아차기! 공을 넘겨요" : "옥상 감아차기", env.touch || i !== env.me ? "" : "E", env.t, on ? "#b58cff" : "#ffc93c");
  }
  label(ctx, `${v.win}점`, W / 2, 47, 14, "#cfd3ff", null);

  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2 - 20, 76, "#fff", "#2b2d6e");
  else if (v.ph === 0 && !v.over) label(ctx, v.sv === env.me ? (env.touch ? "넘기기 버튼으로 서브!" : "스페이스로 서브!") + (v.sn ? " (두 번째 · 머리로)" : "") : `${v.seats[v.sv].name} 서브`, W / 2, 106, 24, "#fff", "#2b2d6e");
  if (v.ph === 1 && v.ct < 34 && v.hp >= 0 && v.rl > 0 && !(v.nt < 70)) label(ctx, PARTS[v.hp].n + "!", W / 2, 108, 24, v.lh === me ? "#ffe45c" : "#ffb3c0", "#2b2d6e");
  if (v.note && v.nt < 70 && !v.over) {
    const big = v.ph === 2, k = 0.6 + Math.min(1, v.nt / 8) * 0.4;
    ctx.save(); ctx.translate(W / 2, big ? H / 2 - 60 : 140); ctx.scale(k, k);
    label(ctx, v.note, 0, 0, big ? 60 : v.sb ? 54 : 40, v.nw < 0 ? "#fff" : v.nw === me ? "#ffd66b" : "#ff8fa3", "#2b2d6e"); ctx.restore();
  }
  if (v.over) label(ctx, v.over.w === env.me ? "이겼다!" : env.me < 0 ? `${v.seats[v.over.w].name} 승리!` : "졌다…", W / 2, H / 2 - 30, 80, "#ffd66b", "#2b2d6e");
  else if (env.me >= 0 && !env.touch && v.tick < START + 700) label(ctx, v.tick % 480 < 240 ? "Q 띄우기(누르고 있으면 알아서) → 높이 뜬 공을 스페이스로 스파이크 · 방향키로 노리기" : "먼 공에 스페이스나 Q를 누르면 몸을 던져요 · 게이지가 차면 E, 그다음 넘기는 공이 감아차기", W / 2, H - 14, 15, "#fff", "rgba(43,45,110,.85)");
}

function fx(v, m, snd, me) {
  if (m.hc == null) Object.assign(m, { hc: v.hc, bc: v.bc, kc: v.kc, pc: v.pc, qc: v.qc, nt: v.sn, ov: !!v.over, uc: v.uc, us: v.us, dc: v.dc, rc: v.rc });
  if (v.hc !== m.hc) { m.hc = v.hc; snd.thud(v.hk === 2 ? 1.2 : 0.7); if (v.hk === 2) snd.whoosh(0.9); else snd.pop(); }
  if (v.uc !== m.uc) { m.uc = v.uc; snd.sparkle(); snd.noise(0.5, 0.12, "bandpass", 300, 1, 2400); }
  if (v.us !== m.us) { m.us = v.us; snd.boom(0.6); snd(300, 0.4, "sine", 0.1, 900); }
  if (v.dc !== m.dc) { m.dc = v.dc; snd.whoosh(1.1); snd.thud(0.8); }
  if (v.rc !== m.rc) { m.rc = v.rc; snd.coin(); }
  if (v.bc !== m.bc) { m.bc = v.bc; snd.wood(0.8); }
  if (v.kc !== m.kc) { m.kc = v.kc; snd.clack(0.8); }
  if (v.qc !== m.qc) { m.qc = v.qc; snd.sparkle(); }
  if (v.pc !== m.pc) { m.pc = v.pc; snd.whistle(); if (v.pw === me || me < 0) snd.cheer(); }
  if (!!v.over !== m.ov) { m.ov = !!v.over; if (v.over) jingle(snd, v.over.w === me ? [523, 659, 784, 1047] : [392, 330, 262], 140); }
}
function title(v, me) {
  if (me < 0) return `${v.seats[v.over.w].name} 승리! 한 판 더?`;
  return v.over.w === me ? "이겼어요! 한 판 더?" : "아쉬워요. 한 판 더?";
}

const G = {
  W, H, sendEvery: 2, action: "넘기기", action2: "띄우기", action3: "감아", overDelay: 200, multiDir: true,
  bots: { solo: 1, local: 0 }, cap: () => 2, fill: (mode, n) => (n < 2 ? 1 : 0),
  hurry: (v) => Math.max(v.sc[0], v.sc[1]) === v.win - 1,
  init, step, bot, draw, fx, title, dispose: () => stage.dispose(),
};

const LEN = [[0, "5점"], [7, "7점"], [12, "12점(정식)"]];
export const meta = {
  local: false,
  soloText: "봇과 1대1. 몇 점 내기인지와 난이도를 골라 주세요.",
  modeLabel: "몇 점 내기", modes: LEN, soloModes: LEN,
  role: () => "",
  hint: (n, mode) => `${mode === 7 ? 7 : mode === 12 ? 12 : 5}점 내기 1대1. ` + (n < 2 ? "혼자 시작하면 봇과 겨뤄요." : n > 2 ? "두 명만 뛰고 나머지는 관전이에요." : ""),
  howto: [
    ["목표", "휘어진 탁자 너머로 축구공을 넘겨 상대가 못 받게 하면 1점. 손과 팔은 못 써요"],
    ["조작", "이동 방향키(또는 W·A·S·D), 스페이스 넘기기, Q 띄우기, E(또는 R) 감아차기. 바닥의 노란 고리가 공을 받을 자리예요"],
    ["쉽게 치기", "Q나 스페이스를 누르고만 있어도 공이 오면 알아서 차요. Q를 계속 누르면 두 번 띄우고 세 번째에 넘겨요"],
    ["스파이크", "Q로 띄운 공이 머리 위에 있을 때 스페이스! 높은 데서 칠수록 세고, 두 번 띄운 뒤가 가장 강해요"],
    ["감아차기", "공을 잘 다룰수록 게이지가 차요. 다 차면 E! 그다음 넘기는 공이 휘어 들어가고 튄 뒤에도 휘어요. ←→로 방향을 골라요. 상대 것은 빨간 고리로 뛰어가 받으면 돼요"],
    ["몸 던지기", "걸어서는 못 닿을 공에 스페이스나 Q를 누르면 몸을 던져 받아요. 일어나는 동안은 못 움직여요"],
    ["노리기", "방향키를 누른 채 넘기면 그쪽으로 가요. ←→ 좌우, ↑ 깊숙이, ↓ 네트 앞에 짧게"],
    ["몸 부위", "공 높이에 따라 발·무릎·가슴·머리를 알아서 골라요. 같은 부위로 두 번 연달아 못 대고, 방금 넘긴 부위로 또 넘길 수도 없어요"],
    ["규칙", "탁자에 한 번 튄 뒤 세 번 안에 넘겨야 해요. 서브는 두 점마다 바뀌고 기회는 두 번(두 번째는 머리로). 탁자 모서리에 맞으면 그 점수는 다시"],
  ],
};
export const start = (opts) => startHostGame(G, opts);
export const _test = G;
