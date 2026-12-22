// 노을 옥상 라켓 — 해질녘 옥상 코트에서 하는 1대1 라켓 경기 (3D).
// 규칙·계산은 이 파일, 3D 무대는 rally3d.js 가 맡는다. 방장 브라우저가 계산하고 상대는 결과를 받아 그린다.

import { startHostGame, L, R, U, D, A, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, gauge, jingle } from "./kit.js?v=9";

export const CW = 3, CL = 6.6, NET = 0.95;                       // 코트 반폭, 반길이, 네트 높이 (x 가로, y 높이, z 길이)
const W = 960, H = 540, DT = 1 / 60, GR = 11, BR = 0.13, SPEED = 4.7, REACH = 1.8, REACH_Y = 2.4, START = 70;
const FULL = 100, ARM = 160, DIVE = 12;                          // 기술 게이지, C 를 누른 뒤 노을 강타를 칠 수 있는 시간, 몸을 던지는 시간(틱)
const sd = (i) => (i === 0 ? 1 : -1);                             // 0번은 z>0 쪽, 1번은 z<0 쪽
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bcap = (s) => 5.5 - Math.min(3.6, Math.max(0, s.rl - 8) * 0.3);      // 랠리가 길어지면 공이 낮게 깔려서 받기 어려워진다
const inCourt = (x, z) => Math.abs(x) <= CW + 0.06 && Math.abs(z) <= CL + 0.06;

function serveSetup(s) {
  s.p.forEach((p, i) => { if (p.fi > 0) s.g[i] = Math.max(s.g[i], 80); });      // 못 쓴 기술은 돌려준다
  s.sv = (s.r0 + Math.floor((s.sc[0] + s.sc[1]) / 2)) % 2;       // 두 점마다 서브 교대
  for (let i = 0; i < 2; i++) Object.assign(s.p[i], { x: 0, z: sd(i) * (i === s.sv ? CL - 0.2 : CL * 0.78), sw: 0, sk: 0, pa: 1, mv: 0, pc: 1, fi: 0, dv: 0, dx: 0, dz: 0, rc: 0, hd: 0 });
  s.ph = 0; s.tm = 0; s.lh = -1; s.bn = 0; s.nc = 0; s.fz = 0; s.sb = 0; s.ch = 0;
  hold(s);
}
function hold(s) { const p = s.p[s.sv], side = sd(s.sv); s.b = { x: p.x + 0.8 * side, y: 1.35 + Math.sin(s.tick * 0.12) * 0.08, z: p.z - side * 0.45, vx: 0, vy: 0, vz: 0, ax: 0, sl: 0 }; }

function init(seats, opt) {
  const win = opt && opt.mode === 7 ? 7 : opt && opt.mode === 11 ? 11 : 5;
  const s = {
    tick: 0, seats: seats.slice(0, 2), win, sc: [0, 0], r0: Math.random() < 0.5 ? 0 : 1, sv: 0, ph: 0, tm: 0,
    p: [{}, {}], b: null, lh: -1, bn: 0, nc: 0, note: "", nt: 999, nw: -1, over: null,
    hc: 0, hk: 0, bc: 0, kc: 0, pc: 0, pw: -1, qc: 0, wc: 0, rl: 0,
    g: [0, 0], fz: 0, sb: 0, ch: 0, uc: 0, us: 0, dc: 0, cc: 0, rc: 0,      // 게이지, 멈칫, 노을 강타 공(친 사람+1), 찬스를 잡은 사람(+1), 준비·강타·몸 던지기·깎아치기·되받기 횟수
  };
  serveSetup(s);
  return s;
}

function say(s, text, who) { s.note = text; s.nt = 0; s.nw = who; }
const gain = (s, i, n) => { s.g[i] = Math.min(FULL, s.g[i] + n); };
function point(s, w, text) {
  s.sc[w]++; s.sb = 0; gain(s, 1 - w, 12); s.ph = 2; s.tm = 115; s.pw = w; s.pc++;
  say(s, text, w);
}

// 공 치기. q: 2 딱 좋아 / 1 보통 / 0 겨우
function hit(s, i, q, m, serve) {
  const p = s.p[i], b = s.b, side = sd(i), sup = p.fi > 0 && !serve, lob = (p.sk === 1 || p.dv > 0 || p.rc > 0) && !sup, cut = lob && m & D && !p.dv && !p.rc && !serve;
  const ax = ((m & R ? 1 : 0) - (m & L ? 1 : 0)) * side, deep = m & U, short = m & D;
  let tx = ax ? ax * CW * (0.7 + Math.min(0.18, s.rl * 0.01)) : clamp(b.x * 0.35, -CW * 0.5, CW * 0.5);
  let tz = -side * CL * (short ? 0.27 : deep ? 0.88 : lob ? 0.8 : 0.7);
  if (cut) tz = -side * CL * 0.42;
  if (sup) { const o = s.p[1 - i]; tx = (ax || (o.x > b.x * 0.3 ? -1 : 1)) * CW * 0.84; tz = -side * CL * (short ? 0.45 : 0.76); q = Math.max(1, q); }
  const sc = [0.95, 0.5, 0.18][q] * (serve ? 0.6 : 1) * (1 + Math.max(0, s.rl - 10) * 0.14),      // 랠리가 길어지면 손이 떨려 공이 흩어진다
    ang = Math.random() * 6.283, rad = Math.sqrt(Math.random()) * sc;
  tx += Math.cos(ang) * rad; tz += Math.sin(ang) * rad;
  tz = -side * Math.max(0.6, -side * tz);      // 노리는 곳은 언제나 네트 너머
  const dist = Math.hypot(tx - b.x, tz - b.z);
  let T = sup ? dist / 25 : cut ? Math.max(1.25, dist / 7) : lob ? Math.max(short ? 1.3 : 1.7, dist / 6.5) : dist / ((short ? 7.5 : serve ? 10 : 13) * [0.85, 1, 1.25][q] * (1 + Math.min(0.7, Math.max(0, s.rl - 4) * 0.04)));
  // 노을 강타는 바깥으로 돌아 나갔다가 노린 구석으로 휘어 들어간다
  b.ax = sup && ax ? ax * 11 : 0; b.sl = cut ? (tx < 0 ? -1 : 1) : 0;
  const chance = s.ch === i + 1 && !lob && !serve; if (chance) T *= 0.72; s.ch = 0;      // 겨우 받아 올린 공은 세게 밀어 넣을 찬스
  let vx, vy, vz;
  for (let k = 0; k < 40; k++) {          // 네트를 넘을 만큼 띄운다
    vx = (tx - b.x) / T - b.ax * T / 2; vz = (tz - b.z) / T; vy = (BR - b.y + 0.5 * GR * T * T) / T;
    const tn = -b.z / vz, yn = b.y + vy * tn - 0.5 * GR * tn * tn;
    if (yn >= NET + (q ? 0.3 : 0.16)) break;
    T *= 1.07;
  }
  if (!q && !serve) vy *= 1 - Math.random() * 0.07;        // 겨우 친 공은 가끔 네트에 걸린다
  b.vx = vx; b.vy = vy; b.vz = vz;
  s.lh = i; s.bn = 0; s.nc = 0; s.hc++; s.hk = lob ? 1 : short ? 2 : 0; s.rl++;
  s.sb = 0; if (serve) return;
  gain(s, i, p.dv || p.rc ? 12 : [6, 9, 12][q]);
  if (sup) { s.g[i] = 0; p.fi = 0; s.sb = i + 1; s.fz = 13; s.us++; say(s, ax ? "노을 휘어치기!" : "노을 강타!", i); return; }
  if (chance && !sup) say(s, "찬스 강타!", i);
  else if (p.dv || p.rc) say(s, "몸을 던졌다!", i);
  else if (cut) { s.cc++; say(s, "깎아치기!", i); }
  if (q === 2 && !cut && !chance) { s.qc++; say(s, "딱 좋아!", i); }
}

// 공 한 칸. 휘는 힘(ax)과 깎인 회전(sl: 튄 뒤 낮게 깔려 옆으로 샌다)은 튀는 순간 풀린다
function fly(b) { b.vy -= GR * DT; b.vx += b.ax * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; }
function bounce(s, b) {
  const k = b.sl ? 0.4 : 0.82; b.y = BR; b.vy = b.sl ? Math.min(2.7, -b.vy * 0.42) : Math.min(bcap(s), -b.vy * 0.72);
  b.vx = b.vx * k + b.sl * 1.6; b.vz *= k; b.ax = 0; b.sl = 0;
}
function ballStep(s, live) {
  const b = s.b, pz = b.z;
  fly(b);
  if (pz * b.z <= 0 && pz !== b.z && b.y < NET && Math.abs(b.x) < CW + 0.45) {      // 네트에 걸림
    b.z = (pz >= 0 ? 1 : -1) * 0.07; b.vz *= -0.12; b.vx *= 0.35; b.vy = Math.min(b.vy, 0); s.nc++; s.kc++;
  }
  if (b.y <= BR && b.vy < 0) {
    bounce(s, b); if (Math.abs(b.vy) > 0.8) s.bc++; else b.vy = 0;
    if (live && s.lh >= 0) {
      const h = s.lh, o = 1 - h;
      if (s.bn > 0) point(s, h, "득점!");                                             // 두 번 튀었다
      else if (!inCourt(b.x, b.z)) point(s, o, "아웃!");
      else if (b.z * sd(h) > 0) point(s, o, s.nc ? "네트!" : "짧았어!");                // 내 코트에 떨어짐
      else s.bn = 1;
    }
  }
  if (live && s.ph === 1 && (Math.abs(b.x) > CW + 7 || Math.abs(b.z) > CL + 9)) point(s, s.bn ? s.lh : 1 - s.lh, s.bn ? "득점!" : "아웃!");
}

// 내 라켓의 가장 치기 좋은 자리와 공 사이 거리
// 걸어서는 못 닿지만 몸을 던지면 닿는 공이면 한 틱에 움직일 [x, z], 아니면 null
function lunge(s, i, far, soon) {
  const p = s.p[i], side = sd(i), b = { ...s.b }; let bn = s.bn, best = null, bd = 99;
  for (let k = 1; k < 80; k++) {
    fly(b);
    if (b.y <= BR && b.vy < 0) { if (bn || b.z * side < 0) break; if (!inCourt(b.x, b.z)) return null; bn = 1; bounce(s, b); }      // 나갈 공에는 안 던진다
    if (b.z * side < 0.1 || b.y > REACH_Y) continue;
    const d = Math.hypot(b.x - p.x, b.z - p.z);
    if (k <= 24 && d - k * SPEED * DT * 0.6 < REACH * 0.92) return null;
    const go = Math.min(far, d - REACH * 0.4), left = d - go * Math.min(1, k / DIVE);      // k 틱 뒤에 공과 남는 거리
    if (k <= soon && left < bd) { bd = left; best = [((b.x - p.x) / d) * go / DIVE, ((b.z - p.z) / d) * go / DIVE]; }
  }
  return bd < REACH * 0.88 ? best : null;
}
function sweet(p, i, b) { return Math.hypot(b.x - p.x, b.z - (p.z - sd(i) * 0.45), (b.y - 1) * 0.6); }

function step(s, masks) {
  s.tick++; s.nt++;
  if (s.over) { s.over.t++; ballStep(s, false); return; }
  if (s.tick < START) { hold(s); return; }
  for (let i = 0; i < 2; i++) {
    const p = s.p[i], m = masks[i] | 0, side = sd(i), serving = s.ph === 0 && s.sv === i;
    const ax = ((m & R ? 1 : 0) - (m & L ? 1 : 0)) * side, az = serving ? 0 : ((m & D ? 1 : 0) - (m & U ? 1 : 0)) * side;
    const n = Math.hypot(ax, az) || 1, sp = SPEED * (p.sw ? 0.55 : 1) * DT;
    if (p.fi > 0 && !s.fz && s.ph === 1 && --p.fi === 0) s.g[i] = Math.max(s.g[i], 60);      // 못 쓰고 꺼지면 조금 돌려받는다
    if (m & C && !p.pc && s.g[i] >= FULL && s.ph < 2) { s.g[i] = 0; p.fi = ARM; s.uc++; say(s, "노을 준비!", i); }
    p.pc = m & C ? 1 : 0;
    if (p.dv || p.rc) {      // 몸을 던지는 중 / 일어나는 중
      if (p.dv) { p.x = clamp(p.x + p.dx, -(CW + 2.6), CW + 2.6); p.z = side * clamp(side * (p.z + p.dz), 0.6, CL + 2.6); if (--p.dv === 0) p.rc = 30; } else p.rc--;
      p.mv = 0; p.sw = 0; p.pa = m & (A | B) ? 1 : 0; continue;
    }
    p.x = clamp(p.x + (ax / n) * sp, -(serving ? CW : CW + 2.2), serving ? CW : CW + 2.2);
    p.z = side * clamp(side * (p.z + (az / n) * sp), 0.6, CL + 2.2);
    p.mv = ax || az ? 1 : 0;
    const press = m & (A | B) ? 1 : 0;
    if (p.sw && ++p.sw > 20) p.sw = 0;
    const mine = s.ph === 1 && !s.fz && s.lh === 1 - i, dive = press && mine && !p.sw && (!p.pa || !p.hd) ? lunge(s, i, p.pa ? 1.3 : 1.6, p.pa ? 10 : 18) : null;      // 누르고만 있어도 위급하면 한 랠리에 한 번은 몸을 던진다
    if (dive) { if (p.pa) p.hd = 1; p.dv = DIVE; p.dx = dive[0]; p.dz = dive[1]; p.sk = 1; s.dc++; }
    else if (press && !p.pa && !p.sw && s.ph < 2) { p.sw = 1; p.au = 0; p.sk = m & B && !(m & A) ? 1 : 0; s.wc++; }
    // 버튼을 누르고 있으면 공이 가까이 왔을 때 알아서 휘두른다 (타이밍이 어려운 사람을 위해)
    else if ((press || p.fi > 0) && !p.sw && s.ph === 1 && s.lh !== i && s.b.z * side > 0.1 && s.b.y < REACH_Y && Math.hypot(s.b.x - p.x, s.b.z - p.z) < REACH * 0.62) { p.sw = 1; p.au = 1; p.sk = m & B && !(m & A) ? 1 : 0; s.wc++; }
    p.pa = press;
  }
  if (s.ph === 2) {
    ballStep(s, false);
    if (--s.tm <= 0) { if (s.sc[s.pw] >= s.win) s.over = { w: s.pw, t: 0 }; else { s.rl = 0; serveSetup(s); } }
    return;
  }
  if (s.ph === 0) {
    hold(s); s.tm++;
    const p = s.p[s.sv];
    if (p.sw === 1 || s.tm > 420 || (p.pa && s.tm > 50)) { if (!p.sw) p.sw = 1; s.ph = 1; s.rl = 0; hit(s, s.sv, 1, masks[s.sv] | 0, true); }
    return;
  }
  if (s.fz > 0) { s.fz--; return; }      // 노을 강타를 맞은 공은 잠깐 멈춰 타오른다(예고)
  ballStep(s, true);
  if (s.ph !== 1) return;
  const b = s.b;
  for (let i = 0; i < 2; i++) {
    const p = s.p[i], side = sd(i);
    if (!((p.sw >= 1 && p.sw <= 14) || p.dv || p.rc > 22) || s.lh === i || b.z * side < 0.1 || b.y > REACH_Y) continue;
    const hot = s.sb === 2 - i;
    if (Math.hypot(b.x - p.x, b.z - p.z) > (hot && !p.dv && !p.rc ? REACH * 0.68 : REACH)) continue;      // 노을 강타는 더 가까이 가야 닿는다
    const d = sweet(p, i, b);
    let q = p.dv || p.rc ? (d < 1 ? 1 : 0) : p.au ? (d < 1.4 ? 1 : 0) : d < 0.8 ? 2 : d < 1.4 ? 1 : 0;
    const weak = hot && q < 2; if (weak) { q = 0; p.sk = 1; }      // 노을 강타는 딱 맞춰 치지 않으면 겨우 높이 띄워 넘긴다
    hit(s, i, q, weak ? 0 : masks[i] | 0, false); if (weak) { s.ch = 2 - i; if (!p.dv && !p.rc) { p.rc = 16; p.dx = 0; p.dz = 0; } }
    if (hot && !s.sb) { s.rc++; gain(s, i, 18); say(s, q === 2 ? "되받아쳤다!" : "받아 냈다!", i); }
  }
}

// ── 봇 ──
const LV = { easy: { lag: 22, err: 1.5, thr: 1.5, wit: 0.12, miss: 0.3, dv: 0.12, fi: 0.0015, cut: 0.03, slow: 26 }, normal: { lag: 11, err: 0.9, thr: 1.1, wit: 0.45, miss: 0.13, dv: 0.4, fi: 0.03, cut: 0.1, slow: 20 }, hard: { lag: 3, err: 0.3, thr: 0.78, wit: 0.92, miss: 0.03, dv: 0.7, fi: 0.15, cut: 0.16, slow: 14 } };
function predict(s, i) {
  const side = sd(i), b = { ...s.b }; let land = s.bn > 0;
  for (let k = 0; k < 220; k++) {
    const pz = b.z; fly(b);
    if (pz * b.z <= 0 && pz !== b.z && b.y < NET) return { out: true };
    if (b.y <= BR && b.vy < 0) {
      if (land) return { x: b.x, z: b.z };
      if (!inCourt(b.x, b.z) || b.z * side < 0) return { out: true };
      land = true; bounce(s, b);
    }
    if (land && (b.y >= 0.8 || b.vy <= 0)) return { x: b.x, z: b.z };
  }
  return { x: b.x, z: b.z };
}
function bot(s, i, mem, level) {
  const lv = LV[level] || LV.normal, p = s.p[i], o = s.p[1 - i], b = s.b, side = sd(i);
  if (s.over || s.tick < START || s.ph === 2) { mem.st = 0; return 0; }
  const aim = () => {      // 상대가 없는 쪽으로
    let m = 0;
    if (Math.random() < lv.wit) m |= (o.x > 0.3 ? -1 : o.x < -0.3 ? 1 : Math.random() < 0.5 ? -1 : 1) * side > 0 ? R : L;
    else if (Math.random() < 0.5) m |= Math.random() < 0.5 ? L : R;
    return m;
  };
  if (s.ph === 0) {
    if (s.sv !== i) return go(p, i, 0, side * CL * 0.78);
    mem.st = (mem.st | 0) + 1;
    return mem.st > 50 ? A | aim() : 0;
  }
  mem.st = 0;
  if (s.lh === i) return go(p, i, 0, side * CL * 0.72);            // 내가 쳤으면 가운데로 돌아간다
  if (mem.hc !== s.hc) { mem.hc = s.hc; mem.pt = -99; const a = Math.random() * 6.283; mem.ex = Math.cos(a) * lv.err; mem.ez = Math.sin(a) * lv.err; mem.ld = 99; mem.whiff = Math.random() < lv.miss; mem.dive = Math.random() < lv.dv; mem.cut = Math.random() < lv.cut; }
  if (s.tick - mem.pt >= lv.lag) { mem.pt = s.tick; mem.pr = predict(s, i); }
  const pr = mem.pr;
  if (s.sb === 2 - i && s.fz) mem.wait = lv.slow; else if (mem.wait > 0) { mem.wait--; return 0; }      // 노을 강타에는 조금 늦게 반응한다
  if (pr.out && level !== "easy") return go(p, i, 0, side * CL * 0.72);                 // 나갈 공은 건드리지 않는다
  const tx = pr.out ? b.x : pr.x + mem.ex, tz = pr.out ? side * CL * 0.7 : pr.z + side * 0.45 + mem.ez;
  let m = go(p, i, tx, side * clamp(side * tz, 0.8, CL + 2.1));
  if (s.g[i] >= FULL && Math.random() < lv.fi) m |= C;
  if (mem.dive && !p.sw && !p.pa && !p.dv && !p.rc && (s.bn > 0 || b.y < 1.8) && b.z * side > -1.5 && lunge(s, i, 1.6, 18)) return m | A;
  if (b.z * side > -0.2 && b.y < REACH_Y && Math.hypot(b.x - p.x, b.z - p.z) < REACH) {
    const d = sweet(p, i, b), leaving = d > mem.ld + 0.01;
    if (!p.sw && !mem.whiff && (d < lv.thr || (leaving && (s.bn > 0 || b.y < 1.6)))) {
      m = aim();
      const oz = -side * o.z, far = oz > CL * 0.8, close = oz < CL * 0.42;
      if (close && Math.random() < lv.wit * 0.7) m |= B | U;                           // 앞에 나와 있으면 머리 위로
      else if (mem.cut && !close) m |= B | D;
      else { m |= A; if (far && Math.random() < lv.wit * 0.3) m |= D; else if (Math.random() < 0.4) m |= U; }
    }
    mem.ld = d;
  }
  return m;
}
function go(p, i, x, z) {
  const side = sd(i); let m = 0;
  if (Math.abs(x - p.x) > 0.14) m |= (x - p.x) * side > 0 ? R : L;
  if (Math.abs(z - p.z) > 0.14) m |= (z - p.z) * side < 0 ? U : D;
  return m;
}

// ── 그리기: 3D 무대는 따로 불러오고, 점수판과 글자는 그 위에 2D 로 얹는다 ──
let stage = null, stageOn = false, stageErr = false;
function loadStage() {
  if (stage || stageOn || stageErr || typeof document === "undefined") return;
  stageOn = true;
  import("./rally3d.js?v=10").then((m) => { stage = m; }).catch(() => { stageErr = true; });
}
const mix = (a, b, t) => a + (b - a) * t;
function landing(v) {      // 공이 떨어질 자리 (네트에 걸릴 공이면 없음)
  if (v.ph !== 1 || v.bn > 0) return null;
  const b = { ...v.b };
  for (let k = 0; k < 260; k++) { const pz = b.z; fly(b); if (pz * b.z <= 0 && pz !== b.z && b.y < NET) return null; if (b.y <= BR && b.vy < 0) return [b.x, b.z]; }
  return null;
}
function flat(ctx, v) {      // 3D 를 못 쓰는 기기: 위에서 본 간단한 코트
  ctx.fillStyle = "#f2b27c"; ctx.fillRect(0, 0, W, H);
  const k = 30, ox = W / 2, oy = H / 2 + 10, X = (x) => ox + x * k * 1.6, Y = (z) => oy + z * k;
  ctx.fillStyle = "#4f9d8f"; ctx.fillRect(X(-CW), Y(-CL), CW * 2 * k * 1.6, CL * 2 * k);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.strokeRect(X(-CW), Y(-CL), CW * 2 * k * 1.6, CL * 2 * k);
  ctx.fillStyle = "#2b2d6e"; ctx.fillRect(X(-CW) - 10, oy - 3, CW * 2 * k * 1.6 + 20, 6);
  const lm = landing(v);
  if (lm) { ctx.strokeStyle = v.sb ? "#ff3b2e" : "#ffe45c"; ctx.lineWidth = v.sb ? 6 : 4; ctx.beginPath(); ctx.ellipse(X(lm[0]), Y(lm[1]), 18, 11, 0, 0, 7); ctx.stroke(); }
  v.p.forEach((p, i) => {
    if (p.fi > 0) { ctx.fillStyle = "rgba(255,130,50,.5)"; ctx.beginPath(); ctx.arc(X(p.x), Y(p.z) + 8, 31, 0, 7); ctx.fill(); }
    drawMochi(ctx, X(p.x), Y(p.z) + 10, 20, parseLook(v.seats[i].look, i), p.dv || p.rc ? { sq: -0.4 } : undefined);
  });
  const b = v.b, r = 7 + b.y * 3;
  if (v.sb) { ctx.fillStyle = "rgba(255,110,40,.75)"; ctx.beginPath(); ctx.arc(X(b.x), Y(b.z) - b.y * 16, r + 9, 0, 7); ctx.fill(); }
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(X(b.x), Y(b.z), 8, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = b.sl ? "#8fd8ff" : "#e8ff4a"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(b.x), Y(b.z) - b.y * 16, r, 0, 7); ctx.fill(); ctx.stroke();
}

function draw(ctx, v, env) {
  loadStage();
  const me = env.me >= 0 && env.me < 2 ? env.me : 0;
  // 받는 쪽은 두 장면 사이를 부드럽게 잇는다
  let view = v;
  if (env.prev && env.prev.p && env.alpha < 1) {
    const a = env.alpha, q = env.prev;
    view = { ...v, p: v.p.map((p, i) => ({ ...p, x: mix(q.p[i].x, p.x, a), z: mix(q.p[i].z, p.z, a) })), b: q.hc === v.hc && q.ph === v.ph ? { ...v.b, x: mix(q.b.x, v.b.x, a), y: mix(q.b.y, v.b.y, a), z: mix(q.b.z, v.b.z, a) } : v.b };
  }
  let ok = false;
  if (stage) {
    try { const cv = stage.render({ ...view, lm: landing(v) }, { me, t: env.t, touch: env.touch }); if (cv) { ctx.drawImage(cv, 0, 0, W, H); ok = true; } } catch { stageErr = true; stage = null; }
  }
  if (!ok) { if (stageErr) flat(ctx, view); else { ctx.fillStyle = "#f2b27c"; ctx.fillRect(0, 0, W, H); label(ctx, "옥상으로 올라가는 중…", W / 2, H / 2, 30, "#fff", "#2b2d6e"); return; } }

  // 점수판
  ctx.fillStyle = "rgba(43,45,110,.82)"; rr(ctx, W / 2 - 190, 12, 380, 58, 29); ctx.fill();
  for (let i = 0; i < 2; i++) {
    const left = i === me, x = left ? W / 2 - 160 : W / 2 + 160, seat = v.seats[i];
    ctx.fillStyle = "#fff6e0"; ctx.beginPath(); ctx.arc(x, 41, 23, 0, 7); ctx.fill();
    drawMochi(ctx, x, 45, 17, parseLook(seat.look, i));
    label(ctx, String(v.sc[i]), left ? W / 2 - 104 : W / 2 + 104, 55, 38, "#ffd66b", null);
    label(ctx, seat.name, left ? W / 2 - 78 : W / 2 + 78, 34, 14, "#fff", null, left ? "left" : "right");
    if (v.sv === i && !v.over) { ctx.fillStyle = "#e8ff4a"; ctx.beginPath(); ctx.arc(left ? W / 2 - 72 : W / 2 + 72, 52, 5, 0, 7); ctx.fill(); }
  }
  for (let i = 0; i < 2; i++) {
    const p = v.p[i], on = p.fi > 0;
    gauge(ctx, i === me ? 24 : W - 224, 24, 200, on ? Math.min(0.99, p.fi / ARM) : v.g[i] / FULL, on ? "노을 강타! 공을 쳐요" : "노을 강타", env.touch || i !== env.me ? "" : "E", env.t, on ? "#ff7a3c" : "#ffc93c");
  }
  label(ctx, `${v.win}점 내기`, W / 2, 47, 14, "#cfd3ff", null);

  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2 - 20, 76, "#fff", "#2b2d6e");
  else if (v.ph === 0 && !v.over) {
    const mine = v.sv === env.me;
    label(ctx, mine ? (env.touch ? "강타 버튼으로 서브!" : "스페이스로 서브!") : `${v.seats[v.sv].name} 서브`, W / 2, 112, 24, "#fff", "#2b2d6e");
  }
  if (v.note && v.nt < 70 && !v.over) {
    const big = v.ph === 2, k = Math.min(1, v.nt / 8), mineNote = v.nw === me;
    ctx.save(); ctx.translate(W / 2, big ? H / 2 - 40 : 150); ctx.scale(0.6 + k * 0.4, 0.6 + k * 0.4);
    label(ctx, v.note, 0, 0, big ? 74 : v.sb ? 56 : 44, big ? (mineNote ? "#ffd66b" : "#ff8fa3") : v.sb ? "#ff9a4d" : mineNote ? "#ffe45c" : "#ffb3c0", "#2b2d6e");
    ctx.restore();
  }
  if (v.over) label(ctx, v.over.w === env.me ? "이겼다!" : env.me < 0 ? `${v.seats[v.over.w].name} 승리!` : "졌다…", W / 2, H / 2 - 30, 80, "#ffd66b", "#2b2d6e");
  else if (env.me >= 0 && !env.touch && v.tick < START + 600) label(ctx, v.tick % 480 < 240 ? "스페이스를 누르고 있으면 공이 오면 알아서 쳐요 · Q 높이 넘기기 · 방향키를 누른 채 치면 그쪽으로" : "먼 공에 스페이스를 누르면 몸을 던져요 · Q+↓ 깎아치기 · 게이지가 차면 E 노을 강타", W / 2, H - 14, 15, "#fff", "rgba(43,45,110,.85)");
}

function fx(v, m, snd, me) {
  if (m.hc == null) Object.assign(m, { hc: v.hc, bc: v.bc, kc: v.kc, pc: v.pc, qc: v.qc, wc: v.wc, ov: !!v.over, uc: v.uc, us: v.us, dc: v.dc, cc: v.cc, rc: v.rc });
  if (v.hc !== m.hc) { m.hc = v.hc; snd.pop(v.hk === 1 ? 0.8 : 1.2); snd.clack(v.hk === 2 ? 0.5 : 0.9); m.wc = v.wc; }
  else if (v.wc !== m.wc) { m.wc = v.wc; snd.whoosh(0.5); }
  if (v.uc !== m.uc) { m.uc = v.uc; snd.sparkle(); snd.noise(0.5, 0.12, "bandpass", 300, 1, 2400); }
  if (v.us !== m.us) { m.us = v.us; snd.boom(0.7); snd.whoosh(1.6); }
  if (v.dc !== m.dc) { m.dc = v.dc; snd.whoosh(1.1); snd.thud(0.8); }
  if (v.cc !== m.cc) { m.cc = v.cc; snd(980, 0.16, "sine", 0.09, -500); }
  if (v.rc !== m.rc) { m.rc = v.rc; snd.coin(); }
  if (v.bc !== m.bc) { m.bc = v.bc; snd.thud(0.5); }
  if (v.kc !== m.kc) { m.kc = v.kc; snd.noise(0.2, 0.08, "bandpass", 900, 1); }
  if (v.qc !== m.qc) { m.qc = v.qc; snd.sparkle(); }
  if (v.pc !== m.pc) { m.pc = v.pc; snd.whistle(); if (v.pw === me || me < 0) snd.cheer(); }
  if (!!v.over !== m.ov) { m.ov = !!v.over; if (v.over) jingle(snd, v.over.w === me ? [523, 659, 784, 1047] : [392, 330, 262], 140); }
}

function title(v, me) {
  if (me < 0) return `${v.seats[v.over.w].name} 승리! 한 판 더?`;
  return v.over.w === me ? "이겼어요! 한 판 더?" : "아쉬워요. 한 판 더?";
}

const G = {
  W, H, sendEvery: 2, action: "강타", action2: "높이", action3: "노을", overDelay: 200, multiDir: true,
  bots: { solo: 1, local: 0 },
  cap: () => 2,
  fill: (mode, n) => (n < 2 ? 1 : 0),
  hurry: (v) => Math.max(v.sc[0], v.sc[1]) === v.win - 1,
  init, step, bot, draw, fx, title,
};

export const meta = {
  local: false,
  soloText: "봇과 1대1. 몇 점 내기인지와 난이도를 골라 주세요.",
  modeLabel: "몇 점 내기",
  modes: [[0, "5점"], [7, "7점"], [11, "11점"]],
  soloModes: [[0, "5점"], [7, "7점"], [11, "11점"]],
  role: () => "",
  hint: (n, mode) => `${mode === 7 ? 7 : mode === 11 ? 11 : 5}점 내기 1대1. ` + (n < 2 ? "혼자 시작하면 봇과 겨뤄요." : n > 2 ? "두 명만 뛰고 나머지는 관전이에요." : ""),
  howto: [
    ["목표", "공을 상대 코트에 넣어 못 받게 하면 1점. 먼저 정한 점수를 내면 승리"],
    ["조작", "이동 방향키(또는 W·A·S·D, 대각선 가능), 스페이스 강타, Q 높이 넘기기, E(또는 R) 노을 강타"],
    ["방향", "방향키를 누른 채 치면 그쪽으로 가요. ←→ 좌우 구석, ↑ 깊숙이, ↓ 네트 바로 뒤에 살짝"],
    ["쉽게 치기", "스페이스(또는 강타 버튼)를 누르고만 있어도 공이 가까이 오면 알아서 쳐요. 바닥의 노란 고리가 공이 떨어질 자리예요 — 그 조금 뒤에 서 있으면 돼요"],
    ["몸 던지기", "걸어서는 못 닿을 공에 강타를 누르면 몸을 던져 높이 받아 올려요. 일어나는 동안은 못 움직여요"],
    ["깎아치기", "Q와 ↓를 같이 누르면 공이 천천히 넘어가 튄 뒤 낮게 깔리며 옆으로 새요"],
    ["노을 강타", "공을 잘 칠수록 게이지가 차요. 다 차면 E! 그다음 내 공이 불타며 날아가고, ←→를 누르고 치면 휘어요. 상대 것은 빨간 고리로 뛰어가 딱 맞춰 치면 되받아쳐요"],
    ["타이밍", "공이 내 바로 앞에 왔을 때 딱 맞춰 누르면 '딱 좋아!' — 더 빠르고 정확해요"],
    ["규칙", "공은 내 코트에서 한 번까지만 튀어도 돼요(안 튀기고 바로 쳐도 됨). 친 공이 네트에 걸리거나 선 밖에 떨어지면 상대 점수"],
    ["요령", "상대가 뒤에 있으면 ↓로 짧게, 앞에 나와 있으면 Q로 머리 위로 넘겨 보세요"],
  ],
};
export const start = (opts) => {
  const g = startHostGame(G, opts), stop = g.stop;
  g.stop = () => { stop(); if (stage) stage.dispose(); };
  return g;
};
export const _test = G;
