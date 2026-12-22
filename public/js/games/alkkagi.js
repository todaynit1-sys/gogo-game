// 알까기 — 번갈아 내 알을 튕겨 상대 알을 판 밖으로 밀어낸다. 마지막까지 알이 남은 사람이 승리.
// 차례제라서 온라인에서도 끊김 없이 할 수 있다.
// 한 판에 한 번씩 쓰는 기술 네 가지(돌덩이·갈래알·딱풀알·회오리)와 판마다 다른 지형(구멍·얼음·말뚝)이 있다.

import { lazy3d } from "./lazy3d.js?v=1";
import { startHostGame, L, R, U, D, A, P, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, jingle, SEAT_TINT, SEAT_DARK } from "./kit.js?v=9";
import { chipPointer, tapAim, isTap, tapped, chip } from "./chips.js?v=2";

const W = 960, H = 540, BX = 250, BY = 40, BS = 460, SR = 17, FR = 0.972, MAXP = 120, VK = 11.5 / MAXP, START = 90, TURN = 20 * 60;
const BOARDS = [
  { name: "나무 판", bg: "#fff1cc", wood: "#e8b96a", edge: "#a8743a", line: "rgba(120,80,30,.35)" },
  { name: "초록 판", bg: "#e6f4d7", wood: "#7fc48a", edge: "#3f8f55", line: "rgba(255,255,255,.4)" },
  { name: "밤하늘 판", bg: "#1d2146", wood: "#3a4288", edge: "#15183a", line: "rgba(255,255,255,.18)" },
];
// 기술: m 무게, v 빠르기
const TECHS = [
  { name: "보통", m: 1, v: 1, col: "#fff" },
  { name: "돌덩이", m: 3, v: 0.9, col: "#8f93b8", tip: "무거워서 여러 알을 밀고 나가요" },
  { name: "갈래알", m: 1, v: 1, col: "#ff8a2a", tip: "작은 알 두 개가 양옆으로 함께 날아가요" },
  { name: "딱풀알", m: 1, v: 1.2, col: "#5fe0c8", tip: "세게 날아가 처음 부딪힌 자리에 딱 붙어요" },
  { name: "회오리", m: 1, v: 1, col: "#b79cff", tip: "멈춘 자리에서 둘레의 상대 알을 밀어내요" },
];
const CHIPS = [1, 2, 3, 4].map((k) => [20 + ((k - 1) % 2) * 102, k < 3 ? 414 : 460, 96, 40]);
const TSR = 11, WR = 112;      // 갈래알의 작은 알, 회오리가 닿는 거리
// 지형: 네 자리에서 똑같이 보이는 모양만 쓴다
const MX = BX + BS / 2, MY = BY + BS / 2, four = (d, r) => [[MX - d, MY - d, r], [MX + d, MY - d, r], [MX - d, MY + d, r], [MX + d, MY + d, r]];
const LANDS = [
  { name: "맨 판" },
  { name: "가운데 구멍", holes: [[MX, MY, 34]] },
  { name: "구멍 넷", holes: four(112, 21) },
  { name: "미끌미끌 얼음", ice: 128 },
  { name: "통통 말뚝", pegs: four(112, 13) },
  { name: "말뚝과 구멍", holes: [[MX, MY, 26]], pegs: [[MX - 118, MY, 12], [MX + 118, MY, 12], [MX, MY - 118, 12], [MX, MY + 118, 12]] },
];

function init(seats) {
  const n = seats.length, per = n <= 2 ? 5 : 4, st = [];
  seats.forEach((_, o) => {
    for (let k = 0; k < per; k++) {
      const t = BS * (k + 1) / (per + 1);
      const [x, y] = o === 0 ? [BX + t, BY + BS - 62] : o === 1 ? [BX + t, BY + 62] : o === 2 ? [BX + 62, BY + t] : [BX + BS - 62, BY + t];
      st.push({ x, y, vx: 0, vy: 0, o, al: 1, ft: 0 });
    }
  });
  const p = seats.map((_, o) => ({ sel: st.findIndex((q) => q.o === o), ka: [270, 90, 0, 180][o], kp: 75, ax: 0, ay: 0, pp: 0, pa: 0, pb: 0, pc: 0, pt: 0, tk: 0, tq: [0, 1, 1, 1, 1], cb: 0 }));
  return { tick: 0, seats, th: (Math.random() * BOARDS.length) | 0, st, p, turn: 0, ph: 0, tl: TURN, tm: 0, over: null, hc: 0, fc: 0, fl: 0, tn: 0, tr: (Math.random() * LANDS.length) | 0, uc: 0, vc: 0, bc: 0, cc: 0, wv: null, msg: null };
}

const left = (s, o) => s.st.filter((q) => q.o === o && q.al && !q.tmp).length;
const radOf = (q) => (q.tmp ? TSR : SR), massOf = (q) => (q.tmp ? 0.6 : TECHS[q.k | 0].m);

// 알 하나를 튕긴다. k 는 쓰는 기술 번호 (봇이 미리 쳐 볼 때도 같은 함수를 쓴다)
function flick(s, i, vx, vy, k) {
  const q = s.st[i], v = TECHS[k].v;
  q.vx = vx * v; q.vy = vy * v; q.k = k;
  if (k === 2) for (const d of [-1, 1]) {
    const cs = Math.cos(d * 0.17), sn = Math.sin(d * 0.17), sp = Math.hypot(vx, vy) || 1, off = d * (SR + TSR + 1);
    s.st.push({ x: q.x - (vy / sp) * off, y: q.y + (vx / sp) * off, vx: (vx * cs - vy * sn) * 0.95, vy: (vx * sn + vy * cs) * 0.95, o: q.o, al: 1, ft: 0, tmp: 1 });
  }
}

// 알들을 한 틱 움직인다. 모두 멈췄으면 true
function physics(s) {
  let moving = false;
  const st = s.st, ld = LANDS[s.tr | 0];
  for (const q of st) {
    if (!q.al) { if (q.ft < 30) q.ft++; continue; }
    const fr = ld.ice && Math.abs(q.x - MX) < ld.ice && Math.abs(q.y - MY) < ld.ice ? 0.986 : FR;
    q.x += q.vx; q.y += q.vy; q.vx *= fr; q.vy *= fr;
    if (!q.vx && !q.vy) continue;
    if (q.vx * q.vx + q.vy * q.vy < 0.0036) { q.vx = 0; q.vy = 0; } else moving = true;
  }
  let hits = 0;
  for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) {
    const a = st[i], b = st[j];
    if (!a.al || !b.al) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (dx > 34 || dx < -34 || dy > 34 || dy < -34) continue;
    const d = Math.hypot(dx, dy), rr2 = radOf(a) + radOf(b);
    if (d >= rr2 || d < 0.001) continue;
    hits++;
    const nx = dx / d, ny = dy / d, ma = massOf(a), mb = massOf(b), k = (rr2 - d) / (ma + mb);
    a.x -= nx * k * mb; a.y -= ny * k * mb; b.x += nx * k * ma; b.y += ny * k * ma;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel < 0) {
      const imp = (-(1 + 0.92) * rel) / (ma + mb);
      a.vx -= imp * nx * mb; a.vy -= imp * ny * mb; b.vx += imp * nx * ma; b.vy += imp * ny * ma;
      if (rel < -0.6) s.hc++;
      for (const q of [a, b]) if (q.k === 3 && !(a.tmp || b.tmp)) { q.vx = 0; q.vy = 0; q.k = 0; }      // 딱풀알: 부딪힌 자리에 멈춘다
    }
  }
  for (const [px, py, pr] of ld.pegs || []) for (const q of st) {      // 말뚝: 통통 튕긴다
    if (!q.al) continue;
    const dx = q.x - px, dy = q.y - py, d = Math.hypot(dx, dy) || 0.001, R0 = pr + radOf(q);
    if (d >= R0) continue;
    const nx = dx / d, ny = dy / d, vn = q.vx * nx + q.vy * ny;
    q.x = px + nx * R0; q.y = py + ny * R0;
    if (vn < 0) { q.vx -= 2.02 * vn * nx; q.vy -= 2.02 * vn * ny; if (vn < -0.6) s.bc++; }
  }
  for (const q of st) {
    if (!q.al) continue;
    if (!q.vx && !q.vy && !hits) continue;
    const out = q.x < BX || q.x > BX + BS || q.y < BY || q.y > BY + BS, hole = !out && (ld.holes || []).some(([hx, hy, hr]) => Math.hypot(q.x - hx, q.y - hy) < hr);
    if (out || hole) { q.al = 0; q.ft = 0; q.vx = 0; q.vy = 0; if (hole) q.hl = 1; s.fc++; }      // 판 밖이나 구멍으로 나가면 탈락
  }
  if (!moving) for (const q of st) if (q.al && q.k === 4) {      // 회오리: 멈춘 자리에서 상대 알을 밀어낸다
    q.k = 0; s.wv = { x: Math.round(q.x), y: Math.round(q.y), t: 0 }; s.vc++;
    for (const b of st) {
      const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy) || 1;
      if (b.o === q.o || !b.al || d > WR) continue;
      const v = 5.6 * (1 - d / (WR * 1.5)); b.vx = (dx / d) * v; b.vy = (dy / d) * v; moving = true;
    }
  }
  return !moving;
}

function nextTurn(s) {
  if (s.st.some((q) => q.tmp)) s.st = s.st.filter((q) => !q.tmp);
  for (const q of s.st) q.k = 0;
  const owners = s.seats.map((_, o) => o).filter((o) => left(s, o) > 0);
  if (s.seats.length > 1 && owners.length <= 1) { s.over = { w: owners.length ? owners[0] : -1, t: 0 }; return; }
  do { s.turn = (s.turn + 1) % s.seats.length; } while (left(s, s.turn) === 0);
  const p = s.p[s.turn]; p.pp = 0; p.pa = 0; p.pb = 0; p.pc = 0; p.pt = 0; p.tk = 0;
  s.ph = 0; s.tl = TURN; s.tn++;
  if (!p.cb && Math.max(...owners.map((o) => left(s, o))) - left(s, s.turn) >= 2) {      // 두 알 넘게 뒤지면 기술을 하나 더 준다 (한 판에 한 번)
    const k = 1 + ((Math.random() * 4) | 0); p.cb = 1; p.tq[k]++; s.cc++;
    s.msg = { text: `뒤집기 찬스! ${TECHS[k].name} +1`, k, t: 0 };
  }
}

function step(s, masks, aims) {
  s.tick++;
  if (s.msg && ++s.msg.t > 90) s.msg = null;
  if (s.wv && ++s.wv.t > 30) s.wv = null;
  if (s.over) { s.over.t++; physics(s); return; }
  if (s.tick < START) return;
  if (s.ph === 0) {
    const o = s.turn, p = s.p[o], m = masks[o] | 0, aim = aims && aims[o];
    const mine = s.st.map((q, i) => (q.o === o && q.al && !q.tmp ? i : -1)).filter((i) => i >= 0);
    if (!mine.includes(p.sel)) p.sel = mine[0];
    if (m & B && !p.pb) p.sel = mine[(mine.indexOf(p.sel) + 1) % mine.length];      // 알 바꾸기
    p.pb = m & B ? 1 : 0;
    if (m & C && !p.pc) { do { p.tk = (p.tk + 1) % TECHS.length; } while (p.tk && !p.tq[p.tk]); s.cc++; }      // 기술 바꾸기 (남은 것만)
    p.pc = m & C ? 1 : 0;
    const tap = tapped(m, aim, p);
    if (tap >= 0 && tap < 4 && p.tq[tap + 1]) { p.tk = p.tk === tap + 1 ? 0 : tap + 1; s.cc++; }      // 화면 단추: 다시 누르면 취소
    if (m & L) p.ka = (p.ka + 358.5) % 360;
    if (m & R) p.ka = (p.ka + 1.5) % 360;
    if (m & U) p.kp = Math.min(MAXP, p.kp + 1.2);
    if (m & D) p.kp = Math.max(20, p.kp - 1.2);
    let go = false;
    if (m & P && aim && !isTap(m, aim)) {
      if (!p.pp && aim.sx != null) {       // 누른 곳에서 가장 가까운 내 알을 고른다
        let best = -1, bd = 70;
        for (const i of mine) { const d = Math.hypot(s.st[i].x - aim.sx, s.st[i].y - aim.sy); if (d < bd) { bd = d; best = i; } }
        if (best >= 0) p.sel = best;
      }
      const len = Math.hypot(aim.x, aim.y), k = len > MAXP ? MAXP / len : 1;
      p.ax = Math.round(aim.x * k); p.ay = Math.round(aim.y * k); p.pp = 1;
    } else {
      if (p.pp) { p.pp = 0; if (Math.hypot(p.ax, p.ay) > 12) go = true; }
      if (!go) { const r = (p.ka * Math.PI) / 180; p.ax = Math.round(Math.cos(r) * p.kp); p.ay = Math.round(Math.sin(r) * p.kp); }
    }
    if (m & A && !p.pa) go = true;
    p.pa = m & A ? 1 : 0;
    if (go) {
      flick(s, p.sel, p.ax * VK, p.ay * VK, p.tk); s.ph = 1; s.fl++;
      if (p.tk) { p.tq[p.tk]--; s.uc++; s.msg = { text: TECHS[p.tk].name + "!", k: p.tk, t: 0 }; p.tk = 0; }
    }
    else if (--s.tl <= 0) nextTurn(s);
  } else if (s.ph === 1) { if (physics(s)) { s.ph = 2; s.tm = 26; } }
  else { physics(s); if (--s.tm <= 0) nextTurn(s); }
}

// ── 봇: 여러 방향·세기로 튕겨 보고 가장 이득인 수를 고른다 ──
function tryFlick(s, idx, vx, vy, o, tk) {
  const c = { st: s.st.map((q) => ({ ...q })), tr: s.tr, hc: 0, fc: 0, bc: 0, vc: 0 };
  flick(c, idx, vx, vy, tk);
  for (let k = 0; k < 420; k++) if (physics(c)) break;
  let score = 0;
  c.st.forEach((q, i) => {
    if (!s.st[i] || !s.st[i].al) return;
    if (!q.al) score += q.o === o ? -13 : 10;
    else if (q.o !== o) { const edge = Math.min(q.x - BX, BX + BS - q.x, q.y - BY, BY + BS - q.y); score += Math.max(0, 60 - edge) * 0.03; }      // 상대 알을 가장자리로 몰면 조금 이득
    else { const edge = Math.min(q.x - BX, BX + BS - q.x, q.y - BY, BY + BS - q.y); score -= Math.max(0, 50 - edge) * 0.04; }
  });
  return score;
}

const BOTS = { easy: { err: 0.17, pick: 0.6, tech: 0.15 }, normal: { err: 0.065, pick: 0.22, tech: 0.45 }, hard: { err: 0, pick: 0, tech: 0.9 } };

function bot(s, o, mem, level) {
  if (s.over || s.tick < START || s.ph !== 0 || s.turn !== o) { mem.tn = -1; return 0; }
  if (mem.tn !== s.tn) {
    mem.tn = s.tn; mem.t = 0;
    mem.jobs = []; mem.cands = []; mem.plan = null;
    const cfg = BOTS[level] || BOTS.normal, techs = Math.random() < cfg.tech ? [1, 2, 3, 4].filter((k) => s.p[o].tq[k]).sort(() => Math.random() - 0.5).slice(0, 3) : [];
    s.st.forEach((a, i) => {
      if (a.o !== o || !a.al) return;
      s.st.forEach((b) => {
        if (b.o === o || !b.al) return;
        const base = Math.atan2(b.y - a.y, b.x - a.x);
        for (const pw of [0.6, 0.8, 1]) for (const off of [-0.05, 0, 0.05]) {
          mem.jobs.push({ i, ang: base + off, pw, k: 0 });
        }
        for (const k of techs) for (const pw of k === 4 ? [0.6, 0.85] : [1]) mem.jobs.push({ i, ang: base, pw, k });
      });
    });
    mem.per = Math.ceil(mem.jobs.length / 34);
  }
  if (!mem.plan) {      // 한꺼번에 계산하면 화면이 멈칫하므로 생각하는 동안 조금씩 나눠 쳐 본다
    for (const j of mem.jobs.splice(0, mem.per)) { const v = 11.5 * j.pw; j.sc = tryFlick(s, j.i, Math.cos(j.ang) * v, Math.sin(j.ang) * v, o, j.k) + (j.k ? -2.5 : Math.random() * 0.5); mem.cands.push(j); }      // 기술은 아까우니 이득이 클 때만
    if (mem.jobs.length) { mem.t = 0; return 0; }
    const cfg = BOTS[level] || BOTS.normal, cands = mem.cands;
    cands.sort((x, y) => y.sc - x.sc);
    const c = cands[Math.floor(Math.random() * Math.max(1, cands.length * cfg.pick))] || { i: s.st.findIndex((q) => q.o === o && q.al), ang: 0, pw: 0.6 };
    const ang = c.ang + (Math.random() * 2 - 1) * cfg.err;
    mem.plan = { i: c.i, k: c.k | 0, x: Math.round(Math.cos(ang) * MAXP * c.pw), y: Math.round(Math.sin(ang) * MAXP * c.pw) };
  }
  mem.t++;
  const pl = mem.plan, q = s.st[pl.i];
  if (mem.t < 14) return pl.k && mem.t > 3 && mem.t < 8 ? { m: P, ...tapAim(pl.k - 1) } : 0;      // 기술 단추를 누른다
  if (mem.t < 48) { const k = Math.min(1, (mem.t - 14) / 22); return { m: P, x: Math.round(pl.x * k), y: Math.round(pl.y * k), sx: Math.round(q.x), sy: Math.round(q.y) }; }
  return { m: 0, x: pl.x, y: pl.y, sx: Math.round(q.x), sy: Math.round(q.y) };
}

// ── 그리기 ──
const stage = lazy3d("./table3d.js?v=9");
function draw(ctx, v, env) {
  const th = BOARDS[v.th | 0] || BOARDS[0];
  const scr = ctx, m3 = stage.get();
  let g3 = null;
  if (m3) { try { g3 = m3.open("alk", { rect: [224, 14, 736, 526], unit: 10.2, sky: th.name === "밤하늘 판" ? "night" : "dusk", cam: { fov: 40, y: 14.4, z: 7.6, look: 0.5 }, touch: env.touch, t: env.t }); ctx = g3.board; } catch { g3 = null; stage.fail(); } }
  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(0,0,0,.18)"; rr(ctx, BX - 14, BY - 8, BS + 28, BS + 30, 18); ctx.fill();
  ctx.fillStyle = th.edge; rr(ctx, BX - 16, BY - 16, BS + 32, BS + 32, 18); ctx.fill();
  ctx.fillStyle = th.wood; rr(ctx, BX, BY, BS, BS, 8); ctx.fill();
  ctx.strokeStyle = th.line; ctx.lineWidth = 1.5;
  for (let k = 1; k < 10; k++) { const t = (BS * k) / 10; ctx.beginPath(); ctx.moveTo(BX + t, BY + 10); ctx.lineTo(BX + t, BY + BS - 10); ctx.moveTo(BX + 10, BY + t); ctx.lineTo(BX + BS - 10, BY + t); ctx.stroke(); }

  const ld = LANDS[v.tr | 0];
  if (ld.ice) {
    ctx.fillStyle = "rgba(214,242,255,.85)"; ctx.strokeStyle = "#8fd0ee"; ctx.lineWidth = 3; rr(ctx, MX - ld.ice, MY - ld.ice, ld.ice * 2, ld.ice * 2, 26); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath();
    for (const [dx, dy] of [[-80, -60], [30, -85], [60, 40], [-50, 70]]) { ctx.moveTo(MX + dx, MY + dy); ctx.lineTo(MX + dx + 26, MY + dy - 20); } ctx.stroke();
  }
  for (const [hx, hy, hr] of ld.holes || []) {
    ctx.fillStyle = "#15122a"; ctx.strokeStyle = th.edge; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hx, hy, hr, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(90,80,150,.35)"; ctx.beginPath(); ctx.ellipse(hx, hy + hr * 0.35, hr * 0.7, hr * 0.45, 0, 0, 7); ctx.fill();
  }
  (ld.pegs || []).forEach(([px, py, pr], i) => {
    if (g3) { try { g3.disc("p" + i, px, py, { r: pr, h: 24, color: "#ff5d73" }); } catch { stage.fail(); } }
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.arc(px + 2, py + 4, pr + 1, 0, 7); ctx.fill();
    ctx.fillStyle = "#ff5d73"; ctx.strokeStyle = "#b03048"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.6)"; ctx.beginPath(); ctx.arc(px - pr * 0.3, py - pr * 0.3, pr * 0.3, 0, 7); ctx.fill();
  });
  if (v.wv) {      // 회오리
    const k = v.wv.t / 30, r = 20 + (WR - 20) * Math.min(1, k * 1.6);
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = TECHS[4].col; ctx.lineWidth = 9; ctx.lineCap = "round";
    for (let j = 0; j < 3; j++) { const a = k * 9 + j * 2.1; ctx.beginPath(); ctx.arc(v.wv.x, v.wv.y, r, a, a + 1.4); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  const aiming = v.ph === 0 && v.tick >= START && !v.over, p = v.p[v.turn];
  // 조준선
  if (aiming && v.st[p.sel] && v.st[p.sel].al) {
    const q = v.st[p.sel], len = Math.hypot(p.ax, p.ay) || 1, ux = p.ax / len, uy = p.ay / len, reach = 34 + len * 1.5;
    ctx.strokeStyle = SEAT_DARK[v.turn]; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.setLineDash([2, 11]);
    ctx.beginPath(); ctx.moveTo(q.x + ux * 22, q.y + uy * 22); ctx.lineTo(q.x + ux * reach, q.y + uy * reach); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = SEAT_DARK[v.turn]; ctx.beginPath();
    ctx.moveTo(q.x + ux * (reach + 14), q.y + uy * (reach + 14)); ctx.lineTo(q.x + ux * reach - uy * 9, q.y + uy * reach + ux * 9); ctx.lineTo(q.x + ux * reach + uy * 9, q.y + uy * reach - ux * 9); ctx.fill();
    if (p.pp) { ctx.strokeStyle = "rgba(43,45,110,.5)"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - p.ax * 0.5, q.y - p.ay * 0.5); ctx.stroke(); }
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(q.x, q.y, SR + 6 + Math.sin(env.t * 7) * 1.5, 0, 7); ctx.stroke();
    if (p.tk === 4) { ctx.strokeStyle = TECHS[4].col; ctx.lineWidth = 3; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.arc(q.x, q.y, WR, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  }
  // 알
  v.st.forEach((q, i) => {
    const old = env.prev && env.prev.st[i], x = old ? old.x + (q.x - old.x) * env.alpha : q.x, y = old ? old.y + (q.y - old.y) * env.alpha : q.y;
    const tk = aiming && i === p.sel ? p.tk : q.al && v.ph === 1 ? q.k | 0 : 0;
    if (tk) { ctx.globalAlpha = 0.75; ctx.fillStyle = TECHS[tk].col; ctx.beginPath(); ctx.arc(x, y, SR + (tk === 1 ? 12 : 9), 0, 7); ctx.fill(); ctx.globalAlpha = 1; if (g3) { try { g3.ball("tech", x, y, { r: tk === 1 ? 10 : 8, h: 26 + Math.sin(env.t * 6) * 3, color: TECHS[tk].col }); } catch { stage.fail(); } } }
    if (g3 && !q.al && q.hl && q.ft < 24) { try { g3.disc(i, x, y, { r: SR, h: 13, color: SEAT_TINT[q.o], scale: 1 - q.ft / 26 }); } catch { stage.fail(); } return; }      // 구멍으로 쏙
    if (g3 && q.tmp) { if (q.al) { try { g3.disc("t" + i, x, y, { r: TSR, h: 11, color: TECHS[2].col }); } catch { stage.fail(); } } return; }
    if (q.tmp) { if (!q.al) return; ctx.fillStyle = TECHS[2].col; ctx.strokeStyle = SEAT_DARK[q.o]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, TSR, 0, 7); ctx.fill(); ctx.stroke(); return; }
    if (g3) { if (q.al) { try { g3.disc(i, x, y, { r: SR, h: 13, color: SEAT_TINT[q.o] }); g3.mochi(i, parseLook(v.seats[q.o].look, q.o), x, y, { r: 11, lift: 13 }); } catch { stage.fail(); } } return; }
    if (!q.al) {
      if (q.ft >= 30) return;
      ctx.globalAlpha = 1 - q.ft / 30;
      const r = SR * (1 - q.ft / 40);
      ctx.fillStyle = SEAT_TINT[q.o]; ctx.beginPath(); ctx.arc(x, y + q.ft * 0.8, r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; return;
    }
    ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.beginPath(); ctx.ellipse(x + 2, y + 5, SR, SR * 0.85, 0, 0, 7); ctx.fill();
    ctx.fillStyle = SEAT_TINT[q.o]; ctx.strokeStyle = SEAT_DARK[q.o]; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y, SR, 0, 7); ctx.fill(); ctx.stroke();
    drawMochi(ctx, x, y + 1, 11, parseLook(v.seats[q.o].look, q.o));
  });
  if (g3) { ctx = scr; try { g3.cheer = !!v.over; ctx.drawImage(g3.close(), 0, 0, W, H); } catch { stage.fail(); } }
  // 선수 카드
  v.seats.forEach((seat, o) => {
    const X = o % 2 === 0 ? 20 : W - 220, Y = o < 2 ? 70 : 250, n = left(v, o), on = o === v.turn && !v.over;
    ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = on ? "#ff5d73" : SEAT_DARK[o]; ctx.lineWidth = on ? 5 : 3.5;
    rr(ctx, X, Y, 200, 150, 16); ctx.fill(); ctx.stroke();
    drawMochi(ctx, X + 50, Y + 58, 30, parseLook(seat.look, o));
    label(ctx, seat.name, X + 100, Y + 126, 18, o === env.me ? "#d6336c" : "#2b2d6e", null);
    for (let k = 0; k < n; k++) { ctx.fillStyle = SEAT_TINT[o]; ctx.strokeStyle = SEAT_DARK[o]; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X + 104 + (k % 3) * 28, Y + 40 + ((k / 3) | 0) * 28, 11, 0, 7); ctx.fill(); ctx.stroke(); }
    for (let k = 1, c = 0; k < 5; k++) for (let j = 0; j < v.p[o].tq[k]; j++, c++) { ctx.fillStyle = TECHS[k].col; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 1.5; rr(ctx, X + 96 + c * 17, Y + 86, 12, 12, 4); ctx.fill(); ctx.stroke(); }      // 남은 기술
    if (n === 0) { ctx.fillStyle = "rgba(255,244,220,.8)"; rr(ctx, X, Y, 200, 150, 16); ctx.fill(); label(ctx, "탈락", X + 100, Y + 86, 30, "#8f93b8", "#fff"); }
  });
  const dark = th.name === "밤하늘 판";
  label(ctx, `${ld.name} · ${th.name}`, W - 14, H - 12, 14, dark ? "#fff" : "#2b2d6e", null, "right");
  if (v.tick < START) label(ctx, "준비!", W / 2, H / 2, 80, "#ff5d73", "#fff");
  else if (aiming) {
    label(ctx, `${v.seats[v.turn].name} 차례 · ${Math.ceil(v.tl / 60)}초`, W / 2, 26, 19, v.turn === env.me ? "#d6336c" : dark ? "#fff" : "#2b2d6e", dark ? null : "rgba(255,255,255,.9)");
    if (v.turn === env.me) label(ctx, env.touch ? (p.tk ? TECHS[p.tk].name + ": " + TECHS[p.tk].tip : "내 알을 눌러 뒤로 끌었다 놓으면 튕겨요") : p.tk ? TECHS[p.tk].name + ": " + TECHS[p.tk].tip : "내 알을 눌러 뒤로 끌었다 놓기 · E 기술, Q 알 바꾸기, ←→ 방향, ↑↓ 세기, 스페이스", W / 2, H - 10, 16, dark ? "#fff" : "#2a2440", dark ? null : "rgba(255,255,255,.9)");
  }
  if (aiming) {      // 기술 고르기 (차례인 사람 것)
    label(ctx, "기술 고르기", 119, 408, 14, dark ? "#fff" : "#2b2d6e", dark ? null : "rgba(255,255,255,.9)");
    CHIPS.forEach((c, j) => chip(ctx, c, TECHS[j + 1].name, { on: p.tk === j + 1, n: p.tq[j + 1], col: TECHS[j + 1].col, dim: v.turn !== env.me && env.me >= 0 }));
  }
  if (v.msg && !v.over) label(ctx, v.msg.text, W / 2, 150 - v.msg.t * 0.3, 38, TECHS[v.msg.k].col, "#2b2d6e");
  if (v.over) {
    const w = v.over.w;
    label(ctx, w < 0 ? "무승부!" : w === env.me ? "이겼다!" : `${v.seats[w].name} 승리!`, W / 2, H / 2, 70, "#ffc93c", "#2b2d6e");
  }
}

function fx(v, m, snd, me) {
  if (m.hc == null) Object.assign(m, { hc: v.hc, fc: v.fc, fl: v.fl, uc: v.uc, vc: v.vc, bc: v.bc, cc: v.cc, tn: -1, ov: !!v.over });
  if (v.uc !== m.uc) { m.uc = v.uc; snd.whoosh(1.4); snd(300, 0.3, "triangle", 0.1, 500); }
  if (v.vc !== m.vc) { m.vc = v.vc; snd.noise(0.5, 0.2, "bandpass", 400, 1.4, 2200); }
  if (v.bc !== m.bc) { m.bc = v.bc; snd(420, 0.09, "sine", 0.12, 260); }
  if (v.cc !== m.cc) { m.cc = v.cc; snd(560, 0.05, "triangle", 0.08); }
  if (v.fl !== m.fl) { m.fl = v.fl; snd.clack(1.2); }
  if (v.hc !== m.hc) { m.hc = v.hc; snd.wood(1.1); }
  if (v.fc !== m.fc) { m.fc = v.fc; snd(420, 0.3, "sawtooth", 0.09, -320); }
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
  W, H, sendEvery: 2, action: null, action2: "알", action3: "기술", overDelay: 220, pointer: true, pointerStart: true, noPad: true,
  bots: { solo: 1, local: 0 },
  fill: (mode, n) => (n < 2 ? 1 : 0),
  init, step, bot, draw, fx, title, dispose: () => stage.dispose(),
  mapPointer: chipPointer(CHIPS, (x, y) => { const m = stage.get(); return m ? m.pick(x, y) : [x, y]; }),
};

export const meta = {
  local: true,
  soloText: "봇과 1대1 알까기. 난이도를 골라 주세요.",
  modes: null,
  role: () => "",
  hint: (n) => (n === 1 ? "혼자 시작하면 봇과 붙어요. 친구를 기다리려면 초대 링크를 보내세요." : `${n}명이 번갈아 튕겨요. 마지막까지 알이 남으면 승리.`),
  howto: [
    ["목표", "번갈아 내 알을 하나씩 튕겨서 상대 알을 판 밖으로 밀어내요. 알이 마지막까지 남은 사람이 승리"],
    ["기술", "E(또는 화면의 기술 단추)로 골라 한 판에 한 번씩 써요. 돌덩이(무겁게 밀기), 갈래알(작은 알 둘이 함께), 딱풀알(부딪힌 자리에 멈춤), 회오리(멈춘 자리에서 상대 알 밀어내기). 두 알 넘게 뒤지면 기술을 하나 더 받아요"],
    ["지형", "판마다 달라요. 구멍에 빠지면 탈락, 얼음 위에서는 멀리 미끄러지고, 빨간 말뚝에 맞으면 튕겨요"],
    ["조작", "내 알을 누른 채 뒤로 끌었다가 놓으면 반대쪽으로 튕겨 나가요. 멀리 끌수록 세게"],
    ["키보드", "Q 알 바꾸기, E 기술, ←→ 방향 돌리기, ↑↓ 세기, 스페이스 튕기기"],
    ["주의", "너무 세게 치면 내 알도 같이 판 밖으로 나가요"],
    ["한 키보드 2인", "차례가 되면 같은 마우스(또는 키보드)로 번갈아 튕겨요. 2P 키는 마침표(.) 알 바꾸기, 세미콜론(;) 기술"],
  ],
};
export const start = (opts) => startHostGame(G, opts);
export const _test = G;
