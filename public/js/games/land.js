// 땅따먹기 — 내 땅 밖으로 나가 선을 긋고 돌아오면 둘러싼 만큼 내 땅이 된다.
// 선을 긋는 동안 누가 그 선을 밟으면 탈락하고, 그 땅은 밟은 사람 것이 된다. 90초 뒤 땅이 가장 넓은 사람이 승리.
// 판마다 바위 배치가 다르고, 아이템(방패·깃발·얼음)이 나온다.
// 기술: 달리기(A, 누르는 동안 · 땅을 넓히면 다시 참), 먹물 쏘기(B, 맞으면 느려짐), 집으로 뿅(C, 선을 버리고 내 땅으로).
// 판마다 세 번 황금 땅이 열린다: 닫힐 때 그 안에 가진 내 땅만큼 점수를 한 번 더 받는다.

import { lazy3d } from "./lazy3d.js?v=1";
import { startHostGame, L, R, U, D, A, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, jingle, gauge, SEAT_TINT, SEAT_DARK } from "./kit.js?v=9";

const GW = 48, GH = 27, CELL = 20, N = GW * GH, W = 960, H = 540;
const START = 120, TIME = 90 * 60, MOVE_EVERY = 7, RESPAWN = 112, ITEM_EVERY = 400;
const DASH_EVERY = 4, SLOW_EVERY = 12, DASH_COST = 4.5, DASH_MIN = 20;                      // 달리기: 게이지 100 이면 스물두 칸쯤
const INK_CD = 420, INK_RANGE = 12, INK_SLOW = 90, PUDDLE = 260, HOME_CD = 840, HOME_WAIT = 14;
const ZONE_AT = [1200, 2700, 4200], ZONE_NOTE = 180, ZONE_OPEN = 720, ZW = 10, ZH = 8;       // 황금 땅: 3초 예고, 12초 열림
const SAY = ["먹물 맞음!", "막았다!", "집으로 뿅!", "땅 빼앗기!", "+#칸", "황금 땅 +#칸"];
const DX = [-1, 1, 0, 0], DY = [0, 0, -1, 1], OPP = [1, 0, 3, 2], BIT = [L, R, U, D];
const HOME = [[8, 6], [39, 20], [39, 6], [8, 20]];
const MAPS = ["빈 들판", "바위 밭", "가운데 연못", "네 기둥", "가로 담"];
const THEMES = [
  { name: "종이", bg: "#fbf3e0", stripe: "rgba(43,45,110,.05)", rock: ["#8f93b8", "#b9bdd8"] },
  { name: "풀밭", bg: "#e4f3d3", stripe: "rgba(60,120,50,.07)", rock: ["#7a8f6a", "#a9bd98"] },
  { name: "밤", bg: "#262a55", stripe: "rgba(255,255,255,.04)", rock: ["#4a4f86", "#7178b8"], dark: true },
  { name: "모래", bg: "#f6e3b9", stripe: "rgba(160,110,40,.07)", rock: ["#a8845a", "#cfae84"] },
];
const ITEM_COL = ["#6ec6ff", "#ff5d73", "#5fe0c8"];      // 방패, 깃발, 얼음
const inb = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH;

function makeRocks(map) {
  const rk = new Array(N).fill(0);
  const put = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (inb(x, y)) rk[y * GW + x] = 1; };
  if (map === 1) for (let k = 0; k < 10; k++) put(4 + ((Math.random() * 39) | 0), 2 + ((Math.random() * 22) | 0), 2, 2);
  else if (map === 2) put(19, 11, 10, 5);
  else if (map === 3) for (const [x, y] of [[15, 8], [30, 8], [15, 16], [30, 16]]) put(x, y, 3, 3);
  else if (map === 4) { put(14, 9, 9, 1); put(25, 17, 9, 1); put(23, 4, 1, 4); put(24, 19, 1, 4); }
  // 출발 자리 둘레는 비워 둔다
  for (const [hx, hy] of HOME) for (let y = hy - 4; y <= hy + 4; y++) for (let x = hx - 4; x <= hx + 4; x++) if (inb(x, y)) rk[y * GW + x] = 0;
  return rk;
}

function stamp(s, me, cx, cy, r = 2) {
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (inb(x, y) && !s.rk[y * GW + x]) s.own[y * GW + x] = me;
}

function init(seats) {
  const map = (Math.random() * MAPS.length) | 0;
  const s = { tick: 0, seats, map, th: (Math.random() * THEMES.length) | 0, own: new Array(N).fill(0), tr: new Array(N).fill(0), rk: makeRocks(map), it: [], ink: [], pd: [], zn: null, msg: [], time: TIME, p: [], over: null, dc: 0, cc: 0, ic: 0, kc: 0, hh: 0, wc: 0, dh: 0, zc: 0 };
  seats.forEach((_, i) => {
    const [x, y] = HOME[i];
    stamp(s, i + 1, x, y);
    s.p.push({ x, y, px: x, py: y, d: i % 2 ? 0 : 1, nd: i % 2 ? 0 : 1, al: 1, rs: 0, sc: 25, tl: 0, sh: 0, fz: 0, mv: 0, mt: 0, md: MOVE_EVERY, st: 60, dh: 0, ik: 0, wc: 0, wp: 0, sl: 0, bn: 0, pb: 0, pc: 0 });
  });
  return s;
}

const say = (s, k, x, y, i, n = 0) => { s.msg.push([k, x, y, i, s.tick, n]); if (s.msg.length > 5) s.msg.shift(); };
const wetBy = (s, i, x, y) => s.pd.some((q) => q.o !== i && Math.abs(q.x - x) + Math.abs(q.y - y) <= 1);

// j 가 탈락. by 가 밟았다면 j 의 땅은 by 것이 된다. 방패가 있으면 버틴다.
function kill(s, j, by) {
  const p = s.p[j];
  if (!p.al || p.sh > 0) return false;
  p.al = 0; p.rs = RESPAWN; p.tl = 0; p.fz = 0; p.dh = 0; p.wp = 0; p.sl = 0; s.dc++;
  const to = by >= 0 && by !== j ? by + 1 : 0;
  for (let k = 0; k < N; k++) { if (s.tr[k] === j + 1) s.tr[k] = 0; if (s.own[k] === j + 1) s.own[k] = to; }
  if (to) { const q = s.p[by]; q.st = Math.min(100, q.st + 40); say(s, 3, q.x, q.y, by); }
  return true;
}

function respawn(s, j) {
  const p = s.p[j];
  let bx = HOME[j][0], by = HOME[j][1];
  for (let tries = 0; tries < 60; tries++) {
    const x = 3 + ((Math.random() * (GW - 6)) | 0), y = 3 + ((Math.random() * (GH - 6)) | 0);
    if (s.tr[y * GW + x] || s.rk[y * GW + x]) continue;
    if (s.p.some((q, k) => k !== j && q.al && Math.abs(q.x - x) + Math.abs(q.y - y) < 8)) continue;
    bx = x; by = y; break;
  }
  stamp(s, j + 1, bx, by);
  Object.assign(p, { x: bx, y: by, px: bx, py: by, al: 1, tl: 0, sh: 60, mv: 0, mt: s.tick, st: Math.max(p.st, 60), d: (Math.random() * 4) | 0 });      // 다시 나올 때 잠깐 방패
  p.nd = p.d;
}

// 내 땅과 내 선으로 둘러싸인 곳을 모두 내 땅으로 (바위는 그대로)
function claim(s, i) {
  const me = i + 1, reach = new Uint8Array(N), st = [];
  const wall = (k) => s.own[k] === me || s.tr[k] === me;
  const push = (k) => { if (!reach[k] && !wall(k)) { reach[k] = 1; st.push(k); } };
  for (let x = 0; x < GW; x++) { push(x); push((GH - 1) * GW + x); }
  for (let y = 0; y < GH; y++) { push(y * GW); push(y * GW + GW - 1); }
  while (st.length) {
    const k = st.pop(), x = k % GW, y = (k / GW) | 0;
    if (x > 0) push(k - 1); if (x < GW - 1) push(k + 1); if (y > 0) push(k - GW); if (y < GH - 1) push(k + GW);
  }
  let got = 0;
  for (let k = 0; k < N; k++) {
    if (s.tr[k] === me) { s.tr[k] = 0; if (s.own[k] !== me) got++; s.own[k] = me; }
    else if (!reach[k] && s.own[k] !== me && !s.rk[k]) { s.own[k] = me; got++; }
  }
  const p = s.p[i];
  p.tl = 0; p.st = Math.min(100, p.st + got * 1.2); s.cc++;      // 땅을 넓힌 만큼 달리기 게이지가 찬다
  if (got >= 20) say(s, 4, p.x, p.y, i, got);
}

// 먹물이 떨어진 자리: 한동안 다른 사람이 밟으면 느려지는 웅덩이가 남는다
function splash(s, q) { s.pd.push({ x: q.x, y: q.y, o: q.o, t: PUDDLE }); if (s.pd.length > 5) s.pd.shift(); }
function moveInk(s) {
  for (let k = s.ink.length - 1; k >= 0; k--) {
    const q = s.ink[k], nx = q.x + DX[q.d], ny = q.y + DY[q.d];
    let end = !inb(nx, ny) || !!s.rk[ny * GW + nx];
    if (!end) {
      q.x = nx; q.y = ny; end = --q.n <= 0;
      s.p.forEach((p, j) => {
        if (j === q.o || !p.al || !((p.x === nx && p.y === ny) || (p.px === nx && p.py === ny))) return;
        end = true;
        if (p.sh > 0) say(s, 1, p.x, p.y, j); else { p.sl = INK_SLOW; p.dh = 0; s.hh++; say(s, 0, p.x, p.y, j); }
      });
    }
    if (end) { splash(s, q); s.ink.splice(k, 1); }
  }
}

// 집으로 뿅: 긋던 선을 버리고 가장 가까운 내 땅으로
function goHome(s, i) {
  const p = s.p[i], me = i + 1; let best = -1, bd = 1e9;
  for (let k = 0; k < N; k++) {
    if (s.tr[k] === me) s.tr[k] = 0;
    if (s.own[k] !== me) continue;
    const d = Math.abs((k % GW) - p.x) + Math.abs(((k / GW) | 0) - p.y); if (d < bd) { bd = d; best = k; }
  }
  if (best < 0) { stamp(s, me, p.x, p.y, 1); best = p.y * GW + p.x; }      // 땅을 다 잃었으면 그 자리에 작은 땅을 얻는다
  p.x = p.px = best % GW; p.y = p.py = (best / GW) | 0; p.tl = 0; p.wc = HOME_CD; p.mv = MOVE_EVERY; p.mt = s.tick;
  p.d = p.nd = OPP[p.d]; s.wc++; say(s, 2, p.x, p.y, i);
}

const inZone = (z, k) => { const x = k % GW, y = (k / GW) | 0; return x >= z.x && x < z.x + ZW && y >= z.y && y < z.y + ZH; };
function openZone(s) {
  let lead = 1; s.p.forEach((p, i) => { if (p.sc > s.p[lead - 1].sc) lead = i + 1; });
  let best = null, bv = 1e9;
  for (let c = 0; c < 8; c++) {      // 1등 땅이 적은 곳에 열려서 뒤처진 사람에게 기회가 된다
    const z = { x: 1 + ((Math.random() * (GW - ZW - 1)) | 0), y: 2 + ((Math.random() * (GH - ZH - 2)) | 0), t: ZONE_NOTE + ZONE_OPEN };
    let v = 0; for (let k = 0; k < N; k++) if (inZone(z, k)) v += (s.own[k] === lead ? 1 : 0) + (s.rk[k] ? 2 : 0);
    if (v < bv) { bv = v; best = z; }
  }
  s.zn = best;
}
function score(s) {
  for (const p of s.p) p.sc = p.bn;
  const z = s.zn && s.zn.t <= ZONE_OPEN ? s.zn : null;
  for (let k = 0; k < N; k++) if (s.own[k]) s.p[s.own[k] - 1].sc += z && inZone(z, k) ? 2 : 1;
}

function spawnItem(s) {
  for (let tries = 0; tries < 30; tries++) {
    const x = 2 + ((Math.random() * (GW - 4)) | 0), y = 3 + ((Math.random() * (GH - 5)) | 0), k = y * GW + x;
    if (s.rk[k] || s.tr[k] || s.it.some((q) => q.x === x && q.y === y)) continue;
    if (s.p.some((q) => q.al && Math.abs(q.x - x) + Math.abs(q.y - y) < 4)) continue;
    s.it.push({ x, y, k: (Math.random() * 3) | 0 });
    return;
  }
}

function pickup(s, i, at) {
  const p = s.p[i], it = s.it[at];
  s.it.splice(at, 1); s.ic++;
  if (it.k === 0) p.sh = 400;                                                       // 방패: 한동안 선을 밟혀도 무사
  else if (it.k === 1) { stamp(s, i + 1, p.x, p.y, 3); if (p.tl > 0) claim(s, i); }  // 깃발: 둘레 7×7 이 내 땅
  else s.p.forEach((q, j) => { if (j !== i && q.al) q.fz = 160; });                  // 얼음: 다른 사람이 잠깐 얼어붙는다
}

function step(s, masks) {
  s.tick++;
  while (s.msg.length && s.tick - s.msg[0][4] > 75) s.msg.shift();
  if (s.over) { s.over.t++; return; }
  s.p.forEach((p, i) => {
    const m = masks[i] | 0, dir = m & L ? 0 : m & R ? 1 : m & U ? 2 : m & D ? 3 : -1;
    if (dir >= 0 && !(p.tl > 0 && dir === OPP[p.d])) p.nd = dir;     // 선을 긋는 중에는 뒤로 못 돈다
    if (p.sh > 0) p.sh--;
    if (p.fz > 0) p.fz--;
    if (s.tick >= START && p.al) {
      if (p.ik > 0) p.ik--;
      if (p.wc > 0) p.wc--;
      if (p.sl > 0) p.sl--;
      if (p.st < 100) p.st = Math.min(100, p.st + 0.07);
      const can = p.fz <= 0;
      if (!(m & A) || !can || p.sl > 0 || p.st < DASH_COST) p.dh = 0;
      else if (!p.dh && p.st >= DASH_MIN) { p.dh = 1; p.mv = Math.min(p.mv, DASH_EVERY); s.dh++; }
      if (m & B && !p.pb && can && p.ik <= 0) { p.ik = INK_CD; s.kc++; s.ink.push({ x: p.x, y: p.y, d: p.nd, o: i, n: INK_RANGE }); }
      if (m & C && !p.pc && can && p.wc <= 0 && !p.wp && p.tl > 0) p.wp = HOME_WAIT;
      if (p.wp > 0) { if (!p.tl) p.wp = 0; else if (--p.wp <= 0) goHome(s, i); }
    }
    p.pb = m & B ? 1 : 0; p.pc = m & C ? 1 : 0;
  });
  if (s.tick < START) return;
  if (s.tick % 2 === 0) moveInk(s);
  for (let k = s.pd.length - 1; k >= 0; k--) if (--s.pd[k].t <= 0) s.pd.splice(k, 1);
  if (--s.time <= 0) {
    let w = 0; s.p.forEach((p, i) => { if (p.sc > s.p[w].sc) w = i; });
    s.over = { w, t: 0 }; return;
  }
  if (s.tick % ITEM_EVERY === 0 && s.it.length < 3) spawnItem(s);
  if (ZONE_AT.includes(TIME - s.time)) openZone(s);
  if (s.zn) {
    const z = s.zn; z.t--;
    if (z.t === ZONE_OPEN) s.zc++;
    if (z.t <= 0) {
      const n = s.p.map(() => 0); for (let k = 0; k < N; k++) if (s.own[k] && inZone(z, k)) n[s.own[k] - 1]++;
      s.p.forEach((p, i) => { p.bn += n[i]; if (n[i] > 4) say(s, 5, Math.round(z.x + ZW / 2), z.y + 1 + i * 2, i, n[i]); });
      s.zn = null; s.zc++;
    }
  }
  s.p.forEach((p, i) => {
    if (!p.al) { if (--p.rs <= 0) respawn(s, i); return; }
    if (--p.mv > 0) return;
    p.px = p.x; p.py = p.y; p.mt = s.tick;
    if (p.fz > 0) return;
    p.mv = p.md = p.sl > 0 ? SLOW_EVERY : p.dh ? DASH_EVERY : MOVE_EVERY;
    if (p.dh) p.st -= DASH_COST;
    p.d = p.nd;
    const nx = p.x + DX[p.d], ny = p.y + DY[p.d];
    if (!inb(nx, ny) || s.rk[ny * GW + nx]) return;                  // 벽이나 바위는 못 지나간다
    const k = ny * GW + nx, t = s.tr[k];
    if (t) { const dead = kill(s, t - 1, i); if (dead && t - 1 === i) return; }      // 선을 밟힌 사람이 탈락
    p.x = nx; p.y = ny;
    if (p.sh <= 0 && s.pd.length && wetBy(s, i, nx, ny)) { p.sl = Math.max(p.sl, 26); p.dh = 0; }
    if (s.own[k] === i + 1) { if (p.tl > 0) claim(s, i); }
    else if (s.tr[k] !== i + 1) { s.tr[k] = i + 1; p.tl++; }
    const at = s.it.findIndex((q) => q.x === nx && q.y === ny);
    if (at >= 0) pickup(s, i, at);
  });
  score(s);
}

// ── 주고받기: 판은 같은 값이 이어지는 길이로 줄여 보낸다 ──
const PK = ["x", "y", "px", "py", "d", "nd", "al", "rs", "sc", "tl", "sh", "fz", "mv", "mt", "md", "st", "dh", "ik", "wc", "wp", "sl", "bn", "pb", "pc"];
function pack(s) {
  const r = []; let last = -1, n = 0;
  for (let k = 0; k < N; k++) {
    const v = s.own[k] + 5 * s.tr[k] + 25 * s.rk[k];
    if (v === last) n++; else { if (n) r.push(last, n); last = v; n = 1; }
  }
  r.push(last, n);
  return { tick: s.tick, seats: s.seats, map: s.map, th: s.th, it: s.it, ink: s.ink, pd: s.pd, zn: s.zn, msg: s.msg, time: s.time, p: s.p.map((p) => PK.map((k) => (k === "st" ? Math.round(p[k]) : p[k]))), over: s.over, dc: s.dc, cc: s.cc, ic: s.ic, kc: s.kc, hh: s.hh, wc: s.wc, dh: s.dh, zc: s.zc, r };
}
function unpack(o) {
  const own = new Array(N), tr = new Array(N), rk = new Array(N); let k = 0;
  for (let i = 0; i < o.r.length; i += 2) for (let n = o.r[i + 1], v = o.r[i]; n > 0 && k < N; n--, k++) { own[k] = v % 5; tr[k] = ((v / 5) | 0) % 5; rk[k] = (v / 25) | 0; }
  return { tick: o.tick, seats: o.seats, map: o.map, th: o.th, it: o.it || [], ink: o.ink || [], pd: o.pd || [], zn: o.zn || null, msg: o.msg || [], time: o.time, p: o.p.map((a) => Object.fromEntries(PK.map((k, j) => [k, a[j] || 0]))), over: o.over, dc: o.dc, cc: o.cc, ic: o.ic, kc: o.kc | 0, hh: o.hh | 0, wc: o.wc | 0, dh: o.dh | 0, zc: o.zc | 0, own, tr, rk };
}

// ── 봇 ──
// use: 기술을 쓸 마음, hunt: 남의 선을 끊으러 가는 거리
const BOTS = { easy: { max: 4, fear: 2, use: 0.12, hunt: 0 }, normal: { max: 7, fear: 3, use: 0.5, hunt: 3 }, hard: { max: 11, fear: 6, use: 0.95, hunt: 6 } };
const free = (s, x, y) => inb(x, y) && !s.rk[y * GW + x];

function okStep(s, i, d) {
  const p = s.p[i], x = p.x + DX[d], y = p.y + DY[d];
  if (!free(s, x, y) || s.tr[y * GW + x] === i + 1) return false;
  return !(p.tl > 0 && d === OPP[p.d]);
}

const pathHome = (s, i) => pathTo(s, i, (k) => s.own[k] === i + 1, 1e9);
function pathTo(s, i, goal, max) {
  const p = s.p[i], me = i + 1, start = p.y * GW + p.x, from = new Int32Array(N).fill(-1), dirOf = new Int8Array(N), q = [start];
  from[start] = start;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % GW, y = (k / GW) | 0;
    if (k !== start && goal(k)) {
      const out = []; let c = k;
      while (c !== start) { out.unshift(dirOf[c]); c = from[c]; }
      return out.length <= max ? out : [];
    }
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (!free(s, nx, ny)) continue;
      const n = ny * GW + nx;
      if (from[n] >= 0 || s.tr[n] === me) continue;
      if (k === start && p.tl > 0 && d === OPP[p.d]) continue;
      from[n] = k; dirOf[n] = d; q.push(n);
    }
  }
  return [];
}

function makeLoop(s, i, cfg) {
  const p = s.p[i], me = i + 1;
  const dirs = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  if (s.zn && Math.random() < cfg.use) { const z = s.zn, w = (d) => DX[d] * (z.x + ZW / 2 - p.x) + DY[d] * (z.y + ZH / 2 - p.y); dirs.sort((a, b) => w(b) - w(a)); }      // 황금 땅 쪽으로
  for (const d of dirs) {
    // 이 방향으로 내 땅을 벗어날 때까지 몇 칸인지
    let x = p.x, y = p.y, inside = 0;
    while (free(s, x + DX[d], y + DY[d]) && s.own[(y + DY[d]) * GW + x + DX[d]] === me && inside < 14) { x += DX[d]; y += DY[d]; inside++; }
    if (!free(s, x + DX[d], y + DY[d])) continue;
    const a = 2 + ((Math.random() * cfg.max) | 0), b = 2 + ((Math.random() * cfg.max) | 0);
    const side = d < 2 ? (Math.random() < 0.5 ? 2 : 3) : Math.random() < 0.5 ? 0 : 1;
    const plan = [];
    const walk = (dd, n) => { for (let k = 0; k < n; k++) { if (!free(s, x + DX[dd], y + DY[dd])) return; x += DX[dd]; y += DY[dd]; plan.push(dd); } };
    for (let k = 0; k < inside; k++) plan.push(d);
    walk(d, a); walk(side, b); walk(OPP[d], a + 1);
    if (plan.length > inside + 3) return plan;
  }
  return [];
}

function bot(s, i, mem, level) {
  const p = s.p[i];
  if (!p.al || s.over) { mem.plan = null; return 0; }
  const cfg = BOTS[level] || BOTS.normal, me = i + 1, onOwn = s.own[p.y * GW + p.x] === me;
  if (mem.lx !== p.x || mem.ly !== p.y) { mem.lx = p.x; mem.ly = p.y; if (mem.plan && mem.plan.length) mem.plan.shift(); }
  if (onOwn && mem.out) { mem.plan = null; mem.out = false; mem.home = false; }
  if (!onOwn) mem.out = true;
  if (mem.r == null || s.tick - mem.rt > 24) { mem.r = Math.random(); mem.rt = s.tick; }
  let act = 0, near = 99;
  if (p.tl > 0) s.p.forEach((q, j) => { if (j !== i && q.al && q.fz <= 0) near = Math.min(near, Math.abs(q.x - p.x) + Math.abs(q.y - p.y)); });
  if (!onOwn && p.tl > 0 && !mem.home && p.sh <= 0) {
    // 선을 긋는 중에 누가 다가오면 집으로
    if (near < cfg.fear + p.tl * 0.25) { mem.plan = pathHome(s, i); mem.home = true; }
  }
  // 가까이 있는 남의 선을 끊으러 간다
  if (cfg.hunt && !mem.home && p.tl < 5 && s.tick - (mem.ht || 0) > 40) {
    mem.ht = s.tick;
    if (mem.r < cfg.use) { const h = pathTo(s, i, (k) => s.tr[k] && s.tr[k] !== me && s.p[s.tr[k] - 1].sh <= 0, cfg.hunt); if (h.length) mem.plan = h; }
  }
  if (!mem.plan || !mem.plan.length) mem.plan = onOwn ? makeLoop(s, i, cfg) : pathHome(s, i);
  let d = mem.plan[0];
  if (d == null || !okStep(s, i, d)) {
    mem.plan = onOwn ? makeLoop(s, i, cfg) : pathHome(s, i);
    d = mem.plan[0];
    if (d == null || !okStep(s, i, d)) d = [0, 1, 2, 3].find((x) => okStep(s, i, x));
  }
  if (mem.r < cfg.use) {
    if (p.tl > 0 && (mem.home || p.tl > 5) && (p.dh || p.st > 35)) act |= A;                 // 집에 갈 때 달린다
    if (p.tl > 2 && near <= 3 && p.wc <= 0 && p.sh <= 0 && mem.plan && mem.plan.length > near + 1) act |= C;
    if (p.ik <= 0 && s.p.some((q, j) => { const u = (q.x - p.x) * DX[p.d] + (q.y - p.y) * DY[p.d], w = Math.abs((q.x - p.x) * DY[p.d]) + Math.abs((q.y - p.y) * DX[p.d]); return j !== i && q.al && q.sh <= 0 && w === 0 && u > 1 && u < 9; })) act |= B;
  }
  return (d == null ? 0 : BIT[d]) | act;
}

// ── 그리기 ──
function drawItem(ctx, it, t) {
  const x = (it.x + 0.5) * CELL, y = (it.y + 0.5) * CELL + Math.sin(t * 4 + it.x) * 1.5;
  ctx.fillStyle = "#fff"; ctx.strokeStyle = ITEM_COL[it.k]; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 13, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = ITEM_COL[it.k]; ctx.strokeStyle = ITEM_COL[it.k]; ctx.lineWidth = 2.5; ctx.lineCap = "round";
  if (it.k === 0) { ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 6, y - 5); ctx.lineTo(x + 5, y + 2); ctx.quadraticCurveTo(x + 3, y + 6, x, y + 8); ctx.quadraticCurveTo(x - 3, y + 6, x - 5, y + 2); ctx.lineTo(x - 6, y - 5); ctx.closePath(); ctx.fill(); }
  else if (it.k === 1) { ctx.beginPath(); ctx.moveTo(x - 4, y + 8); ctx.lineTo(x - 4, y - 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - 4, y - 8); ctx.lineTo(x + 7, y - 4); ctx.lineTo(x - 4, y); ctx.closePath(); ctx.fill(); }
  else { for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 8, y - Math.sin(a) * 8); ctx.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); ctx.stroke(); } }
}

// 말의 지금 자리: 방장은 움직인 순간부터, 손님은 받은 두 장면 사이를 이어 그린다
function posOf(v, env, i) {
  const p = v.p[i];
  if (env.host) { const a = Math.max(0, Math.min(1, (v.tick - p.mt) / (p.md || MOVE_EVERY))); return [p.px + (p.x - p.px) * a, p.py + (p.y - p.py) * a]; }
  const q = env.prev && env.prev.p[i];
  if (!q || !q.al || Math.abs(q.x - p.x) + Math.abs(q.y - p.y) > 3) return [p.x, p.y];
  return [q.x + (p.x - q.x) * env.alpha, q.y + (p.y - q.y) * env.alpha];
}
function inkPos(v, env, q) {
  const o = !env.host && env.prev && env.prev.ink ? env.prev.ink.find((r) => r.o === q.o && r.d === q.d) : null, back = o ? 1 - env.alpha : env.host && v.tick % 2 === 0 ? 0.5 : 0;
  return o ? [q.x + (o.x - q.x) * back, q.y + (o.y - q.y) * back] : [q.x - DX[q.d] * back, q.y - DY[q.d] * back];
}
function star(ctx, x, y, r) { ctx.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, q = k % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
function drawZone(ctx, z, t) {
  const open = z.t <= ZONE_OPEN, x = z.x * CELL, y = z.y * CELL, w = ZW * CELL, h = ZH * CELL;
  if (!open && Math.sin(t * 10) < -0.2) return;
  ctx.globalAlpha = open ? 0.3 + Math.sin(t * 5) * 0.07 : 0.14; ctx.fillStyle = "#ffc21a"; ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1; ctx.strokeStyle = "#ffb300"; ctx.lineWidth = 5; ctx.setLineDash(open ? [] : [14, 10]); ctx.strokeRect(x, y, w, h); ctx.setLineDash([]);
  ctx.fillStyle = "#fff3b0"; for (let k = 0; k < (open ? 9 : 0); k++) star(ctx, x + 18 + ((k * 73 + 20) % (w - 36)), y + 18 + ((k * 47 + 10) % (h - 36)), 4 + 3 * Math.abs(Math.sin(t * 3 + k * 1.3)));
}
// 내 기술 게이지 셋. 한 키보드 2인이면 양쪽에 하나씩
function hud(ctx, v, env) {
  const row = (i, x, keys) => {
    const p = v.p[i], g = 138, y = H - 24;
    gauge(ctx, x, y, g, p.dh ? Math.min(0.99, p.st / 100) : p.st / 100, p.dh ? "달리는 중!" : "달리기", keys[0], env.t, "#ffb347");
    gauge(ctx, x + g + 12, y, g - 18, 1 - p.ik / INK_CD, "먹물", keys[1], env.t, "#a48be0");
    gauge(ctx, x + g * 2 + 6, y, g - 18, 1 - p.wc / HOME_CD, "집으로", keys[2], env.t, "#6fd3b8");
  };
  if (env.me >= 0) row(env.me, 14, env.touch ? ["", "", ""] : ["스페이스", "Q", "E"]);
  else { const a = v.seats.findIndex((q) => q.c === "k1"), b = v.seats.findIndex((q) => q.c === "k2"); if (a >= 0) row(a, 14, ["F", "Q", "E"]); if (b >= 0) row(b, W - 416, ["엔터", ".", ";"]); }
}

const stage = lazy3d("./table3d.js?v=9");
function draw(ctx, v, env) {
  const th = THEMES[v.th | 0] || THEMES[0];
  const scr = ctx, m3 = stage.get();
  let g3 = null;
  if (m3) { try { g3 = m3.open("land" + (v.th | 0), { rect: [0, 0, W, H], unit: 18.6, sky: th.dark ? "night" : "dusk", frame: 0x2b2d6e, cam: { fov: 40, y: 13.6, z: 11.2, look: 0.6 }, touch: env.touch, t: env.t }); ctx = g3.board; } catch { g3 = null; stage.fail(); } }
  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = th.stripe;
  for (let x = 0; x < GW; x += 2) ctx.fillRect(x * CELL, 0, CELL, H);
  for (let k = 0; k < N; k++) {
    const o = v.own[k], t = v.tr[k], rock = v.rk[k];
    if (!o && !t && !rock) continue;
    const x = (k % GW) * CELL, y = ((k / GW) | 0) * CELL;
    if (rock) { ctx.fillStyle = th.rock[0]; ctx.fillRect(x, y, CELL, CELL); ctx.fillStyle = th.rock[1]; rr(ctx, x + 2, y + 2, CELL - 4, CELL - 6, 4); ctx.fill(); continue; }
    if (o) { ctx.fillStyle = SEAT_TINT[o - 1]; ctx.fillRect(x, y, CELL, CELL); }
    if (t) { ctx.fillStyle = SEAT_DARK[t - 1]; ctx.globalAlpha = 0.6; ctx.fillRect(x + 3, y + 3, CELL - 6, CELL - 6); ctx.globalAlpha = 1; }
  }
  // 땅 가장자리 선
  ctx.lineWidth = 2;
  for (let k = 0; k < N; k++) {
    const o = v.own[k]; if (!o) continue;
    const cx = k % GW, cy = (k / GW) | 0, x = cx * CELL, y = cy * CELL;
    ctx.strokeStyle = SEAT_DARK[o - 1]; ctx.beginPath();
    if (cx === 0 || v.own[k - 1] !== o) { ctx.moveTo(x, y); ctx.lineTo(x, y + CELL); }
    if (cx === GW - 1 || v.own[k + 1] !== o) { ctx.moveTo(x + CELL, y); ctx.lineTo(x + CELL, y + CELL); }
    if (cy === 0 || v.own[k - GW] !== o) { ctx.moveTo(x, y); ctx.lineTo(x + CELL, y); }
    if (cy === GH - 1 || v.own[k + GW] !== o) { ctx.moveTo(x, y + CELL); ctx.lineTo(x + CELL, y + CELL); }
    ctx.stroke();
  }
  if (v.zn) drawZone(ctx, v.zn, env.t);
  // 먹물 웅덩이
  for (const q of v.pd) {
    ctx.globalAlpha = Math.min(0.85, q.t / 60); ctx.fillStyle = "#2a2440";
    for (const [dx, dy, r] of [[0, 0, 19], [-1, 0, 11], [1, 0, 12], [0, -1, 12], [0, 1, 11]]) { ctx.beginPath(); ctx.arc((q.x + 0.5 + dx * 0.85) * CELL, (q.y + 0.5 + dy * 0.85) * CELL, r, 0, 7); ctx.fill(); }
    ctx.fillStyle = SEAT_TINT[q.o]; ctx.beginPath(); ctx.arc((q.x + 0.5) * CELL, (q.y + 0.5) * CELL, 6, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  for (const it of v.it) drawItem(ctx, it, env.t);
  const at = v.p.map((_, i) => posOf(v, env, i));
  // 달리는 바람, 집으로 갈 준비
  v.p.forEach((p, i) => {
    if (!p.al) return;
    const x = (at[i][0] + 0.5) * CELL, y = (at[i][1] + 0.5) * CELL;
    if (p.dh) { ctx.strokeStyle = th.dark ? "#fff" : "#ff8a3c"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.globalAlpha = 0.8; for (let k = -1; k <= 1; k++) { const ox = x - DX[p.d] * 16 + DY[p.d] * k * 9, oy = y - DY[p.d] * 16 + DX[p.d] * k * 9, l = 18 + 10 * Math.abs(Math.sin(env.t * 20 + k)); ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox - DX[p.d] * l, oy - DY[p.d] * l); ctx.stroke(); } ctx.globalAlpha = 1; }
    if (p.wp > 0) { ctx.strokeStyle = "#3ccfa4"; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, 14 + p.wp * 2.2, 0, 7); ctx.stroke(); }
    if (p.sl > 0) { ctx.fillStyle = "#2a2440"; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(x + Math.cos(k * 1.6 + 0.4) * 18, y + Math.sin(k * 1.6 + 0.4) * 15, 4.5, 0, 7); ctx.fill(); } }
  });
  // 선수
  if (g3) {
    ctx = scr;
    try {
      for (let k = 0; k < N; k++) if (v.rk[k]) g3.block(k, ((k % GW) + 0.5) * CELL, (((k / GW) | 0) + 0.5) * CELL, { w: CELL - 2, d: CELL - 2, h: 16, color: th.rock[1] });
      v.p.forEach((p, i) => {
        const x = (at[i][0] + 0.5) * CELL, y = (at[i][1] + 0.5) * CELL;
        g3.mochi(i, parseLook(v.seats[i].look, i), x, y, { r: 15, ring: SEAT_DARK[i], show: !!p.al });
      });
      v.ink.forEach((q) => { const [x, y] = inkPos(v, env, q); g3.ball("ink" + q.o, (x + 0.5) * CELL, (y + 0.5) * CELL, { r: 9, h: 12, color: "#2a2440" }); });
      if (v.zn) for (let k = 0; k < 4; k++) g3.block("z" + k, (v.zn.x + (k % 2 ? ZW : 0)) * CELL, (v.zn.y + (k > 1 ? ZH : 0)) * CELL, { w: 9, d: 9, h: 34, color: v.zn.t <= ZONE_OPEN ? "#ffb300" : "#fff3b0" });
      g3.cheer = !!v.over;
      ctx.drawImage(g3.close(), 0, 0, W, H);
      v.p.forEach((p, i) => {
        if (!p.al) return;
        const bx = (at[i][0] + 0.5) * CELL, by = (at[i][1] + 0.5) * CELL, [x, y] = g3.at(bx, by, 44), [cx2, cy2] = g3.at(bx, by, 16);
        if (p.sl > 0) { ctx.fillStyle = "rgba(42,36,64,.85)"; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(cx2 - 8 + k * 8, cy2 - 2 + ((k * 7) % 5) * 2, 4 - k * 0.6, 0, 7); ctx.fill(); } }
        if (p.sh > 0 && (p.sh > 90 || v.tick % 10 < 6)) { ctx.strokeStyle = "rgba(110,198,255,.95)"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(cx2, cy2, 22, 0, 7); ctx.stroke(); }
        if (p.fz > 0) { ctx.fillStyle = "rgba(150,230,255,.55)"; ctx.beginPath(); ctx.arc(cx2, cy2, 20, 0, 7); ctx.fill(); }
        if (i === env.me) { ctx.fillStyle = "#ffd66b"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 7, y - 10); ctx.lineTo(x + 7, y - 10); ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else label(ctx, v.seats[i].name, x, y, 12, "#fff", "rgba(43,45,110,.85)");
      });
    } catch { stage.fail(); }
  } else
  v.p.forEach((p, i) => {
    if (!p.al) return;
    const x = (at[i][0] + 0.5) * CELL, y = (at[i][1] + 0.5) * CELL;
    ctx.fillStyle = SEAT_DARK[i]; ctx.beginPath(); ctx.arc(x, y + 2, 17, 0, 7); ctx.fill();
    drawMochi(ctx, x, y, 14, parseLook(v.seats[i].look, i));
    if (p.sh > 0 && (p.sh > 90 || v.tick % 10 < 6)) { ctx.strokeStyle = "rgba(110,198,255,.95)"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(x, y, 21, 0, 7); ctx.stroke(); }
    if (p.fz > 0) { ctx.fillStyle = "rgba(150,230,255,.6)"; ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); }
    if (i === env.me) { ctx.fillStyle = "#d6336c"; ctx.beginPath(); ctx.moveTo(x - 6, y - 31); ctx.lineTo(x + 6, y - 31); ctx.lineTo(x, y - 23); ctx.fill(); }
    else label(ctx, v.seats[i].name, x, y - 24, 12, "#2a2440", "rgba(255,255,255,.9)");
  });
  if (!g3) for (const q of v.ink) { const [x, y] = inkPos(v, env, q); ctx.fillStyle = "#2a2440"; ctx.beginPath(); ctx.arc((x + 0.5) * CELL, (y + 0.5) * CELL, 9, 0, 7); ctx.fill(); ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc((x + 0.5) * CELL - 3, (y + 0.5) * CELL - 3, 2.5, 0, 7); ctx.fill(); }
  const spot = (x, y, h) => (g3 ? g3.at((x + 0.5) * CELL, (y + 0.5) * CELL, h) : [(x + 0.5) * CELL, (y + 0.5) * CELL - h * 0.6]);
  for (const [k, x, y, i, born, num] of v.msg) { const age = v.tick - born; if (age > 65) continue; const [mx, my] = spot(x, y, 60); label(ctx, SAY[k].replace("#", num), Math.max(60, Math.min(W - 60, mx)), Math.max(64, my - age * 0.5), k === 5 ? 24 : 20, k === 5 ? "#e39a00" : SEAT_DARK[i], "#fff"); }
  if (v.zn) {
    const [zx, zy] = spot(v.zn.x + ZW / 2 - 0.5, v.zn.y - 0.8, 0), open = v.zn.t <= ZONE_OPEN;
    label(ctx, open ? `황금 땅 두 배 · ${Math.ceil(v.zn.t / 60)}초` : "곧 황금 땅이 열려요!", zx, Math.max(66, zy), 18, "#fff", "#b87400");
  }
  hud(ctx, v, env);
  // 점수판
  const n = v.seats.length, cw = 150, x0 = (W - (n * cw + 90)) / 2;
  v.seats.forEach((seat, i) => {
    const x = x0 + (i < n / 2 ? i * cw : i * cw + 90), p = v.p[i];
    ctx.fillStyle = "rgba(255,253,246,.92)"; ctx.strokeStyle = SEAT_DARK[i]; ctx.lineWidth = 3;
    rr(ctx, x + 4, 6, cw - 8, 34, 12); ctx.fill(); ctx.stroke();
    label(ctx, `${seat.name} ${((p.sc / N) * 100).toFixed(0)}%${p.al ? "" : " ✕"}`, x + cw / 2, 30, 16, i === env.me ? "#d6336c" : "#2b2d6e", null);
  });
  const sec = Math.max(0, Math.ceil(v.time / 60));
  ctx.fillStyle = "#2b2d6e"; rr(ctx, W / 2 - 38, 4, 76, 38, 12); ctx.fill();
  label(ctx, String(sec), W / 2, 32, 24, sec <= 10 ? "#ff8fa3" : "#fff", null);
  label(ctx, `${MAPS[v.map | 0]} · ${th.name}`, W - 10, H - (env.me < 0 ? 36 : 10), 14, g3 || th.dark ? "#fff" : "#2b2d6e", g3 ? "rgba(43,45,110,.8)" : th.dark ? null : "rgba(255,255,255,.8)", "right");
  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2, 80, "#ff5d73", "#fff");
  const me = env.me >= 0 ? v.p[env.me] : null;
  if (me && !v.over) {
    if (!me.al) label(ctx, "선을 밟혔어요! 곧 다시 시작해요", W / 2, H / 2, 30, "#ff5d73", "#fff");
    else if (me.fz > 0) label(ctx, "얼어붙었어요!", W / 2, H / 2, 30, "#3a94d9", "#fff");
    else if (v.tick < 560) label(ctx, env.touch ? "[달리기] 꾹 누르면 빨라요 · [먹물] 맞히면 느려져요 · [집으로] 선을 버리고 피해요" : "스페이스: 꾹 눌러 달리기 · Q: 먹물 쏘기 · E: 선을 버리고 집으로", W / 2, H - 40, 16, "#fff", "rgba(43,45,110,.85)");
  }
  if (v.over) label(ctx, v.over.w === env.me ? "이겼다!" : `${v.seats[v.over.w].name} 승리!`, W / 2, H / 2 - 10, 70, "#ffc93c", "#2b2d6e");
}

function fx(v, m, snd, me) {
  if (m.dc == null) Object.assign(m, { dc: v.dc, cc: v.cc, ic: v.ic | 0, kc: v.kc, hh: v.hh, wc: v.wc, dh: 0, zc: v.zc, zn: !!v.zn, ov: !!v.over, sec: 99 });
  if (v.kc !== m.kc) { m.kc = v.kc; snd.pop(); snd.whoosh(0.8); }
  if (v.hh !== m.hh) { m.hh = v.hh; snd.noise(0.16, 0.16, "lowpass", 700, 2, 180); }
  if (v.wc !== m.wc) { m.wc = v.wc; snd(500, 0.2, "triangle", 0.12, 900); }
  const run = v.p.reduce((n, p, i) => n + (p.dh && (i === me || v.seats[i].c[0] === "k") ? 1 : 0), 0);      // 달리는 소리는 이 화면 사람 것만
  if (run !== m.dh) { if (run > m.dh) snd.whoosh(0.7); m.dh = run; }
  if (!!v.zn !== m.zn) { m.zn = !!v.zn; if (v.zn) jingle(snd, [784, 784, 988], 130); }
  if (v.zc !== m.zc) { m.zc = v.zc; snd.coin(); }
  if (v.dc !== m.dc) { m.dc = v.dc; snd(400, 0.35, "sawtooth", 0.1, -300); }
  if (v.cc !== m.cc) { m.cc = v.cc; snd.sparkle(); }
  if ((v.ic | 0) !== m.ic) { m.ic = v.ic | 0; snd.coin(); }
  const sec = Math.ceil(v.time / 60);
  if (sec !== m.sec) { m.sec = sec; if (sec <= 5 && sec > 0 && !v.over) snd(880, 0.08, "square", 0.07); }
  if (!!v.over !== m.ov) { m.ov = !!v.over; if (v.over) jingle(snd, [523, 659, 784, 1047], 130); }
}

function title(v, me) {
  const w = v.over.w;
  if (me < 0) return `${v.seats[w].name} 승리! 한 판 더?`;
  return w === me ? "이겼어요! 한 판 더?" : "아쉬워요. 한 판 더?";
}

const G = {
  W, H, sendEvery: MOVE_EVERY, action: "달리기", action2: "먹물", action3: "집으로", overDelay: 220,
  hurry: (v) => v.tick >= START && v.time < 600,
  bots: { solo: 3, local: 2 },
  fill: (mode, n) => (mode === 1 ? (n < 2 ? 1 : 0) : 4 - n),
  init, step, bot, draw, fx, title, dispose: () => stage.dispose(), pack, unpack, adopt: (v) => v,
};

export const meta = {
  local: true,
  soloText: "봇 3명과 겨뤄요. 난이도를 골라 주세요.",
  modeLabel: "빈자리",
  modes: [[0, "봇으로 채우기"], [1, "사람끼리만"]],
  role: () => "",
  hint: (n, mode) => (mode === 1 ? (n < 2 ? "혼자면 봇 하나와 붙어요." : `${n}명이 겨뤄요.`) : n < 4 ? `${n}명 + 봇 ${4 - n}명이 겨뤄요.` : "4명이 겨뤄요."),
  howto: [
    ["목표", "내 땅 밖으로 나가 선을 긋고 다시 내 땅으로 돌아오면, 둘러싼 곳이 모두 내 땅이 돼요. 90초 뒤 가장 넓은 사람이 승리"],
    ["주의", "선을 긋는 동안 누가 그 선을 밟으면 탈락하고, 내 땅은 밟은 사람이 가져가요(내가 내 선을 밟으면 그냥 사라져요). 상대 선을 밟아 땅을 빼앗아 보세요"],
    ["아이템", "방패(파랑): 한동안 선을 밟혀도 무사 / 깃발(빨강): 둘레 7×7 이 바로 내 땅 / 얼음(청록): 다른 사람이 잠깐 얼어붙음"],
    ["달리기", "스페이스를 누르고 있으면 빨라져요. 게이지를 쓰고, 땅을 넓히면 다시 차요"],
    ["먹물 쏘기", "Q: 보는 쪽으로 먹물을 쏴요. 맞은 사람은 잠깐 느려지고, 떨어진 자리에는 상대만 느려지는 웅덩이가 남아요. 방패로 막을 수 있어요"],
    ["집으로", "E: 선을 긋다 위험하면 그은 선을 버리고 내 땅으로 뿅 돌아와요"],
    ["황금 땅", "한 판에 세 번 열려요. 닫힐 때 그 안에 있는 내 땅은 점수를 한 번 더 받아요"],
    ["맵", "판마다 빈 들판·바위 밭·가운데 연못·네 기둥·가로 담 가운데 하나. 바위는 지나갈 수 없어요"],
    ["조작", "방향키 또는 W·A·S·D. 한번 누르면 그 방향으로 계속 가요"],
    ["한 키보드 2인", "1P: W·A·S·D, 달리기 F, 먹물 Q, 집으로 E / 2P: 방향키, 달리기 Enter, 먹물 마침표(.), 집으로 세미콜론(;)"],
  ],
};
export const start = (opts) => startHostGame(G, opts);
export const _test = G;
