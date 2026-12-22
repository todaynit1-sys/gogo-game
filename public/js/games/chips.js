// 끌기로 조준하는 차례제 게임이 함께 쓰는 "화면 위 단추" — 마우스만 쓰는 사람도 기술을 고를 수 있게 한다.
// 단추를 누르면 조준 좌표 대신 약속된 자리(TAP_Y)를 보내므로, 조준으로 잘못 읽히지 않고 온라인 손님도 똑같이 쓴다.
// 게임 쪽: G.pointerStart = true, G.mapPointer = chipPointer(단추 자리들, 원래 mapPointer)
//          step 에서 const k = tapped(m, aim, p)  → 방금 누른 단추 번호(없으면 -1),  isTap(m, aim) 이면 조준은 건너뛴다

import { rr, label } from "./kit.js?v=9";

const TAP_Y = 690, TAP_X = -90;      // 판 위에서는 나올 수 없는 자리
const lim = (v) => Math.max(-99, Math.min(999, Math.round(v)));      // 조작 메시지가 24자를 넘지 않게

export function chipPointer(rects, map) {
  let held = -1;
  return (x, y) => {
    const e = globalThis.event;
    if (!e || e.type === "pointerdown") held = rects.findIndex(([a, b, w, h]) => x >= a - 3 && x <= a + w + 3 && y >= b - 3 && y <= b + h + 3);
    if (held >= 0) return [TAP_X - held, TAP_Y];
    const r = map ? map(x, y) : [x, y];
    return [lim(r[0]), lim(r[1])];
  };
}
export const tapAim = (k) => ({ x: 0, y: 0, sx: TAP_X - k, sy: TAP_Y });      // 봇이 단추를 누를 때
export const isTap = (m, aim) => !!(m & 32 && aim && aim.sy === TAP_Y);
// p.pt 에 눌린 단추를 기억해 두고, 새로 눌린 순간에만 번호를 돌려준다
export function tapped(m, aim, p) {
  const k = isTap(m, aim) ? TAP_X - aim.sx + 1 : 0, now = k && k !== p.pt ? k - 1 : -1;
  p.pt = k;
  return now;
}
// 단추 그리기. o: { on 고른 것, n 남은 수(없으면 안 씀), col 점 색, dim 흐리게 }
export function chip(ctx, [x, y, w, h], name, o = {}) {
  ctx.globalAlpha = o.n === 0 ? 0.38 : o.dim ? 0.7 : 1;
  ctx.fillStyle = o.on ? "#2b2d6e" : "rgba(255,253,246,.95)"; ctx.strokeStyle = o.on ? o.col || "#ffc93c" : "#2b2d6e"; ctx.lineWidth = o.on ? 4 : 2.5;
  rr(ctx, x, y, w, h, 11); ctx.fill(); ctx.stroke();
  if (o.col) { ctx.fillStyle = o.col; ctx.beginPath(); ctx.arc(x + 14, y + h / 2, 6, 0, 7); ctx.fill(); }
  label(ctx, name + (o.n > 1 ? " " + o.n : ""), x + (o.col ? 25 : w / 2), y + h / 2 + 5, 15, o.on ? "#fff" : "#2b2d6e", null, o.col ? "left" : "center");
  ctx.globalAlpha = 1;
}
