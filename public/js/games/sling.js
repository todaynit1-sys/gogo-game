// 새총 무너뜨리기 — 번갈아 새총으로 몸을 날려 성을 무너뜨리고 도깨비를 잡는다.
// 세 판 동안 점수를 가장 많이 낸 사람이 승리.

import { lazy3d } from "./lazy3d.js?v=1";
import { startHostGame, L, R, U, D, A, P, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, jingle, SEAT_DARK } from "./kit.js?v=9";
import { chipPointer, tapAim, isTap, tapped, chip } from "./chips.js?v=2";

const W = 960, H = 540, GY = 470, SX = 150, SY = 372, CS = 34, NCc = 10, NR = 9, X0 = 560, BRD = 14;
const GRAV = 0.16, START = 100, TURN = 25 * 60, ROUNDS = 3, SHOTS = 3, MAXPULL = 110, VK = 13.5 / MAXPULL;
const rnd = (n) => (Math.random() * n) | 0;
const cellAt = (g, c, r) => g[r * NCc + c];
const setCell = (s, c, r, ch) => { const i = r * NCc + c; s.g = s.g.slice(0, i) + ch + s.g.slice(i + 1); };
// 한 판에 세 번, 네 가지 박치기 가운데 골라 쏜다(같은 것은 한 판에 한 번만). 날아가는 중에 종류마다 다른 기술을 한 번 쓴다
const KINDS = [
  { name: "보통 박치기", s: "보통", sk: "급강하", tip: "날아가는 중에 누르면 아래로 급강하해요", col: "#ffc93c" },
  { name: "불꽃 박치기", s: "불꽃", sk: "펑", tip: "닿으면 터져요. 날아가는 중에 누르면 미리 터져요", col: "#ff5d73" },
  { name: "돌머리 박치기", s: "돌머리", sk: "돌진", tip: "돌도 한 번에 깨요. 날아가는 중에 누르면 더 빨리 돌진해요", col: "#8f93b8" },
  { name: "갈래 박치기", s: "갈래", sk: "셋으로", tip: "날아가는 중에 누르면 셋으로 갈라져요", col: "#5fe0c8" },
];
const CHIPS = KINDS.map((_, k) => [14 + k * 98, 96, 92, 36]);
const free = (p, k) => !((p.us >> k) & 1), kindOf = (p) => p.kd | 0;
const nextKind = (p) => { for (let j = 1; j <= KINDS.length; j++) { const k = (p.kd + j) % KINDS.length; if (free(p, k)) { p.kd = k; return; } } };
const gob = (ch) => ch === "t" || ch === "y", worth = (ch) => (ch === "y" ? 200 : 100);      // t 도깨비, y 황금 도깨비
const STYLES = ["들쭉날쭉 탑", "피라미드", "쌍둥이 탑", "긴 성벽"];
const SKIES = [
  { name: "낮", sky: ["#8fd3ff", "#fff1cf"], sun: "#fff3b0", hill: ["#bfe6a8", "#a6d992"], grass: ["#8ccf6a", "#6fb651"] },
  { name: "노을", sky: ["#ff9f7a", "#ffe2a8"], sun: "#fff0c2", hill: ["#e6a56c", "#d68d58"], grass: ["#c9a24f", "#a8842f"] },
  { name: "밤", sky: ["#20245e", "#5a4a9a"], sun: "#fff6c8", hill: ["#3d4a8a", "#33407a"], grass: ["#4f8f7f", "#3a7466"], night: true },
];

function makeLevel(style) {
  for (;;) {
    const g = new Array(NCc * NR).fill("0"), hs = [];
    let h = 3 + rnd(3);
    for (let c = 0; c < NCc; c++) {
      if (style === 1) hs.push(Math.max(1, 6 - Math.abs(c - 4.5) | 0) + rnd(2));                                  // 가운데가 높은 피라미드
      else if (style === 2) hs.push(c < 3 || c > 6 ? 5 + rnd(3) : c === 4 || c === 5 ? 0 : 1 + rnd(2));             // 양쪽에 높은 탑
      else if (style === 3) hs.push(4 + (c % 3 === 1 ? 1 : 0));                                                    // 높이가 고른 성벽
      else { h = Math.max(2, Math.min(6, h + rnd(3) - 1)); hs.push(c > 0 && c < NCc - 1 && Math.random() < 0.14 ? 0 : h); }
    }
    const stone = style === 3 ? 0.3 : style === 2 ? 0.24 : 0.18, glass = style === 1 ? 0.3 : 0.2;
    for (let c = 0; c < NCc; c++) for (let r = 0; r < hs[c]; r++) g[r * NCc + c] = r === 0 ? (Math.random() < 0.5 ? "s" : "w") : Math.random() < glass ? "g" : Math.random() < stone ? "s" : "w";
    const cols = [...Array(NCc).keys()].filter((c) => hs[c] > 0).sort(() => Math.random() - 0.5).slice(0, 5);
    for (const c of cols) { if (hs[c] < NR - 1 && (hs[c] < 2 || Math.random() < 0.55)) g[hs[c] * NCc + c] = "t"; else g[(1 + rnd(hs[c] - 1)) * NCc + c] = "t"; }
    const ts = g.map((x, i) => (x === "t" ? i : -1)).filter((i) => i >= 0);
    if (ts.length >= 4) { g[ts[rnd(ts.length)]] = "y"; return g.join(""); }
  }
}

function init(seats) {
  const st = rnd(STYLES.length);
  return { tick: 0, seats, st, th: rnd(SKIES.length), g: makeLevel(st), p: seats.map(() => ({ sc: 0, sh: SHOTS, ka: 40, kp: 85, ax: 0, ay: 0, pp: 0, pa: 0, pb: 0, pt: 0, kd: 0, us: 0 })), turn: 0, ph: 0, tl: TURN, tm: 0, rd: 1, shot: null, over: null, pop: [], ex: [], fc: 0, hc: 0, tc: 0, tn: 0, xc: 0, xs: [], kc: 0, cc: 0, yc: 0, msg: null };
}

function score(s, v, c, r) {
  if (s.rd >= ROUNDS) v *= 2;      // 마지막 판은 두 배
  s.p[s.shot ? s.shot.o : s.turn].sc += v;
  s.pop.push({ x: X0 + (c + 0.5) * CS, y: GY - (r + 0.5) * CS, v, t: 0 });
  if (s.pop.length > 8) s.pop.shift();
}

// 빈자리가 생기면 위의 것들이 내려앉는다. 두 칸 넘게 떨어진 도깨비·유리는 깨지고, 떨어진 블록에 깔린 도깨비도 잡힌다.
function collapse(s) {
  for (let c = 0; c < NCc; c++) {
    const stack = []; let moved = false;
    for (let r = 0; r < NR; r++) {
      const ch = cellAt(s.g, c, r);
      if (ch === "0") continue;
      const fell = r - stack.length;
      if (fell > 0) {
        moved = true;
        if (gob(ch) && fell >= 2) { if (ch === "y") s.yc++; score(s, worth(ch), c, stack.length); s.tc++; continue; }
        if (ch === "g" && fell >= 2) { score(s, 10, c, stack.length); s.hc++; continue; }
        if (!gob(ch) && stack.length && gob(stack[stack.length - 1])) { const q = stack.pop(); if (q === "y") s.yc++; score(s, worth(q), c, stack.length); s.tc++; }
      }
      stack.push(ch);
    }
    if (moved) for (let r = 0; r < NR; r++) setCell(s, c, r, stack[r] || "0");
  }
}

function launch(s, ax, ay) {
  const p = s.p[s.turn];
  s.shot = { x: SX, y: SY, vx: ax * VK, vy: ay * VK, age: 0, o: s.turn, k: kindOf(p), pa: 1, sk: 0 };
  s.xs = []; p.sh--; p.us |= 1 << p.kd; nextKind(p); s.ph = 1; s.fc++;
}

// 날아가는 중에 한 번 쓰는 기술
function skill(s) {
  const b = s.shot; b.sk = 1; s.kc++; s.msg = { text: KINDS[b.k].sk + "!", k: b.k, x: Math.round(b.x), y: Math.round(b.y - 30), t: 0 };
  if (b.k === 0) { b.vx *= 0.55; b.vy = Math.max(b.vy, 0) + 8.5; }
  else if (b.k === 1) { burst(s, b.x, b.y); endShot(s); }
  else if (b.k === 2) { const k = Math.min(1.5, 17 / (Math.hypot(b.vx, b.vy) || 1)); b.vx *= k; b.vy *= k; }
  else for (const d of [-0.17, 0.17]) { const cs = Math.cos(d), sn = Math.sin(d); s.xs.push({ ...b, vx: b.vx * cs - b.vy * sn, vy: b.vx * sn + b.vy * cs }); }
}

function endShot(s) { s.shot = null; s.ph = 2; s.tm = 45; }

// 불꽃 박치기: 둘레의 블록을 한꺼번에 날린다 (돌은 금만 간다)
function burst(s, x, y) {
  const rad = CS * 1.6;
  for (let c = 0; c < NCc; c++) for (let r = 0; r < NR; r++) {
    const ch = cellAt(s.g, c, r);
    if (ch === "0" || Math.hypot(X0 + (c + 0.5) * CS - x, GY - (r + 0.5) * CS - y) > rad) continue;
    if (ch === "s") { setCell(s, c, r, "d"); s.hc++; continue; }
    setCell(s, c, r, "0");
    if (gob(ch)) { if (ch === "y") s.yc++; score(s, worth(ch), c, r); s.tc++; } else { score(s, ch === "d" ? 20 : 10, c, r); s.hc++; }
  }
  collapse(s);
  if (s.ex) { s.ex.push({ x: Math.round(x), y: Math.round(y), t: 0 }); s.xc++; }
}

function flyTick(s) {      // 날아가는 것 모두(갈래 박치기는 셋)를 한 틱 움직인다
  const live = [s.shot, ...s.xs].filter((b) => !flyOne(s, b));
  if (live.length) { s.shot = live[0]; s.xs = live.slice(1); } else { s.xs = []; endShot(s); }
}

function flyOne(s, b) {      // 다 날았으면 true
  for (let sub = 0; sub < 2; sub++) {
    b.vy += GRAV * 0.5; b.x += b.vx * 0.5; b.y += b.vy * 0.5;
    if (b.y > GY - BRD) {
      b.y = GY - BRD;
      if (b.k === 1 && b.x > X0 - 70) { burst(s, b.x, b.y); return true; }
      if (Math.abs(b.vy) > 1.2) { b.vy = -b.vy * 0.38; b.vx *= 0.8; } else { b.vy = 0; b.vx *= 0.92; }
    }
    const c0 = Math.floor((b.x - BRD - X0) / CS), c1 = Math.floor((b.x + BRD - X0) / CS);
    const r0 = Math.floor((GY - (b.y + BRD)) / CS), r1 = Math.floor((GY - (b.y - BRD)) / CS);
    let removed = false;
    for (let c = Math.max(0, c0); c <= Math.min(NCc - 1, c1); c++) for (let r = Math.max(0, r0); r <= Math.min(NR - 1, r1); r++) {
      const ch = cellAt(s.g, c, r);
      if (ch === "0") continue;
      const x = X0 + c * CS, y = GY - (r + 1) * CS;
      const nx = Math.max(x, Math.min(b.x, x + CS)), ny = Math.max(y, Math.min(b.y, y + CS));
      let dx = b.x - nx, dy = b.y - ny, d = Math.hypot(dx, dy);
      if (d >= BRD) continue;
      if (b.k === 1) { burst(s, b.x, b.y); return true; }
      const sp = Math.hypot(b.vx, b.vy), heavy = b.k === 2;
      const smash = (pts, keep) => { setCell(s, c, r, "0"); score(s, pts, c, r); b.vx *= keep; b.vy *= keep; removed = true; };
      if (gob(ch)) { if (ch === "y") s.yc++; smash(worth(ch), 0.85); s.tc++; continue; }
      if (ch === "g" && sp > 1.5) { smash(10, 0.85); s.hc++; continue; }
      if (ch === "w" && sp >= (heavy ? 2.5 : 5)) { smash(10, heavy ? 0.8 : 0.55); s.hc++; continue; }
      if (ch === "d" && sp >= (heavy ? 2.5 : 5)) { smash(20, heavy ? 0.65 : 0.4); s.hc++; continue; }
      if (ch === "s" && heavy && sp >= 5.5) { smash(20, 0.5); s.hc++; continue; }      // 돌머리 박치기는 돌도 한 번에
      if (ch === "s" && sp >= 8) { setCell(s, c, r, "d"); s.hc++; }      // 돌은 한 번에 안 깨지고 금이 간다
      if (d < 0.001) { dx = b.vx > 0 ? -1 : 1; dy = 0; d = 1; }
      const ux = dx / d, uy = dy / d, vn = b.vx * ux + b.vy * uy;
      b.x = nx + ux * BRD; b.y = ny + uy * BRD;
      if (vn < 0) { b.vx -= 1.35 * vn * ux; b.vy -= 1.35 * vn * uy; b.vx *= 0.9; b.vy *= 0.9; }
    }
    if (removed) collapse(s);
  }
  b.age++;
  return !!(b.x > W + 40 || b.x < -40 || b.age > 420 || (b.y >= GY - BRD - 0.5 && Math.hypot(b.vx, b.vy) < 0.5));
}

function advance(s) {
  const n = s.p.length;
  if (!/[ty]/.test(s.g) || !s.p.some((p) => p.sh > 0)) {
    if (s.rd >= ROUNDS) {
      let w = 0, tie = false;
      s.p.forEach((p, i) => { if (p.sc > s.p[w].sc) { w = i; tie = false; } else if (i !== w && p.sc === s.p[w].sc) tie = true; });
      s.over = { w: tie ? -1 : w, t: 0 }; return;
    }
    s.rd++; s.st = rnd(STYLES.length); s.g = makeLevel(s.st); s.turn = (s.rd - 1) % n;
    for (const p of s.p) { p.sh = SHOTS; p.us = 0; p.kd = 0; }
    s.ph = 3; s.tm = 90; return;
  }
  do { s.turn = (s.turn + 1) % n; } while (s.p[s.turn].sh <= 0);
  s.ph = 0; s.tl = TURN; s.tn++;
}

function step(s, masks, aims) {
  s.tick++;
  for (const q of s.pop) q.t++;
  for (const e of s.ex) e.t++;
  if (s.ex.length && s.ex[0].t > 30) s.ex = s.ex.filter((e) => e.t <= 30);
  if (s.msg && ++s.msg.t > 50) s.msg = null;
  if (s.over) { s.over.t++; return; }
  if (s.tick < START) return;
  if (s.ph === 0) {
    const p = s.p[s.turn], m = masks[s.turn] | 0, aim = aims && aims[s.turn];
    if (m & U) p.ka = Math.min(85, p.ka + 0.8);
    if (m & D) p.ka = Math.max(5, p.ka - 0.8);
    if (m & R) p.kp = Math.min(MAXPULL, p.kp + 1);
    if (m & L) p.kp = Math.max(25, p.kp - 1);
    if (m & (B | C) && !p.pb) { nextKind(p); s.cc++; }      // 박치기 고르기 (이번 판에 안 쓴 것만)
    p.pb = m & (B | C) ? 1 : 0;
    const tap = tapped(m, aim, p);
    if (tap >= 0 && tap < KINDS.length && free(p, tap)) { p.kd = tap; s.cc++; }
    let go = false;
    if (m & P && aim && !isTap(m, aim)) {
      const len = Math.hypot(aim.x, aim.y), k = len > MAXPULL ? MAXPULL / len : 1;
      p.ax = Math.round(aim.x * k); p.ay = Math.round(aim.y * k); p.pp = 1;
    } else {
      if (p.pp) { p.pp = 0; if (Math.hypot(p.ax, p.ay) > 14 && p.ax > 4) go = true; }      // 끌었다 놓으면 발사
      if (!go) { const r = (p.ka * Math.PI) / 180; p.ax = Math.round(Math.cos(r) * p.kp); p.ay = Math.round(-Math.sin(r) * p.kp); }
    }
    if (m & A && !p.pa && p.ax > 4) go = true;
    p.pa = m & A ? 1 : 0;
    if (go) launch(s, p.ax, p.ay);
    else if (--s.tl <= 0) { p.pp = 0; p.pa = 0; p.sh--; s.ph = 2; s.tm = 20; }
  } else if (s.ph === 1) {
    // 날아가는 중에 아무 단추나 새로 누르면 기술을 쓴다 (한 번)
    const b = s.shot, dn = (masks[b.o] | 0) & (A | P | B | C) ? 1 : 0;
    if (dn && !b.pa && !b.sk && b.age > 6) skill(s);
    b.pa = dn;
    if (s.ph === 1) flyTick(s);
  }
  else if (s.ph === 2) { if (--s.tm <= 0) advance(s); }
  else if (--s.tm <= 0) { s.ph = 0; s.tl = TURN; s.tn++; }
}

// ── 봇: 여러 번 쏴 보고 점수가 잘 나오는 조준을 고른다 ──
const TRIES = { easy: 6, normal: 24, hard: 90 }, SKILL = { easy: 0.12, normal: 0.4, hard: 0.55 };

function tryShot(s, ax, ay, kd, sk) {
  const c = { g: s.g, xs: [], rd: 1, kc: 0, yc: 0, p: [{ sc: 0, sh: 1, us: 0, kd }], turn: 0, shot: null, pop: [], ph: 1, tm: 0, fc: 0, hc: 0, tc: 0 };
  launch(c, ax, ay);
  for (let k = 0; k < 450 && c.shot; k++) { if (c.shot.age === sk && !c.shot.sk) skill(c); if (c.shot) flyTick(c); }
  return c.p[0].sc;
}

function bot(s, i, mem, level) {
  if (s.ph === 1 && s.shot && s.shot.o === i && mem.plan) return s.shot.age === mem.plan.sk ? A : 0;      // 생각해 둔 때에 기술
  if (s.over || s.tick < START || s.ph !== 0 || s.turn !== i) { mem.tn = -1; return 0; }
  if (mem.tn !== s.tn) {
    mem.tn = s.tn; mem.t = 0;
    let best = null;
    const ks = KINDS.map((_, k) => k).filter((k) => free(s.p[i], k));
    for (let k = 0; k < (TRIES[level] || TRIES.normal); k++) {
      const a = ((12 + Math.random() * 62) * Math.PI) / 180, pw = 50 + Math.random() * 60;
      const ax = Math.round(Math.cos(a) * pw), ay = Math.round(-Math.sin(a) * pw), kd = ks[rnd(ks.length)], sk = Math.random() < (SKILL[level] || SKILL.normal) ? 12 + rnd(50) : -1, sc = tryShot(s, ax, ay, kd, sk) + Math.random() * 5;
      if (!best || sc > best.sc) best = { sc, ax, ay, kd, sk };
    }
    mem.plan = best;
  }
  mem.t++;
  const { ax, ay } = mem.plan;
  if (mem.t < 50) return mem.plan.kd !== kindOf(s.p[i]) && mem.t % 12 > 7 ? { m: P, ...tapAim(mem.plan.kd) } : 0;
  if (mem.t < 85) { const k = Math.min(1, (mem.t - 50) / 22); return { m: P, x: Math.round(ax * k), y: Math.round(ay * k) }; }
  return { m: 0, x: ax, y: ay };
}

// ── 그리기 ──
function drawCell(ctx, ch, x, y, t) {
  if (ch === "w") {
    ctx.fillStyle = "#b9803f"; rr(ctx, x + 1, y + 1, CS - 2, CS - 2, 5); ctx.fill();
    ctx.fillStyle = "#e0ab68"; rr(ctx, x + 4, y + 3, CS - 8, CS - 9, 3); ctx.fill();
    ctx.strokeStyle = "rgba(150,95,40,.6)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 7, y + 12); ctx.lineTo(x + CS - 7, y + 12); ctx.moveTo(x + 7, y + 21); ctx.lineTo(x + CS - 9, y + 21); ctx.stroke();
  } else if (ch === "s" || ch === "d") {
    ctx.fillStyle = "#6b7196"; rr(ctx, x + 1, y + 1, CS - 2, CS - 2, 5); ctx.fill();
    ctx.fillStyle = "#a3a8c8"; rr(ctx, x + 4, y + 3, CS - 8, CS - 9, 3); ctx.fill();
    if (ch === "d") { ctx.strokeStyle = "#3d4268"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + 8, y + 5); ctx.lineTo(x + 17, y + 15); ctx.lineTo(x + 12, y + 22); ctx.lineTo(x + 24, y + 30); ctx.moveTo(x + 17, y + 15); ctx.lineTo(x + 27, y + 11); ctx.stroke(); }
  } else if (ch === "g") {
    ctx.fillStyle = "rgba(170,225,255,.75)"; ctx.strokeStyle = "#6fb6e6"; ctx.lineWidth = 2.5; rr(ctx, x + 2, y + 2, CS - 4, CS - 4, 5); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 8, y + 20); ctx.lineTo(x + 18, y + 8); ctx.stroke();
  } else if (gob(ch)) {
    const au = ch === "y";
    // 도깨비
    const cx = x + CS / 2, cy = y + CS / 2 + 2 + Math.sin(t * 5 + x) * 1.2;
    ctx.fillStyle = au ? "#c98a10" : "#7a55c9"; ctx.beginPath(); ctx.moveTo(cx - 9, cy - 9); ctx.lineTo(cx - 12, cy - 18); ctx.lineTo(cx - 3, cy - 12); ctx.moveTo(cx + 9, cy - 9); ctx.lineTo(cx + 12, cy - 18); ctx.lineTo(cx + 3, cy - 12); ctx.fill();
    ctx.fillStyle = au ? "#ffd24a" : "#9b78e6"; ctx.strokeStyle = au ? "#a8720a" : "#5a3aa6"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx - 5, cy - 2, 4, 0, 7); ctx.arc(cx + 5, cy - 2, 4, 0, 7); ctx.fill();
    ctx.fillStyle = "#2a2440"; ctx.beginPath(); ctx.arc(cx - 6, cy - 2, 1.8, 0, 7); ctx.arc(cx + 4, cy - 2, 1.8, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2a2440"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy + 8, 4, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
  }
}

const stage = lazy3d("./side3d.js?v=9");
const CELL3 = { w: "#e0ab68", s: "#a3a8c8", d: "#8d92b4", g: "#aee1ff" }, GOBLIN = { ...parseLook("", 0), hex: "9b78e6" };
function draw(ctx, v, env) {
  const sk = SKIES[v.th | 0] || SKIES[0];
  let g3 = null;
  const m3 = stage.get();
  if (m3) { try { g3 = m3.open("sling", { K: 1 / 48, baseY: GY, sky: sk.night ? "night" : "dusk", mat: sk.grass[0], matD: 8, touch: env.touch, t: env.t }); } catch { g3 = null; stage.fail(); } }
  if (!g3) {
  const g = ctx.createLinearGradient(0, 0, 0, GY);
  g.addColorStop(0, sk.sky[0]); g.addColorStop(1, sk.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (sk.night) { ctx.fillStyle = "rgba(255,255,255,.85)"; for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc((i * 211) % W, (i * 83) % 260, 1 + ((i * 7) % 3) * 0.5, 0, 7); ctx.fill(); } }
  ctx.fillStyle = sk.sun; ctx.beginPath(); ctx.arc(110, 84, sk.night ? 32 : 40, 0, 7); ctx.fill();
  if (sk.night) { ctx.fillStyle = sk.sky[0]; ctx.beginPath(); ctx.arc(97, 76, 28, 0, 7); ctx.fill(); }
  ctx.fillStyle = sk.hill[0]; ctx.beginPath(); ctx.ellipse(300, GY + 30, 380, 110, 0, 0, 7); ctx.fill();
  ctx.fillStyle = sk.hill[1]; ctx.beginPath(); ctx.ellipse(800, GY + 40, 360, 130, 0, 0, 7); ctx.fill();
  ctx.fillStyle = sk.grass[0]; ctx.fillRect(0, GY, W, H - GY);
  ctx.fillStyle = sk.grass[1]; ctx.fillRect(0, GY, W, 7);
  // 성
  for (let r = 0; r < NR; r++) for (let c = 0; c < NCc; c++) { const ch = cellAt(v.g, c, r); if (ch !== "0") drawCell(ctx, ch, X0 + c * CS, GY - (r + 1) * CS, env.t); }
  }

  const aiming = v.ph === 0 && v.tick >= START && !v.over, p = v.p[v.turn];
  const px = aiming ? SX - p.ax * 0.5 : SX, py = aiming ? SY - p.ay * 0.5 : SY;
  if (g3) {
    try {
      for (let r = 0; r < NR; r++) for (let c = 0; c < NCc; c++) {
        const ch = cellAt(v.g, c, r); if (ch === "0") continue;
        const cx = X0 + c * CS + CS / 2, cy = GY - (r + 0.5) * CS;
        if (gob(ch)) g3.mochi(100 + r * NCc + c, GOBLIN, cx, GY - r * CS, { r: 14, yaw: -0.5, squash: Math.sin(env.t * 5 + c) * 0.04 });
        else g3.block(r * NCc + c, cx, cy, CS - 2, CS - 2, { color: CELL3[ch] || "#e0ab68", depth: 34, opacity: ch === "g" ? 0.55 : null });
      }
      g3.rod("a", SX, GY, SX, SY + 26, { w: 11, color: "#8a5a3c" }); g3.rod("b", SX, SY + 26, SX - 16, SY - 8, { w: 10, color: "#8a5a3c" }); g3.rod("c", SX, SY + 26, SX + 16, SY - 8, { w: 10, color: "#8a5a3c" });
      v.seats.forEach((seat, i) => { if (!(i === v.turn && !v.over)) g3.mochi(i, parseLook(seat.look, i), 36 + i * 30, GY, { r: 14, yaw: 0.5 }); });
      if (!v.over) {
        const look = parseLook(v.seats[v.turn].look, v.turn);
        if (v.shot) { const q = env.prev && env.prev.shot, x = q ? q.x + (v.shot.x - q.x) * env.alpha : v.shot.x, y = q ? q.y + (v.shot.y - q.y) * env.alpha : v.shot.y; g3.mochi("s", look, x, y + BRD, { r: BRD, yaw: 0.6, tilt: -Math.atan2(v.shot.vy, v.shot.vx), z: 0.3 }); }
        else if (v.ph === 0) g3.mochi("s", look, px, py + BRD, { r: BRD, yaw: 0.6, z: 0.3 });
      }
      if (v.ph === 1) (v.xs || []).forEach((b, i) => g3.mochi("x" + i, parseLook(v.seats[v.turn].look, v.turn), b.x, b.y + BRD, { r: BRD, yaw: 0.6, z: 0.3 }));      // 갈래 박치기의 나머지 둘
      g3.cheer = !!v.over;
      ctx.drawImage(g3.close(), 0, 0, W, H);
    } catch { g3 = null; stage.fail(); }
  }
  // 황금 도깨비: 반짝이는 고리와 왕관
  for (let i = 0; i < v.g.length; i++) if (v.g[i] === "y") {
    const x = X0 + ((i % NCc) + 0.5) * CS, y = GY - (((i / NCc) | 0) + 0.5) * CS;
    ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 18 + Math.sin(env.t * 6) * 2, 0, 7); ctx.stroke();
    ctx.fillStyle = "#ffc93c"; ctx.strokeStyle = "#8a5a10"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 10, y - 13); ctx.lineTo(x - 12, y - 25); ctx.lineTo(x - 5, y - 19); ctx.lineTo(x, y - 27); ctx.lineTo(x + 5, y - 19); ctx.lineTo(x + 12, y - 25); ctx.lineTo(x + 10, y - 13); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // 새총
  ctx.strokeStyle = "#8a5a3c"; ctx.lineWidth = 11; ctx.lineCap = "round";
  if (!g3) { ctx.beginPath(); ctx.moveTo(SX, GY); ctx.lineTo(SX, SY + 26); ctx.lineTo(SX - 16, SY - 8); ctx.moveTo(SX, SY + 26); ctx.lineTo(SX + 16, SY - 8); ctx.stroke(); }
  if (aiming) {
    ctx.strokeStyle = "#5a3323"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(SX - 16, SY - 8); ctx.lineTo(px, py); ctx.lineTo(SX + 16, SY - 8); ctx.stroke();
    // 날아갈 길 미리보기
    let x = SX, y = SY, vx = p.ax * VK, vy = p.ay * VK;
    ctx.fillStyle = "rgba(43,45,110,.5)";
    for (let k = 0; k < 36; k++) { vy += GRAV; x += vx; y += vy; if (k % 3 === 2) { ctx.beginPath(); ctx.arc(x, y, 3.4 - k * 0.05, 0, 7); ctx.fill(); } }
  }
  // 기다리는 선수들
  v.seats.forEach((seat, i) => {
    if (g3 || (i === v.turn && !v.over)) return;
    drawMochi(ctx, 36 + i * 30, GY - 15, 14, parseLook(seat.look, i));
  });
  // 날아가는(또는 새총에 걸린) 선수
  if (!v.over) {
    const look = parseLook(v.seats[v.turn].look, v.turn);
    // 박치기 종류 표시: 불꽃은 붉은 불꽃 테, 돌머리는 돌 테
    const halo = (x, y, k) => {
      if (k === 1) { ctx.strokeStyle = "#ff5d73"; ctx.lineWidth = 4; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(x, y, BRD + 6 + Math.sin(env.t * 12) * 1.5, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      else if (k === 2) { ctx.strokeStyle = "#6b7196"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, BRD + 5, 0, 7); ctx.stroke(); ctx.strokeStyle = "#a3a8c8"; ctx.lineWidth = 2; ctx.stroke(); }
      else if (k === 3) { ctx.strokeStyle = "#5fe0c8"; ctx.lineWidth = 4; for (let j = 0; j < 3; j++) { const a = env.t * 4 + j * 2.09; ctx.beginPath(); ctx.arc(x, y, BRD + 6, a, a + 1.2); ctx.stroke(); } }
    };
    if (v.shot) {
      const q = env.prev && env.prev.shot, x = q ? q.x + (v.shot.x - q.x) * env.alpha : v.shot.x, y = q ? q.y + (v.shot.y - q.y) * env.alpha : v.shot.y;
      halo(x, y, v.shot.k);
      if (!g3) drawMochi(ctx, x, y, BRD, look, { ang: Math.atan2(v.shot.vy, v.shot.vx), open: true });
      for (const b of v.xs || []) { halo(b.x, b.y, 3); if (!g3) drawMochi(ctx, b.x, b.y, BRD, look, { ang: Math.atan2(b.vy, b.vx), open: true }); }
      if (!v.shot.sk && v.shot.age > 6) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, BRD + 13 + Math.sin(env.t * 14) * 2, 0, 7); ctx.stroke(); }      // 기술을 쓸 수 있음
    } else if (v.ph === 0) { halo(px, py, kindOf(p)); if (!g3) drawMochi(ctx, px, py, BRD, look, { ang: Math.atan2(p.ay, p.ax), sq: aiming ? -0.08 : 0 }); }
  }
  // 폭발
  for (const e of v.ex || []) {
    if (e.t > 26) continue;
    const r = e.t < 8 ? (CS * 1.6 * e.t) / 8 : CS * 1.6;
    ctx.globalAlpha = e.t < 8 ? 1 : Math.max(0, 1 - (e.t - 8) / 18);
    ctx.fillStyle = "#ff7a2f"; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.62, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.28, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (v.msg) label(ctx, v.msg.text, v.msg.x, v.msg.y - v.msg.t * 0.5, 26, KINDS[v.msg.k].col, "#2b2d6e");
  // 점수 팝업
  for (const q of v.pop) if (q.t < 60) label(ctx, "+" + q.v, q.x, q.y - q.t * 0.7, q.v >= 100 ? 24 : 16, q.v >= 100 ? "#ff5d73" : "#2b2d6e", "#fff");
  // 점수판
  const n = v.seats.length, cw = 168, x0 = (W - n * cw) / 2;
  v.seats.forEach((seat, i) => {
    const x = x0 + i * cw, q = v.p[i], on = i === v.turn && !v.over;
    ctx.fillStyle = "rgba(255,253,246,.94)"; ctx.strokeStyle = on ? "#ff5d73" : SEAT_DARK[i]; ctx.lineWidth = on ? 5 : 3;
    rr(ctx, x + 5, 8, cw - 10, 50, 13); ctx.fill(); ctx.stroke();
    label(ctx, seat.name, x + 14, 29, 15, i === env.me ? "#d6336c" : "#2b2d6e", null, "left");
    label(ctx, String(q.sc), x + cw - 14, 34, 22, "#2b2d6e", null, "right");
    for (let k = 0; k < SHOTS; k++) { ctx.fillStyle = k >= SHOTS - q.sh ? "#ff8a2a" : "rgba(43,45,110,.18)"; ctx.beginPath(); ctx.arc(x + 20 + k * 14, 45, 4.5, 0, 7); ctx.fill(); }
  });
  label(ctx, `${v.rd >= ROUNDS ? "마지막 판, 점수 두 배!" : v.rd + "번째 판 / " + ROUNDS + "판"} · ${STYLES[v.st | 0]} · ${sk.name}`, W / 2, 82, 17, "#2b2d6e", "rgba(255,255,255,.9)");
  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2 - 30, 80, "#ff5d73", "#fff");
  else if (v.ph === 3) label(ctx, v.rd >= ROUNDS ? "마지막 판! 점수 두 배" : `${v.rd}번째 판!`, W / 2, H / 2 - 30, v.rd >= ROUNDS ? 52 : 70, "#ff5d73", "#fff");
  else if (aiming) {
    label(ctx, `${v.seats[v.turn].name} 차례 · ${Math.ceil(v.tl / 60)}초`, SX + 40, SY - 120, 18, v.turn === env.me ? "#d6336c" : "#2a2440", "rgba(255,255,255,.9)");
    const kd = KINDS[kindOf(p)];
    CHIPS.forEach((c, k) => chip(ctx, c, KINDS[k].s, { on: p.kd === k, n: free(p, k) ? 1 : 0, col: KINDS[k].col, dim: v.turn !== env.me && env.me >= 0 }));
    label(ctx, "이번엔 " + kd.name, SX + 40, SY - 96, 17, kd.col === "#ffc93c" ? "#b07d0a" : kd.col, "rgba(255,255,255,.9)");
    if (v.turn === env.me) { label(ctx, kd.name + ": " + kd.tip, W / 2, H - 38, 16, "#2a2440", "rgba(255,255,255,.9)"); label(ctx, env.touch ? "화면을 뒤로 끌었다 놓으면 발사. 멀리 끌수록 세게" : "화면을 뒤로 끌었다 놓으면 발사 · Q 박치기 고르기, ↑↓ 각도, ←→ 힘, 스페이스", W / 2, H - 14, 17, "#2a2440", "rgba(255,255,255,.9)"); }
  }
  if (v.ph === 1 && v.shot && !v.shot.sk && (v.shot.o === env.me || env.me < 0)) label(ctx, (env.touch ? "화면을 톡 치면 " : "스페이스나 클릭으로 ") + KINDS[v.shot.k].sk + "!", W / 2, H - 16, 18, "#ff5d73", "#fff");
  if (v.over) {
    const w = v.over.w;
    label(ctx, w < 0 ? "무승부!" : w === env.me ? "이겼다!" : `${v.seats[w].name} 승리!`, W / 2, H / 2 - 30, 70, "#ffc93c", "#2b2d6e");
  }
}

function fx(v, m, snd, me) {
  if (m.fc == null) Object.assign(m, { fc: v.fc, hc: v.hc, tc: v.tc, xc: v.xc | 0, kc: v.kc, cc: v.cc, yc: v.yc, tn: -1, ov: !!v.over });
  if ((v.xc | 0) !== m.xc) { m.xc = v.xc | 0; snd.boom(0.9); }
  if (v.kc !== m.kc) { m.kc = v.kc; snd.whoosh(1.6); snd(520, 0.16, "triangle", 0.1, 400); }
  if (v.cc !== m.cc) { m.cc = v.cc; snd(560, 0.05, "triangle", 0.08); }
  if (v.yc !== m.yc) { m.yc = v.yc; snd.sparkle(); }
  if (v.fc !== m.fc) { m.fc = v.fc; snd(300, 0.25, "sine", 0.1, 500); snd.whoosh(1.3); }
  if (v.hc !== m.hc) { m.hc = v.hc; snd.wood(); }
  if (v.tc !== m.tc) { m.tc = v.tc; snd(700, 0.14, "triangle", 0.12, 500); }
  if (v.tn !== m.tn) { m.tn = v.tn; if (v.turn === me && v.tick >= START) jingle(snd, [660, 880], 90); }
  if (!!v.over !== m.ov) { m.ov = !!v.over; if (v.over) jingle(snd, [523, 659, 784, 1047], 130); }
}

function title(v, me) {
  const w = v.over.w;
  if (w < 0) return "무승부! 한 판 더?";
  if (me < 0) return `${v.seats[w].name} 승리! 한 판 더?`;
  return w === me ? "이겼어요! 한 판 더?" : "아쉬워요. 한 판 더?";
}

const G = {
  letGo: (s) => { const p = s.p[s.turn]; if (p) { p.pp = 0; p.pa = 0; } },      // 창을 벗어나면 당기던 것을 없던 일로
  W, H, sendEvery: 2, action: null, action2: "종류", overDelay: 220, pointer: true, pointerStart: true, mapPointer: chipPointer(CHIPS), noPad: true,
  bots: { solo: 1, local: 0 },
  fill: (mode, n) => (n < 2 ? 1 : 0),
  init, step, bot, draw, fx, title, dispose: () => stage.dispose(),
};

export const meta = {
  local: true,
  soloText: "봇과 번갈아 쏴서 점수 겨루기. 난이도를 골라 주세요.",
  modes: null,
  role: () => "",
  hint: (n) => (n === 1 ? "혼자 시작하면 봇과 겨뤄요. 친구를 기다리려면 초대 링크를 보내세요." : `${n}명이 번갈아 쏴요. 세 판 점수를 겨뤄요.`),
  howto: [
    ["목표", "새총으로 몸을 날려 성을 부수고 보라색 도깨비를 잡아요. 도깨비 100점, 왕관 쓴 황금 도깨비 200점, 블록 10~20점. 마지막 판은 점수가 두 배! 세 판 합계가 가장 높으면 승리"],
    ["조작", "화면을 뒤쪽(왼쪽 아래)으로 끌었다가 놓으면 발사. 키보드는 ↑↓ 각도, ←→ 힘, Q 박치기 고르기, 스페이스 발사"],
    ["박치기 종류", "한 판에 세 번 쏘고, 같은 박치기는 한 판에 한 번만 써요. Q나 화면 위 단추로 골라요. 불꽃은 닿으면 터지고, 돌머리는 돌도 한 번에 깨요"],
    ["날아가는 중 기술", "스페이스·클릭·터치로 한 번 써요. 보통은 급강하, 불꽃은 바로 터지기, 돌머리는 돌진, 갈래는 셋으로 갈라지기"],
    ["성", "판마다 들쭉날쭉 탑·피라미드·쌍둥이 탑·긴 성벽 가운데 하나가 나와요"],
    ["요령", "나무는 세게 맞혀야 부서지고, 돌은 두 번 맞혀야 깨져요. 밑을 빼면 위가 무너지면서 도깨비가 깔려요"],
    ["한 키보드 2인", "차례가 되면 같은 마우스(또는 키보드)로 번갈아 쏴요. 2P가 박치기를 고르는 키는 마침표(.)"],
  ],
};
export const start = (opts) => startHostGame(G, opts);
export const _test = G;
