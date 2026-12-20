// 고양이 살림: 사료와 츄르 남은 양, 택배, 어항. 앱과 손님 화면이 같이 쓴다(canvas, ctx는 부르는 쪽 것).
// 남은 양과 택배는 방장 창이 정하고(cat.js) 손님 화면은 받은 대로 그린다(guestplay.js). 어항 구경은 저마다 자기 화면에서만 한다.
'use strict';

const PACK = 5; // 택배 한 상자에 든 사료와 츄르 횟수
const larder = { bowl: PACK, churu: PACK, parcelAt: 0 }; // parcelAt: 주문한 때(0이면 없음)
const TANK = { x: 301, y: 127, w: 18 }; // 왼쪽, 받침대 아래

// ───────── 택배 ─────────
// 주문한 뒤 지난 시간 하나로 모두 정해져서, 손님 화면도 그 시간만 받으면 똑같이 보인다
const PARCEL = { wait: 12000, walk: 5000, put: 1200, open: 2500, end: 1500 };
const PARCEL_AT = { x: 287, y: 99 }, PARCEL_DOOR = { x: 110, y: 68 };
const PARCEL_OPEN = PARCEL.wait + PARCEL.walk + PARCEL.put + PARCEL.open;
const PARCEL_MS = PARCEL.wait + PARCEL.walk * 2 + PARCEL.put + PARCEL.end;
function parcelAge(t) { const a = larder.parcelAt ? t - larder.parcelAt : -1; return a >= 0 && a < PARCEL_MS ? a : -1; }
function courier(a) { // 문 → 복도 → 밥그릇 앞, 그리고 되돌아간다
  let k = (a - PARCEL.wait) / PARCEL.walk, back = false;
  if (k < 0) return null;
  if (k > 1) { k = (a - PARCEL.wait - PARCEL.walk - PARCEL.put) / PARCEL.walk; back = k > 0; k = back ? 1 - k : 1; }
  if (k < 0) return null;
  const pts = [PARCEL_DOOR, { x: 110, y: 88 }, { x: PARCEL_AT.x - 12, y: 88 }, { x: PARCEL_AT.x - 12, y: PARCEL_AT.y }];
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let left = k * lens.reduce((s, v) => s + v, 0);
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i] || i === lens.length - 1) {
      const f = Math.min(1, left / lens[i]);
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f, back, stop: k === 1 };
    }
    left -= lens[i];
  }
}
function parcelDoor(t) { // 택배 기사가 문간에 있으면 문이 열린다(room.js)
  const a = parcelAge(t), c = a < 0 ? null : courier(a);
  return Boolean(c && c.x < 118 && c.y < 80) || (a > PARCEL.wait - 500 && a < PARCEL.wait);
}
function drawParcelBox(x, y, open) {
  rect(x - 6, y - 9, 12, 9, C.cork); rect(x - 6, y - 9, 12, 1, C.woodLight); rect(x - 6, y - 1, 12, 1, C.wood);
  if (open) { rect(x - 9, y - 11, 4, 2, C.woodLight); rect(x + 5, y - 11, 4, 2, C.woodLight); rect(x - 5, y - 9, 10, 2, C.shelfBack); }
  else rect(x - 1, y - 9, 2, 9, C.paper); // 테이프
  rect(x + 2, y - 5, 1, 1, C.bubbleText); rect(x + 4, y - 5, 1, 1, C.bubbleText); rect(x + 2, y - 4, 3, 2, C.bubbleText); // 발바닥 무늬
}
function parcelItems(t) {
  const a = parcelAge(t), out = [];
  if (a < 0) return out;
  const c = courier(a), putAt = PARCEL.wait + PARCEL.walk + PARCEL.put / 2;
  if (c) {
    const w = { x: c.x, y: c.y, shirt: C.pinDesk, hair: C.hair, look: 'm', moving: !c.stop, spot: '', bubble: c.back ? '맛있게 먹어!' : '택배 왔어요!', bubbleAt: t, bubbleMs: 0 };
    out.push({ y: c.y, f: () => {
      drawWalker(w, t, false);
      const x = Math.round(c.x), y = Math.round(c.y);
      rect(x - 3, y - 20, 6, 3, C.bowlDark); rect(x - (c.back ? 5 : 3), y - 18, 8, 1, C.bowlDark); // 모자
      if (a < putAt) drawParcelBox(x + 5, y - 3);
      if (a < PARCEL.wait + PARCEL.walk + PARCEL.put + 1800) drawBubble(w, t);
    } });
  }
  if (a >= putAt && a < PARCEL_OPEN + PARCEL.end) out.push({ y: PARCEL_AT.y, f: () => {
    const { x, y } = PARCEL_AT, o = a - PARCEL_OPEN;
    drawParcelBox(x, y, o >= 0);
    if (o >= 0) { // 사료 봉지와 츄르가 튀어나온다
      const up = Math.sin(Math.min(1, o / PARCEL.end) * Math.PI) * 14;
      rect(x - 5, y - 11 - up, 6, 7, C.bad); rect(x - 4, y - 9 - up, 4, 3, C.paper); rect(x + 2, y - 13 - up, 2, 8, C.warn); rect(x + 5, y - 11 - up, 2, 7, C.pinMcp);
      for (let i = 0; i < 6; i++) rect(x - 10 + i * 4, y - 14 - up * (0.5 + (i % 3) * 0.3), 1, 1, i % 2 ? C.hand : C.paper);
    }
  } });
  return out;
}

// ───────── 남은 양 표시 ─────────
function petTag(x, y, text, on) {
  ctx.save(); ctx.font = `700 4.6px ${FONT}`; ctx.textAlign = 'center';
  const w = Math.ceil(ctx.measureText(text).width) + 5;
  x = Math.round(Math.min((typeof stripOn === 'function' && stripOn() ? stripW : LW) - w / 2 - 1, x)); // 띠 모드는 방보다 넓다
  rect(x - w / 2, y - 7, w, 7, on ? C.hand : C.bubble); ctx.fillStyle = C.bubbleText; ctx.fillText(text, x, y - 1.8); ctx.restore();
}
// 다 떨어지면 그릇 위에 「주문」, 오는 중이면 「배송 중」. 둘 다 비면 한 번만
function larderTag(bx, by, cx, cy, t, parcel = larder.parcelAt) {
  if (larder.bowl > 0 && larder.churu > 0 && !parcel) return;
  if (parcel) { if (t - parcel < PARCEL.wait + PARCEL.walk) petTag((bx + cx) / 2, Math.min(by, cy) - 22, '배송 중', false); return; }
  const hop = Math.floor(t / 400) % 2;
  if (larder.bowl <= 0) petTag(bx, by - 8 - hop, '주문', true);
  if (larder.churu <= 0) petTag(cx, cy - 12 - hop, '주문', true);
}

// ───────── 어항 ─────────
// draw는 방 안 작은 어항, 누르면 tankOpen이 켜지고 가까이서 본다
const FISH = [
  { name: '뽀글이', text: '밥 주는 사람을 알아봐요', body: 'warn', fin: 'ramen', size: 1, speed: 20 },
  { name: '주황이', text: '꼬리 흔들기가 특기예요', body: 'cat', fin: 'paper', size: 0.8, speed: 30, stripe: 'paper' },
  { name: '파랑이', text: '수줍어서 자꾸 숨어요', body: 'pinDesk', fin: 'hand', size: 1, speed: 24, stripe: 'bowlDark' },
  { name: '빵빵이', text: '놀라면 동그랗게 부풀어요', body: 'hand', fin: 'woodLight', size: 1.1, speed: 12, puff: true },
  { name: '분홍이', text: '밥시간엔 누구보다 빨라요', body: 'pinMcp', fin: 'ribbon', size: 0.7, speed: 38 },
];
const VIEW = { x: 52, y: 26, w: 216, h: 144 }; // 가까이 본 어항
let tankOpen = false, tankAt = 0, tankPick = null, tankTap = 0;
const swimmers = FISH.map((f, i) => ({ f, x: 90 + i * 34, y: 64 + ((i * 37) % 60), tx: 160, ty: 90, until: 0, dir: 1, puffUntil: 0, happyUntil: 0 }));
const pellets = []; // 떨어뜨린 먹이 { x, y }
function drawTank(t) {
  const { x, y, w } = TANK;
  rect(x, y - 8, w, 8, C.wood); rect(x, y - 8, w, 1, C.woodLight); rect(x + w / 2, y - 6, 1, 5, C.woodDark); rect(x + 6, y - 4, 1, 1, C.hand); rect(x + 11, y - 4, 1, 1, C.hand); // 받침장
  rect(x, y - 24, w, 16, C.metalDark); rect(x + 1, y - 22, w - 2, 13, C.pinDesk); rect(x + 1, y - 22, w - 2, 1, C.cloud);
  rect(x + 1, y - 10, w - 2, 1, C.pinShelf); // 모래
  const sway = Math.floor(t / 700) % 2; rect(x + 3 + sway, y - 16, 1, 3, C.plant); rect(x + 3, y - 13, 1, 3, C.plant); rect(x + 14 - sway, y - 14, 1, 2, C.plant); rect(x + 14, y - 12, 1, 2, C.plant);
  [[0, 'warn', 900, -19], [2, 'hand', 1300, -15], [4, 'pinMcp', 700, -12]].forEach(([p, c, ms, dy]) => {
    const k = (t / ms + p) % 18, right = k < 9, fx = x + 4 + (right ? k : 18 - k);
    rect(fx, y + dy, 3, 2, C[c]); rect(fx + (right ? -1 : 3), y + dy, 1, 2, C[c]);
  });
  rect(x + 9, y - 12 - ((t / 250) % 9), 1, 1, C.cloud); rect(x + 2, y - 20, 1, 5, C.cloud);
}
function openTank() { tankOpen = true; tankAt = Date.now(); tankPick = null; pellets.length = 0; }
function closeTank() { tankOpen = false; stopFishing(); }
function swim(dt, t) {
  const { x, y, w, h } = VIEW;
  for (const p of pellets) p.y = Math.min(y + h - 14, p.y + 12 * dt);
  for (const s of swimmers) {
    const food = pellets.length && pellets.reduce((a, b) => (Math.hypot(b.x - s.x, b.y - s.y) < Math.hypot(a.x - s.x, a.y - s.y) ? b : a));
    if (food) { s.tx = food.x; s.ty = food.y; }
    else if (t > s.until || Math.hypot(s.tx - s.x, s.ty - s.y) < 3) { s.tx = x + 18 + Math.random() * (w - 36); s.ty = y + 24 + Math.random() * (h - 54); s.until = t + 3000 + Math.random() * 4000; }
    if (s.f.floor) s.ty = y + h - 14; // 바닥에 사는 친구
    else s.y = Math.max(y + waterTop() + 14, s.y);
    if (t < s.puffUntil) continue; // 부푼 동안은 둥둥
    const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy) || 1, go = Math.min(d, s.f.speed * (food ? 2.4 : 1) * dt);
    s.x += (dx / d) * go; s.y += (dy / d) * go * 0.8;
    if (Math.abs(dx) > 2) s.dir = Math.sign(dx);
    if (food && d < 6) { pellets.splice(pellets.indexOf(food), 1); s.happyUntil = t + 1500; }
  }
}
function drawFish(s, t) {
  const f = s.f, puff = t < s.puffUntil ? 1.6 : 1, wag = Math.floor(t / (t < s.happyUntil ? 90 : 200)) % 2;
  ctx.save(); ctx.translate(Math.round(s.x), Math.round(s.y + Math.sin(t / 500 + s.f.speed) * 1.5)); ctx.scale(s.dir * f.size * puff, f.size * puff);
  if (f.shape) { drawCatch(f, wag); ctx.restore(); if (t < s.happyUntil) drawHeart(s.x, s.y - 12, s.happyUntil - t); return; } // 낚은 물고기(fishing.js)
  const body = C[f.body], fin = C[f.fin];
  rect(-12, -5 + wag, 4, 4, fin); rect(-12, 1 - wag, 4, 4, fin); rect(-9, -2, 3, 4, fin); // 꼬리
  rect(-6, -4, 12, 8, body); rect(-4, -6, 8, 12, body); rect(5, -3, 2, 6, body);
  rect(-3, -8, 5, 2, fin); rect(-2, 5, 3, 2, fin);
  if (f.stripe) { rect(-3, -6, 2, 12, C[f.stripe]); rect(1, -6, 1, 12, C[f.stripe]); }
  rect(3, -3, 3, 3, C.paper); rect(4, -2, 1, 2, C.bubbleText); rect(6, 1, 1, 1, C.bubbleText); rect(-1, 0, 3, 2, fin);
  if (puff > 1) for (const [a, b] of [[-5, -7], [0, -8], [4, -6], [-5, 6], [0, 7], [4, 5]]) rect(a, b, 1, 1, C.woodDark); // 가시
  ctx.restore();
  if (t < s.happyUntil) drawHeart(s.x, s.y - 12, s.happyUntil - t);
}
let tankPrev = 0;
function drawTankView(t) {
  if (!tankOpen) return;
  const { x, y, w, h } = VIEW;
  swim(Math.min(0.1, (t - (tankPrev || t)) / 1000), t); tankPrev = t;
  ctx.save();
  ctx.globalAlpha = 0.55; rect(0, 14, LW, LH - 14, C.bg); ctx.globalAlpha = 1;
  rect(x - 4, y - 4, w + 8, h + 8, C.trim); rect(x - 3, y - 3, w + 6, h + 6, C.metal);
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  rect(x, y, w, h, C.wall); // 어항 뒤 벽
  // 유리 너머에서 구경하는 고양이들
  const tap = t < tankTap || fishing.phase === 'bite' && fishing.on, top = waterTop();
  const pets = typeof cats !== 'undefined' ? cats : gcats;
  for (const [cx, coat, dir] of [[x + 40, pets[0].coat, 1], [x + w / 2, pets[2].coat, -1], [x + w - 36, pets[1].coat, -1]]) {
    ctx.save(); ctx.translate(cx, y + h - 8 + Math.round(Math.sin(t / 900 + cx) * 2)); ctx.scale(4, 4); drawCatAt(0, 0, dir, tap ? 'poke' : 'sit', t, coat); ctx.restore();
  }
  ctx.globalAlpha = 0.62; rect(x, y + top, w, h - top, C.pinDesk); ctx.globalAlpha = 0.25; rect(x, y + h * 0.55, w, h * 0.45, C.bowlDark); ctx.globalAlpha = 1; // 물
  for (let i = 0; i < w; i += 8) rect(x + i, y + top - 1 + (Math.floor(t / 350 + i / 8) % 2), 8, 1, C.cloud);
  rect(x, y + h - 10, w, 10, C.pinShelf); for (let i = 0; i < 40; i++) rect(x + ((i * 53) % w), y + h - 9 + ((i * 7) % 8), 2, 1, i % 2 ? C.cork : C.paper);
  [[14, 46], [24, 30], [104, 24], [186, 52], [198, 34]].forEach(([px, ph], i) => { for (let k = 0; k < ph; k += 4) rect(x + px + Math.round(Math.sin(t / 700 + k / 9 + i) * (k / 14)), y + h - 10 - k - 4, 3, 5, i % 2 ? C.plantDark : C.plant); }); // 물풀
  rect(x + 128, y + h - 28, 26, 18, C.metal); rect(x + 132, y + h - 33, 16, 5, C.metal); rect(x + 136, y + h - 22, 10, 12, C.bg); // 돌집
  for (let i = 0; i < 7; i++) { const k = (t / (26 + i * 5) + i * 31) % (h - top - 13); rect(x + 112 + Math.sin(t / 300 + i) * 3 + (i % 3) * 3, y + h - 12 - k, 2, 2, C.cloud); } // 공기 방울
  for (const p of pellets) rect(p.x, p.y, 2, 2, C.wood);
  if (fishing.on) ctx.globalAlpha = 0.4; // 낚시할 때는 그림자가 잘 보이게
  for (const s of swimmers) drawFish(s, t);
  ctx.globalAlpha = 1;
  drawFishingIn(t);
  rect(x + 5, y + 16, 2, 40, C.cloud); rect(x + 9, y + 16, 1, 22, C.cloud); // 유리 반짝임
  ctx.restore();
  rect(x + w - 11, y + 1, 10, 10, C.trim); // 닫기
  for (let i = 0; i < 5; i++) { rect(x + w - 8 + i, y + 4 + i, 1, 1, C.text); rect(x + w - 4 - i, y + 4 + i, 1, 1, C.text); }
  const said = drawFishingOver(t);
  const s = tankPick, line = fishing.on ? said : s && t < s.pickUntil ? `${s.f.name}: ${s.f.text}` : t - tankAt < 6000 ? '물을 누르면 먹이, 물고기를 누르면 이름이 나와요' : '';
  if (line) {
    ctx.save(); ctx.font = `700 6px ${FONT}`; ctx.textAlign = 'center';
    const tw = Math.ceil(ctx.measureText(line).width) + 10; rect(160 - tw / 2, y + h - 9, tw, 10, C.bubble); ctx.fillStyle = C.bubbleText; ctx.fillText(line, 160, y + h - 1.8); ctx.restore();
  }
}
function tankClick(x, y) {
  const v = VIEW, t = Date.now();
  if (fishClick(x, y, t)) return;
  if (x < v.x - 4 || x > v.x + v.w + 4 || y < v.y - 4 || y > v.y + v.h + 4 || (x > v.x + v.w - 12 && y < v.y + 12)) return closeTank();
  tankTap = t + 1500;
  const s = [...swimmers].reverse().find((k) => Math.abs(k.x - x) <= 13 && Math.abs(k.y - y) <= 10);
  if (s) { tankPick = s; s.pickUntil = t + 4000; if (s.f.puff) s.puffUntil = t + 2200; else s.happyUntil = t + 900; return; }
  for (let i = 0; i < 3 && pellets.length < 15; i++) pellets.push({ x: Math.max(v.x + 6, Math.min(v.x + v.w - 8, x - 5 + i * 5)), y: Math.max(v.y + 10, Math.min(y, v.y + v.h - 16)) + i * 2 });
}
{ // 어항을 보는 동안은 방의 다른 물건보다 먼저 받는다(그래서 이 파일을 room.js 바로 뒤에 부른다)
  const board = document.getElementById('c');
  const busy = () => tankOpen && !(typeof stripOn === 'function' && stripOn());
  const at = (ev) => [(ev.offsetX / board.clientWidth) * LW, (ev.offsetY / board.clientWidth) * LW];
  board.addEventListener('click', (ev) => { if (busy()) { ev.stopImmediatePropagation(); tankClick(...at(ev)); } }, true);
  board.addEventListener('dblclick', (ev) => { if (busy()) ev.stopImmediatePropagation(); }, true);
  board.addEventListener('mousemove', (ev) => { if (busy()) { ev.stopImmediatePropagation(); board.style.cursor = 'pointer'; } }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && tankOpen) closeTank(); });
}
