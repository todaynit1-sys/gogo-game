// 동네 야구 — 1대1 야구. 한 사람이 던지면 다른 사람이 친다. 3회·6회·9회 중에 고른다.
// 투수: 공을 겨누고 구종(직구·커브·슬라이더·체인지업)을 골라 던진다.
// 타자: 방망이 위치를 맞추고 공이 들어오는 순간 휘두른다. 맞은 결과(안타·홈런·아웃)와 주자 진루는 저절로 계산된다.
// 작전: 번트·도루·견제, 던지는 힘 조절, 기합 게이지(칠 때는 한 방 스윙, 던질 때는 꼬부랑 공), 고리에 맞춰 누르는 수비·질주 승부.
// s.ph: 0 겨누기 · 1 공 날아옴 · 2 결과 · 3 공수 교대 · 4 고리 승부(타구·번트·도루) · 5 견제구

import { lazy3d } from "./lazy3d.js?v=1";
import { startHostGame, L, R, U, D, A, B, C } from "./hostgame.js?v=10";
import { drawMochi, parseLook } from "../avatar.js?v=9";
import { rr, label, jingle, gauge, SEAT_DARK, SEAT_TINT } from "./kit.js?v=9";

const W = 960, H = 540, START = 100, AIM_T = 9 * 60;
const PX = 310, ZX0 = 262, ZX1 = 358, ZY0 = 300, ZY1 = 420, REL = [310, 176];
const TX0 = 200, TX1 = 420, TY0 = 262, TY1 = 458;
const PITCHES = [
  { name: "직구", dur: 34, brk: 0, rise: 0, kmh: [142, 152] },
  { name: "커브", dur: 46, brk: -44, rise: -28, kmh: [112, 122] },
  { name: "슬라이더", dur: 40, brk: 42, rise: -6, kmh: [128, 137] },
  { name: "체인지업", dur: 54, brk: 12, rise: -12, kmh: [116, 126] },
  { name: "꼬부랑 공", dur: 47, brk: 0, rise: -10, kmh: [108, 118], wig: 40 },      // 기합 게이지를 쓰는 마구
];
const MAGIC = 4;
const BAT_W = 36, SWING_LAG = 5, WINDOW = 6;
// 한 방 스윙: 넓고 세지만 방망이가 늦게 나온다
const POW_W = 54, POW_LAG = 10, POW_WIN = 7;
// 던지는 힘(누른 틱): 짧게 = 보통, CG0~CG1 = 강속구, 넘기면 손에서 미끄러진 실투
const CG_TAP = 10, CG0 = 26, CG1 = 36, CG_MAX = 52;
// 고리 승부: 이만큼 안에 누르면 성공 / 딱 맞음. 도루 리드가 다 벌어지는 시간, 견제구가 날아가는 시간, 타석당 견제 횟수
const DU_OK = 8, DU_PERF = 4, LEAD = 50, PICK_T = 44, PICKS = 2;
// 구종별 도루 성공률(느린 공일수록 뛰기 좋다)
const STEAL_P = [0.5, 0.72, 0.6, 0.8, 0.64];
const STADIUMS = [
  { name: "낮 경기", sky: ["#7cc9ff", "#d8f0ff"], stand: "#3d4a8a", grass: "#5dbb63", grass2: "#54b05a", dirt: "#d9a46a" },
  { name: "노을 경기", sky: ["#ff9f7a", "#ffe2a8"], stand: "#5a3a5e", grass: "#62b35e", grass2: "#58a855", dirt: "#d79a62" },
  { name: "밤 경기", sky: ["#141a45", "#2f3a7a"], stand: "#1d2350", grass: "#3f9a55", grass2: "#38904e", dirt: "#c08a58", night: true },
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inZone = (x, y) => x >= ZX0 - 6 && x <= ZX1 + 6 && y >= ZY0 - 6 && y <= ZY1 + 6;
const depth = (p) => Math.pow(clamp(p, 0, 1.2), 1.6);
// 지금 던진 공의 성질(강속구면 더 빠르고 더 휜다)
function pitchOf(s) { const P = PITCHES[s.pt]; return s.pw ? { ...P, dur: Math.round(P.dur * 0.87), brk: P.brk * 1.2 } : P; }
const swingLag = (s) => (s.sk ? POW_LAG : SWING_LAG);
// 뛸 수 있는 주자: 다음 베이스가 빈 맨 앞 주자(홈으로는 못 훔친다). 없으면 -1
const stealer = (s) => (s.bases[1] && !s.bases[2] ? 1 : s.bases[0] && !s.bases[1] ? 0 : -1);
const gain = (s, who, v) => { s.gz[who] = Math.min(1, Math.round((s.gz[who] + v) * 1000) / 1000); };
const ev = (s, code) => { s.en = code; s.ec++; };      // 소리·3D 효과용 알림 번호

function init(seats, opt) {
  const innings = opt && opt.mode === 9 ? 9 : opt && opt.mode === 6 ? 6 : 3;
  return {
    tick: 0, seats, innings, inn: 1, top: true, outs: 0, balls: 0, strikes: 0, bases: [0, 0, 0], score: [0, 0], line: [[], []],
    ph: 0, tm: 0, tl: AIM_T, pt: 0, tg: { x: PX, y: 360 }, bx: PX, sw: -1, lift: 0, res: null, kmh: 0,
    th: (Math.random() * STADIUMS.length) | 0, over: null, pa: [0, 0], pb: [0, 0],
    pc: 0, ptc: 0, swc: 0, rc: 0, ch: 0, sc: 0,
    gz: [0, 0], pd: [0, 0], cg: 0, pw: 0, sk: 0, bt: 0, be: 0, ld: 0, run: -1, rq: 0, pk: 0, bk: 0, du: null, ec: 0, en: 0,
  };
}

function addRuns(s, n) {
  const t = s.top ? 0 : 1;
  s.line[t][s.inn - 1] = (s.line[t][s.inn - 1] || 0) + n;
  if (n) { s.score[t] += n; s.sc++; }
}

// 맞은 공이 어떻게 되었나 (q 맞은 정도, ang 방향, lift 뜬 정도)
function judge(r) {
  const { q, ang, lift } = r, X = Math.random();
  if (q < 0.3 || Math.abs(ang) > 42) return { kind: "foul", dist: 140 };
  if (lift > 0.35) {                                   // 뜬공
    if (q > 0.9 && X < 0.45 + (q - 0.9) * 4) return { kind: "hr", air: 1, dist: 400 + q * 50 };
    if (q > 0.72) return X < 0.25 ? { kind: "double", air: 1, dist: 330 } : X < 0.3 ? { kind: "triple", air: 1, dist: 360 } : { kind: "fly", air: 1, dist: 310 };
    if (q > 0.45) return X < 0.15 ? { kind: "single", air: 1, dist: 190 } : { kind: "fly", air: 1, dist: 250 };
    return { kind: "pop", air: 1, dist: 110 };
  }
  if (lift < -0.3) {                                   // 땅볼
    if (q > 0.75 && X < 0.4) return { kind: "single", dist: 170 };
    if (q > 0.5 && X < 0.15) return { kind: "single", dist: 150 };
    return { kind: "ground", dist: 100 };
  }
  if (q > 0.85) return X < 0.3 ? { kind: "double", dist: 290 } : X < 0.34 ? { kind: "triple", dist: 330 } : X < 0.4 ? { kind: "hr", air: 1, dist: 395 } : X < 0.75 ? { kind: "single", dist: 220 } : { kind: "line", dist: 200 };      // 직선타
  if (q > 0.55) return X < 0.45 ? { kind: "single", dist: 200 } : { kind: "line", dist: 170 };
  return X < 0.22 ? { kind: "single", dist: 160 } : { kind: "line", dist: 150 };
}

// 결과를 점수·주자·아웃에 반영하고 알림 글을 돌려준다
// ex: 고리 승부 결과(1 공격이 이김, -1 수비가 이김), s.run: 공과 함께 뛴 주자(베이스 번호, 없으면 -1)
function play(s, kind, ex = 0) {
  const b = s.bases.slice(), go = s.run;
  const pr = (p, hi, lo) => Math.random() < (ex > 0 ? hi : ex < 0 ? lo : p);
  let runs = 0, text = "";
  if (kind === "single") {
    runs = b[2]; s.bases = [1, b[0], 0];
    if (b[1]) { if (pr(go === 1 ? 0.95 : 0.6, 1, 0.2)) runs++; else s.bases[2] = 1; }
    if (b[0] && !s.bases[2] && (go === 0 || ex > 0)) { s.bases[1] = 0; s.bases[2] = 1; }      // 미리 뛴 주자는 한 베이스 더
    text = "안타!";
  } else if (kind === "double") { runs = b[2] + b[1]; s.bases = [0, 1, 0]; if (b[0]) { if (pr(go === 0 ? 0.9 : 0.4, 1, 0.1)) runs++; else s.bases[2] = 1; } text = "2루타!"; }
  else if (kind === "triple") { runs = b[0] + b[1] + b[2]; s.bases = [0, 0, 1]; text = "3루타!"; }
  else if (kind === "hr") { runs = b[0] + b[1] + b[2] + 1; s.bases = [0, 0, 0]; text = runs === 4 ? "만루 홈런!!" : "홈런!!"; }
  else if (kind === "walk") {
    if (go >= 0 && b[go] && !b[go + 1]) { s.bases[go] = 0; s.bases[go + 1] = 1; b[go] = 0; b[go + 1] = 1; }      // 뛰던 주자는 그대로 들어간다
    if (!b[0]) s.bases[0] = 1; else if (!b[1]) s.bases[1] = 1; else if (!b[2]) s.bases[2] = 1; else runs = 1;
    text = "볼넷";
  } else if (kind === "so") { s.outs++; text = "삼진 아웃!"; }
  else if (kind === "ground") {
    s.outs++;
    if (s.outs < 3 && b[0] && go !== 0 && pr(0.3, 0, 0.85)) { s.outs++; s.bases[0] = 0; text = "병살!"; }
    else {
      text = "땅볼 아웃";
      if (s.outs < 3) {
        if (b[0]) { if (b[1]) { if (b[2]) runs++; s.bases[2] = 1; } s.bases[1] = 1; s.bases[0] = 0; }
        else if (b[2] && Math.random() < 0.4) { runs++; s.bases[2] = 0; }
        else if (go === 1) { s.bases[1] = 0; s.bases[2] = 1; }
      }
    }
  } else if (kind === "fly") {
    s.outs++;
    if (s.outs < 3 && b[2] && pr(0.6, 0.95, 0.15)) { runs++; s.bases[2] = 0; text = "희생 뜬공!"; } else text = "뜬공 아웃";
  } else if (kind === "pop") { s.outs++; text = "내야 뜬공 아웃"; }
  else if (kind === "line" || kind === "great") {
    s.outs++; text = kind === "great" ? "호수비! 아웃" : "직선타 아웃";
    if (s.outs < 3 && go >= 0 && b[go] && Math.random() < 0.5) { s.outs++; s.bases[go] = 0; text = kind === "great" ? "호수비 병살!" : "직선타 병살!"; }      // 뛰던 주자가 못 돌아왔다
  } else if (kind === "bunt") {                          // 번트: 이기면 모두 살고, 지면 앞 주자가 잡히고, 아니면 타자만 아웃
    const front = b[2] ? 2 : b[1] ? 1 : b[0] ? 0 : -1;
    if (ex > 0) { runs = b[2]; s.bases = [1, b[0], b[1]]; text = "번트 안타!"; }
    else {
      s.outs++;
      if (ex < 0 && front >= 0) { b[front] = 0; if (s.outs < 3) s.bases = [1, b[0], b[1]]; text = "앞 주자 아웃!"; }
      else { if (s.outs < 3) { runs = b[2]; s.bases = [0, b[0], b[1]]; } text = front >= 0 && s.outs < 3 ? (runs ? "스퀴즈 번트!" : "희생 번트!") : "번트 아웃"; }
    }
  }
  if (s.outs >= 3) runs = 0;
  addRuns(s, runs);
  if (runs) gain(s, s.top ? 1 : 0, 0.12 * runs);          // 점수를 내준 쪽은 기합이 오른다
  return { runs, text };
}

const HIT = { single: 1, double: 1, triple: 1, hr: 1, buntok: 1, steal: 1 };
const LEN = { hr: 200, single: 130, double: 140, triple: 150, ground: 100, fly: 110, pop: 100, line: 100, foul: 75, strike: 55, swing: 55, ball: 55, so: 90, walk: 90, great: 110, bunt: 95, buntok: 110, steal: 80, caught: 90, picked: 90 };

function setRes(s, res) { s.res = res; s.ph = 2; s.tm = 0; s.rc++; }

function contact(s, P) {
  const lag = swingLag(s), win = s.sk ? POW_WIN : WINDOW, bw = s.sk ? POW_W : BAT_W;
  const e = s.sw + lag - P.dur;                        // + 늦음, - 빠름
  if (Math.abs(e) > win) return null;
  if (s.tg.y < ZY0 - 40 || s.tg.y > ZY1 + 40) return null;      // 너무 높거나 낮은 공은 못 맞힌다
  const hx = Math.abs(s.bx - s.tg.x);
  if (hx > bw) return null;
  const qt = 1 - Math.abs(e) / (win + 1), qx = 1 - hx / (bw + 4);
  const q = clamp(qt * 0.55 + qx * 0.45 + (Math.random() - 0.5) * 0.1 + (s.sk ? 0.16 : 0) - (s.pt === MAGIC ? 0.12 : 0), 0, 1);
  const ang = e * 8 * (s.sk ? 0.7 : 1) + (s.tg.x - s.bx) * 0.35 + (Math.random() - 0.5) * 22;      // - 왼쪽(당겨 침), + 오른쪽(밀어 침)
  const lift = ((360 - s.tg.y) / 120) * 0.5 + s.lift * 0.7 + (Math.random() - 0.5) * 0.6 + (s.sk ? 0.45 : 0);
  return { q, ang, lift };
}

const newBatter = (s) => { s.balls = 0; s.strikes = 0; s.pk = 0; };

// 타구에 걸린 것이 있으면 고리 승부를 열고, 없으면 바로 결과로 간다
const STAKE = { single: "호수비 기회!", double: "호수비 기회!", triple: "호수비 기회!", ground: "병살 승부!", fly: "홈 승부!", bunt: "번트 수비!", steal: "도루 승부!" };
function duel(s, o) { s.du = { d: -1, b: -1, T: 36 + ((Math.random() * 18) | 0), ...o }; s.ph = 4; s.tm = 0; ev(s, o.k === "steal" ? 7 : 6); }

function resolveHit(s, r) {
  const bi = s.top ? 0 : 1, o = judge(r);
  if (o.kind === "foul") {
    if (s.strikes < 2) s.strikes++;
    gain(s, bi, 0.06);
    setRes(s, { kind: "foul", contact: 1, text: "파울", ang: r.ang > 0 ? 58 : -58, dist: o.dist, air: 1, len: LEN.foul, runs: 0 });
    return;
  }
  const k = o.kind, ang = clamp(r.ang, -44, 44), free = s.outs < 2;
  if (k === "single" || k === "double" || k === "triple" || (k === "ground" && free && s.bases[0] && s.run !== 0) || (k === "fly" && free && s.bases[2])) { duel(s, { k, ang, dist: o.dist, air: o.air || 0 }); return; }
  finish(s, k, 0, { ang, dist: o.dist, air: o.air || 0 });
}

// 인플레이 결과를 매듭짓는다
function finish(s, kind, ex, o, pre) {
  const bi = s.top ? 0 : 1, pl = play(s, kind, ex), k = kind === "bunt" && ex > 0 ? "buntok" : kind;
  newBatter(s);
  gain(s, bi, HIT[k] ? 0.22 : 0.05); if (!HIT[k]) gain(s, 1 - bi, kind === "great" ? 0.25 : 0.14);
  setRes(s, { kind: k, contact: 1, text: pl.text, ang: o.ang, dist: o.dist, air: o.air, len: LEN[k] + (pl.runs ? 20 : 0) - (pre ? 25 : 0), runs: pl.runs, pre: pre ? 1 : 0 });
}

// 번트: 방망이를 댄 채 공이 들어오면 저절로 맞는다. 높은 공·빠른 공·먼 공일수록 실패하기 쉽다
function resolveBunt(s, P) {
  const hx = Math.abs(s.bx - s.tg.x);
  if (hx > BAT_W || s.tg.y < ZY0 - 36 || s.tg.y > ZY1 + 36) return false;
  s.bk++;
  const g = (hx / BAT_W) * 0.6 + Math.random() * 0.5 + (P.dur < 36 ? 0.12 : 0) + (s.pt === MAGIC ? 0.25 : 0) + (s.tg.y < ZY0 + 25 ? 0.15 : 0), ang = clamp((s.tg.x - s.bx) * 0.8 + (Math.random() - 0.5) * 40, -40, 40);
  if (g > 0.72 && g < 0.95) {
    if (s.strikes >= 2) { s.run = -1; play(s, "so"); newBatter(s); gain(s, s.top ? 1 : 0, 0.14); setRes(s, { kind: "so", contact: 1, text: "번트 파울, 삼진!", ang: 58, dist: 60, air: 0, len: LEN.so, runs: 0 }); }
    else { s.strikes++; setRes(s, { kind: "foul", contact: 1, text: "번트 파울", ang: ang > 0 ? 58 : -58, dist: 60, air: 0, len: LEN.foul, runs: 0 }); }
  } else if (g >= 0.95) finish(s, "pop", 0, { ang, dist: 40, air: 1 });
  else duel(s, { k: "bunt", ang, dist: 45, air: 0, sp: s.be > P.dur * 0.3 ? 1 : 0 });      // sp: 늦게 댄 기습 번트
  return true;
}

// 고리 승부 결과
function endDuel(s) {
  const u = s.du, dd = u.d < 0 ? 99 : Math.abs(u.d - u.T), bb = u.b < 0 ? 99 : Math.abs(u.b - u.T);
  s.du = null;
  if (u.k === "steal") {
    const f = s.run, p = clamp(STEAL_P[s.pt] - (s.pw ? 0.08 : 0) - (f === 1 ? 0.12 : 0) + 0.14 * s.rq + (bb <= DU_PERF ? 0.26 : bb <= DU_OK ? 0.18 : 0) - (dd <= DU_PERF ? 0.36 : dd <= DU_OK ? 0.26 : 0), 0.05, 0.97);
    const bi = s.top ? 0 : 1, ok = Math.random() < p;
    s.bases[f] = 0;
    if (ok) { s.bases[f + 1] = 1; gain(s, bi, 0.15); } else { s.outs++; gain(s, 1 - bi, 0.2); }
    setRes(s, { kind: ok ? "steal" : "caught", text: ok ? (f ? "3루 도루 성공!" : "2루 도루 성공!") : u.so ? "삼진에 도루까지 아웃!" : "도루 아웃!", len: ok ? LEN.steal : LEN.caught, runs: 0, pre: 1 });
    return;
  }
  let win = dd <= DU_OK && dd < bb ? -1 : bb <= DU_OK && bb < dd ? 1 : 0, k = u.k;
  if (win < 0) { if (k === "single") { if (dd <= DU_PERF) k = "great"; } else if (k === "double") k = "single"; else if (k === "triple") k = "double"; }
  if (k === "bunt" && !win && Math.random() < (u.sp ? 0.32 : 0.08)) win = 1;
  finish(s, k, win, { ang: u.ang, dist: k === "great" ? u.dist * 0.9 : u.dist, air: u.air }, 1);
}

function resolveNoContact(s) {
  const bi = s.top ? 0 : 1, swung = s.sw >= 0 || s.bt > 0, zone = inZone(s.tg.x, s.tg.y);
  let r, so = 0;
  if (swung || zone) {
    s.strikes++; gain(s, 1 - bi, s.sk && s.sw >= 0 ? 0.2 : 0.08);
    if (s.strikes >= 3) { const pl = play(s, "so"); newBatter(s); gain(s, 1 - bi, 0.12); so = 1; r = { kind: "so", text: pl.text, len: LEN.so, runs: 0 }; }
    else r = { kind: swung ? "swing" : "strike", text: s.sw >= 0 ? (s.sk ? "크게 헛스윙!" : "헛스윙!") : swung ? "번트 헛손질!" : "스트라이크!", len: LEN.strike, runs: 0 };
  } else {
    s.balls++; gain(s, bi, 0.06);
    if (s.balls >= 4) { const pl = play(s, "walk"); newBatter(s); s.run = -1; r = { kind: "walk", text: pl.text, len: LEN.walk + (pl.runs ? 20 : 0), runs: pl.runs }; }
    else r = { kind: "ball", text: "볼", len: LEN.ball, runs: 0 };
  }
  if (s.run >= 0 && s.outs < 3) duel(s, { k: "steal", call: r.text, so });
  else setRes(s, r);
}

function nextPitch(s) {
  Object.assign(s, { ph: 0, tm: 0, tl: AIM_T, tg: { x: PX, y: 360 }, sw: -1, sk: 0, lift: 0, cg: 0, pw: 0, bt: 0, be: 0, ld: 0, run: -1, rq: 0, du: null });
  if (s.pt === MAGIC && s.gz[s.top ? 1 : 0] < 1) s.pt = 0;
}

function afterPlay(s) {
  const lead = s.score[1] - s.score[0];
  if (!s.top && s.inn >= s.innings && lead > 0) { s.over = { w: 1, t: 0 }; return; }      // 끝내기
  if (s.outs < 3) { nextPitch(s); return; }
  if (s.top) {
    if (s.inn >= s.innings && lead > 0) { s.over = { w: 1, t: 0 }; return; }            // 마지막 회 말은 안 해도 된다
    s.top = false;
  } else {
    if (s.inn >= s.innings && lead !== 0) { s.over = { w: lead > 0 ? 1 : 0, t: 0 }; return; }
    if (s.inn >= s.innings + 3) { s.over = { w: -1, t: 0 }; return; }                    // 연장 3회까지 비기면 무승부
    s.inn++; s.top = true;
  }
  s.outs = 0; s.bases = [0, s.inn > s.innings ? 1 : 0, 0]; newBatter(s);      // 연장은 2루에 주자를 두고 시작(승부치기)
  nextPitch(s); s.ph = 3; s.ch++;
}

// 던지기: 누른 만큼 힘이 붙는다
function throwPitch(s, pi) {
  const q = s.cg;
  s.pw = q >= CG0 && q <= CG1 ? 1 : 0;
  if (q > CG1) { s.tg.x = clamp(s.tg.x + (Math.random() - 0.5) * 90, TX0, TX1); s.tg.y = clamp(s.tg.y + (Math.random() - 0.5) * 90, TY0, TY1); ev(s, 10); }      // 힘이 너무 들어갔다
  if (s.pt === MAGIC) { if (s.gz[pi] >= 1) { s.gz[pi] = 0; ev(s, 9); } else s.pt = 0; } else if (s.pw) ev(s, 8);
  const P = PITCHES[s.pt];
  s.ph = 1; s.tm = 0; s.sw = -1; s.sk = 0; s.cg = 0; s.be = 0;
  s.kmh = Math.round((P.kmh[0] + Math.random() * (P.kmh[1] - P.kmh[0])) * (s.pw ? 1.07 : 1)); s.pc++;
  const f = s.ld > 0 ? stealer(s) : -1;
  s.run = f; s.rq = f >= 0 ? Math.round(Math.min(1, s.ld / LEAD) * 100) / 100 : 0; s.ld = 0;
}

function step(s, masks) {
  s.tick++;
  if (s.over) { s.over.t++; return; }
  if (s.tick < START) return;
  const bi = s.top ? 0 : 1, pi = 1 - bi, mb = masks[bi] | 0, mp = masks[pi] | 0;
  const aB = mb & A && !s.pa[bi], aP = mp & A && !s.pa[pi], bP = mp & B && !s.pb[pi], cB = mb & C && !s.pd[bi], cP = mp & C && !s.pd[pi];
  s.pa[bi] = mb & A ? 1 : 0; s.pa[pi] = mp & A ? 1 : 0; s.pb[bi] = mb & B ? 1 : 0; s.pb[pi] = mp & B ? 1 : 0; s.pd[bi] = mb & C ? 1 : 0; s.pd[pi] = mp & C ? 1 : 0;
  if (s.ph <= 1 && s.sw < 0) {                          // 타자: 방망이 위치와 번트 자세(누르고 있는 동안)
    if (mb & L) s.bx -= 4;
    if (mb & R) s.bx += 4;
    s.bx = clamp(s.bx, ZX0 - 30, ZX1 + 30);
    if (mb & B && !(s.ph === 1 && s.tm >= pitchOf(s).dur)) { if (!s.bt && s.ph === 1) s.be = s.tm; s.bt = Math.min(99, s.bt + 1); } else s.bt = 0;
  }
  if (s.ph === 0) {                                     // 투수: 겨누고 구종 고르고 던지기
    if (mp & L) s.tg.x -= 3.2;
    if (mp & R) s.tg.x += 3.2;
    if (mp & U) s.tg.y -= 3.2;
    if (mp & D) s.tg.y += 3.2;
    s.tg.x = clamp(s.tg.x, TX0, TX1); s.tg.y = clamp(s.tg.y, TY0, TY1);
    if (bP && !s.cg) { s.pt = (s.pt + 1) % (s.gz[pi] >= 1 ? PITCHES.length : MAGIC); s.ptc++; }
    if (cB && stealer(s) >= 0) { s.ld = s.ld ? 0 : 1; ev(s, s.ld ? 1 : 2); }      // 도루 준비 / 돌아오기
    else if (s.ld > 0 && s.ld < LEAD) s.ld++;
    if (cP && !s.cg && s.pk < PICKS && stealer(s) >= 0) { s.pk++; s.ph = 5; s.tm = 0; ev(s, 3); return; }
    if (aP) s.cg = 1; else if (s.cg && mp & A) s.cg++;
    if ((s.cg && !(mp & A)) || s.cg >= CG_MAX || --s.tl <= 0) throwPitch(s, pi);
  } else if (s.ph === 1) {                              // 공이 날아오는 중
    const P = pitchOf(s);
    s.tm++;
    if ((aB || (cB && s.gz[bi] >= 1)) && s.sw < 0 && s.tm > 6) {
      s.sw = s.tm; s.sk = aB ? 0 : 1; s.bt = 0; s.lift = (mb & U ? 1 : 0) - (mb & D ? 1 : 0); s.swc++;
      if (s.sk) { s.gz[bi] = 0; ev(s, 5); }
    }
    if (s.sw >= 0 && s.tm === s.sw + swingLag(s)) { const r = contact(s, P); if (r) { resolveHit(s, r); return; } }
    if (s.sw < 0 && s.bt > 0 && s.tm === P.dur) { if (!resolveBunt(s, P)) resolveNoContact(s); return; }
    if (s.tm >= P.dur + 12) resolveNoContact(s);
  } else if (s.ph === 2) {
    if (++s.tm >= s.res.len) afterPlay(s);
  } else if (s.ph === 4) {                              // 고리 승부: 한 번씩만 누를 수 있다
    const u = s.du; s.tm++;
    if (s.tm > 8) { if (aP && u.d < 0) u.d = s.tm; if (aB && u.b < 0) u.b = s.tm; }
    if (s.tm >= u.T + DU_OK + 2) endDuel(s);
  } else if (s.ph === 5) {                              // 견제구: 도루 준비 중이던 주자는 공이 닿기 전에 돌아와야 산다
    s.tm++;
    if (cB && s.ld > 0 && s.tm <= PICK_T - 6 - s.ld / 6) { s.ld = 0; ev(s, 2); }
    if (s.tm < PICK_T) return;
    if (s.ld > 0) { s.bases[stealer(s)] = 0; s.outs++; s.ld = 0; gain(s, pi, 0.2); setRes(s, { kind: "picked", text: "견제 아웃!", len: LEN.picked, runs: 0, pre: 1 }); }
    else { s.ph = 0; s.tm = 0; ev(s, 4); }
  } else if (++s.tm >= 100) { s.ph = 0; s.tm = 0; }      // 공수 교대
}

// ── 봇 ──
// duel·dErr: 고리 승부에 끼어들 확률과 오차, steal·ret·pick: 도루·귀루·견제, bunt·pow·magic: 번트·한 방 스윙·꼬부랑 공, cg·cErr: 강속구 노리기와 오차
const BOTS = {
  easy: { read: 0.7, err: 42, tErr: 10, swingZ: 0.58, chase: 0.48, zone: 0.56, mix: 0.3, duel: 0.2, dErr: 16, steal: 0.05, ret: 0.4, pick: 0.1, bunt: 0.04, pow: 0.12, magic: 0.05, cg: 0.08, cErr: 12 },
  normal: { read: 0.5, err: 26, tErr: 7, swingZ: 0.72, chase: 0.34, zone: 0.62, mix: 0.5, duel: 0.42, dErr: 14, steal: 0.12, ret: 0.7, pick: 0.35, bunt: 0.12, pow: 0.45, magic: 0.25, cg: 0.2, cErr: 8 },
  hard: { read: 0.32, err: 12, tErr: 3.5, swingZ: 0.85, chase: 0.2, zone: 0.66, mix: 0.75, duel: 0.88, dErr: 10, steal: 0.2, ret: 0.9, pick: 0.6, bunt: 0.12, pow: 0.9, magic: 0.55, cg: 0.5, cErr: 5 },
};

function bot(s, i, mem, level) {
  if (s.over || s.tick < START) return 0;
  const cfg = BOTS[level] || BOTS.normal, bi = s.top ? 0 : 1, pid = s.pc + "/" + s.ch + "/" + s.rc;
  let m = 0;
  if (s.ph === 4) {                                     // 고리 승부: 겹치는 순간을 노려 누른다
    if (mem.did !== s.ec) { mem.did = s.ec; mem.da = Math.random() < cfg.duel ? s.du.T + Math.round((Math.random() - 0.5) * 2 * cfg.dErr) : 999; }
    return s.tm >= mem.da ? A : 0;
  }
  if (s.ph === 5) {                                     // 견제가 오면 돌아온다
    if (mem.kid !== s.ec) { if (s.tm < 3) { mem.kid = s.ec; mem.ra = Math.random() < cfg.ret ? 12 + Math.random() * 14 : 999; } else return 0; }
    return i === bi && s.ld > 0 && s.tm >= mem.ra ? C : 0;
  }
  if (i !== bi) {                                       // 투수
    if (s.ph !== 0) return 0;
    if (mem.pid !== pid) {
      mem.pid = pid; mem.w = 35 + Math.random() * 55;
      const full = s.gz[i] >= 1, n = full ? PITCHES.length : MAGIC, type = full && Math.random() < cfg.magic ? MAGIC : Math.random() < cfg.mix ? 1 + ((Math.random() * 3) | 0) : 0;
      mem.cycles = (type - s.pt + n) % n; mem.lid = 0;
      mem.cq = Math.random() < cfg.cg ? Math.round((CG0 + CG1) / 2 + (Math.random() - 0.5) * 2 * cfg.cErr) : 1;
      if (Math.random() < cfg.zone) { mem.tx = ZX0 + 8 + Math.random() * (ZX1 - ZX0 - 16); mem.ty = ZY0 + 8 + Math.random() * (ZY1 - ZY0 - 16); }
      else { const side = Math.random(); mem.tx = side < 0.5 ? (Math.random() < 0.5 ? ZX0 - 18 - Math.random() * 30 : ZX1 + 18 + Math.random() * 30) : ZX0 + Math.random() * (ZX1 - ZX0); mem.ty = side >= 0.5 ? (Math.random() < 0.5 ? ZY0 - 16 - Math.random() * 26 : ZY1 + 16 + Math.random() * 26) : ZY0 + Math.random() * (ZY1 - ZY0); }
    }
    mem.ty = Math.max(TY0, Math.min(TY1, mem.ty)); mem.tx = Math.max(TX0, Math.min(TX1, mem.tx));
    if (s.cg) return s.cg < mem.cq ? A : 0;
    if (!s.ld) mem.lid = 0;
    else if (!mem.lid) { mem.lid = 1; mem.pa = Math.random() < cfg.pick ? 18 + Math.random() * 25 : 999; }      // 주자가 리드하면 견제할지 정한다
    if (s.ld > mem.pa && s.ld && s.pk < PICKS) { mem.pa = 999; return C; }
    if (mem.cycles > 0) { if (s.tick % 6 === 0) { mem.cycles--; return B; } return 0; }
    if (mem.tx > s.tg.x + 3) m |= R; else if (mem.tx < s.tg.x - 3) m |= L;
    if (mem.ty > s.tg.y + 3) m |= D; else if (mem.ty < s.tg.y - 3) m |= U;
    if (--mem.w <= 0 && !m) return A;
    return m;
  }
  if (s.ph === 0) {                                     // 타자: 기다리는 동안 방망이를 가운데로
    if (mem.hid !== pid) {
      mem.hid = pid; mem.hold = PX + (Math.random() - 0.5) * 24;
      mem.go = stealer(s) >= 0 && Math.random() < cfg.steal * (s.outs === 2 ? 0.6 : 1) ? 10 + Math.random() * 30 : 0;
      mem.bu = s.outs < 2 && s.strikes < 2 && (s.bases[0] || s.bases[1]) && Math.random() < cfg.bunt ? 1 : 0;      // 보내기 번트
    }
    if (mem.go > 0 && --mem.go <= 0 && !s.ld) return C;
    if (mem.hold > s.bx + 3) m |= R; else if (mem.hold < s.bx - 3) m |= L;
    return m;
  }
  if (s.ph === 1) {
    const P = pitchOf(s), p = s.tm / P.dur, wild = s.pt === MAGIC ? 1.8 : s.pw ? 1.25 : 1;
    if (mem.bid !== pid) { mem.bid = pid; mem.decided = false; }
    if (!mem.decided && p >= cfg.read) {
      mem.decided = true;
      mem.swing = Math.random() < (inZone(s.tg.x, s.tg.y) ? cfg.swingZ : cfg.chase);
      mem.pow = s.gz[i] >= 1 && s.strikes < 2 && Math.random() < cfg.pow ? 1 : 0;      // 한 방 스윙은 여유 있을 때만
      mem.px = s.tg.x + (Math.random() - 0.5) * 2 * cfg.err * wild;
      mem.at = P.dur - (mem.pow ? POW_LAG : SWING_LAG) + Math.round((Math.random() - 0.5) * 2 * cfg.tErr * wild);
      if (s.pt === 3 && Math.random() < (level === "hard" ? 0.15 : 0.4)) mem.at -= 5 + Math.random() * 6;      // 체인지업에 속는다
      mem.lift = Math.random() < 0.4 ? U : Math.random() < 0.4 ? D : 0;
    }
    if (mem.decided) {
      if (mem.px > s.bx + 3) m |= R; else if (mem.px < s.bx - 3) m |= L;
      if (mem.bu) { if (inZone(s.tg.x, s.tg.y) || level === "easy") m |= B; }
      else if (mem.swing && s.sw < 0 && s.tm >= mem.at) m |= (mem.pow ? C : A) | mem.lift;
    }
  }
  return m;
}

// ── 그리기 ──
function ballPos(v) {
  return ballAt(v, v.tm / pitchOf(v).dur);
}
function ballAt(v, p) {
  const P = pitchOf(v), d = depth(p);
  const x = REL[0] + (v.tg.x - REL[0]) * d + P.brk * 4 * d * (1 - d) + (P.wig ? Math.sin(p * 9.42) * P.wig * 4 * d * (1 - d) * (p < 1 ? 1 : 0) : 0);
  const y = REL[1] + (v.tg.y - REL[1]) * d + P.rise * 4 * d * (1 - d);
  return { x, y, r: 3 + 10 * Math.pow(clamp(d, 0, 1.1), 1.2), p };
}

function drawBall(ctx, x, y, r) {
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c9c2b8"; ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  if (r > 5) { ctx.strokeStyle = "#e8453c"; ctx.lineWidth = Math.max(1, r * 0.14); ctx.beginPath(); ctx.arc(x - r * 0.9, y, r * 0.75, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(x + r * 0.9, y, r * 0.75, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke(); }
}

const stage = lazy3d("./baseball3d.js?v=10");
// 방망이 각도: 휘두르는 중이면 돌아가고, 번트면 앞으로 눕혀 댄다
function batAng(v) {
  if (v.sw >= 0 && v.ph >= 1) return -2.3 + clamp((v.tm - v.sw + (v.ph !== 1 ? 20 : 0)) / (v.sk ? 14 : 9), 0, 1) * 3.4;
  return v.bt > 0 && (v.ph <= 1 || v.ph === 4) ? -0.35 : -2.3;
}
// 주자가 다음 베이스로 얼마나 갔나 (0~1). 도루 준비·뛰는 중·승부 중
function runnerAt(v) {
  const lead = 0.28;
  if (v.ld > 0 && (v.ph === 0 || v.ph === 5)) return { f: stealer(v), k: lead * Math.min(1, v.ld / LEAD) };
  if (v.run >= 0 && v.ph === 1) return { f: v.run, k: lead * v.rq + 0.35 * Math.min(1, v.tm / 50) };
  if (v.run >= 0 && v.ph === 4 && v.du) return { f: v.run, k: Math.min(1, lead * v.rq + 0.35 + 0.65 * (v.tm / (v.du.T + 8))) };
  return { f: -1, k: 0 };
}
function drawPitchView(ctx, v, env) {
  const st = STADIUMS[v.th | 0] || STADIUMS[0], bi = v.top ? 0 : 1, pi = 1 - bi;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 620, H); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, st.sky[0]); g.addColorStop(1, st.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 620, 140);
  if (st.night) { ctx.fillStyle = "rgba(255,255,255,.8)"; for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.arc((i * 137) % 620, (i * 41) % 60, 1.2, 0, 7); ctx.fill(); } }
  for (const x of [60, 560]) { ctx.fillStyle = "#2b2d6e"; ctx.fillRect(x - 3, 14, 6, 60); ctx.fillStyle = st.night ? "#fff8d0" : "#fffdf0"; rr(ctx, x - 22, 8, 44, 16, 4); ctx.fill(); }
  ctx.fillStyle = st.stand; ctx.fillRect(0, 62, 620, 66);
  const crowd = ["#ff9db5", "#ffc93c", "#8ecbff", "#9bd88a", "#fff", "#c3a6ff"];
  for (let r2 = 0; r2 < 4; r2++) for (let x = 6 + (r2 % 2) * 7; x < 620; x += 14) { ctx.fillStyle = crowd[(x * 7 + r2 * 3) % crowd.length]; ctx.beginPath(); ctx.arc(x, 72 + r2 * 15 + Math.sin(env.t * 4 + x) * (v.ph === 2 && HIT[v.res && v.res.kind] ? 2.5 : 0.4), 4.2, 0, 7); ctx.fill(); }
  ctx.fillStyle = "#2b2d6e"; ctx.fillRect(0, 124, 620, 8);
  let g3 = false;
  const m3 = stage.get();
  if (m3) {
    try {
      const wind3 = v.ph === 1 && v.tm < 10 ? Math.sin((v.tm / 10) * Math.PI) : 0;
      const ang3 = batAng(v), hot = v.ph === 0 && v.cg > CG_TAP ? (v.cg > CG1 ? 3 : v.cg >= CG0 ? 2 : 1) : v.ph === 1 && v.pt === MAGIC ? 4 : v.ph === 1 && v.pw ? 2 : 0;
      const u3 = v.du && v.du.k !== "steal" ? v.du : v.ph === 2 && v.res && v.res.pre && v.res.dist ? v.res : null;
      const cv = m3.render({ t: env.t, touch: env.touch, thi: v.th | 0, st, looks: [parseLook(v.seats[pi].look, pi), parseLook(v.seats[bi].look, bi)], wind: v.ph === 0 && v.cg > CG_TAP ? Math.min(1, (v.cg - CG_TAP) / 20) : v.ph === 5 && v.tm < 12 ? Math.sin((v.tm / 12) * Math.PI) : wind3, ang: ang3,
        bunt: v.bt > 0 && v.sw < 0 && v.ph <= 1 ? 1 : 0, hot, gold: (v.sk && v.sw >= 0 && v.ph >= 1) || (v.gz[bi] >= 1 && v.ph <= 1) ? 1 : 0,
        hit: u3 ? { ang: u3.ang, k: v.ph === 4 ? v.tm / v.du.T : 1, dist: u3.dist } : null, great: v.ph === 2 && v.res && v.res.kind === "great" ? 1 : 0 });
      const k = cv.width / W;
      ctx.drawImage(cv, 170 * k, 132 * k, 620 * k, (H - 132) * k, 0, 132, 620, H - 132);
      g3 = true;
    } catch { stage.fail(); }
  }
  if (!g3) {
  ctx.fillStyle = st.grass; ctx.fillRect(0, 132, 620, H);
  ctx.fillStyle = st.grass2; for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(310, 600); ctx.lineTo(k * 100 - 40, 132); ctx.lineTo(k * 100 + 10, 132); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = st.dirt; ctx.beginPath(); ctx.moveTo(310, 150); ctx.lineTo(590, 340); ctx.lineTo(310, 560); ctx.lineTo(30, 340); ctx.closePath(); ctx.fill();
  ctx.fillStyle = st.grass; ctx.beginPath(); ctx.moveTo(310, 222); ctx.lineTo(470, 330); ctx.lineTo(310, 452); ctx.lineTo(150, 330); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(310, 482); ctx.lineTo(-30, 230); ctx.moveTo(310, 482); ctx.lineTo(650, 230); ctx.stroke();
  for (const [bx, by] of [[470, 330], [310, 222], [150, 330]]) { ctx.fillStyle = "#fff"; ctx.save(); ctx.translate(bx, by); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore(); }
  // 마운드와 투수
  ctx.fillStyle = st.dirt; ctx.beginPath(); ctx.ellipse(310, 196, 50, 15, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillRect(296, 193, 28, 4);
  const wind = v.ph === 1 && v.tm < 10 ? Math.sin((v.tm / 10) * Math.PI) : 0;
  drawMochi(ctx, 310, 168 - wind * 8, 22, parseLook(v.seats[pi].look, pi), { sq: -wind * 0.15, open: wind > 0.3 });
  ctx.strokeStyle = SEAT_DARK[pi]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(310, 168 - wind * 8, 24, 0, 7); ctx.stroke();
  }
  label(ctx, v.seats[pi].name + " (투수)", 310, 136, 13, "#fff", "rgba(43,45,110,.85)");
  if (v.ph >= 1 && v.ph !== 3 && v.ph !== 5 && v.kmh) label(ctx, `${v.pw ? "강속 " : ""}${PITCHES[v.pt].name} ${v.kmh}km/h`, 400, 186, 14, v.pt === MAGIC ? "#7a4fd0" : v.pw ? "#e8453c" : "#2b2d6e", "rgba(255,255,255,.9)", "left");
  // 홈 플레이트와 스트라이크 존
  ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c9c2b8"; ctx.lineWidth = 2;
  if (!g3) { ctx.beginPath(); ctx.moveTo(284, 470); ctx.lineTo(336, 470); ctx.lineTo(336, 482); ctx.lineTo(310, 494); ctx.lineTo(284, 482); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 2.5; ctx.setLineDash([8, 6]); ctx.strokeRect(ZX0, ZY0, ZX1 - ZX0, ZY1 - ZY0); ctx.setLineDash([]);
  ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.lineWidth = 1.5;
  for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(ZX0 + ((ZX1 - ZX0) * k) / 3, ZY0); ctx.lineTo(ZX0 + ((ZX1 - ZX0) * k) / 3, ZY1); ctx.moveTo(ZX0, ZY0 + ((ZY1 - ZY0) * k) / 3); ctx.lineTo(ZX1, ZY0 + ((ZY1 - ZY0) * k) / 3); ctx.stroke(); }
  // 투수가 겨눈 곳 (투수에게만)
  if (v.ph === 0 && v.tick >= START && (env.me === pi || env.me < 0)) {
    const t = v.tg, pulse = 12 + Math.sin(env.t * 8) * 2;
    ctx.strokeStyle = SEAT_DARK[pi]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(t.x, t.y, pulse, 0, 7); ctx.moveTo(t.x - 20, t.y); ctx.lineTo(t.x + 20, t.y); ctx.moveTo(t.x, t.y - 20); ctx.lineTo(t.x, t.y + 20); ctx.stroke();
    label(ctx, PITCHES[v.pt].name, t.x, t.y - 26, 15, SEAT_DARK[pi], "#fff");
    if (v.cg > 4) {      // 던지는 힘: 금색 칸에서 떼면 강속구
      const w = 90, x0 = t.x - w / 2, y0 = t.y + 28, f = v.cg / CG_MAX, ok = v.cg >= CG0 && v.cg <= CG1;
      ctx.fillStyle = "rgba(43,45,110,.85)"; rr(ctx, x0 - 3, y0 - 3, w + 6, 16, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,210,60,.4)"; ctx.fillRect(x0 + (CG0 / CG_MAX) * w, y0, ((CG1 - CG0) / CG_MAX) * w, 10);
      ctx.fillStyle = ok ? "#ffd23c" : v.cg > CG1 ? "#ff5d73" : "#7ddc7a"; ctx.fillRect(x0, y0, w * f, 10);
      label(ctx, ok ? "지금 떼면 강속구!" : v.cg > CG1 ? "힘이 너무 들어갔어요" : "힘 모으는 중", t.x, y0 + 27, 13, "#fff", "rgba(43,45,110,.85)");
    }
  }
  // 꼬부랑 공은 날아오는 길을 처음에 잠깐 보여 준다
  if (v.ph === 1 && v.pt === MAGIC && v.tm < 20) {
    ctx.fillStyle = "#b79cff"; ctx.globalAlpha = v.tm < 12 ? 0.85 : (20 - v.tm) / 10;
    for (let k = 1; k <= 14; k++) { const q = ballAt(v, k / 14); ctx.beginPath(); ctx.arc(q.x, q.y, 2 + k * 0.28, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  // 견제구
  if (v.ph === 5) { const f = clamp((v.tm - 10) / (PICK_T - 10), 0, 1), second = stealer(v) === 1; if (f > 0) drawBall(ctx, 310 + (second ? 0 : 320 * f), 170 - (second ? 90 * f : 30 * Math.sin(f * 3.14)), 6); label(ctx, "견제!", 310, 262, 40, SEAT_DARK[pi], "#fff"); }
  // 공
  if (v.ph === 1) {
    const b = ballPos(v);
    if (v.pt === MAGIC || v.pw) for (let k = 3; k >= 1; k--) { const q = ballAt(v, Math.max(0, b.p - k * 0.05)); ctx.globalAlpha = 0.45 - k * 0.1; ctx.fillStyle = v.pt === MAGIC ? "#b79cff" : "#ff8a3c"; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    if (b.p <= 1.02) { ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.beginPath(); ctx.ellipse(b.x, 200 + (480 - 200) * depth(b.p), b.r, b.r * 0.35, 0, 0, 7); ctx.fill(); drawBall(ctx, b.x, b.y, b.r); }
    else { ctx.fillStyle = "#8a5a3c"; ctx.beginPath(); ctx.arc(v.tg.x, v.tg.y, 16, 0, 7); ctx.fill(); drawBall(ctx, v.tg.x, v.tg.y, 9); }
  } else if (v.ph === 2 && v.res) {
    const rs = v.res, k = v.tm / 40;
    if (rs.pre) { /* 공은 고리 승부 때 이미 날아갔다 */ }
    else if (rs.contact) {
      const up = Math.min(1, k), x = PX + Math.sin((rs.ang * Math.PI) / 180) * up * (rs.kind === "foul" ? 420 : 300), y = 400 - up * (rs.air ? 330 : 120) + (rs.air ? 0 : up * 60);
      if (up < 1) drawBall(ctx, x, y, Math.max(2, 12 - up * 10));
    } else if (rs.kind !== "walk" || v.tm < 30) { ctx.fillStyle = "#8a5a3c"; ctx.beginPath(); ctx.arc(v.tg.x, v.tg.y, 16, 0, 7); ctx.fill(); drawBall(ctx, v.tg.x, v.tg.y, 9); }
  }
  // 타자
  const bl = parseLook(v.seats[bi].look, bi), hx = 238, hy = 402;
  const ang = batAng(v), gold = v.gz[bi] >= 1 || (v.sk && v.sw >= 0);
  if (!g3) {
  ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(214, 446, 32, 9, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
  ctx.fillStyle = gold ? "#ffc93c" : "#c98a4a"; ctx.strokeStyle = "#8a5a3c"; ctx.lineWidth = 2.5; rr(ctx, 0, -5, 96, 10, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#2b2d6e"; ctx.fillRect(0, -5, 14, 10);
  ctx.restore();
  drawMochi(ctx, 214, 412, 32, bl, { ang: -0.6, open: v.sw >= 0 && v.ph >= 1 });
  ctx.strokeStyle = SEAT_DARK[bi]; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(214, 412, 34, 0, 7); ctx.stroke();
  }
  // 방망이로 맞힐 위치
  if (v.ph <= 1 && v.tick >= START) {
    if (v.gz[bi] >= 1 || v.sk) { ctx.strokeStyle = "#ffc93c"; ctx.lineWidth = 9; ctx.globalAlpha = 0.6 + Math.sin(env.t * 9) * 0.25; ctx.beginPath(); ctx.moveTo(v.bx - POW_W, ZY1 + 24); ctx.lineTo(v.bx + POW_W, ZY1 + 24); ctx.stroke(); ctx.globalAlpha = 1; }      // 한 방 스윙이 닿는 넓이
    ctx.strokeStyle = SEAT_DARK[bi]; ctx.lineWidth = 4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(v.bx - BAT_W, ZY1 + 24); ctx.lineTo(v.bx + BAT_W, ZY1 + 24); ctx.moveTo(v.bx - BAT_W, ZY1 + 16); ctx.lineTo(v.bx - BAT_W, ZY1 + 32); ctx.moveTo(v.bx + BAT_W, ZY1 + 16); ctx.lineTo(v.bx + BAT_W, ZY1 + 32); ctx.stroke();
    ctx.fillStyle = SEAT_DARK[bi]; ctx.beginPath(); ctx.moveTo(v.bx - 6, ZY1 + 12); ctx.lineTo(v.bx + 6, ZY1 + 12); ctx.lineTo(v.bx, ZY1 + 20); ctx.fill();
  }
  label(ctx, v.seats[bi].name + " (타자)", 214, 470, 13, "#fff", "rgba(43,45,110,.85)");
  const say = v.ph === 1 && v.sk && v.sw >= 0 ? "한 방 스윙!" : v.ph <= 1 && v.bt > 0 && v.sw < 0 ? "번트 자세" : "";
  if (say) label(ctx, say, 214, 356, v.sk ? 26 : 17, v.sk ? "#ffc93c" : "#fff", "#2b2d6e");
  if (v.ld > 0 && v.ph === 0) label(ctx, "주자가 뛸 준비를 해요!", 470, 236, 17, "#ffd23c", "#2b2d6e");
  else if (v.run >= 0 && v.ph === 1) label(ctx, "뛴다!", 500, 236, 24, "#ff5d73", "#fff");
  if (v.ph === 4 && v.du) drawDuel(ctx, v, env, bi, pi);
  // 결과 글
  if (v.ph === 2 && v.res) {
    const rs = v.res, pop = Math.min(1, v.tm / 8), big = rs.kind === "hr";
    if (big) {      // 홈런 불꽃
      for (let k2 = 0; k2 < 5; k2++) {
        const t2 = (v.tm - k2 * 18) / 40;
        if (t2 < 0 || t2 > 1) continue;
        const cx = 80 + ((k2 * 131) % 460), cy = 40 + ((k2 * 53) % 70), cols = ["#ff5d73", "#ffc93c", "#7cc6fe", "#8ed081", "#fff"];
        ctx.globalAlpha = 1 - t2;
        for (let a = 0; a < 12; a++) { const an = (a / 12) * 6.283; ctx.fillStyle = cols[(a + k2) % 5]; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * t2 * 46, cy + Math.sin(an) * t2 * 46, 3.5, 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;
      }
    }
    const col = rs.kind === "great" ? "#2f7fe0" : HIT[rs.kind] ? (big ? "#ffc93c" : "#ff5d73") : rs.kind === "ball" || rs.kind === "walk" ? "#2f9e5a" : "#2b2d6e";
    label(ctx, rs.text, 310, 268, (big ? 64 : 46) * (0.6 + pop * 0.4), col, "#fff");
    if (rs.runs) label(ctx, `+${rs.runs}점!`, 310, 310, 26, "#ff5d73", "#fff");
  }
  if (v.ph === 3) { ctx.fillStyle = "rgba(43,45,110,.7)"; ctx.fillRect(0, 230, 620, 70); label(ctx, `${v.inn > v.innings ? "연장" : "공수 교대!"} ${v.inn}회 ${v.top ? "초" : "말"}`, 310, 278, 36, "#fff", null); if (v.inn > v.innings) label(ctx, "2루에 주자를 두고 시작해요", 310, 324, 18, "#ffd23c", "#2b2d6e"); }
  ctx.restore();
}

// 고리 승부: 줄어드는 고리가 가운데 고리와 겹칠 때 누른다
function drawDuel(ctx, v, env, bi, pi) {
  const u = v.du, x = 310, y = 330, R0 = 30, left = u.T - v.tm, r = R0 + Math.max(-10, left) * 2.6, ok = Math.abs(left) <= DU_OK;
  if (u.k !== "steal") {      // 날아가는 공
    const f = Math.min(1, v.tm / u.T), bx = PX + Math.sin((u.ang * Math.PI) / 180) * f * 300, by = 400 - f * (u.air ? 250 : 190) - (u.air ? Math.sin(f * Math.PI) * 60 : 0);
    drawBall(ctx, bx, by, Math.max(4, 12 - f * 7));
  }
  ctx.fillStyle = "rgba(43,45,110,.45)"; ctx.beginPath(); ctx.arc(x, y, R0 + 10, 0, 7); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(x, y, R0, 0, 7); ctx.stroke();
  ctx.strokeStyle = ok ? "#ffd23c" : "#ff8a3c"; ctx.lineWidth = ok ? 8 : 5; ctx.beginPath(); ctx.arc(x, y, Math.max(4, r), 0, 7); ctx.stroke();
  if (ok) label(ctx, "지금!", x, y + 8, 22, "#ffd23c", "#2b2d6e");
  label(ctx, STAKE[u.k], x, 214, 34, "#ffd23c", "#2b2d6e");
  if (u.call) label(ctx, u.call, x, 244, 18, "#fff", "#2b2d6e");
  const side = (who, tx, txt, hit) => {
    label(ctx, v.seats[who].name, tx, 312, 15, "#fff", "rgba(43,45,110,.85)");
    const d = hit < 0 ? 99 : Math.abs(hit - u.T);
    label(ctx, hit < 0 ? txt : d <= DU_PERF ? "딱 맞음!" : d <= DU_OK ? "좋아요!" : hit < u.T ? "빨랐어요" : "늦었어요", tx, 340, 20, hit < 0 ? SEAT_TINT[who] : d <= DU_OK ? "#7ddc7a" : "#d8dcf5", "#2b2d6e");
  };
  side(bi, 120, u.k === "steal" ? "미끄러지기" : "힘껏 뛰기", u.b); side(pi, 500, u.k === "steal" ? "던져 잡기" : "잡기", u.d);
}

// 지금 단추가 하는 일: [글자, 쓸 수 있나, 반짝일까]
function roleKeys(v, batter) {
  const bi = v.top ? 0 : 1, pi = 1 - bi, can = stealer(v) >= 0;
  if (v.ph === 4) return [[batter ? (v.du && v.du.k === "steal" ? "미끄러지기" : "뛰기") : v.du && v.du.k === "steal" ? "던져 잡기" : "잡기", 1, 1], ["", 0, 0], ["", 0, 0]];
  if (batter) {
    const full = v.gz[bi] >= 1;
    return [["치기", v.ph === 1, 0], ["번트(누른 채)", v.ph <= 1, 0],
      v.ph === 5 ? ["돌아오기!", v.ld > 0, v.ld > 0] : v.ph === 0 && can ? [v.ld ? "돌아오기" : "도루 준비", 1, 0] : full ? ["한 방 스윙!", v.ph === 1, 1] : ["도루", 0, 0]];
  }
  return [[v.cg > CG_TAP ? "떼면 던지기" : "던지기(꾹=강속)", v.ph === 0, 0], [v.gz[pi] >= 1 ? "구종 + 꼬부랑" : "구종", v.ph === 0, v.gz[pi] >= 1 && v.pt !== MAGIC], [`견제 ${PICKS - v.pk}번`, v.ph === 0 && can && v.pk < PICKS, v.ld > 0 && v.pk < PICKS]];
}
function drawKeys(ctx, v, env, batter, keys, y) {
  const ks = roleKeys(v, batter), cols = ["#ff5d73", "#ffc93c", "#b79cff"], w = 194;
  ks.forEach(([txt, on, hot], k) => {
    if (!txt) return;
    const x = 12 + k * (w + 7);
    ctx.globalAlpha = on ? 1 : 0.45;
    ctx.fillStyle = hot && Math.sin(env.t * 9) > 0 ? "#fff3b0" : "rgba(255,253,246,.94)"; rr(ctx, x, y, w, 25, 10); ctx.fill();
    ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = cols[k]; rr(ctx, x + 2, y + 2, 62, 21, 8); ctx.fill();
    label(ctx, keys[k], x + 33, y + 18, 13, k ? "#2b2d6e" : "#fff", null);
    label(ctx, txt, x + 128, y + 18, txt.length > 8 ? 13 : 15, "#2b2d6e", null);
    ctx.globalAlpha = 1;
  });
}

function drawPanel(ctx, v, env) {
  const X = 632, bi = v.top ? 0 : 1;
  ctx.fillStyle = "#fffdf6"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 3; rr(ctx, X, 8, W - X - 8, H - 16, 16); ctx.fill(); ctx.stroke();
  // 점수판
  const cols = Math.max(v.innings, v.inn), nameW = 74, totW = 34, cw = Math.min(26, (W - X - 28 - nameW - totW) / cols), y0 = 22;
  ctx.fillStyle = "#2b2d6e"; rr(ctx, X + 10, y0, W - X - 28, 92, 10); ctx.fill();
  for (let c = 0; c < cols; c++) {
    const x = X + 14 + nameW + c * cw + cw / 2, on = c === v.inn - 1;
    label(ctx, String(c + 1), x, y0 + 20, 12, on ? "#ffc93c" : "rgba(255,255,255,.6)", null);
    for (let t = 0; t < 2; t++) { const r2 = v.line[t][c]; const shown = r2 != null || (c < v.inn - 1) || (c === v.inn - 1 && (t === 0 || !v.top)); label(ctx, shown ? String(r2 || 0) : "", x, y0 + 50 + t * 28, 15, "#fff", null); }
  }
  label(ctx, "점", X + W - X - 32, y0 + 20, 12, "#ffc93c", null);
  for (let t = 0; t < 2; t++) {
    const name = v.seats[t].name, y = y0 + 50 + t * 28;
    ctx.fillStyle = SEAT_TINT[t]; ctx.beginPath(); ctx.arc(X + 22, y - 5, 6, 0, 7); ctx.fill();
    label(ctx, name.length > 4 ? name.slice(0, 4) + "…" : name, X + 32, y, 14, t === bi ? "#ffc93c" : "#fff", null, "left");
    label(ctx, String(v.score[t]), X + W - X - 32, y, 18, "#ffc93c", null);
  }
  // 회·카운트
  label(ctx, `${v.inn}회 ${v.top ? "초 ▲" : "말 ▼"}`, X + 16, 146, 22, "#2b2d6e", null, "left");
  label(ctx, v.inn > v.innings ? "연장전" : `${v.innings}회 경기`, X + W - X - 22, 146, 13, "#6b6480", null, "right");
  const lights = [["B", v.balls, 3, "#2f9e5a"], ["S", v.strikes, 2, "#ffc93c"], ["O", v.outs, 2, "#ff5d73"]];
  lights.forEach(([nm, n, max, col], k) => {
    const y = 174 + k * 24;
    label(ctx, nm, X + 22, y + 6, 15, "#2b2d6e", null);
    for (let j = 0; j < max; j++) { ctx.fillStyle = j < n ? col : "rgba(43,45,110,.15)"; ctx.beginPath(); ctx.arc(X + 44 + j * 20, y, 7, 0, 7); ctx.fill(); }
  });
  // 기합 게이지: 칠 때는 한 방 스윙, 던질 때는 꼬부랑 공
  for (let t = 0; t < 2; t++) {
    const bat = t === bi, y = 172 + t * 26, k1 = v.seats[0].c === "k1", key = env.touch ? (bat ? "작전" : "구종") : k1 && t ? (bat ? ";" : ".") : bat ? "E" : "Q";
    ctx.fillStyle = SEAT_TINT[t]; ctx.beginPath(); ctx.arc(X + 132, y + 8, 5, 0, 7); ctx.fill();
    gauge(ctx, X + 144, y, 158, v.gz[t], bat ? "한 방 스윙" : "꼬부랑 공", env.me === t || (k1 && env.me < 0) ? key : "", env.t, SEAT_TINT[t]);
  }
  // 미니 야구장
  const hx = X + 160, hy = 500, rad = 150, sc = rad / 400;
  ctx.save(); ctx.beginPath(); ctx.rect(X + 4, 230, W - X - 16, 280); ctx.clip();
  ctx.fillStyle = "#5dbb63"; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.arc(hx, hy, rad, -Math.PI / 2 - Math.PI / 4, -Math.PI / 2 + Math.PI / 4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hx, hy, rad, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
  ctx.fillStyle = "#d9a46a"; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.arc(hx, hy, 62, -Math.PI * 0.75, -Math.PI * 0.25); ctx.closePath(); ctx.fill();
  const bd = 90 * sc, base = (k) => [hx + [1, 0, -1][k] * bd * 0.707, hy - [1, 2, 1][k] * bd * 0.707];
  ctx.fillStyle = "#5dbb63"; ctx.beginPath(); ctx.moveTo(hx, hy - 6); ctx.lineTo(base(0)[0] - 6, base(0)[1]); ctx.lineTo(base(1)[0], base(1)[1] + 6); ctx.lineTo(base(2)[0] + 6, base(2)[1]); ctx.closePath(); ctx.fill();
  const run = runnerAt(v);
  for (let k = 0; k < 3; k++) {
    const [x, y] = base(k), on = v.bases[k];
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = on ? "#ffc93c" : "#fff"; ctx.strokeStyle = "#2b2d6e"; ctx.lineWidth = 2.5; ctx.fillRect(-7, -7, 14, 14); ctx.strokeRect(-7, -7, 14, 14); ctx.restore();
    if (on) {
      let rx = x, ry = y;
      if (run.f === k) { const [nx, ny] = base(k + 1); rx += (nx - x) * run.k; ry += (ny - y) * run.k; ctx.strokeStyle = "#ff5d73"; ctx.lineWidth = 3; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(nx, ny); ctx.stroke(); ctx.setLineDash([]); }
      drawMochi(ctx, rx, ry - 14 - (run.f === k && v.ph ? Math.abs(Math.sin(env.t * 14)) * 4 : 0), run.f === k ? 11 : 9, parseLook(v.seats[bi].look, bi));
    }
  }
  if (v.ph === 5 && stealer(v) >= 0) { const [x, y] = base(stealer(v)), f = clamp((v.tm - 10) / (PICK_T - 10), 0, 1), my = hy - bd * 0.7; drawBall(ctx, hx + (x - hx) * f, my + (y - my) * f, 5); }
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.moveTo(hx - 6, hy - 4); ctx.lineTo(hx + 6, hy - 4); ctx.lineTo(hx + 6, hy + 2); ctx.lineTo(hx, hy + 7); ctx.lineTo(hx - 6, hy + 2); ctx.closePath(); ctx.fill();
  if ((v.ph === 2 && v.res && v.res.contact) || (v.ph === 4 && v.du && v.du.k !== "steal")) {      // 공이 날아간 길
    const rs = v.ph === 4 ? v.du : v.res, f = rs.pre ? 1 : Math.min(1, v.tm / (v.ph === 4 ? rs.T : 50)), an = (rs.ang * Math.PI) / 180, dist = rs.dist * sc * f;
    const x = hx + Math.sin(an) * dist, y = hy - Math.cos(an) * dist - (rs.air ? Math.sin(f * Math.PI) * 30 : 0);
    ctx.strokeStyle = "rgba(43,45,110,.35)"; ctx.setLineDash([3, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, hy);
    for (let k = 1; k <= 12; k++) { const ff = (f * k) / 12; ctx.lineTo(hx + Math.sin(an) * rs.dist * sc * ff, hy - Math.cos(an) * rs.dist * sc * ff - (rs.air ? Math.sin(ff * Math.PI) * 30 : 0)); }
    ctx.stroke(); ctx.setLineDash([]);
    drawBall(ctx, x, y, 5);
  }
  ctx.restore();
}

function draw(ctx, v, env) {
  ctx.fillStyle = "#fff4dc"; ctx.fillRect(0, 0, W, H);
  drawPitchView(ctx, v, env);
  drawPanel(ctx, v, env);
  const bi = v.top ? 0 : 1, pi = 1 - bi;
  if (v.tick < START) label(ctx, "플레이 볼!", 310, 290, 56, "#ff5d73", "#fff");
  else if (!v.over && env.me >= 0) {
    let tip = "";
    if (env.me === pi && v.ph === 0) tip = `${env.touch ? "방향 버튼으로" : "방향키로"} 겨누기 · 꾹 눌렀다 금색 칸에서 떼면 강속구`;
    if (env.me === bi && v.ph <= 1) tip = `${env.touch ? "◀▶" : "←→"} 방망이 위치 · 공이 들어올 때 치기! (${env.touch ? "▲ 띄우기 ▼ 굴리기" : "↑ 띄우기 ↓ 굴리기"})`;
    if (v.ph === 4) tip = `고리가 겹치는 순간 ${env.touch ? "[쾅]" : "스페이스"}!`;
    if (v.ph !== 2 && v.ph !== 3 && (env.me === bi || env.me === pi)) drawKeys(ctx, v, env, env.me === bi, env.touch ? ["쾅", "구종 번트", "작전"] : ["스페이스", "Q", "E"], H - 58);
    if (tip) label(ctx, tip, 310, H - 12, 15, "#fff", "rgba(43,45,110,.85)");
    if (env.me === pi && v.ph === 0) label(ctx, `${Math.ceil(v.tl / 60)}초`, 590, 160, 16, "#fff", "rgba(43,45,110,.85)", "right");
  }
  else if (!v.over && v.seats[0].c === "k1" && v.ph !== 2 && v.ph !== 3) {      // 한 키보드 2인: 위는 투수, 아래는 타자
    const K1 = ["F", "Q", "E"], K2 = ["Enter", ".", ";"];
    drawKeys(ctx, v, env, false, pi ? K2 : K1, 94); drawKeys(ctx, v, env, true, bi ? K2 : K1, H - 34);
  }
  if (v.over) {
    const w = v.over.w;
    ctx.fillStyle = "rgba(255,244,220,.55)"; ctx.fillRect(0, 0, 620, H);
    label(ctx, w < 0 ? "무승부!" : w === env.me ? "이겼다!" : `${v.seats[w].name} 승리!`, 310, 260, 64, "#ffc93c", "#2b2d6e");
    label(ctx, `${v.score[0]} : ${v.score[1]}`, 310, 312, 34, "#2b2d6e", "#fff");
  }
}

function fx(v, m, snd, me) {
  if (m.pc == null) Object.assign(m, { pc: v.pc, ptc: v.ptc, swc: v.swc, rc: v.rc, ch: v.ch, ec: v.ec, dg: 0, st: 0, ov: !!v.over });
  if (!m.st && v.tick >= START) { m.st = 1; snd.whistle(); }
  if (v.pc !== m.pc) { m.pc = v.pc; snd.whoosh(1.1); }
  if (v.ptc !== m.ptc) { m.ptc = v.ptc; snd.pop(); }
  if (v.swc !== m.swc) { m.swc = v.swc; snd.whoosh(0.9); }
  if (v.ec !== m.ec) {
    m.ec = v.ec;
    if (v.en === 1) snd(520, 0.08, "square", 0.05, 200); else if (v.en === 2) snd(420, 0.08, "square", 0.04, -120);
    else if (v.en === 3) snd.whoosh(1.4); else if (v.en === 4) { snd.thud(0.7); snd.pop(); }
    else if (v.en === 5) { snd.whoosh(1.8); snd.sparkle(); } else if (v.en === 6) { snd.clack(2); snd.thud(0.6); }
    else if (v.en === 7) { snd.thud(0.8); snd.whoosh(1.3); } else if (v.en === 8) { snd.whoosh(1.8); snd(900, 0.2, "sawtooth", 0.05, -500); }
    else if (v.en === 9) { snd.sparkle(); snd(300, 0.6, "sine", 0.08, 500); } else if (v.en === 10) snd(300, 0.25, "triangle", 0.08, -160);
  }
  const dg = v.ph === 4 && v.du && Math.abs(v.tm - v.du.T) <= 4 ? 1 : 0;      // 고리가 겹치는 순간 딩
  if (dg && !m.dg) snd(1320, 0.07, "triangle", 0.08);
  m.dg = dg;
  if (v.rc !== m.rc) {
    m.rc = v.rc;
    const k = v.res && v.res.kind;
    if (v.res && v.res.pre) snd.thud(0.9);                               // 글러브에 퍽
    else if (v.res && v.res.contact) { snd.clack(2); snd.thud(0.7); }       // 딱!
    else snd.thud(0.8);                                                  // 미트에 퍽
    if (k === "hr") { snd.boom(0.7); snd.cheer(); jingle(snd, [523, 659, 784, 1047, 1319], 110); }
    else if (HIT[k]) { snd.cheer(); jingle(snd, [659, 880], 90); }
    else if (k === "great" || k === "picked" || k === "caught") { snd.cheer(); jingle(snd, [784, 988, 1175], 80); }
    else if (k === "so") jingle(snd, [523, 392], 140);
    else if (k === "walk") snd.coin();
  }
  if (v.ch !== m.ch) { m.ch = v.ch; jingle(snd, [440, 554, 659], 110); }
  if (!!v.over !== m.ov) { m.ov = !!v.over; if (v.over) jingle(snd, [523, 659, 784, 1047], 130); }
}

function title(v, me) {
  const w = v.over.w;
  if (w < 0) return "무승부! 한 판 더?";
  if (me < 0) return `${v.seats[w].name} 승리! 한 판 더?`;
  return w === me ? "이겼어요! 한 판 더?" : "아쉬워요. 한 판 더?";
}

const G = {
  W, H, sendEvery: 2, action: "쾅", action2: "구종 번트", action3: "작전", overDelay: 240,
  letGo: (s) => { s.cg = 0; },      // 창을 벗어나면 모으던 힘을 푼다
  bots: { solo: 1, local: 0 },
  cap: () => 2,
  fill: (mode, n) => (n < 2 ? 1 : 0),
  hurry: (v) => v.inn >= v.innings && !v.top && v.tick >= START,
  init, step, bot, draw, fx, title, dispose: () => stage.dispose(),
};

export const meta = {
  local: true,
  soloText: "봇과 1대1 야구. 경기 길이와 난이도를 골라 주세요.",
  modeLabel: "경기 길이",
  modes: [[0, "3회"], [6, "6회"], [9, "9회"]],
  soloModes: [[0, "3회"], [6, "6회"], [9, "9회"]],
  role: (slot) => (slot === 0 ? "먼저 공격" : slot === 1 ? "먼저 수비" : "관전"),
  hint: (n, mode) => `${mode === 9 ? 9 : mode === 6 ? 6 : 3}회 경기 · ` + (n === 1 ? "혼자 시작하면 봇과 붙어요." : n === 2 ? "1대1로 번갈아 던지고 쳐요." : "두 사람이 하고 나머지는 관전해요."),
  howto: [
    ["목표", "번갈아 던지고 쳐요. 정한 회(3·6·9회)가 끝났을 때 점수가 많으면 승리. 비기면 연장전(최대 3회, 2루에 주자를 두고 시작)"],
    ["투수", "방향키로 공을 겨누고 Q로 구종(직구·커브·슬라이더·체인지업)을 바꾼 뒤 스페이스로 던져요. 꾹 눌러 금색 칸에서 떼면 강속구, 넘기면 실투. 점선 상자(스트라이크 존) 밖으로 던지면 볼"],
    ["타자", "←→로 방망이 위치(아래 표시)를 공이 올 곳에 맞추고, 공이 들어오는 순간 스페이스! ↑를 누르고 치면 뜬공(홈런 노리기), ↓는 땅볼. Q를 누르고 있으면 번트 자세(늦게 댈수록 기습)"],
    ["도루와 견제", "주자가 있으면 타자는 E로 도루 준비, 투수는 E로 견제(타석마다 2번). 견제가 날아오면 얼른 E를 다시 눌러 돌아와야 살아요. 느린 공일수록 도루가 잘 돼요"],
    ["고리 승부", "안타·병살·도루가 걸리면 고리가 줄어들어요. 겹치는 순간 스페이스! 수비가 더 정확하면 호수비, 공격이 더 정확하면 한 베이스 더"],
    ["기합 게이지", "가득 차면 칠 때는 E로 '한 방 스윙'(넓고 세지만 방망이가 늦게 나와요), 던질 때는 Q로 '꼬부랑 공'을 골라요. 꼬부랑 공은 휘는 길이 처음에 잠깐 보여요"],
    ["규칙", "스트라이크 3개면 삼진, 볼 4개면 볼넷, 아웃 3개면 공수 교대. 안타·홈런과 주자는 저절로 움직여요"],
    ["한 키보드 2인", "1P: W·A·S·D + F, 구종·번트 Q, 작전 E / 2P: 방향키 + Enter, 구종·번트 마침표(.), 작전 세미콜론(;)"],
    ["휴대폰", "방향 버튼, [쾅](던지기·치기·잡기), [구종 번트], [작전](도루·견제·한 방). 지금 뜻은 화면 아래에 나와요"],
  ],
};
export const start = (opts) => startHostGame(G, opts);
export const _test = G;
