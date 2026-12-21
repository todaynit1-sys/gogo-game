// 동네 친구들 캐릭터 — 모든 게임과 '내 방'이 함께 쓰는 그리기·꾸미기 모듈
// 머리가 큰 꼬마(2등신) 사람. 함수 이름 drawMochi 는 예전 그대로 둔다(부르는 곳이 많다).
//
// 모습(look) 문자열은 예전과 같은 "c.f.h.m.a[.hex]" (서버 cleanLook: 숫자 1~2자리 3~5개 + 색 6자리)
//   c   옷 색 (BODY 번호)                  hex 직접 고른 옷 색
//   f   표정 + 10 × 피부색                   예: 23 → 표정 3, 피부 2번
//   h   머리 모양 + 10 × 머리 색             예: 41 → 머리 1번(삐죽), 머리 색 4번
//   m   옷 무늬 (PATTERNS 번호)
//   a   소품 (ACCS 번호)
// 피부·머리 색 자리의 0 은 "자동": 아래 personStyle 이 look 의 다른 값으로 정해 준다.
// 1 이상이면 직접 고른 것: SKINS[피부 - 1], HAIR_COLORS[머리 색 - 1].
// parseLook 은 { c, f, h, m, a, hex, sk, hc } 를 돌려준다 (f·h 는 모양 번호만, sk·hc 는 위의 0=자동 값).
// 2D·3D 모두 personStyle(look) 으로 피부·머리 색을 얻으면 같은 사람이 된다.

export const BODY = [
  { name: "분홍", body: "#ff9db5", dark: "#e56b8c" },
  { name: "연두", body: "#9bd88a", dark: "#5fae55" },
  { name: "노랑", body: "#ffd66b", dark: "#e3a820" },
  { name: "하늘", body: "#8ecbff", dark: "#4d9be0" },
  { name: "보라", body: "#c3a6ff", dark: "#8a63e0" },
  { name: "하양", body: "#fff8ee", dark: "#c9b79f" },
  { name: "갈색", body: "#c08a62", dark: "#8a5a3c" },
  { name: "주황", body: "#ffb067", dark: "#e9772b" },
];
export const FACES = ["방긋", "반짝", "졸림", "씩씩", "윙크", "깜짝"];
// 머리 모양 (예전 이름 HATS 를 그대로 쓴다)
export const HATS = ["짧은 머리", "삐죽 머리", "단발", "양갈래", "꽁지머리", "뽀글 머리", "야구 모자", "털모자", "똥머리"];
export const HAIRS = HATS;
export const PATTERNS = ["민무늬", "물방울", "줄무늬", "하트", "별", "번호 티", "멜빵"];
export const ACCS = ["없음", "동그란 안경", "선글라스", "헤드폰", "반창고", "고양이 귀", "꽃 핀", "리본", "왕관"];
export const SKINS = [
  { name: "뽀얀", skin: "#ffe4d0", dark: "#e9b896" },
  { name: "복숭아", skin: "#fcd2b0", dark: "#e0a47c" },
  { name: "살구", skin: "#efbb90", dark: "#cf8f62" },
  { name: "구릿빛", skin: "#cf9467", dark: "#a86d45" },
  { name: "초콜릿", skin: "#93603f", dark: "#6d4129" },
];
export const HAIR_COLORS = [
  { name: "검정", hair: "#2f2633" },
  { name: "고동", hair: "#5b3a29" },
  { name: "밤색", hair: "#94603a" },
  { name: "금발", hair: "#f0c35c" },
  { name: "주황", hair: "#e8743b" },
  { name: "분홍", hair: "#f78fb3" },
  { name: "하늘", hair: "#6fa8ff" },
];

const mod = (v, n) => ((v % n) + n) % n;
export function parseLook(s, fallback = 0) {
  const part = String(s || "").split(".");
  const hex = part.length > 3 && /^[0-9a-f]{6}$/i.test(part[part.length - 1]) ? part.pop().toLowerCase() : null;
  const n = part.map((x) => (/^\d{1,2}$/.test(x) ? +x : NaN));
  if (n.length < 3 || n.some(Number.isNaN)) {
    // 봇·빈 모습: 자리마다 다른 친구처럼 보이게 머리 모양·표정을 섞는다 (색은 자동)
    const fb = mod(fallback | 0, 64);
    return { c: fb % BODY.length, f: [1, 4, 0, 1][fb % 4], h: [3, 0, 8, 2][fb % 4], m: [0, 5, 3, 0][fb % 4], a: 0, hex: null, sk: 0, hc: 0 };
  }
  return {
    c: n[0] % BODY.length,
    f: (n[1] % 10) % FACES.length, sk: Math.floor(n[1] / 10) % (SKINS.length + 1),
    h: (n[2] % 10) % HATS.length, hc: Math.floor(n[2] / 10) % (HAIR_COLORS.length + 1),
    m: (n[3] || 0) % PATTERNS.length, a: (n[4] || 0) % ACCS.length, hex,
  };
}
export const lookStr = (l) => `${l.c}.${(l.f || 0) + 10 * (l.sk || 0)}.${(l.h || 0) + 10 * (l.hc || 0)}.${l.m || 0}.${l.a || 0}` + (l.hex ? "." + l.hex : "");
const pick = (arr) => (Math.random() * arr.length) | 0;
const one = (arr) => arr[pick(arr)];
// 특히 귀여운 조합 (사람 캐릭터로 바뀐 뒤 예전 모습을 바꿔 줄 때, '아무거나 골라줘'에서도 자주 나온다)
//   c 옷 색 · f 표정 · h 머리 모양 · m 무늬 · a 소품 · sk 피부(1~) · hc 머리 색(1~)
export const CUTE_LOOKS = [
  { c: 0, f: 1, h: 3, m: 3, a: 7, sk: 1, hc: 2 },      // 분홍 옷 양갈래 + 리본
  { c: 3, f: 0, h: 0, m: 5, a: 0, sk: 2, hc: 1 },      // 하늘 번호 티 짧은 머리
  { c: 2, f: 1, h: 2, m: 0, a: 6, sk: 2, hc: 3 },      // 노랑 단발 + 꽃 핀
  { c: 1, f: 4, h: 7, m: 2, a: 0, sk: 3, hc: 2 },      // 연두 줄무늬 털모자
  { c: 4, f: 1, h: 8, m: 4, a: 0, sk: 1, hc: 4 },      // 보라 별 똥머리
  { c: 7, f: 0, h: 6, m: 0, a: 0, sk: 4, hc: 1 },      // 주황 야구 모자
  { c: 3, f: 1, h: 5, m: 1, a: 0, sk: 5, hc: 1 },      // 하늘 물방울 뽀글 머리
  { c: 0, f: 0, h: 4, m: 6, a: 0, sk: 2, hc: 5 },      // 분홍 멜빵 꽁지머리
  { c: 1, f: 1, h: 1, m: 5, a: 3, sk: 3, hc: 1 },      // 연두 번호 티 삐죽 머리 + 헤드폰
  { c: 2, f: 4, h: 3, m: 0, a: 5, sk: 1, hc: 3 },      // 노랑 양갈래 + 고양이 귀
];
export const cuteLook = () => ({ ...one(CUTE_LOOKS), hex: null });
// 아무거나: 귀여운 조합이 자주, 아니면 표정은 웃는 얼굴 위주·소품은 가끔(귀여운 것만)·머리 색은 자연스러운 색 위주
export const randomLook = () => {
  if (Math.random() < 0.4) { const l = cuteLook(); if (Math.random() < 0.5) l.c = pick(BODY); return l; }
  const h = pick(HATS), hat = h === 6 || h === 7;
  return {
    c: pick(BODY), f: one([0, 1, 1, 4, 0, 1, 3]), h, m: Math.random() < 0.5 ? 0 : one([1, 2, 3, 4, 5, 6]),
    a: Math.random() < 0.75 ? 0 : one(hat ? [1, 3] : [1, 3, 5, 6, 7, 8]), hex: null,
    sk: 1 + pick(SKINS), hc: 1 + (Math.random() < 0.8 ? (Math.random() * 4) | 0 : pick(HAIR_COLORS)),
  };
};

function shade(hex, k) {
  const n = parseInt(hex, 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, "0");
  return "#" + f(n >> 16) + f((n >> 8) & 255) + f(n & 255);
}
// 옷 색 { body, dark }
export function bodyColors(look) {
  if (look && look.hex) return { body: "#" + look.hex, dark: shade(look.hex, 0.72) };
  return BODY[(look && look.c) | 0] || BODY[0];
}
// 피부·머리 색과 머리 모양. 자동(0)일 때 규칙:
//   피부 = SKINS[(c + 2h + 3m + a) % 5]
//   머리 색 = HAIR_COLORS[(3c + h + 2a + f) % 4]   (검정·고동·밤색·금발 중에서)
export function personStyle(look) {
  const l = look || {};
  const c = l.c | 0, f = l.f | 0, h = l.h | 0, m = l.m | 0, a = l.a | 0;
  const si = l.sk ? (l.sk - 1) % SKINS.length : (c + 2 * h + 3 * m + a) % SKINS.length;
  const hi = l.hc ? (l.hc - 1) % HAIR_COLORS.length : (3 * c + h + 2 * a + f) % 4;
  const hair = HAIR_COLORS[hi].hair;
  return { skin: SKINS[si].skin, skinDark: SKINS[si].dark, hair, hairDark: shade(hair.slice(1), 0.72), hairStyle: h % HATS.length, skinIndex: si, hairIndex: hi };
}

const NAVY = "#2b2d6e", INK = "#2a2140", CORAL = "#ff5d73", GOLD = "#ffc93c";

function heart(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.6, y - s * 1.2, x, y - s * 0.3);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.5, y - s * 0.2, x, y + s * 0.9); ctx.fill();
}
function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function oval(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, Math.PI * 2); }

// 아래 그림은 모두 지름 80 짜리 판(가운데 0,0 / 발끝 y=40 / 머리 꼭대기 y≈-40) 위에서 그린 뒤 R/40 배로 줄인다.
const HX = 0, HY = -13, HR = 24;      // 머리 가운데·반지름

// 몸통(옷) 모양
function torsoPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-11, 5); ctx.lineTo(11, 5);
  ctx.quadraticCurveTo(17, 6, 17.5, 14); ctx.lineTo(18.5, 27);
  ctx.quadraticCurveTo(19, 32, 14, 32); ctx.lineTo(-14, 32);
  ctx.quadraticCurveTo(-19, 32, -18.5, 27); ctx.lineTo(-17.5, 14);
  ctx.quadraticCurveTo(-17, 6, -11, 5); ctx.closePath();
}

// 앞머리 덮개: 옆머리가 sideY 까지 내려오고, 이마 쪽은 bangs 모양
function capPath(ctx, sideY, bangs, r = 26.5) {
  ctx.beginPath();
  ctx.moveTo(-r, sideY);
  ctx.lineTo(-r, HY);
  ctx.arc(HX, HY, r, Math.PI, Math.PI * 2);
  ctx.lineTo(r, sideY);
  if (bangs === "scallop") {          // 동글동글 앞머리
    ctx.quadraticCurveTo(r - 2, -16, 19, -18);
    ctx.quadraticCurveTo(14, -25, 8, -18);
    ctx.quadraticCurveTo(2, -25, -4, -18);
    ctx.quadraticCurveTo(-10, -25, -16, -18);
    ctx.quadraticCurveTo(-22, -22, -r + 2, -14);
  } else if (bangs === "straight") {  // 일자 앞머리
    ctx.lineTo(r - 4, -17); ctx.quadraticCurveTo(0, -20, -r + 4, -17);
  } else if (bangs === "spiky") {     // 삐죽 앞머리
    ctx.lineTo(20, -17); ctx.lineTo(15, -23); ctx.lineTo(10, -16); ctx.lineTo(4, -24); ctx.lineTo(-2, -16); ctx.lineTo(-8, -24); ctx.lineTo(-14, -17); ctx.lineTo(-19, -22); ctx.lineTo(-r + 3, -14);
  } else {                            // 옆가르마
    ctx.quadraticCurveTo(r - 3, -20, 14, -21);
    ctx.quadraticCurveTo(0, -20, -8, -27);
    ctx.quadraticCurveTo(-14, -18, -r + 2, -12);
  }
  ctx.closePath();
}

// 머리카락 덩어리(뽀글 머리)를 테두리 하나로 그리기
function puffs(ctx, list, fill, lw) {
  ctx.strokeStyle = NAVY; ctx.lineWidth = lw * 2;
  for (const [x, y, r] of list) { circle(ctx, x, y, r); ctx.stroke(); }
  ctx.fillStyle = fill;
  for (const [x, y, r] of list) { circle(ctx, x, y, r); ctx.fill(); }
  ctx.lineWidth = lw;
}
const CURLS = (() => {
  const out = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI * (0.92 + i * 0.145); out.push([HX + Math.cos(a) * 24, HY + Math.sin(a) * 24, i === 0 || i === 8 ? 8 : 9.5]); }
  out.push([-24, -4, 7], [24, -4, 7]);
  return out;
})();

// (x, y) = 캐릭터 가운데, R = 들어갈 동그라미 반지름(발끝이 y+R). o: { ang 바라보는 방향, sq 찌그러짐, open 입 벌림·만세 }
export function drawMochi(ctx, x, y, R, look, o = {}) {
  look = look || {};
  if (!(R > 0)) return;
  const col = bodyColors(look), ps = personStyle(look), sq = o.sq || 0;
  const k = R / 40, tiny = R < 13;      // 아주 작을 때(머리 위 아이콘 등)는 잔무늬를 뺀다
  const lw = Math.max(3, (tiny ? 1.1 : 1.3) / k);      // 테두리: 작아도 1px 넘게
  const hs = ps.hairStyle, face = (look.f | 0) % FACES.length, acc = (look.a | 0) % ACCS.length, pat = (look.m | 0) % PATTERNS.length;
  const ang = o.ang == null ? 0.3 : o.ang, lx = Math.cos(ang), ly = Math.sin(ang);
  const up = !!o.open;

  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  if (sq) { ctx.translate(0, 40); ctx.scale(1 - sq * 0.8, 1 + sq); ctx.translate(0, -40); }      // 발끝 기준으로 찌그러뜨리기
  ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = lw; ctx.strokeStyle = NAVY;
  const outline = () => { ctx.strokeStyle = NAVY; ctx.lineWidth = lw; ctx.stroke(); };

  // ── 뒷머리 ──
  ctx.fillStyle = ps.hair;
  if (hs === 2) {                       // 단발: 턱까지 내려오는 뒷머리
    ctx.beginPath(); ctx.moveTo(-28.5, HY); ctx.arc(HX, HY, 28.5, Math.PI, Math.PI * 2); ctx.lineTo(28.5, 3); ctx.quadraticCurveTo(28, 8, 22, 8); ctx.lineTo(-22, 8); ctx.quadraticCurveTo(-28, 8, -28.5, 3); ctx.closePath(); ctx.fill(); outline();
  } else if (hs === 3) {                // 양갈래
    for (const s of [-1, 1]) { oval(ctx, s * 30, -2, 7.5, 12, s * 0.35); ctx.fill(); outline(); }
  } else if (hs === 4) {                // 꽁지머리: 한쪽 뒤로 흔들
    ctx.beginPath(); ctx.moveTo(14, -30); ctx.quadraticCurveTo(40, -30, 33, -4); ctx.quadraticCurveTo(30, -14, 18, -16); ctx.closePath(); ctx.fill(); outline();
  } else if (hs === 8) {                // 똥머리
    circle(ctx, HX, -38, 9.5); ctx.fill(); outline();
    if (!tiny) { ctx.strokeStyle = ps.hairDark; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(HX, -38, 5, 0.9, 2.6); ctx.stroke(); }
  } else if (hs === 5 && !tiny) {       // 뽀글 머리 뒷부분
    puffs(ctx, [[-24, 2, 7.5], [24, 2, 7.5]], ps.hair, lw);
  }

  // ── 팔 (몸통 뒤에서 나온다) ──
  const arm = (s) => {
    const sx = s * 13, sy = 10, hx = up ? s * 27 : s * 22.5, hy = up ? -4 : 25;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(up ? s * 24 : s * 21, up ? 10 : 12, hx, hy);
    ctx.strokeStyle = NAVY; ctx.lineWidth = 8.5 + lw * 2; ctx.stroke();
    ctx.strokeStyle = col.body; ctx.lineWidth = 8.5; ctx.stroke();
    ctx.fillStyle = ps.skin; circle(ctx, hx, hy, tiny ? 5 : 4.6); ctx.fill(); outline();
  };
  arm(-1); arm(1);

  // ── 다리·신발 ──
  for (const s of [-1, 1]) {
    ctx.fillStyle = ps.skin; ctx.beginPath(); ctx.roundRect(s * 8 - 3.6, 29, 7.2, 8, 2); ctx.fill(); outline();
    ctx.fillStyle = NAVY; oval(ctx, s * 8.6, 37.2, 6.6, 3.6); ctx.fill();
    if (!tiny) { ctx.fillStyle = "rgba(255,255,255,.55)"; oval(ctx, s * 8.6 - 2, 36, 2.2, 1); ctx.fill(); }
  }

  // ── 몸통(옷) ──
  ctx.fillStyle = col.body; torsoPath(ctx); ctx.fill();
  ctx.save(); torsoPath(ctx); ctx.clip();
  ctx.fillStyle = col.dark; ctx.fillRect(-22, 25, 44, 10);        // 반바지
  if (!tiny) {
    ctx.strokeStyle = "rgba(43,45,110,.35)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 27); ctx.lineTo(0, 33); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.strokeStyle = "rgba(255,255,255,.6)";
    if (pat === 1) { for (const [px, py, pr] of [[-10, 12, 2.6], [6, 10, 2.2], [12, 19, 2.6], [-3, 20, 2.3], [-13, 21, 2]]) { circle(ctx, px, py, pr); ctx.fill(); } }
    else if (pat === 2) { ctx.lineWidth = 3.2; for (const py of [11, 18]) { ctx.beginPath(); ctx.moveTo(-20, py); ctx.lineTo(20, py); ctx.stroke(); } }
    else if (pat === 3) { ctx.fillStyle = "rgba(255,93,115,.9)"; heart(ctx, 0, 15, 4.8); }
    else if (pat === 4) { ctx.fillStyle = "rgba(255,226,110,.98)"; star(ctx, 0, 15.5, 7); }
    else if (pat === 5) {
      ctx.fillStyle = "rgba(255,255,255,.9)"; circle(ctx, 0, 15.5, 6.6); ctx.fill();
      ctx.fillStyle = NAVY; ctx.font = "700 10px Jua, 'Malgun Gothic', sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(((look.c | 0) * 3 + face + hs) % 9 + 1), 0, 16.2);
    } else if (pat === 6) {               // 멜빵: 반바지와 이어지는 끈 두 줄
      ctx.fillStyle = col.dark; ctx.fillRect(-9, 5, 4, 21); ctx.fillRect(5, 5, 4, 21); ctx.fillRect(-11, 19, 22, 7);
      ctx.fillStyle = GOLD; circle(ctx, -7, 20.5, 1.7); ctx.fill(); circle(ctx, 7, 20.5, 1.7); ctx.fill();
    }
    if (pat === 0) { ctx.fillStyle = "rgba(255,255,255,.35)"; oval(ctx, -9, 12, 3.5, 5, 0.3); ctx.fill(); }
  }
  ctx.restore();
  torsoPath(ctx); outline();
  if (!tiny) {        // 옷깃
    ctx.fillStyle = col.dark; ctx.beginPath(); ctx.moveTo(-7, 5.5); ctx.lineTo(0, 11); ctx.lineTo(7, 5.5); ctx.closePath(); ctx.fill();
  }

  // ── 머리(얼굴) ──
  ctx.fillStyle = ps.skin;
  if (!tiny) for (const s of [-1, 1]) { circle(ctx, s * 23.5, HY + 3, 5.2); ctx.fill(); outline(); }
  circle(ctx, HX, HY, HR); ctx.fill(); outline();

  // ── 얼굴: 바라보는 쪽으로 살짝 옮긴다 ──
  const fx = lx * 2.6, fy = ly * 1.8;
  const ey = HY + 3.5 + fy, my = HY + 14 + fy, px = lx * 1.1, py = ly * 1.1;
  if (!tiny) { ctx.fillStyle = "rgba(255,110,130,.38)"; for (const s of [-1, 1]) { oval(ctx, s * 15 + fx, ey + 7, 4.2, 2.6); ctx.fill(); } }
  const eyeDot = (ex, big) => {
    ctx.fillStyle = INK; oval(ctx, ex + px, ey + py, big ? 4.3 : 3.9, big ? 5.4 : 4.9); ctx.fill();
    if (!tiny) {
      ctx.fillStyle = "#fff"; circle(ctx, ex + px - 1.2, ey + py - 1.8, big ? 1.8 : 1.6); ctx.fill();
      circle(ctx, ex + px + 1.4, ey + py + 1.8, big ? 0.9 : 0.8); ctx.fill();
    }
  };
  const closedEye = (ex, happy) => {
    ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.4, lw * 0.9); ctx.beginPath();
    if (happy) ctx.arc(ex, ey + 2.5, 4, 1.15 * Math.PI, 1.85 * Math.PI); else ctx.arc(ex, ey - 1, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  };
  for (const s of [-1, 1]) {
    const ex = s * 9 + fx;
    if (face === 1) eyeDot(ex, true);
    else if (face === 2) closedEye(ex, false);
    else if (face === 4 && s > 0) closedEye(ex, true);
    else if (face === 5) {
      ctx.fillStyle = "#fff"; circle(ctx, ex, ey, 5.2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.8, lw * 0.7); ctx.stroke();
      ctx.fillStyle = INK; circle(ctx, ex + px * 1.4, ey + py * 1.4, tiny ? 2.6 : 2); ctx.fill();
    } else eyeDot(ex, false);
    if (face === 3 && !tiny) {          // 씩씩: 눈썹
      ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(ex + s * 5, ey - 9); ctx.lineTo(ex - s * 3.5, ey - 6.5); ctx.stroke();
    }
  }
  // 입
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2.2, lw * 0.85);
  const mx = fx;
  if (up || face === 5) {               // 벌린 입
    ctx.fillStyle = INK; oval(ctx, mx, my + 0.5, up ? 4.2 : 2.8, up ? 4 : 3.4); ctx.fill();
    if (!tiny && up) { ctx.fillStyle = "#ff8a9c"; oval(ctx, mx, my + 2.6, 2.6, 1.6); ctx.fill(); }
  } else if (face === 1 || face === 3) {  // 활짝 웃는 입
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(mx - 5, my - 1.5); ctx.quadraticCurveTo(mx, my - 0.5, mx + 5, my - 1.5); ctx.quadraticCurveTo(mx + 4, my + 5, mx, my + 5); ctx.quadraticCurveTo(mx - 4, my + 5, mx - 5, my - 1.5); ctx.fill();
    if (!tiny) { ctx.fillStyle = face === 3 ? "#fff" : "#ff8a9c"; if (face === 3) ctx.fillRect(mx - 3.5, my - 1.2, 7, 1.8); else { oval(ctx, mx, my + 3, 2.4, 1.3); ctx.fill(); } }
  } else if (face === 2) {              // 졸린 입
    ctx.beginPath(); ctx.ellipse(mx, my + 0.5, 2, 1.6, 0, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(mx, my - 2.5, 4.4, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
    if (face === 4 && !tiny) { ctx.fillStyle = "#ff8a9c"; oval(ctx, mx + 1.5, my + 2.2, 1.8, 1.6); ctx.fill(); }
  }

  // ── 앞머리 ──
  ctx.fillStyle = ps.hair; ctx.strokeStyle = NAVY; ctx.lineWidth = lw;
  if (hs === 0) { capPath(ctx, -8, "part"); ctx.fill(); outline(); }
  else if (hs === 1) {                  // 삐죽 머리: 꼭대기가 뾰족뾰족
    ctx.beginPath(); ctx.moveTo(-26, -9);
    const pts = 9;
    for (let i = 0; i <= pts; i++) { const a = Math.PI * (1 + i / pts), r = i % 2 ? 33 : 25.5; ctx.lineTo(HX + Math.cos(a) * r, HY + Math.sin(a) * r); }
    ctx.lineTo(26, -9);
    ctx.lineTo(20, -17); ctx.lineTo(15, -23); ctx.lineTo(10, -16); ctx.lineTo(4, -24); ctx.lineTo(-2, -16); ctx.lineTo(-8, -24); ctx.lineTo(-14, -17); ctx.lineTo(-19, -22); ctx.lineTo(-23.5, -13);
    ctx.closePath(); ctx.fill(); outline();
  } else if (hs === 2) { capPath(ctx, -2, "straight", 27); ctx.fill(); outline(); }
  else if (hs === 3) {
    capPath(ctx, -6, "scallop"); ctx.fill(); outline();
    if (!tiny) for (const s of [-1, 1]) { ctx.fillStyle = CORAL; circle(ctx, s * 25.5, -9, 3.4); ctx.fill(); outline(); }
  } else if (hs === 4) {
    capPath(ctx, -7, "part"); ctx.fill(); outline();
    if (!tiny) { ctx.fillStyle = CORAL; circle(ctx, 19, -29, 3.4); ctx.fill(); outline(); }
  } else if (hs === 5) {
    puffs(ctx, CURLS, ps.hair, lw);
  } else if (hs === 6) {                // 야구 모자 (옷 색과 짝)
    capPath(ctx, -6, "straight"); ctx.fill(); outline();
    ctx.fillStyle = col.dark;
    ctx.beginPath(); ctx.moveTo(-26.5, -17); ctx.arc(HX, -16, 26.5, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); outline();
    ctx.beginPath(); ctx.moveTo(-24, -17); ctx.quadraticCurveTo(lx * 6, -12, 31 * (lx >= 0 ? 1 : -1), -16 - 0.5); ctx.quadraticCurveTo(lx * 6, -21, -24, -17); ctx.fill(); outline();
    if (!tiny) { ctx.fillStyle = "rgba(255,255,255,.85)"; circle(ctx, 0, -31, 4.5); ctx.fill(); ctx.fillStyle = col.dark; star(ctx, 0, -31, 3.2); }
  } else if (hs === 7) {                // 털모자 + 방울
    capPath(ctx, -7, "straight"); ctx.fill(); outline();
    ctx.fillStyle = col.body;
    ctx.beginPath(); ctx.moveTo(-26.5, -18); ctx.arc(HX, -17, 26, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill(); outline();
    ctx.fillStyle = "#fffdf6"; ctx.beginPath(); ctx.roundRect(-28, -22, 56, 9, 4.5); ctx.fill(); outline();
    circle(ctx, HX, -44, 6); ctx.fill(); outline();
    if (!tiny) { ctx.strokeStyle = col.dark; ctx.lineWidth = 2; for (const xx of [-14, -5, 5, 14]) { ctx.beginPath(); ctx.moveTo(xx, -24); ctx.lineTo(xx * 0.8, -36); ctx.stroke(); } }
  } else if (hs === 8) {
    capPath(ctx, -8, "scallop"); ctx.fill(); outline();
    if (!tiny) { ctx.fillStyle = CORAL; ctx.beginPath(); ctx.roundRect(-6, -31, 12, 4, 2); ctx.fill(); outline(); }
  }
  if (!tiny && hs !== 5 && hs !== 6 && hs !== 7) {       // 머리 윤기
    ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(HX, HY, 21, 1.18 * Math.PI, 1.36 * Math.PI); ctx.stroke();
  }

  // ── 소품 ──
  ctx.lineWidth = lw; ctx.strokeStyle = NAVY;
  if (acc === 1) {                      // 동그란 안경
    ctx.lineWidth = Math.max(2, lw * 0.8);
    for (const s of [-1, 1]) { circle(ctx, s * 9 + fx, ey, 6.4); ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fill(); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-2.6 + fx, ey); ctx.lineTo(2.6 + fx, ey); ctx.stroke();
  } else if (acc === 2) {               // 선글라스
    ctx.fillStyle = "#23233f";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * 9 + fx - 6.5, ey - 4.5, 13, 9, 3.5); ctx.fill(); }
    ctx.fillRect(fx - 3, ey - 2.5, 6, 2);
    if (!tiny) { ctx.fillStyle = "rgba(255,255,255,.4)"; for (const s of [-1, 1]) ctx.fillRect(s * 9 + fx - 4, ey - 3, 3.5, 2); }
  } else if (acc === 3) {               // 헤드폰
    ctx.lineWidth = 4.5; ctx.beginPath(); ctx.arc(HX, HY, 28, 1.08 * Math.PI, 1.92 * Math.PI); ctx.stroke();
    ctx.fillStyle = CORAL; ctx.lineWidth = lw;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * 26 - 4.5, HY - 6, 9, 15, 4); ctx.fill(); ctx.stroke(); }
  } else if (acc === 4 && !tiny) {      // 반창고
    ctx.save(); ctx.translate(15 + fx, ey + 8); ctx.rotate(-0.5);
    ctx.fillStyle = "#f3cfa0"; ctx.strokeStyle = "#c79a63"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(-6, -2.6, 12, 5.2, 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.fillRect(-2, -1.8, 4, 3.6);
    ctx.restore();
  } else if (acc === 5) {               // 고양이 귀 머리띠
    for (const s of [-1, 1]) {
      ctx.fillStyle = NAVY; ctx.beginPath(); ctx.moveTo(s * 22, -26); ctx.lineTo(s * 22, -45); ctx.lineTo(s * 8, -35); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (!tiny) { ctx.fillStyle = "#ffb3c6"; ctx.beginPath(); ctx.moveTo(s * 19.5, -32); ctx.lineTo(s * 19.5, -40.5); ctx.lineTo(s * 13, -35.5); ctx.closePath(); ctx.fill(); }
    }
  } else if (acc === 6 && !tiny) {      // 꽃 핀
    ctx.fillStyle = "#fff"; ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; circle(ctx, -15 + Math.cos(a) * 4.2, -28 + Math.sin(a) * 4.2, 3.4); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = GOLD; circle(ctx, -15, -28, 2.8); ctx.fill(); ctx.stroke();
  } else if (acc === 7) {               // 리본
    ctx.fillStyle = CORAL; ctx.lineWidth = Math.max(2, lw * 0.8);
    ctx.beginPath(); ctx.moveTo(15, -32); ctx.lineTo(5, -40); ctx.lineTo(5, -25); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(15, -32); ctx.lineTo(25, -40); ctx.lineTo(25, -25); ctx.closePath(); ctx.fill(); ctx.stroke();
    circle(ctx, 15, -32, 3.4); ctx.fill(); ctx.stroke();
  } else if (acc === 8) {               // 왕관
    const top = hs === 7 ? -48 : hs === 8 ? -46 : hs === 1 ? -44 : -37;
    ctx.fillStyle = GOLD; ctx.lineWidth = Math.max(2, lw * 0.8);
    ctx.beginPath(); ctx.moveTo(-11, top + 4); ctx.lineTo(-13, top - 8); ctx.lineTo(-5.5, top - 2); ctx.lineTo(0, top - 11); ctx.lineTo(5.5, top - 2); ctx.lineTo(13, top - 8); ctx.lineTo(11, top + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!tiny) { ctx.fillStyle = CORAL; circle(ctx, 0, top - 1, 2); ctx.fill(); }
  }
  ctx.restore();
}
