// 폭탄 미로 — 미로에서 폭탄을 놓아 상자를 부수고, 끝까지 살아남으면 승리.
// B: 앞(또는 발밑)의 폭탄 차기 — 막힐 때까지 굴러간다. C: 상자에서 주운 도구 쓰기(한 번에 하나만 든다).
// 먼저 탈락하면 담장 위를 돌아다니며 가끔 진흙을 던질 수 있다(밟으면 느려질 뿐 다치지 않는다).

import { lazy3d } from "./lazy3d.js?v=1";
import { startHostGame, L, R, U, D, A, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, jingle, gauge, SEAT_TINT, SEAT_DARK } from "./kit.js?v=9";

const GW = 15, GH = 11, CELL = 44, OX = 150, OY = 50, W = 960, H = 540;
const SPAWN = [[1, 1], [13, 9], [13, 1], [1, 9]];
const FUSE = 132, FLAME = 26, START = 120, SHRINK_AT = START + 75 * 60, SHRINK_EVERY = 18, SHRINK_MAX = 96;
const DIR4 = [[-1, 0, L], [1, 0, R], [0, -1, U], [0, 1, D]];
const REV = { [L]: R, [R]: L, [U]: D, [D]: U };
const idx = (x, y) => y * GW + x, VEC = { [L]: [-1, 0], [R]: [1, 0], [U]: [0, -1], [D]: [0, 1] }, rnd = Math.round;
const bombOn = (s, x, y) => s.b.find((b) => !b.ft && rnd(b.x) === x && rnd(b.y) === y);      // 그 칸에 놓인(굴러가는 것 포함) 폭탄
const setc = (g, i, ch) => g.slice(0, i) + ch + g.slice(i + 1);
const solid = (ch) => ch === "1" || ch === "2" || ch === "3";
const ITEMS = "abcdewxyz", POOL = "aaabbbcccddewwxxyyzz";      // a 폭탄+1, b 불길+1, c 빨라짐, d 방패, e 관통 불길 / 도구 w 깜짝 단추, x 휙 던지기, y 비눗방울, z 뚝딱 상자
const TOOL = ["", "깜짝 단추", "휙 던지기", "비눗방울", "뚝딱 상자"], TOOL_COL = ["", "#ff7a8a", "#ffb347", "#7fd4ff", "#e0ab68"];
const ROLL = 0.12, FLY = 28, WARN = 24, BUBBLE = 130, MUD = 200, MUD_FLY = 44, MUD_CD = 480;      // 틱 단위
const SAY = ["뻥!", "깜짝 단추!", "휙!", "비눗방울!", "뚝딱!", "철퍽!"];
const MAPS = ["기둥 미로", "넓은 광장", "십자 길", "벽돌 길"];
const THEMES = [
  { name: "풀밭", bg: "#fff1cc", f: ["#b9e3a2", "#aedb96"], w: ["#54609e", "#7c88c4"], c: ["#b9803f", "#e0ab68"] },
  { name: "눈 마을", bg: "#e9f4fb", f: ["#f4fbff", "#e3f0f8"], w: ["#5d86a8", "#8fb6d6"], c: ["#7fa3bd", "#cfe6f5"] },
  { name: "사막", bg: "#ffe9b8", f: ["#f3d9a0", "#ecd092"], w: ["#8a5a3c", "#b9825a"], c: ["#c96a3d", "#f0a070"] },
  { name: "우주 기지", bg: "#1d2146", f: ["#3a3f78", "#343970"], w: ["#15183a", "#5560b0"], c: ["#7a55c9", "#b79cff"] },
];

// 벽이 좁혀지는 순서 (바깥에서 안으로 소용돌이)
const ORDER = (() => {
  const out = []; let x0 = 1, y0 = 1, x1 = GW - 2, y1 = GH - 2;
  while (x0 <= x1 && y0 <= y1) {
    for (let x = x0; x <= x1; x++) out.push(idx(x, y0));
    for (let y = y0 + 1; y <= y1; y++) out.push(idx(x1, y));
    if (y1 > y0) for (let x = x1 - 1; x >= x0; x--) out.push(idx(x, y1));
    if (x1 > x0) for (let y = y1 - 1; y > y0; y--) out.push(idx(x0, y));
    x0++; y0++; x1--; y1--;
  }
  return out;
})();

function init(seats) {
  const map = (Math.random() * MAPS.length) | 0, dens = [0.78, 0.66, 0.78, 0.72][map];
  let g = "";
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const edge = x === 0 || y === 0 || x === GW - 1 || y === GH - 1;
    let wall = x % 2 === 0 && y % 2 === 0;                                       // 기둥 미로
    if (map === 1) wall = x % 4 === 2 && y % 4 === 2;                             // 넓은 광장: 기둥이 드문드문
    else if (map === 3) wall = wall || (y % 2 === 0 && x % 2 === 1 && (x + y) % 6 === 1);   // 벽돌 길: 군데군데 막힌 통로
    const cross = map === 2 && (x === 7 || y === 5);                              // 십자 길: 가운데 십자는 처음부터 뚫려 있다
    g += edge || wall ? "1" : cross ? "0" : Math.random() < dens ? "2" : "0";
  }
  const p = seats.map((_, i) => {
    const [x, y] = SPAWN[i];
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy;
      if (X > 0 && Y > 0 && X < GW - 1 && Y < GH - 1 && g[idx(X, Y)] === "2") g = setc(g, idx(X, Y), "0");
    }
    return { x, y, al: 1, nb: 1, rg: 2, sp: 0, pa: 0, dt: 0, sh: 0, pc: 0, iv: 0, d: i % 2 ? L : R, tl: 0, bb: 0, kc: 0, pb: 0, pq: 0, gx: 0, gy: 0, gc: 0 };
  });
  return { tick: 0, seats, g, map, th: (Math.random() * THEMES.length) | 0, p, b: [], f: [], mud: [], mf: [], msg: [], over: null, ex: 0, bc: 0, pk: 0, dc: 0, sk: 0, kk: 0, uc: 0, mc: 0 };
}

function open(s, i, x, y) {
  if (solid(s.g[idx(x, y)])) return false;
  for (const b of s.b) if (!b.ft && rnd(b.x) === x && rnd(b.y) === y && !b.ps.includes(i)) return false;
  return true;
}

// 칸 길을 따라 움직인다. 옆으로 어긋나 있으면 먼저 줄을 맞춰 모퉁이를 부드럽게 돈다.
function moveP(s, i, dir, d) {
  const p = s.p[i], horiz = dir === L || dir === R, sgn = dir === R || dir === D ? 1 : -1;
  let a = horiz ? p.x : p.y, b = horiz ? p.y : p.x;
  const at = (ca, ln) => (horiz ? open(s, i, ca, ln) : open(s, i, ln, ca));
  let lane = Math.round(b);
  if (Math.abs(b - lane) > 1e-4) {
    const ca = Math.round(a);
    if (!at(ca + sgn, lane)) { const alt = b > lane ? lane + 1 : lane - 1; if (at(ca + sgn, alt) && at(ca, alt)) lane = alt; else return; }
    const st = Math.min(d, Math.abs(b - lane));
    b += Math.sign(lane - b) * st; d -= st;
    if (Math.abs(b - lane) > 1e-4) { if (horiz) p.y = b; else p.x = b; return; }
    b = lane;
  }
  const cur = sgn > 0 ? Math.floor(a + 1e-4) : Math.ceil(a - 1e-4), next = cur + sgn;
  let na = a + sgn * d;
  if (at(next, lane)) na = sgn > 0 ? Math.min(na, next) : Math.max(na, next);
  else na = sgn > 0 ? Math.min(na, Math.max(a, cur)) : Math.max(na, Math.min(a, cur));
  if (Math.abs(na - Math.round(na)) < 1e-4) na = Math.round(na);
  if (horiz) { p.x = na; p.y = b; } else { p.y = na; p.x = b; }
}

function placeBomb(s, i) {
  const p = s.p[i], x = Math.round(p.x), y = Math.round(p.y);
  if (s.b.filter((b) => b.o === i).length >= p.nb || bombOn(s, x, y)) return;
  s.b.push({ x, y, t: FUSE, o: i, r: p.rg, ps: standing(s, x, y), pc: p.pc, k: 0, ft: 0, tx: 0, ty: 0 });
  s.bc++;
}
function standing(s, x, y) { const ps = []; s.p.forEach((q, j) => { if (q.al && Math.abs(q.x - x) < 1 && Math.abs(q.y - y) < 1) ps.push(j); }); return ps; }
const say = (s, k, x, y, i) => { s.msg.push([k, rnd(x), rnd(y), i, s.tick]); if (s.msg.length > 5) s.msg.shift(); };

// ── 폭탄 차기 ── 앞 칸이나 발밑의 폭탄이 보는 쪽으로 굴러가다가 벽·상자·폭탄·사람에 막히면 멈춘다
function rollable(s, b, x, y) {
  if (solid(s.g[idx(x, y)])) return false;
  const o = bombOn(s, x, y); if (o && o !== b) return false;
  return !s.p.some((q, j) => q.al && !b.ps.includes(j) && Math.abs(q.x - x) < 0.7 && Math.abs(q.y - y) < 0.7);
}
function kickOf(s, i, d) {
  const p = s.p[i], [dx, dy] = VEC[d], cx = rnd(p.x), cy = rnd(p.y);
  for (const n of [1, 0]) { const b = bombOn(s, cx + dx * n, cy + dy * n); if (b && rollable(s, b, rnd(b.x) + dx, rnd(b.y) + dy)) return b; }
  return null;
}
function kick(s, i) {
  const p = s.p[i], b = kickOf(s, i, p.d);
  if (!b) return;
  b.x = rnd(b.x); b.y = rnd(b.y); b.k = p.d; p.kc = 14; s.kk++; say(s, 0, b.x, b.y, i);
}
function moveBomb(s, b) {
  if (b.ft) {      // 던져서 날아가는 중 (심지는 멈춰 있다)
    b.x += (b.tx - b.x) / b.ft; b.y += (b.ty - b.y) / b.ft;
    if (--b.ft > 0) return true;
    b.x = b.tx; b.y = b.ty; b.t = Math.max(b.t, 55); b.ps = standing(s, b.x, b.y);
    return !solid(s.g[idx(b.x, b.y)]);
  }
  if (b.k) {
    const [dx, dy] = VEC[b.k], cx = rnd(b.x), cy = rnd(b.y);
    if (Math.abs(b.x - cx) < 1e-6 && Math.abs(b.y - cy) < 1e-6 && !rollable(s, b, cx + dx, cy + dy)) { b.k = 0; return true; }
    const go = (v, u) => { const n = u > 0 ? Math.floor(v + 1e-6) + 1 : Math.ceil(v - 1e-6) - 1, q = v + u * ROLL; return (q - n) * u > -1e-6 ? n : q; };
    if (dx) b.x = go(b.x, dx); else b.y = go(b.y, dy);
  }
  return true;
}

// ── 도구 ── 쓸 수 없는 상황이면 그대로 들고 있는다
function landing(s, x, y, d) {
  const [dx, dy] = VEC[d];
  for (const n of [3, 4, 2]) { const X = x + dx * n, Y = y + dy * n; if (X > 0 && Y > 0 && X < GW - 1 && Y < GH - 1 && !solid(s.g[idx(X, Y)]) && !bombOn(s, X, Y)) return [X, Y]; }
  return null;
}
function useTool(s, i) {
  const p = s.p[i], [dx, dy] = VEC[p.d], cx = rnd(p.x), cy = rnd(p.y), k = p.tl;
  if (k === 1) { const own = s.b.filter((b) => b.o === i && !b.ft); if (!own.length) return; for (const b of own) b.t = Math.min(b.t, WARN); }
  else if (k === 2) {
    const to = landing(s, cx, cy, p.d); if (!to) return;
    let b = bombOn(s, cx + dx, cy + dy) || bombOn(s, cx, cy);
    if (!b) { if (s.b.filter((q) => q.o === i).length >= p.nb) return; b = { x: cx, y: cy, t: FUSE, o: i, r: p.rg, ps: [], pc: p.pc, k: 0, ft: 0, tx: 0, ty: 0 }; s.b.push(b); }
    b.k = 0; b.ps = []; b.ft = FLY; b.tx = to[0]; b.ty = to[1]; b.t = Math.min(b.t, 90);
  } else if (k === 3) p.bb = BUBBLE;
  else {
    const X = cx + dx, Y = cy + dy, c = idx(X, Y);
    if (s.g[c] !== "0" || bombOn(s, X, Y) || s.f.some((f) => f.i === c) || s.p.some((q) => q.al && Math.abs(q.x - X) < 0.8 && Math.abs(q.y - Y) < 0.8)) return;
    s.g = setc(s.g, c, "2");
  }
  p.tl = 0; s.uc++; say(s, k, p.x, p.y, i);
}

// ── 먼저 탈락한 사람 ── 담장 위를 돌며 진흙을 던진다
function toFence(p) {
  const d = [[p.x, 0, p.y], [GW - 1 - p.x, GW - 1, p.y], [p.y, p.x, 0], [GH - 1 - p.y, p.x, GH - 1]].sort((a, b) => a[0] - b[0])[0];
  p.gx = d[1]; p.gy = d[2]; p.gc = 240;
}
const inward = (x, y) => (y <= 0 ? [0, 1] : y >= GH - 1 ? [0, -1] : x <= 0 ? [1, 0] : [-1, 0]);
function fence(s, i, m) {
  const p = s.p[i], v = 0.13;
  if (p.gc > 0) p.gc--;
  if (p.gy <= 0 || p.gy >= GH - 1) p.gx = Math.max(0, Math.min(GW - 1, p.gx + (m & R ? v : 0) - (m & L ? v : 0)));
  if (p.gx <= 0 || p.gx >= GW - 1) p.gy = Math.max(0, Math.min(GH - 1, p.gy + (m & D ? v : 0) - (m & U ? v : 0)));
  if (!(m & A) || p.pa || p.gc > 0) return;
  const x = rnd(p.gx), y = rnd(p.gy), [dx, dy] = inward(p.gx, p.gy);
  let to = null;
  for (let n = 1; n < GW - 1; n++) {      // 그 줄에 사람이 있으면 그 자리로, 없으면 세 칸 앞에 떨어진다
    const X = x + dx * n, Y = y + dy * n; if (X < 1 || Y < 1 || X > GW - 2 || Y > GH - 2) break;
    if (s.g[idx(X, Y)] === "1") continue;
    if (!to || n <= 3) to = [X, Y];
    if (s.p.some((q) => q.al && rnd(q.x) === X && rnd(q.y) === Y)) { to = [X, Y]; break; }
  }
  if (!to) return;
  p.gc = MUD_CD; s.mf.push({ x: p.gx, y: p.gy, tx: to[0], ty: to[1], ft: MUD_FLY, o: i });
}
function splat(s, q) {
  s.mc++; say(s, 5, q.tx, q.ty, q.o);
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = idx(q.tx + dx, q.ty + dy); if (solid(s.g[c])) continue; const o = s.mud.find((e) => e.i === c); if (o) o.t = MUD; else s.mud.push({ i: c, t: MUD }); }
}

function flame(s, i) { const f = s.f.find((q) => q.i === i); if (f) f.t = FLAME; else s.f.push({ i, t: FLAME }); }

function blast(s, b) {
  const bx = rnd(b.x), by = rnd(b.y), at = idx(bx, by);
  s.ex++; flame(s, at); if (ITEMS.includes(s.g[at])) s.g = setc(s.g, at, "0");
  for (const [dx, dy] of DIR4) for (let r = 1; r <= b.r; r++) {
    const x = bx + dx * r, y = by + dy * r, i = idx(x, y), ch = s.g[i];
    if (ch === "1" || ch === "3") break;
    if (ch === "2") { s.g = setc(s.g, i, "3"); flame(s, i); if (b.pc) continue; break; }          // 상자는 타고 나서 사라진다
    const other = bombOn(s, x, y);
    if (other) { other.t = 0; break; }                                          // 옆 폭탄도 같이 터진다
    if (ch !== "0") { s.g = setc(s.g, i, "0"); flame(s, i); break; }          // 아이템은 타 버린다
    flame(s, i);
  }
}

// 방패가 있으면 한 번은 버틴다(벽에 깔릴 때는 소용없다)
function kill(s, p, crush) {
  if (!crush) {
    if (p.iv > 0 || p.bb > 0) return;
    if (p.sh) { p.sh = 0; p.iv = 80; s.sk++; return; }
  }
  p.al = 0; p.dt = s.tick; p.tl = 0; s.dc++; toFence(p);
}

function step(s, masks) {
  s.tick++;
  if (s.over) s.over.t++;
  while (s.msg.length && s.tick - s.msg[0][4] > 60) s.msg.shift();
  if (s.tick < START) return;
  const done = !!s.over;
  for (let k = s.mud.length - 1; k >= 0; k--) if (--s.mud[k].t <= 0 || solid(s.g[s.mud[k].i])) s.mud.splice(k, 1);
  for (let k = s.mf.length - 1; k >= 0; k--) { const q = s.mf[k]; q.x += (q.tx - q.x) / q.ft; q.y += (q.ty - q.y) / q.ft; if (--q.ft <= 0) { s.mf.splice(k, 1); splat(s, q); } }
  for (let i = 0; i < s.p.length; i++) {
    const p = s.p[i], m = masks[i] | 0, dir = m & 15;
    if (!p.al) { if (!done) fence(s, i, m); p.pa = m & A ? 1 : 0; continue; }
    if (p.iv > 0) p.iv--;
    if (p.bb > 0) p.bb--;
    if (p.kc > 0) p.kc--;
    if (VEC[dir]) {
      const here = idx(rnd(p.x), rnd(p.y)), mud = !p.bb && s.mud.some((q) => q.i === here);
      p.d = dir; moveP(s, i, dir, ((3.4 + 0.45 * p.sp) / 60) * (mud ? 0.5 : 1));
    }
    if (m & A && !p.pa && !done) placeBomb(s, i);
    if (m & B && !p.pb && p.kc <= 0 && !done) kick(s, i);
    if (m & C && !p.pq && p.tl && !done) useTool(s, i);
    p.pa = m & A ? 1 : 0; p.pb = m & B ? 1 : 0; p.pq = m & C ? 1 : 0;
    const c = idx(Math.round(p.x), Math.round(p.y)), ch = s.g[c];
    if (ITEMS.includes(ch)) {
      if (ch === "a") p.nb = Math.min(6, p.nb + 1); else if (ch === "b") p.rg = Math.min(8, p.rg + 1); else if (ch === "c") p.sp = Math.min(4, p.sp + 1);
      else if (ch === "d") p.sh = 1; else if (ch === "e") p.pc = 1; else p.tl = "wxyz".indexOf(ch) + 1;
      s.g = setc(s.g, c, "0"); s.pk++;
    }
  }
  s.b = s.b.filter((b) => moveBomb(s, b));
  for (const b of s.b) { if (!b.ft) b.t--; b.ps = b.ps.filter((j) => s.p[j].al && Math.abs(s.p[j].x - b.x) < 1 && Math.abs(s.p[j].y - b.y) < 1); }
  for (let again = true; again;) {
    again = false;
    for (let k = 0; k < s.b.length; k++) if (s.b[k].t <= 0) { const b = s.b[k]; s.b.splice(k, 1); blast(s, b); again = true; break; }
  }
  for (let k = s.f.length - 1; k >= 0; k--) {
    const f = s.f[k];
    if (--f.t > 0) continue;
    if (s.g[f.i] === "3") s.g = setc(s.g, f.i, Math.random() < 0.56 ? POOL[(Math.random() * POOL.length) | 0] : "0");
    s.f.splice(k, 1);
  }
  if (done) return;
  // 시간이 지나면 벽이 바깥부터 좁혀 온다
  if (s.tick >= SHRINK_AT && (s.tick - SHRINK_AT) % SHRINK_EVERY === 0) {
    const k = (s.tick - SHRINK_AT) / SHRINK_EVERY;
    if (k < ORDER.length) {      // 끝까지 좁혀 와서 판이 꼭 끝난다
      const c = ORDER[k];
      if (s.g[c] !== "1") {
        s.g = setc(s.g, c, "1");
        s.b = s.b.filter((b) => b.ft || idx(rnd(b.x), rnd(b.y)) !== c); s.f = s.f.filter((f) => f.i !== c);
        for (const p of s.p) if (p.al && idx(Math.round(p.x), Math.round(p.y)) === c) kill(s, p, true);
      }
    }
  }
  const fl = new Set(s.f.map((f) => f.i));
  for (const p of s.p) if (p.al && fl.has(idx(Math.round(p.x), Math.round(p.y)))) kill(s, p);
  const alive = s.p.filter((p) => p.al);
  if (s.p.length > 1 && alive.length <= 1) s.over = { w: alive.length ? s.p.indexOf(alive[0]) : -1, t: 0 };
}

// ── 주고받기 ──
const r2 = (v) => Math.round(v * 100) / 100;
function pack(s) {
  const a = s.g.split("");
  for (const f of s.f) a[f.i] = "f";
  return {
    tick: s.tick, seats: s.seats, map: s.map, th: s.th, sk: s.sk, g: a.join(""),
    p: s.p.map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, al: p.al, nb: p.nb, rg: p.rg, sp: p.sp, dt: p.dt, sh: p.sh, pc: p.pc, iv: p.iv, d: p.d, tl: p.tl, bb: p.bb, kc: p.kc, ...(p.al ? {} : { gx: r2(p.gx), gy: r2(p.gy), gc: p.gc }) })),
    b: s.b.map((b) => [r2(b.x), r2(b.y), b.t, b.o, b.r, b.pc | 0, b.k, b.ft, b.tx, b.ty]), over: s.over, ex: s.ex, bc: s.bc, pk: s.pk, dc: s.dc,
    mud: s.mud.map((q) => [q.i, q.t]), mf: s.mf.map((q) => [r2(q.x), r2(q.y), q.tx, q.ty, q.ft, q.o]), msg: s.msg, kk: s.kk, uc: s.uc, mc: s.mc,
  };
}
function adopt(v) {
  const f = [];
  for (let i = 0; i < v.g.length; i++) if (v.g[i] === "f") f.push({ i, t: 12 });
  return {
    tick: v.tick, seats: v.seats, map: v.map, th: v.th, sk: v.sk | 0, g: v.g.replace(/f/g, "0"), p: v.p.map((p) => ({ gx: 0, gy: 0, gc: 0, ...p, pa: 0, pb: 0, pq: 0 })),
    b: v.b.map(([x, y, t, o, r, pc, k, ft, tx, ty]) => ({ x, y, t, o, r, pc: pc | 0, k: k | 0, ft: ft | 0, tx: tx | 0, ty: ty | 0, ps: standing(v, x, y) })), f,
    mud: (v.mud || []).map(([i, t]) => ({ i, t })), mf: (v.mf || []).map(([x, y, tx, ty, ft, o]) => ({ x, y, tx, ty, ft, o })), msg: v.msg || [], kk: v.kk | 0, uc: v.uc | 0, mc: v.mc | 0, over: v.over, ex: v.ex, bc: v.bc, pk: v.pk, dc: v.dc,
  };
}

// ── 봇 ──
const BOTS = { easy: { aggr: 0.3, see: 0.8, use: 0.12, wait: 700 }, normal: { aggr: 0.6, see: 0.92, use: 0.45, wait: 420 }, hard: { aggr: 0.95, see: 1, use: 0.95, wait: 240 } };      // use: 차기·도구를 쓸 마음, wait: 탈락한 뒤 진흙을 더 참는 시간

// 굴러가는 폭탄이 멈출 칸, 날아가는 폭탄이 떨어질 칸
function restAt(s, b) {
  if (b.ft) return [b.tx, b.ty];
  let x = rnd(b.x), y = rnd(b.y);
  if (b.k) for (const [dx, dy] = VEC[b.k]; rollable(s, b, x + dx, y + dy);) { x += dx; y += dy; }
  return [x, y];
}
function fenceBot(s, i, mem, cfg) {
  const p = s.p[i];
  if (mem.gd == null || s.tick > mem.gt) { mem.gt = s.tick + 40 + Math.random() * 90; mem.gd = [L, R, U, D, 0][(Math.random() * 5) | 0]; }
  if (p.gc > 0) { mem.ga = s.tick + cfg.wait * Math.random(); return mem.gd; }
  const flat = p.gy <= 0 || p.gy >= GH - 1;
  return mem.gd | (s.tick > mem.ga && !p.pa && s.p.some((q) => q.al && Math.abs(flat ? q.x - p.gx : q.y - p.gy) < 0.6) ? A : 0);
}

function blastCells(s, x, y, r, out, pc) {
  out.add(idx(x, y));
  for (const [dx, dy] of DIR4) for (let k = 1; k <= r; k++) {
    const c = idx(x + dx * k, y + dy * k), ch = s.g[c];
    if (ch === "2" && pc) { out.add(c); continue; }      // 관통 불길은 상자를 뚫고 간다
    if (solid(ch)) break;
    out.add(c);
  }
  return out;
}

function foeInLine(s, i, x, y, r) {
  for (const [dx, dy] of DIR4) for (let k = 1; k <= r; k++) {
    const X = x + dx * k, Y = y + dy * k;
    if (solid(s.g[idx(X, Y)])) break;
    if (s.p.some((q, j) => j !== i && q.al && Math.round(q.x) === X && Math.round(q.y) === Y)) return true;
  }
  return false;
}

function bot(s, i, mem, level) {
  const p = s.p[i];
  if (s.tick < START || s.over) return 0;
  const cfg = BOTS[level] || BOTS.normal;
  if (!p.al) return fenceBot(s, i, mem, cfg);
  const cx = Math.round(p.x), cy = Math.round(p.y);
  if (Math.abs(p.x - cx) > 0.04 || Math.abs(p.y - cy) > 0.04) {
    // 칸 사이를 걷는 중: 그대로 가되, 막혀서 못 가면 되돌아간다
    if (mem.lx === p.x && mem.ly === p.y) { if (++mem.stuck > 8) { mem.dir = REV[mem.dir] || 0; mem.stuck = 0; } } else mem.stuck = 0;
    mem.lx = p.x; mem.ly = p.y;
    return mem.dir || 0;
  }
  mem.lx = p.x; mem.ly = p.y; mem.stuck = 0;
  const here = idx(cx, cy);
  if (mem.cell !== here || s.tick - mem.at > 40) { mem.cell = here; mem.at = s.tick; mem.roll = Math.random(); mem.kr = Math.random() < cfg.use; mem.see = Math.random() < cfg.see; }
  const flames = new Set(s.f.map((f) => f.i)), danger = new Set(flames);
  if (mem.see) for (const b of s.b) {
    const [x, y] = restAt(s, b); blastCells(s, x, y, b.r, danger, b.pc);
    if (b.k) blastCells(s, rnd(b.x), rnd(b.y), b.r, danger, b.pc);
  }
  const bombAt = new Set(s.b.filter((b) => !b.ft).map((b) => idx(rnd(b.x), rnd(b.y))));
  const walk = (c) => !solid(s.g[c]) && !flames.has(c) && !bombAt.has(c);
  // 가까운 목표까지 가는 첫걸음 찾기
  const search = (goal, avoid, maxD) => {
    const seen = new Set([here]), q = [[here, 0, 0]];
    for (let h = 0; h < q.length; h++) {
      const [c, first, d] = q[h];
      if (d > 0 && goal(c)) return first;
      if (d >= maxD) continue;
      const x = c % GW, y = (c / GW) | 0;
      for (const [dx, dy, bit] of DIR4) {
        const n = idx(x + dx, y + dy);
        if (seen.has(n) || !walk(n) || (avoid && avoid.has(n))) continue;
        seen.add(n); q.push([n, first || bit, d + 1]);
      }
    }
    return 0;
  };
  let dir = 0, act = 0;
  if (danger.has(here)) {
    dir = search((c) => !danger.has(c), null, 8);                                  // 위험하면 일단 피한다
    if (mem.kr && !p.pb && p.kc <= 0) for (const [dx, dy, bit] of DIR4) {          // 폭탄이 발밑이나 앞에 있으면 상대 쪽으로 차고, 갇혔으면 멀리 찬다
      const b = kickOf(s, i, bit); if (!b) continue;
      let n = 0, foe = false, x = rnd(b.x) + dx, y = rnd(b.y) + dy;
      for (; !solid(s.g[idx(x, y)]) && n < 7; x += dx, y += dy, n++) if (s.p.some((q, j) => j !== i && q.al && rnd(q.x) === x && rnd(q.y) === y)) foe = true;
      if (foe || (!dir && n >= 2)) { mem.dir = REV[bit]; return bit | B; }
    }
    if (mem.kr && p.tl && !p.pq) {
      const soon = flames.has(here) || s.b.some((b) => b.t < 22 && !b.ft && blastCells(s, rnd(b.x), rnd(b.y), b.r, new Set(), b.pc).has(here));
      if (p.tl === 3 && (soon || !dir) && !p.bb) act = C;
      else if (p.tl === 4 && !dir) for (const [dx, dy, bit] of DIR4) {
        if (s.g[idx(cx + dx, cy + dy)] !== "0") continue;
        for (let n = 2, x = cx + dx * 2, y = cy + dy * 2; n < 8 && !solid(s.g[idx(x, y)]); n++, x += dx, y += dy) if (bombAt.has(idx(x, y))) { mem.dir = REV[bit]; return bit | C; }
      }
    }
  } else {
    const softNear = DIR4.some(([dx, dy]) => s.g[idx(cx + dx, cy + dy)] === "2");
    const foe = foeInLine(s, i, cx, cy, p.rg);
    if (s.b.filter((b) => b.o === i).length < p.nb && !bombAt.has(here) && (foe || (softNear && mem.roll < cfg.aggr))) {
      const d2 = blastCells(s, cx, cy, p.rg, new Set(danger), p.pc);
      const esc = search((c) => !d2.has(c), null, 6);                             // 도망갈 길이 있을 때만 놓는다
      if (esc) { act = A; dir = esc; }
    }
    if (!act && mem.kr && !p.pq) {
      const hits = (cells) => s.p.some((q, j) => j !== i && q.al && cells.has(idx(rnd(q.x), rnd(q.y))));
      if (p.tl === 1) { const z = new Set(); for (const b of s.b) if (b.o === i && !b.ft) blastCells(s, rnd(b.x), rnd(b.y), b.r, z, b.pc); if (!z.has(here) && hits(z)) act = C; }
      else if (p.tl === 2 && s.b.filter((b) => b.o === i).length < p.nb) for (const [, , bit] of DIR4) {
        const to = landing(s, cx, cy, bit); if (!to) continue;
        const z = blastCells(s, to[0], to[1], p.rg, new Set(), p.pc);
        if (!z.has(here) && hits(z)) { mem.dir = REV[bit]; return bit | C; }
      }
    }
    if (!act) {
      dir = search((c) => ITEMS.includes(s.g[c]), danger, 7)
        || search((c) => DIR4.some(([dx, dy]) => s.g[c + dx + dy * GW] === "2"), danger, 12)
        || search((c) => foeInLine(s, i, c % GW, (c / GW) | 0, p.rg), danger, 14)
        || 0;
    }
  }
  mem.dir = dir;
  return dir | act;
}

// ── 그리기 ──
let shake = 0;
const px = (x) => OX + (x + 0.5) * CELL, py = (y) => OY + (y + 0.5) * CELL;

// 도구 그림: 아이템 칸과 선수 카드에서 함께 쓴다. 바탕에 색을 깔아 능력치 아이템과 구분한다
function drawTool(ctx, k, x, y) {
  ctx.fillStyle = TOOL_COL[k]; ctx.globalAlpha = 0.45; rr(ctx, x - 13, y - 13, 26, 26, 6); ctx.fill(); ctx.globalAlpha = 1; ctx.lineCap = "round"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2;
  if (k === 1) { ctx.fillStyle = "#54609e"; rr(ctx, x - 9, y, 18, 9, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#ff3d56"; ctx.beginPath(); ctx.arc(x, y, 6.5, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  else if (k === 2) { ctx.fillStyle = "#2b2d6e"; ctx.beginPath(); ctx.arc(x + 6, y - 2, 4.5, 0, 7); ctx.fill(); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(x - 2, y + 7, 10, Math.PI, Math.PI * 1.65); ctx.stroke(); ctx.setLineDash([]); }
  else if (k === 3) { ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.strokeStyle = "#3a94d9"; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 5.5, Math.PI, Math.PI * 1.5); ctx.stroke(); }
  else { ctx.fillStyle = "#c98f4c"; rr(ctx, x - 8, y - 8, 16, 16, 3); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.strokeStyle = "#fff"; ctx.stroke(); }
}
// 지금 찰 수 있는 폭탄 (화면 안내용)
function kickHint(v, i) {
  const p = v.p[i]; if (!p.al || v.over || !VEC[p.d]) return null;
  const [dx, dy] = VEC[p.d], on = (x, y) => v.b.find((b) => !b[7] && rnd(b[0]) === x && rnd(b[1]) === y), cx = rnd(p.x), cy = rnd(p.y);
  for (const n of [1, 0]) { const x = cx + dx * n, y = cy + dy * n, b = on(x, y); if (b && !b[6] && !solid(v.g[idx(x + dx, y + dy)]) && !on(x + dx, y + dy)) return b; }
  return null;
}

function drawItem(ctx, ch, x, y) {
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2.5;
  rr(ctx, x - 15, y - 15, 30, 30, 8); ctx.fill(); ctx.stroke();
  if (ch === "a") { ctx.fillStyle = "#2b2d6e"; ctx.beginPath(); ctx.arc(x, y + 2, 8, 0, 7); ctx.fill(); ctx.strokeStyle = "#ff5d73"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + 4, y - 5); ctx.lineTo(x + 8, y - 10); ctx.stroke(); }
  else if (ch === "b") { ctx.fillStyle = "#ff7a2f"; ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.quadraticCurveTo(x + 11, y, x, y + 10); ctx.quadraticCurveTo(x - 11, y, x, y - 11); ctx.fill(); ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(x, y + 3, 4, 0, 7); ctx.fill(); }
  else if (ch === "d") {      // 방패
    ctx.fillStyle = "#6ec6ff"; ctx.strokeStyle = "#3a94d9"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 11); ctx.lineTo(x + 9, y - 7); ctx.lineTo(x + 8, y + 3); ctx.quadraticCurveTo(x + 5, y + 9, x, y + 11); ctx.quadraticCurveTo(x - 5, y + 9, x - 8, y + 3); ctx.lineTo(x - 9, y - 7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.moveTo(x - 4, y - 1); ctx.lineTo(x + 4, y - 1); ctx.stroke();
  } else if (ch === "e") {    // 관통 불길
    ctx.fillStyle = "#e0ab68"; ctx.fillRect(x - 3, y - 9, 6, 18);
    ctx.strokeStyle = "#ff5d73"; ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x - 11, y); ctx.lineTo(x + 9, y); ctx.moveTo(x + 4, y - 5); ctx.lineTo(x + 10, y); ctx.lineTo(x + 4, y + 5); ctx.stroke();
  }
  else if (ch >= "w") drawTool(ctx, "wxyz".indexOf(ch) + 1, x, y);
  else { ctx.fillStyle = "#ffc93c"; ctx.strokeStyle = "#d99a12"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 3, y - 11); ctx.lineTo(x - 7, y + 2); ctx.lineTo(x - 1, y + 2); ctx.lineTo(x - 3, y + 11); ctx.lineTo(x + 7, y - 2); ctx.lineTo(x + 1, y - 2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
}

const stage = lazy3d("./bomb3d.js?v=8");
function draw(ctx, v, env) {
  const th = THEMES[v.th | 0] || THEMES[0];
  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (shake > 0.5) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  let d3 = null;
  const m3 = stage.get();
  if (m3) { try { d3 = m3.render(v, env, th, drawItem); ctx.drawImage(d3.cv, 0, 0, W, H); } catch { d3 = null; stage.fail(); } }
  if (d3) {
    v.p.forEach((p, i) => {
      const tag = d3.tags[i]; if (!tag) return;
      const [x, y] = tag;
      if (p.al && p.tl) drawTool(ctx, p.tl, x, y - 27);
      if (i === env.me) { ctx.fillStyle = "#ffd66b"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 8, y - 11); ctx.lineTo(x + 8, y - 11); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else label(ctx, v.seats[i].name, x, y, 12, "#fff", "rgba(43,45,110,.85)");
    });
  } else {
  // 판
  ctx.fillStyle = "#2b2d6e"; rr(ctx, OX - 6, OY - 6, GW * CELL + 12, GH * CELL + 12, 12); ctx.fill();
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const ch = v.g[idx(x, y)], X = OX + x * CELL, Y = OY + y * CELL;
    ctx.fillStyle = th.f[(x + y) % 2]; ctx.fillRect(X, Y, CELL, CELL);
    if (ch === "1") {
      ctx.fillStyle = th.w[0]; ctx.fillRect(X, Y, CELL, CELL);
      ctx.fillStyle = th.w[1]; rr(ctx, X + 3, Y + 2, CELL - 6, CELL - 9, 6); ctx.fill();
    } else if (ch === "2") {
      ctx.fillStyle = th.c[0]; rr(ctx, X + 2, Y + 2, CELL - 4, CELL - 4, 6); ctx.fill();
      ctx.fillStyle = th.c[1]; rr(ctx, X + 5, Y + 4, CELL - 10, CELL - 12, 4); ctx.fill();
      ctx.strokeStyle = th.c[0]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X + 8, Y + 8); ctx.lineTo(X + CELL - 8, Y + CELL - 11); ctx.moveTo(X + CELL - 8, Y + 8); ctx.lineTo(X + 8, Y + CELL - 11); ctx.stroke();
    } else if (ITEMS.includes(ch)) drawItem(ctx, ch, X + CELL / 2, Y + CELL / 2 + Math.sin(env.t * 4 + x) * 2);
    else if (ch === "f" || ch === "3") {
      const k = 0.8 + Math.sin(env.t * 30 + x + y) * 0.12;
      ctx.fillStyle = "#ff7a2f"; rr(ctx, X + 2, Y + 2, CELL - 4, CELL - 4, 12); ctx.fill();
      ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(X + CELL / 2, Y + CELL / 2, CELL * 0.3 * k, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X + CELL / 2, Y + CELL / 2, CELL * 0.14 * k, 0, 7); ctx.fill();
    }
  }
  // 진흙
  for (const [c, mt] of v.mud) { ctx.globalAlpha = Math.min(0.85, mt / 40); ctx.fillStyle = "#7a5230"; ctx.beginPath(); ctx.ellipse(px(c % GW), py((c / GW) | 0), 20, 17, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  // 폭탄
  for (const [bx, by, bt, , , , , ft, tx, ty] of v.b) {
    const k = 1 + Math.sin(bt * 0.25) * 0.08, X = px(bx), Y0 = py(by), Y = Y0 - Math.sin((ft / FLY) * Math.PI) * 50;
    if (ft) { ctx.strokeStyle = "#ff5d73"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px(tx), py(ty), 12 + ft * 0.4, 0, 7); ctx.stroke(); }
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(X, Y0 + 15, 14, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = bt < 40 && bt % 10 < 5 ? "#ff5d73" : "#2a2440"; ctx.beginPath(); ctx.arc(X, Y + 2, 15 * k, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(X - 5, Y - 4, 4, 0, 7); ctx.fill();
    ctx.strokeStyle = "#8a5a3c"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X + 6, Y - 11); ctx.quadraticCurveTo(X + 12, Y - 18, X + 15, Y - 14); ctx.stroke();
    ctx.fillStyle = "#ffd24a"; ctx.beginPath(); ctx.arc(X + 15, Y - 14, 3 + (bt % 6 < 3 ? 1.5 : 0), 0, 7); ctx.fill();
  }
  // 선수
  for (const [x, y, tx, ty, ft] of v.mf) {
    ctx.strokeStyle = "#7a5230"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px(tx), py(ty), 14 + ft * 0.3, 0, 7); ctx.stroke();
    ctx.fillStyle = "#7a5230"; ctx.beginPath(); ctx.arc(px(x), py(y) - Math.sin((ft / MUD_FLY) * Math.PI) * 60, 9, 0, 7); ctx.fill();
  }
  v.p.forEach((p, i) => {
    if (!p.al) { if (p.gx != null && p.dt) drawMochi(ctx, px(p.gx), py(p.gy) - 4, 13, parseLook(v.seats[i].look, i)); return; }
    const q = env.prev && env.prev.p[i] ? env.prev.p[i] : p;
    const x = q.x + (p.x - q.x) * env.alpha, y = q.y + (p.y - q.y) * env.alpha, X = px(x), Y = py(y);
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(X, Y + 17, 15, 5, 0, 0, 7); ctx.fill();
    if (p.iv > 0 && v.tick % 8 < 4) ctx.globalAlpha = 0.35;      // 방패가 깨진 직후 깜빡임(잠깐 무적)
    drawMochi(ctx, X, Y, 18, parseLook(v.seats[i].look, i), { sq: Math.sin(env.t * 9 + i) * 0.04 });
    ctx.globalAlpha = 1;
    if (p.bb > 0 && (p.bb > 40 || v.tick % 10 < 6)) { ctx.fillStyle = "rgba(160,225,255,.4)"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y - 2, 27, 0, 7); ctx.fill(); ctx.stroke(); }
    if (p.tl) drawTool(ctx, p.tl, X + 22, Y - 14);
    if (p.sh) { ctx.strokeStyle = "rgba(110,198,255,.95)"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(X, Y - 1, 23 + Math.sin(env.t * 6) * 1.5, 0, 7); ctx.stroke(); }
    if (i === env.me) { ctx.fillStyle = "#d6336c"; ctx.beginPath(); ctx.moveTo(X - 6, Y - 37); ctx.lineTo(X + 6, Y - 37); ctx.lineTo(X, Y - 29); ctx.fill(); }
    else label(ctx, v.seats[i].name, X, Y - 28, 12, "#2a2440", "rgba(255,255,255,.9)");
  });
  }
  const spot = (x, y, h) => (d3 ? d3.at(x, y, h) : [px(x), py(y) - h * 30]);
  for (const [k, x, y, i, born] of v.msg) { const age = v.tick - born; if (age > 50) continue; const [mx, my] = spot(x, y, 1.3); label(ctx, SAY[k], mx, my - 12 - age * 0.5, 20, SEAT_DARK[i], "#fff"); }
  const people = env.me >= 0 ? [[env.me, env.touch ? "" : "Q", env.touch ? "" : "E", 8]] : v.seats.flatMap((q, i) => (q.c === "k1" ? [[i, "Q", "E", 8]] : q.c === "k2" ? [[i, ".", ";", W - 142]] : []));
  for (const [i, kk] of people) { const b = kickHint(v, i); if (b) { const [x, y] = spot(b[0], b[1], 0.9); label(ctx, kk ? `차기 ${kk}` : "차기", x, y - 8 - Math.abs(Math.sin(env.t * 7)) * 5, 16, "#ff5d73", "#fff"); } }
  ctx.restore();

  // 양옆 선수 카드
  v.seats.forEach((seat, i) => {
    const X = i % 2 ? W - 140 : 10, Y = 62 + ((i / 2) | 0) * 168, p = v.p[i];
    ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = SEAT_DARK[i]; ctx.lineWidth = 4;
    rr(ctx, X, Y, 130, 150, 16); ctx.fill(); ctx.stroke();
    drawMochi(ctx, X + 65, Y + 52, 30, parseLook(seat.look, i));
    label(ctx, seat.name, X + 65, Y + 106, 17, i === env.me ? "#d6336c" : "#2b2d6e", null);
    label(ctx, `폭탄 ${p.nb} · 불길 ${p.rg}`, X + 65, Y + 128, 14, "#6b6480", null);
    if (p.sh || p.pc) label(ctx, [p.sh ? "방패" : "", p.pc ? "관통" : ""].filter(Boolean).join(" · "), X + 65, Y + 144, 13, "#3a94d9", null);
    if (p.tl) drawTool(ctx, p.tl, X + 112, Y + 20);
    if (!p.al) { ctx.fillStyle = "rgba(255,244,220,.78)"; rr(ctx, X, Y, 130, 150, 16); ctx.fill(); label(ctx, "탈락", X + 65, Y + 84, 30, "#8f93b8", "#fff"); }
  });

  // 내 도구 칸 (탈락했으면 진흙)
  for (const [i, , ck, X] of people) {
    const p = v.p[i], Y = 412;
    ctx.fillStyle = "rgba(255,253,246,.95)"; ctx.strokeStyle = SEAT_DARK[i]; ctx.lineWidth = 3; rr(ctx, X, Y, 134, 74, 14); ctx.fill(); ctx.stroke();
    if (p.al) {
      if (p.tl) { ctx.save(); ctx.translate(X + 67, Y + 24); ctx.scale(1.25, 1.25); drawTool(ctx, p.tl, 0, 0); ctx.restore(); gauge(ctx, X + 6, Y + 49, 122, 1, TOOL[p.tl].split(" ")[0], ck, env.t, TOOL_COL[p.tl]); }
      else { label(ctx, "도구 없음", X + 67, Y + 32, 17, "#6b6480", null); label(ctx, "상자에서 나와요", X + 67, Y + 56, 13, "#8f93b8", null); }
    } else { label(ctx, "담장 위 응원단", X + 67, Y + 28, 16, "#7a5230", null); gauge(ctx, X + 6, Y + 44, 122, 1 - (p.gc | 0) / MUD_CD, "진흙", env.touch ? "" : env.me >= 0 ? "스페이스" : ck === "E" ? "F" : "엔터", env.t, "#d9a066"); }
  }
  if (env.me >= 0 && v.tick < 540 && !v.over) label(ctx, env.touch ? "[폭탄] 놓기 · [차기] 앞이나 발밑 폭탄 굴리기 · [도구] 주운 도구 쓰기" : "스페이스: 폭탄 · Q: 앞이나 발밑 폭탄 차기 · E: 주운 도구 쓰기", W / 2, H - 10, 16, "#fff", "rgba(43,45,110,.85)");

  // 위쪽 안내
  label(ctx, `${MAPS[v.map | 0]} · ${th.name}`, W - 12, 26, 14, d3 || th.name === "우주 기지" ? "#fff" : "#2b2d6e", d3 ? "rgba(43,45,110,.8)" : null, "right");
  const left = Math.ceil((SHRINK_AT - v.tick) / 60);
  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2, 80, "#ff5d73", "#fff");
  if (left > 0) label(ctx, `${left}초 뒤 벽이 좁혀 와요`, W / 2, 32, left <= 10 ? 24 : 20, left <= 10 ? "#ff5d73" : "#2b2d6e", "#fff");
  else label(ctx, "벽이 좁혀 오는 중!", W / 2, 32, 24, "#ff5d73", "#fff");
  if (v.over) {
    const w = v.over.w;
    label(ctx, w < 0 ? "무승부!" : w === env.me ? "이겼다!" : `${v.seats[w].name} 승리!`, W / 2, H / 2 - 10, 70, "#ffc93c", "#2b2d6e");
  }
}

function fx(v, m, snd) {
  if (m.ex == null) Object.assign(m, { ex: v.ex, bc: v.bc, pk: v.pk, dc: v.dc, sk: v.sk | 0, kk: v.kk, uc: v.uc, mc: v.mc, ov: !!v.over });
  if (v.kk !== m.kk) { m.kk = v.kk; snd.thud(1.1); snd.whoosh(0.7); }
  if (v.uc !== m.uc) { m.uc = v.uc; snd.pop(); snd(660, 0.12, "triangle", 0.1, 400, 0.06); }
  if (v.mc !== m.mc) { m.mc = v.mc; snd.noise(0.18, 0.16, "lowpass", 600, 2, 150); }
  if ((v.sk | 0) !== m.sk) { m.sk = v.sk | 0; snd(520, 0.2, "triangle", 0.12, -300); }
  if (v.ex !== m.ex) { m.ex = v.ex; shake = 9; snd.boom(0.9); }
  if (v.bc !== m.bc) { m.bc = v.bc; snd(300, 0.06, "sine", 0.08, -80); }
  if (v.pk !== m.pk) { m.pk = v.pk; snd.coin(); }
  if (v.dc !== m.dc) { m.dc = v.dc; snd(400, 0.35, "sawtooth", 0.1, -300); }
  if (!!v.over !== m.ov) { m.ov = !!v.over; if (v.over) jingle(snd, [523, 659, 784, 1047], 130); }
  if (shake > 0) shake *= 0.86;
}

function title(v, me) {
  const w = v.over.w;
  if (w < 0) return "무승부! 한 판 더?";
  if (me < 0) return `${v.seats[w].name} 승리! 한 판 더?`;
  return w === me ? "이겼어요! 한 판 더?" : "아쉬워요. 한 판 더?";
}

const G = {
  W, H, sendEvery: 3, action: "폭탄", action2: "차기", action3: "도구", overDelay: 200,
  hurry: (v) => v.tick >= SHRINK_AT,
  bots: { solo: 3, local: 2 },
  fill: (mode, n) => (mode === 1 ? (n < 2 ? 1 : 0) : 4 - n),
  init, step, bot, draw, fx, title, dispose: () => stage.dispose(), pack, viewOf: pack, adopt,
};

export const meta = {
  local: true,
  soloText: "봇 3명과 겨뤄요. 난이도를 골라 주세요.",
  modeLabel: "빈자리",
  modes: [[0, "봇으로 채우기"], [1, "사람끼리만"]],
  role: () => "",
  hint: (n, mode) => (mode === 1 ? (n < 2 ? "혼자면 봇 하나와 붙어요." : `${n}명이 겨뤄요.`) : n < 4 ? `${n}명 + 봇 ${4 - n}명이 겨뤄요.` : "4명이 겨뤄요."),
  howto: [
    ["목표", "폭탄으로 상자를 부수고 상대를 불길에 가둬요. 마지막까지 살아남으면 승리"],
    ["조작", "이동 방향키(또는 W·A·S·D), 폭탄 놓기 스페이스, 폭탄 차기 Q, 도구 쓰기 E"],
    ["폭탄 차기", "앞이나 발밑에 있는 폭탄이 보는 쪽으로 굴러가요. 벽·상자·사람에 막히면 멈춰요"],
    ["도구", "상자에서 나오고 하나만 들 수 있어요. 깜짝 단추: 내 폭탄을 바로 터뜨림 / 휙 던지기: 폭탄을 세 칸쯤 너머로 / 비눗방울: 잠깐 불길에 안 다침 / 뚝딱 상자: 앞을 상자로 막음"],
    ["탈락하면", "담장 위를 돌아다니며 스페이스로 진흙을 던질 수 있어요. 진흙을 밟으면 느려져요"],
    ["아이템", "폭탄 그림: 한 번에 놓는 폭탄 +1 / 불꽃: 불길 길이 +1 / 번개: 빨라짐 / 방패: 불길을 한 번 막아 줌 / 화살: 불길이 상자를 뚫고 지나감"],
    ["맵", "판마다 기둥 미로·넓은 광장·십자 길·벽돌 길 가운데 하나가 나오고 배경도 바뀌어요"],
    ["주의", "내 폭탄에도 당해요. 75초가 지나면 벽이 바깥부터 좁혀 와요"],
    ["한 키보드 2인", "1P: W·A·S·D, 폭탄 F, 차기 Q, 도구 E / 2P: 방향키, 폭탄 Enter, 차기 마침표(.), 도구 세미콜론(;)"],
  ],
};
export const start = (opts) => startHostGame(G, opts);

export const _test = G;
