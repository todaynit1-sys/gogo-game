// 쾅쾅 포격전 — 번갈아 가며 각도와 힘을 맞춰 포탄을 쏜다. 땅이 파이고, 바람이 분다.
// 포탄 다섯 가지, 판마다 다른 지형과 하늘. 마지막까지 버틴 사람이 승리.
// 낙하산 점프(C)로 자리를 옮기고, 맞을수록 차는 역전 게이지가 차면 역전탄을 받는다.

import { lazy3d } from "./lazy3d.js?v=1";
import { startHostGame, L, R, U, D, A, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, jingle, gauge, SEAT_DARK } from "./kit.js?v=9";

const W = 960, H = 540, COLW = 4, NC = 240, GRAV = 0.12, WINDK = 0.012, START = 100, TURN = 20 * 60, FUEL = 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ty = (s, x) => s.h[clamp(Math.round(x / COLW), 0, NC - 1)];
const MAXHP = 170, VOID_Y = H - 2, HOLE = H + 60;                       // 땅 높이가 화면 바닥에 닿으면 구멍(낭떠러지)
const isVoid = (s, x) => ty(s, x) >= VOID_Y;
const speedOf = (pw) => 2.5 + pw * 0.105;
const newWind = () => Math.round((Math.random() * 2 - 1) * 10) / 10;

// 포탄: r 폭발 크기, d 피해, n 처음 개수(-1 = 무제한), dig 땅을 더 깊이 판다, bn 튀는 횟수
const SHELLS = [
  { name: "기본탄", r: 44, d: 52, n: -1, col: "#2a2440" },
  { name: "대왕탄", r: 74, d: 64, n: 2, col: "#ff5d73" },
  { name: "세발탄", r: 34, d: 34, n: 2, col: "#ffc93c" },
  { name: "굴착탄", r: 56, d: 24, n: 2, dig: 2.1, col: "#8a5a3c" },
  { name: "통통탄", r: 46, d: 52, n: 2, bn: 2, col: "#5fe0c8" },
  { name: "역전탄", r: 40, d: 28, n: 0, col: "#b79cff" },      // 역전 게이지로만 얻는다. 꼭대기에서 다섯으로 갈라진다
];
const BACK = 5, JUMPS = 2;
const THEMES = [
  { name: "낮", sky: ["#7cc9ff", "#fbe8c8"], soil: ["#b98a55", "#7a5633"], grass: "#6fbf5a", edge: "#4f9a41", cloud: "rgba(255,255,255,.75)" },
  { name: "노을", sky: ["#ff9f7a", "#ffe2a8"], soil: ["#a8684a", "#6e3f2c"], grass: "#d9a441", edge: "#b07d22", cloud: "rgba(255,240,220,.7)" },
  { name: "밤", sky: ["#20245e", "#5a4a9a"], soil: ["#5d5f8c", "#343660"], grass: "#7ad0c0", edge: "#3f9d8f", cloud: "rgba(200,205,255,.35)", stars: true },
  { name: "눈밭", sky: ["#a9d8f5", "#f3fbff"], soil: ["#cfe3ef", "#8fb0c8"], grass: "#ffffff", edge: "#b9d3e3", cloud: "rgba(255,255,255,.9)" },
];
const MAPS = ["언덕", "큰 산", "골짜기", "계단", "협곡"];
// 낙하산 상자: 지나가며 줍거나 포탄으로 맞히면 얻는다
const ITEMS = [
  { name: "회복", col: "#7ddc7a", mark: "+" },
  { name: "포탄 상자", col: "#ffc93c", mark: "●" },
  { name: "방패", col: "#6ec6ff", mark: "◆" },
  { name: "한 번 더", col: "#ff8fd0", mark: "↻" },
];

function makeTerrain(kind) {
  const f1 = 0.8 + Math.random() * 0.7, f2 = 2 + Math.random() * 1.5, f3 = 5 + Math.random() * 3;
  const p1 = Math.random() * 7, p2 = Math.random() * 7, p3 = Math.random() * 7, h = [];
  const levels = Array.from({ length: 7 }, () => 250 + Math.random() * 190);
  const pits = [0.3 + Math.random() * 0.12, 0.58 + Math.random() * 0.12];
  for (let i = 0; i < NC; i++) {
    const u = i / NC, x = u * 6.283;
    const wave = Math.sin(x * f1 + p1) * 55 + Math.sin(x * f2 + p2) * 28 + Math.sin(x * f3 + p3) * 12;
    let y;
    if (kind === 1) y = 440 - 230 * Math.exp(-(((u - 0.5) / 0.17) ** 2)) + wave * 0.35;            // 가운데 큰 산
    else if (kind === 2) y = 250 + 200 * Math.exp(-(((u - 0.5) / 0.22) ** 2)) + wave * 0.35;       // 가운데가 깊은 골짜기
    else if (kind === 3) {                                                                          // 계단식 평지
      const k = u * 6.999, a = levels[Math.floor(k)], b = levels[Math.min(6, Math.floor(k) + 1)], t = k % 1;
      y = t > 0.82 ? a + ((b - a) * (t - 0.82)) / 0.18 : a; y += wave * 0.08;
    } else if (kind === 4) {                                                                        // 좁고 깊은 구덩이 둘
      y = 330 + wave * 0.6;
      for (const c of pits) y += 150 * Math.exp(-(((u - c) / 0.035) ** 2));
    } else y = 345 + wave;                                                                          // 완만한 언덕
    h.push(Math.round(clamp(y - 62, 120, 400)));      // 땅을 두껍게: 지면을 위로 올린다
  }
  return h;
}

function init(seats) {
  const map = (Math.random() * MAPS.length) | 0, h = makeTerrain(map), n = seats.length;
  const p = seats.map((_, i) => {
    const x = Math.round((W * (i + 0.5)) / n + Math.random() * 40 - 20), c = Math.round(x / COLW), base = h[c];
    for (let k = -5; k <= 5; k++) if (h[c + k] != null) h[c + k] = base;      // 대포 밑은 평평하게
    return { x, y: base, vy: 0, hp: MAXHP, f: x < W / 2 ? 1 : -1, el: 50, pw: 0, fuel: FUEL, al: 1, pa: 0, pb: 0, w: 0, sd: 0, xt: 0, rg: 0, jp: JUMPS, ju: 0, pc: 0, am: SHELLS.map((k) => k.n) };
  });
  const s = { tick: 0, seats, h, hv: 1, map, th: (Math.random() * THEMES.length) | 0, p, turn: 0, ph: 0, tl: TURN, tm: 0, wind: newWind(), sh: [], ex: [], it: [], msg: [], over: null, fc: 0, bc: 0, dc: 0, tn: 0, wc: 0, bn: 0, ic: 0, fall: 0, jc: 0, gc: 0, sc: 0 };
  spawnItem(s);
  return s;
}

function spawnItem(s) {
  for (let tries = 0; tries < 20; tries++) {
    const x = 50 + Math.random() * (W - 100);
    if (s.p.some((p) => p.al && Math.abs(p.x - x) < 70) || s.it.some((q) => Math.abs(q.x - x) < 60)) continue;
    s.it.push({ x: Math.round(x), y: -20, k: (Math.random() * ITEMS.length) | 0 });
    return;
  }
}

// i 번 선수가 아이템을 얻는다
function give(s, i, at) {
  const it = s.it[at], p = s.p[i]; let text = ITEMS[it.k].name;
  s.it.splice(at, 1); s.ic++;
  if (it.k === 0) { p.hp = Math.min(MAXHP, p.hp + 50); text = "체력 +50"; }
  else if (it.k === 1) { const k = 1 + ((Math.random() * (BACK - 1)) | 0); p.am[k]++; text = SHELLS[k].name + " +1"; }
  else if (it.k === 2) { p.sd = 1; text = "방패!"; }
  else { p.xt = 1; text = "한 번 더!"; }
  s.msg.push({ x: Math.round(p.x), y: Math.round(p.y - 80), text, t: 0 });
  if (s.msg.length > 5) s.msg.shift();
}

function muzzle(s, p) {
  const r = (p.el * Math.PI) / 180;
  return [p.x + Math.cos(r) * 26 * p.f, p.y - 18 - Math.sin(r) * 26, r];
}

function fire(s) {
  const p = s.p[s.turn], [x, y, r] = muzzle(s, p), v = speedOf(Math.max(3, p.pw)), k = p.w, sh = SHELLS[k];
  for (const off of k === 2 ? [-0.075, 0, 0.075] : [0]) {
    s.sh.push({ x, y, vx: Math.cos(r + off) * v * p.f, vy: -Math.sin(r + off) * v, age: 0, k, bn: sh.bn || 0, sp: k === BACK ? 1 : 0 });
  }
  if (k > 0 && --p.am[k] <= 0) p.w = 0;      // 다 쓰면 기본탄으로
  p.pw = 0; s.ph = 1; s.fc++;
}

// 낙하산 점프: 보는 쪽으로 뛰어올라 천천히 내려온다. 높은 절벽에는 막힌다
function glide(s, p) {
  p.vy = Math.min(1.6, p.vy + 0.2); p.y += p.vy;
  const nx = clamp(p.x + p.f * 1.9, 16, W - 16);
  if (ty(s, nx) >= p.y - 14) p.x = nx;
  const g = ty(s, p.x);
  if (g >= VOID_Y) { if (p.y > H - 60) p.ju = 0; }      // 구멍 위에서는 그대로 떨어진다
  else if (p.vy > 0 && p.y >= g) { p.y = g; p.vy = 0; p.ju = 0; }
}
function landing(s, p, f) {      // 지금 뛰면 내려앉을 곳 (구멍이면 null)
  const q = { x: p.x, y: p.y, vy: -6.3, f, ju: 1 };
  for (let k = 0; k < 500 && q.ju; k++) glide(s, q);
  return isVoid(s, q.x) ? null : q.x;
}

function boom(s, x, y, k) {
  const sh = SHELLS[k], rad = sh.r;
  s.ex.push({ x: Math.round(x), y: Math.round(y), t: 0, r: rad }); s.bc++;
  for (let i = 0; i < NC; i++) {
    const dx = i * COLW - x;
    if (Math.abs(dx) >= rad) continue;
    const bottom = y + Math.sqrt(rad * rad - dx * dx) * (sh.dig || 1) * 0.85;
    if (bottom > s.h[i]) s.h[i] = bottom >= VOID_Y ? HOLE : Math.round(bottom);      // 바닥까지 파이면 구멍
  }
  s.hv++;
  for (let at = s.it.length - 1; at >= 0; at--) if (Math.hypot(s.it[at].x - x, s.it[at].y - y) < rad + 16) give(s, s.turn, at);      // 포탄으로 맞힌 상자는 쏜 사람 것
  for (const p of s.p) {
    if (!p.al) continue;
    const d = Math.hypot(p.x - x, p.y - 12 - y);
    if (d < rad + 22) {
      let dmg = Math.round(sh.d * (1 - d / (rad + 22))) + (d < 22 ? 12 : 0);
      if (p.sd) { dmg = Math.ceil(dmg / 2); p.sd = 0; }      // 방패는 한 번의 피해를 절반으로
      p.hp -= dmg;
      if (p.hp <= 0) { p.hp = 0; p.al = 0; s.dc++; }
      else if (p !== s.p[s.turn] && !p.am[BACK] && (p.rg = Math.min(100, p.rg + dmg)) >= 100) {      // 맞을수록 차는 역전 게이지
        p.rg = 0; p.am[BACK] = 1; s.gc++; s.msg.push({ x: Math.round(clamp(p.x, 80, W - 80)), y: Math.round(p.y - 100), text: "역전탄 장전!", t: 0 });
      }
    }
  }
}

function nextTurn(s) {
  const alive = s.p.filter((p) => p.al);
  if (s.p.length > 1 && alive.length <= 1) { s.over = { w: alive.length ? s.p.indexOf(alive[0]) : -1, t: 0 }; return; }
  const was = s.p[s.turn];
  if (was.al && was.xt) was.xt = 0;      // '한 번 더'를 얻었으면 같은 사람이 또 쏜다
  else do { s.turn = (s.turn + 1) % s.p.length; } while (!s.p[s.turn].al);
  const p = s.p[s.turn];
  p.fuel = FUEL; p.pw = 0; p.pa = 0; p.pb = 0; p.pc = 0;
  s.ph = 0; s.tl = TURN; s.wind = newWind(); s.tn++;
  if (s.tn % 2 === 0 && s.it.length < 3) spawnItem(s);
}

function step(s, masks) {
  s.tick++;
  for (const e of s.ex) e.t++;
  if (s.ex.length && s.ex[0].t > 36) s.ex = s.ex.filter((e) => e.t <= 36);
  for (const q of s.msg) q.t++;
  if (s.msg.length && s.msg[0].t > 90) s.msg.shift();
  for (let k = s.it.length - 1; k >= 0; k--) {      // 상자는 낙하산으로 천천히 내려와 땅에 놓인다. 구멍 위면 떨어져 사라진다
    const q = s.it[k];
    if (isVoid(s, q.x)) { q.y += 3; if (q.y > H + 20) s.it.splice(k, 1); continue; }
    const g = ty(s, q.x) - 12; q.y = q.y < g ? Math.min(g, q.y + 1.5) : g;
  }
  for (const p of s.p) {      // 대포: 발밑 땅이 꺼지면 떨어지고, 구멍이면 낭떠러지로
    if (!p.al) continue;
    if (p.ju) {
      glide(s, p);
      for (let at = s.it.length - 1; at >= 0; at--) if (Math.abs(s.it[at].x - p.x) < 24 && Math.abs(s.it[at].y - (p.y - 12)) < 30) give(s, s.p.indexOf(p), at);
      continue;
    }
    const g = ty(s, p.x), hole = g >= VOID_Y;
    if (hole || p.y < g - 0.5) {
      p.vy += 0.4; p.y += p.vy;
      if (!hole && p.y >= g) {
        p.y = g;
        if (p.vy > 8) { const dmg = Math.round((p.vy - 8) * 4); p.hp -= dmg; s.msg.push({ x: Math.round(p.x), y: Math.round(p.y - 80), text: "쿵! −" + dmg, t: 0 }); if (p.hp <= 0) { p.hp = 0; p.al = 0; s.dc++; } }
        p.vy = 0;
      }
      if (p.y > H + 30) { p.al = 0; p.hp = 0; s.dc++; s.fall++; s.msg.push({ x: Math.round(clamp(p.x, 70, W - 70)), y: H - 70, text: "낭떠러지로 떨어졌다!", t: 0 }); }
    } else { p.y = g; p.vy = 0; }
  }
  if (s.over) { s.over.t++; return; }
  if (s.tick < START) return;
  if (s.ph === 0 && !s.p[s.turn].al) { s.ph = 2; s.tm = 60; return; }      // 내 차례에 떨어져 탈락
  if (s.ph === 0) {
    const p = s.p[s.turn], m = masks[s.turn] | 0;
    if (m & C && !p.pc && p.jp > 0 && !p.ju && p.vy === 0 && !p.pw) { p.jp--; p.ju = 1; p.vy = -6.3; s.jc++; }      // 낙하산 점프
    p.pc = m & C ? 1 : 0;
    if (m & (L | R) && p.vy === 0 && !p.ju) {
      const dir = m & L ? -1 : 1; p.f = dir;
      if (p.fuel > 0 && !p.pw) {
        // 앞쪽 한 칸의 높이 차로 비탈을 본다. 가파르면 느리고 연료가 더 들고, 절벽(30 넘게)만 못 오른다.
        const rise = p.y - ty(s, clamp(p.x + dir * COLW, 0, W));      // 구멍 쪽은 내리막이라 걸어 들어가면 떨어진다
        if (rise <= 30) {
          const sp = rise > 10 ? 1 : 2;
          p.x = clamp(p.x + dir * sp, 16, W - 16); p.fuel -= rise > 10 ? 2.5 : 2;
          for (let at = s.it.length - 1; at >= 0; at--) if (Math.abs(s.it[at].x - p.x) < 24 && Math.abs(s.it[at].y - (p.y - 12)) < 30) give(s, s.turn, at);      // 지나가며 줍기
        }
      }
    }
    if (m & U) p.el = Math.min(88, p.el + 0.7);
    if (m & D) p.el = Math.max(5, p.el - 0.7);
    if (m & B && !p.pb && !p.pw) {          // 포탄 바꾸기 (남은 것만)
      do { p.w = (p.w + 1) % SHELLS.length; } while (p.w !== 0 && p.am[p.w] <= 0);
      s.wc++;
    }
    p.pb = m & B ? 1 : 0;
    if (p.ju) { p.pa = 0; p.pw = 0; }      // 떠 있는 동안에는 못 쏜다
    else if (m & A) p.pw = Math.min(100, p.pw + 1.05);
    if ((p.pa && !(m & A)) || p.pw >= 100) fire(s);
    p.pa = m & A && !p.ju ? 1 : 0;
    if (s.ph === 0 && --s.tl <= 0) { p.pw = 0; nextTurn(s); }
  } else if (s.ph === 1) {
    for (let k = s.sh.length - 1; k >= 0; k--) {
      const b = s.sh[k];
      b.vx += s.wind * WINDK; b.vy += GRAV; b.x += b.vx; b.y += b.vy; b.age++;
      if (b.sp && b.vy > 0 && b.age > 8) { b.sp = 0; s.sc++; for (const d of [-2, -1, 1, 2]) s.sh.push({ ...b, vx: b.vx + d * 0.5 }); }      // 역전탄: 꼭대기에서 다섯으로
      let hit = false;
      if (b.x < -40 || b.x > W + 40 || b.y > H + 40) { s.sh.splice(k, 1); continue; }
      if (b.y >= ty(s, b.x)) {
        if (b.bn > 0) { b.bn--; b.y = ty(s, b.x) - 2; b.vy = -Math.abs(b.vy) * 0.62; b.vx *= 0.85; s.bn++; }      // 통통탄은 튄다
        else hit = true;
      } else {
        for (const p of s.p) if (p.al && b.age > 8 && Math.hypot(p.x - b.x, p.y - 14 - b.y) < 22) { hit = true; break; }
      }
      if (hit) { boom(s, b.x, b.y, b.k); s.sh.splice(k, 1); }
    }
    if (!s.sh.length) { s.ph = 2; s.tm = 40; }
  } else if (--s.tm <= 0) nextTurn(s);
}

// ── 주고받기: 땅 모양은 바뀌었을 때와 가끔만 보낸다 ──
function pack(s) {
  const full = s.hv !== s._sent || s.tick % 120 === 0;
  if (full) s._sent = s.hv;
  const o = { ...s, h: full ? s.h : undefined };
  delete o._sent;
  return o;
}
let lastH = null;
function unpack(o) {
  if (o.h) lastH = o.h; else o.h = lastH || new Array(NC).fill(380);
  return o;
}

// ── 봇 ──
const JUMP = { easy: 0.12, normal: 0.35, hard: 0.5 };
const ERR = { easy: 19, normal: 8.5, hard: 1.6 };

function simShot(s, x, y, vx, vy) {
  for (let k = 0; k < 700; k++) {
    vx += s.wind * WINDK; vy += GRAV; x += vx; y += vy;
    if (x < -40 || x > W + 40 || y > H + 40) return null;
    if (y >= ty(s, x)) return x;
  }
  return null;
}

function solve(s, i, level) {
  const me = s.p[i], foes = s.p.filter((p, j) => j !== i && p.al);
  if (!foes.length) return { f: me.f, el: 45, pw: 50 };
  const t = level === "hard" ? foes.reduce((a, b) => (b.hp < a.hp ? b : a)) : foes[(Math.random() * foes.length) | 0];
  const f = t.x > me.x ? 1 : -1, y0 = me.y - 18;
  let best = null;
  for (let el = 20; el <= 86; el += 3) {
    const r = (el * Math.PI) / 180, mx = me.x + Math.cos(r) * 26 * f, my = y0 - Math.sin(r) * 26;
    for (let pw = 15; pw <= 100; pw += 3) {
      const v = speedOf(pw), hit = simShot(s, mx, my, Math.cos(r) * v * f, -Math.sin(r) * v);
      if (hit == null || Math.abs(hit - me.x) < 80) continue;
      const d = Math.abs(hit - t.x);
      if (!best || d < best.d) best = { d, el, pw };
    }
  }
  if (!best) best = { el: 60, pw: 70 };
  const e = ERR[level] || ERR.normal;
  return { f, el: clamp(best.el + (Math.random() - 0.5) * e, 8, 86), pw: clamp(best.pw + (Math.random() - 0.5) * e * 1.6, 8, 99) };
}

function bot(s, i, mem, level) {
  if (s.over || s.tick < START || s.ph !== 0 || s.turn !== i) { mem.tn = -1; return 0; }
  const p = s.p[i];
  if (mem.tn !== s.tn) {
    mem.tn = s.tn; mem.plan = solve(s, i, level); mem.wait = 40 + Math.random() * 50; mem.charge = false;
    const near = s.it.filter((q) => Math.abs(q.x - p.x) < 150 && q.y >= ty(s, q.x) - 14).sort((u, w) => Math.abs(u.x - p.x) - Math.abs(w.x - p.x))[0];
    mem.walk = near && Math.random() < 0.7 ? near : null; mem.wt = 0;
    // 가끔 특수탄을 고른다 (튀는 통통탄은 조준이 달라져서 봇은 안 쓴다)
    const have = [1, 2, 3].filter((k) => p.am[k] > 0);
    // 지난 차례에 맞았으면 가끔 낙하산 점프로 자리를 옮긴다
    const hit = mem.hp != null && p.hp < mem.hp; mem.hp = p.hp; mem.jf = 0;
    if (hit && p.jp > 0 && Math.random() < (JUMP[level] || JUMP.normal)) {
      const ok = [-1, 1].filter((f) => { const x = landing(s, p, f), y = landing(s, { x: p.x + f * 2, y: p.y }, f); return x != null && y != null && Math.abs(x - p.x) > 60 && s.p.every((q) => q === p || !q.al || Math.abs(q.x - x) > 90); });
      if (ok.length) { mem.jf = ok[(Math.random() * ok.length) | 0]; mem.walk = null; }
    }
    mem.want = have.length && Math.random() < 0.4 ? have[(Math.random() * have.length) | 0] : 0;
    if (p.am[BACK] > 0 && Math.random() < (level === "easy" ? 0.5 : 0.95)) mem.want = BACK;
  }
  if (mem.wait-- > 0 || p.ju) return 0;
  if (mem.jf) {
    if (p.f !== mem.jf) return mem.jf > 0 ? R : L;
    if (mem.jf && p.jp > 0) { mem.jf = 0; mem.re = 1; return C; }
    mem.jf = 0;
  }
  if (mem.re) { mem.re = 0; mem.plan = solve(s, i, level); }
  if (mem.walk) {
    if (!s.it.includes(mem.walk) || p.fuel <= 3 || mem.wt++ > 160 || Math.abs(mem.walk.x - p.x) < 4) { mem.walk = null; mem.plan = solve(s, i, level); }
    else if (isVoid(s, p.x + (mem.walk.x > p.x ? 10 : -10))) { mem.walk = null; mem.plan = solve(s, i, level); }      // 구멍으로는 안 걸어간다
    else return mem.walk.x > p.x ? R : L;
  }
  if (p.w !== mem.want) return s.tick % 8 < 4 ? B : 0;
  const pl = mem.plan;
  if (p.f !== pl.f) return pl.f > 0 ? R : L;
  if (!mem.charge) { if (Math.abs(p.el - pl.el) > 0.8) return p.el < pl.el ? U : D; mem.charge = true; }
  return p.pw < pl.pw ? A : 0;
}

// ── 그리기 ──
const stage = lazy3d("./side3d.js?v=9");
function draw(ctx, v, env) {
  const th = THEMES[v.th] || THEMES[0];
  let g3 = null;
  const m3 = stage.get();
  if (m3) {
    try {
      g3 = m3.open("cannon", { K: 1 / 48, baseY: H, sky: th.stars ? "night" : th.name === "노을" ? "dusk" : "day", touch: env.touch, t: env.t });
      g3.terrain(v.h, COLW, { soil: th.soil[0], grass: th.grass });
      v.p.forEach((p, i) => {
        if (!p.al) return;
        const q0 = env.prev && env.prev.p[i], x = q0 ? q0.x + (p.x - q0.x) * env.alpha : p.x, y = q0 && q0.y != null ? q0.y + (p.y - q0.y) * env.alpha : p.y, r = (p.el * Math.PI) / 180;
        g3.block(i, x, y - 5, 42, 12, { color: "#2b2d6e", depth: 30 });
        g3.rod(i, x, y - 18, x + Math.cos(r) * 28 * p.f, y - 18 - Math.sin(r) * 28, { w: 9, color: "#39406e", z: 0.25 });
        g3.mochi(i, parseLook(v.seats[i].look, i), x, y - 9, { r: 16, yaw: p.f > 0 ? 0.75 : -0.75 });
      });
      g3.cheer = !!v.over;
      ctx.drawImage(g3.close(), 0, 0, W, H);
    } catch { g3 = null; stage.fail(); }
  }
  if (!g3) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (th.stars) {
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (let i = 0; i < 46; i++) { const x = (i * 197) % W, y = (i * 89) % 260; ctx.beginPath(); ctx.arc(x, y, 1 + ((i * 7) % 3) * 0.5 + Math.sin(env.t * 2 + i) * 0.4, 0, 7); ctx.fill(); }
    ctx.fillStyle = "#fff6c8"; ctx.beginPath(); ctx.arc(820, 84, 34, 0, 7); ctx.fill();
    ctx.fillStyle = th.sky[0]; ctx.beginPath(); ctx.arc(806, 76, 30, 0, 7); ctx.fill();
  }
  ctx.fillStyle = th.cloud;
  for (let i = 0; i < 4; i++) { const x = ((i * 290 + env.t * (8 + v.wind * 14)) % (W + 240) + W + 240) % (W + 240) - 120, y = 70 + (i % 2) * 50; ctx.beginPath(); ctx.ellipse(x, y, 50, 17, 0, 0, 7); ctx.ellipse(x + 30, y - 12, 30, 16, 0, 0, 7); ctx.fill(); }
  // 낭떠러지(구멍 밑 어둠)
  const ab = ctx.createLinearGradient(0, H - 110, 0, H); ab.addColorStop(0, "rgba(21,18,42,0)"); ab.addColorStop(1, "rgba(21,18,42,.9)");
  ctx.fillStyle = ab; ctx.fillRect(0, H - 110, W, 110);
  // 땅
  const hy = (i) => Math.min(v.h[i], H + 4);
  ctx.beginPath(); ctx.moveTo(0, H + 4);
  for (let i = 0; i < NC; i++) ctx.lineTo(i * COLW, hy(i));
  ctx.lineTo(W, hy(NC - 1)); ctx.lineTo(W, H + 4); ctx.closePath();
  const gg = ctx.createLinearGradient(0, 160, 0, H); gg.addColorStop(0, th.soil[0]); gg.addColorStop(1, th.soil[1]);
  ctx.fillStyle = gg; ctx.fill();
  ctx.beginPath();
  let pen = false;
  for (let i = 0; i < NC; i++) { if (v.h[i] >= VOID_Y) { pen = false; continue; } if (pen) ctx.lineTo(i * COLW, v.h[i]); else { ctx.moveTo(i * COLW, v.h[i]); pen = true; } }
  ctx.strokeStyle = th.grass; ctx.lineWidth = 9; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke();
  ctx.strokeStyle = th.edge; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,93,115,.75)";      // 구멍 바닥에 빨간 경고 줄
  for (let i = 0; i < NC; i++) if (v.h[i] >= VOID_Y && (i + Math.floor(env.t * 6)) % 4 < 2) ctx.fillRect(i * COLW, H - 5, COLW, 5);

  const cur = v.p[v.turn], aiming = v.ph === 0 && v.tick >= START && !v.over;
  // 조준 안내선 (지금 쏘는 사람)
  if (aiming && cur.al) {
    const r = (cur.el * Math.PI) / 180, sp = speedOf(cur.pw > 3 ? cur.pw : 55);
    let x = cur.x + Math.cos(r) * 26 * cur.f, y = cur.y - 18 - Math.sin(r) * 26, vx = Math.cos(r) * sp * cur.f, vy = -Math.sin(r) * sp;
    ctx.fillStyle = th.stars ? "rgba(255,255,255,.7)" : "rgba(43,45,110,.55)";
    for (let k = 0; k < 30; k++) { vx += v.wind * WINDK; vy += GRAV; x += vx; y += vy; if (k % 3 === 2) { ctx.beginPath(); ctx.arc(x, y, 3.2 - k * 0.06, 0, 7); ctx.fill(); } }
  }
  // 낙하산 점프로 내려앉을 자리
  if (aiming && cur.al && cur.jp > 0 && !cur.ju && cur.vy === 0 && !cur.pw && (v.turn === env.me || env.me < 0)) {
    const lx = landing(v, cur, cur.f), x = lx == null ? cur.x + cur.f * 190 : lx, y = lx == null ? H - 24 : ty(v, lx) - 8;
    if (Math.abs(x - cur.x) > 30) { ctx.globalAlpha = 0.7; ctx.fillStyle = ctx.strokeStyle = lx == null ? "#ff5d73" : "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y - 12, 10, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 10, y - 12); ctx.lineTo(x, y); ctx.lineTo(x + 10, y - 12); ctx.stroke(); ctx.globalAlpha = 1; if (lx == null) label(ctx, "위험!", clamp(x, 40, W - 40), y - 28, 14, "#ff5d73", "#fff"); }
  }
  // 대포
  v.p.forEach((p, i) => {
    if (!p.al) return;
    const q0 = env.prev && env.prev.p[i], x = q0 ? q0.x + (p.x - q0.x) * env.alpha : p.x, y = q0 && q0.y != null ? q0.y + (p.y - q0.y) * env.alpha : p.y, r = (p.el * Math.PI) / 180;
    if (!g3) {
    ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 8; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x + Math.cos(r) * 26 * p.f, y - 18 - Math.sin(r) * 26); ctx.stroke();
    ctx.fillStyle = "#2b2d6e"; rr(ctx, x - 20, y - 10, 40, 12, 6); ctx.fill();
    ctx.fillStyle = "#54609e"; ctx.beginPath(); ctx.arc(x - 12, y - 2, 5, 0, 7); ctx.arc(x, y - 2, 5, 0, 7); ctx.arc(x + 12, y - 2, 5, 0, 7); ctx.fill();
    drawMochi(ctx, x, y - 22, 15, parseLook(v.seats[i].look, i), { ang: p.f > 0 ? -0.3 : Math.PI + 0.3 });
    }
    if (p.ju && p.vy > 0) {      // 낙하산
      ctx.fillStyle = SEAT_DARK[i]; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 74, 32, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(43,45,110,.6)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 32, y - 74); ctx.lineTo(x - 6, y - 24); ctx.moveTo(x + 32, y - 74); ctx.lineTo(x + 6, y - 24); ctx.moveTo(x, y - 74); ctx.lineTo(x, y - 30); ctx.stroke();
    } else if (p.ju) { ctx.fillStyle = "rgba(255,255,255,.8)"; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.arc(x - p.f * k * 7, y + k * 13, 11 - k * 2, 0, 7); ctx.fill(); } }
    if (p.am[BACK] > 0) { ctx.strokeStyle = SHELLS[BACK].col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 18, 33 + Math.sin(env.t * 9) * 2.5, 0, 7); ctx.stroke(); }      // 역전탄 장전
    if (p.sd) { ctx.strokeStyle = "rgba(110,198,255,.95)"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y - 18, 27 + Math.sin(env.t * 6) * 1.5, 0, 7); ctx.stroke(); }      // 방패
    ctx.fillStyle = "rgba(43,45,110,.85)"; rr(ctx, x - 24, y - 60, 48, 9, 4); ctx.fill();
    ctx.fillStyle = p.hp > MAXHP * 0.5 ? "#7ddc7a" : p.hp > MAXHP * 0.25 ? "#ffc93c" : "#ff5d73"; rr(ctx, x - 22, y - 58, Math.max(2, 44 * p.hp / MAXHP), 5, 2.5); ctx.fill();
    if (p.rg > 0) { ctx.fillStyle = SHELLS[BACK].col; ctx.fillRect(x - 22, y - 51, 44 * p.rg / 100, 3); }
    label(ctx, v.seats[i].name, x, y - 66, 13, i === env.me ? "#d6336c" : "#2a2440", "rgba(255,255,255,.9)");
    if (p.vy > 4) label(ctx, "으아악!", x + 34, y - 30, 16, "#ff5d73", "#fff");
    if (aiming && i === v.turn) {
      const by = y - 92 + Math.sin(env.t * 6) * 4;
      ctx.fillStyle = SEAT_DARK[i]; ctx.beginPath(); ctx.moveTo(x - 9, by); ctx.lineTo(x + 9, by); ctx.lineTo(x, by + 11); ctx.fill();
      // 연료 (이동할 수 있는 양)
      ctx.fillStyle = "rgba(43,45,110,.85)"; rr(ctx, x - 24, y + 22, 48, 8, 4); ctx.fill();
      ctx.fillStyle = "#6ec6ff"; rr(ctx, x - 22, y + 24, Math.max(0, (44 * p.fuel) / FUEL), 4, 2); ctx.fill();
      if (p.pw > 0) {       // 힘 게이지
        ctx.fillStyle = "#fff"; rr(ctx, x - 32, y + 8, 64, 11, 5); ctx.fill();
        ctx.fillStyle = "#ff5d73"; rr(ctx, x - 30, y + 10, Math.max(2, 60 * p.pw / 100), 7, 3.5); ctx.fill();
      }
    }
  });
  // 낙하산 상자
  for (const q of v.it || []) {
    const it = ITEMS[q.k], falling = q.y < ty(v, q.x) - 13, y = q.y + (falling ? 0 : Math.sin(env.t * 3 + q.x) * 1.5);
    if (falling) {
      ctx.fillStyle = "#fff"; ctx.strokeStyle = it.col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(q.x, y - 34, 20, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(43,45,110,.5)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(q.x - 20, y - 34); ctx.lineTo(q.x - 8, y - 10); ctx.moveTo(q.x + 20, y - 34); ctx.lineTo(q.x + 8, y - 10); ctx.stroke();
    }
    ctx.fillStyle = it.col; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2.5; rr(ctx, q.x - 12, y - 12, 24, 24, 6); ctx.fill(); ctx.stroke();
    label(ctx, it.mark, q.x, y + 6, 17, "#2b2d6e", null);
  }
  // 포탄
  for (const b of v.sh) {
    const sh = SHELLS[b.k], rad = b.k === 1 ? 9 : b.k === 2 ? 4.5 : 6;
    ctx.fillStyle = "rgba(43,45,110,.25)"; for (let k = 1; k <= 4; k++) { ctx.beginPath(); ctx.arc(b.x - b.vx * k * 1.5, b.y - b.vy * k * 1.5, rad - k, 0, 7); ctx.fill(); }
    ctx.fillStyle = sh.col; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, 7); ctx.fill(); ctx.stroke();
  }
  // 폭발
  for (const e of v.ex) {
    if (e.t >= 34) continue;
    const k = e.t, r = k < 9 ? (e.r * k) / 9 : e.r, al = k < 9 ? 1 : 1 - (k - 9) / 25;
    ctx.globalAlpha = Math.max(0, al);
    ctx.fillStyle = "#ff7a2f"; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.66, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.3, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // 아이템 획득 알림
  for (const q of v.msg || []) if (q.t < 80) label(ctx, q.text, q.x, q.y - q.t * 0.5, 20, "#ff5d73", "#fff");
  // 위쪽 안내
  ctx.fillStyle = "rgba(255,253,246,.92)"; rr(ctx, W / 2 - 150, 10, 300, 58, 16); ctx.fill();
  const wn = Math.round(Math.abs(v.wind) * 10);
  label(ctx, wn === 0 ? "바람 없음" : `바람 ${v.wind > 0 ? "→" : "←"} ${wn}`, W / 2, 34, 18, "#2b2d6e", null);
  label(ctx, `${MAPS[v.map] || ""} · ${th.name}`, W - 16, 28, 15, "#2b2d6e", "rgba(255,255,255,.85)", "right");
  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2 - 40, 80, "#ff5d73", "#fff");
  else if (!v.over) label(ctx, aiming ? `${v.seats[v.turn].name} 차례 · ${Math.ceil(v.tl / 60)}초` : v.ph === 1 ? "날아가는 중…" : "쾅!", W / 2, 58, 17, v.turn === env.me && aiming ? "#d6336c" : "#6b6480", null);
  // 포탄 고르기 (지금 쏘는 사람 것)
  if (aiming) {
    const bw = 92, x0 = 14;
    SHELLS.forEach((sh, k) => {
      if (k === BACK && !cur.am[k]) return gauge(ctx, x0 + k * (bw + 6) + 4, H - 55, bw + 10, cur.rg / 100, "역전 게이지", "", env.t, sh.col);
      const x = x0 + k * (bw + 6), on = cur.w === k, left = cur.am[k];
      ctx.globalAlpha = left === 0 ? 0.4 : 1;
      ctx.fillStyle = on ? "#2b2d6e" : "rgba(255,253,246,.92)"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2.5;
      rr(ctx, x, H - 62, bw, 30, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = sh.col; ctx.beginPath(); ctx.arc(x + 14, H - 47, 6, 0, 7); ctx.fill();
      label(ctx, sh.name + (left < 0 ? "" : " " + left), x + 24, H - 41, 14, on ? "#fff" : "#2b2d6e", null, "left");
      ctx.globalAlpha = 1;
    });
    ctx.globalAlpha = cur.jp > 0 ? 1 : 0.4; ctx.fillStyle = "rgba(255,253,246,.92)"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2.5; rr(ctx, W - 176, H - 62, 162, 30, 10); ctx.fill(); ctx.stroke();
    label(ctx, "낙하산 점프 " + cur.jp + (env.touch ? "" : env.me < 0 && v.turn === 1 ? " (;)" : " (E)"), W - 95, H - 41, 14, "#2b2d6e", null); ctx.globalAlpha = 1;
    if (v.turn === env.me) label(ctx, env.touch ? "◀▶ 이동 · ▲▼ 각도 · [포탄] 바꾸기 · [점프] · [발사]를 꾹 눌렀다 떼기" : "←→ 이동 · ↑↓ 각도 · Q 포탄 바꾸기 · E 낙하산 점프 · 스페이스를 꾹 눌렀다 떼면 발사", W / 2, H - 12, 16, "#2a2440", "rgba(255,255,255,.9)");
  }
  if (v.over) {
    const w = v.over.w;
    label(ctx, w < 0 ? "무승부!" : w === env.me ? "이겼다!" : `${v.seats[w].name} 승리!`, W / 2, H / 2 - 40, 70, "#ffc93c", "#2b2d6e");
  }
}

function fx(v, m, snd, me) {
  if (m.fc == null) Object.assign(m, { fc: v.fc, bc: v.bc, dc: v.dc, wc: v.wc, bn: v.bn, ic: v.ic | 0, jc: v.jc, gc: v.gc, sc: v.sc, tn: -1, ov: !!v.over });
  if ((v.ic | 0) !== m.ic) { m.ic = v.ic | 0; snd.coin(); jingle(snd, [700, 940, 1180], 70); }
  if (v.jc !== m.jc) { m.jc = v.jc; snd.whoosh(1.6); snd(300, 0.3, "sine", 0.12, 500); }
  if (v.gc !== m.gc) { m.gc = v.gc; snd.sparkle(); }
  if (v.sc !== m.sc) { m.sc = v.sc; snd.pop(); snd.sparkle(); }
  if (v.fc !== m.fc) { m.fc = v.fc; snd.thud(1.4); snd.whoosh(); }
  if (v.bc !== m.bc) { m.bc = v.bc; snd.boom(1.2); }
  if ((v.fall | 0) !== (m.fall | 0)) { m.fall = v.fall | 0; snd(900, 0.9, "triangle", 0.1, -760); }      // 떨어지는 소리
  if (v.dc !== m.dc) { m.dc = v.dc; snd(400, 0.35, "sawtooth", 0.1, -300); }
  if (v.wc !== m.wc) { m.wc = v.wc; snd(520, 0.05, "triangle", 0.08); }
  if (v.bn !== m.bn) { m.bn = v.bn; snd(380, 0.08, "sine", 0.09, 200); }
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
  letGo: (s) => { const p = s.p[s.turn]; if (p) { p.pa = 0; p.pw = 0; } },
  W, H, sendEvery: 3, action: "발사", action2: "포탄", action3: "점프", overDelay: 220,
  bots: { solo: 1, local: 0 },
  fill: (mode, n) => (n < 2 ? 1 : 0),
  init, step, bot, draw, fx, title, pack, unpack, dispose: () => stage.dispose(),
};

export const meta = {
  local: true,
  soloText: "봇과 1대1 포격전. 난이도를 골라 주세요.",
  modes: null,
  role: () => "",
  hint: (n) => (n === 1 ? "혼자 시작하면 봇과 붙어요. 친구를 기다리려면 초대 링크를 보내세요." : `${n}명이 번갈아 쏴요. 마지막까지 버티면 승리.`),
  howto: [
    ["목표", "번갈아 가며 포탄을 쏴서 상대의 체력을 0으로 만들어요. 마지막까지 남으면 승리"],
    ["조작", "←→ 이동(대포 아래 파란 연료 막대만큼, 차례마다 다시 참), ↑↓ 포신 각도, 스페이스를 꾹 눌러 힘을 모았다가 떼면 발사"],
    ["포탄", "Q로 바꿔요. 기본탄(무제한), 대왕탄(크게 터짐), 세발탄(세 발이 퍼짐), 굴착탄(땅을 깊이 팜), 통통탄(두 번 튄 뒤 터짐). 특수탄은 두 발씩"],
    ["낙하산 점프", "E를 누르면 보는 쪽으로 뛰어올라 낙하산으로 내려와요. 한 판에 두 번, 구멍도 건널 수 있어요. 하얀 표시가 내려앉을 자리, 빨간 표시는 구멍이에요"],
    ["역전 게이지", "맞을수록 보라색 게이지가 차요. 가득 차면 역전탄을 하나 받아요. Q로 골라 쏘면 꼭대기에서 다섯으로 갈라져 쏟아져요"],
    ["아이템", "낙하산 상자가 떨어져요. 지나가며 줍거나 포탄으로 맞히면 얻어요. 회복(체력 +50), 포탄 상자(특수탄 +1), 방패(다음 피해 절반), 한 번 더(바로 한 번 더 쏘기)"],
    ["낭떠러지", "땅이 화면 바닥까지 파이면 구멍이 생겨요. 구멍 위의 대포는 떨어져 바로 탈락! 상대 발밑을 노려 보세요(굴착탄이 잘 파여요). 걸어서 구멍에 들어가도 떨어지고, 땅이 꺼져 높이 떨어지면 체력이 줄어요"],
    ["지형", "판마다 언덕·큰 산·골짜기·계단·협곡 가운데 하나가 나오고, 낮·노을·밤·눈밭으로 분위기가 바뀌어요. 차례마다 바람도 바뀌어요"],
    ["한 키보드 2인", "1P: W·A·S·D + F, 포탄 Q, 점프 E / 2P: 방향키 + Enter, 포탄 마침표(.), 점프 세미콜론(;)"],
    ["휴대폰", "방향 버튼으로 이동·각도, 포탄 버튼으로 바꾸고, 점프 버튼으로 뛰고, 발사 버튼을 꾹 눌렀다 떼기"],
  ],
};
export const start = (opts) => startHostGame(G, opts);
export const _test = G;
