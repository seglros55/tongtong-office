// 고양이 낚싯대: 장난감 상자를 누르면 깃털 달린 낚싯대를 들고, 마우스나 손가락을 따라 깃털이 움직인다. 친구들은 가까운 깃털을 쫓아가 폴짝거린다.
// 쫓아가는 것은 방장 창의 진짜 고양이가 한다(cat.js가 toyFor를 부른다). 손님은 깃털 자리만 보내고, 방장 것은 고양이 모습에 실려 간다(visit.js).
'use strict';

const TOY_BOX = { x: 1, y: 170 };
const TOY_MINE = 'me', TOY_IDLE = 25000, TOY_LOST = 6000, TOY_SPEED = 75;
TOUCH.toy = { at: [0, 146, 14, 171], ms: 1 };
const toys = new Map(); // 누구 → { x, y: 지금 그리는 자리, tx, ty: 가려는 자리, at: 마지막 소식, since }
let toyMoved = 0, toySent = 0, toySentTo = '';

function toyOn() { return toys.has(TOY_MINE); }
function toyMove(who, x, y) {
  const t = Date.now(), o = toys.get(who) || { x, y, since: t };
  toys.set(who, Object.assign(o, { tx: Math.max(6, Math.min(LW - 6, x)), ty: Math.max(68, Math.min(174, y)), at: t }));
  return o;
}
function toyStart(say) {
  toyMove(TOY_MINE, 30, 152);
  toyMoved = Date.now();
  say('깃털을 움직여 보세요. 장난감 상자를 누르면 내려놓아요');
}
// 내려놓는다. 놀아 준 시간(ms)을 돌려준다
function toyStop() {
  const o = toys.get(TOY_MINE);
  toys.delete(TOY_MINE);
  return o ? Date.now() - o.since : 0;
}
// 방 그림에 건다. at(ev)는 방 안 자리, pass(ev)가 true면 그 클릭은 원래대로(결재 말풍선 등), end()는 내려놓기
function bindToy(at, pass, end) {
  cv.addEventListener('pointermove', (ev) => { if (toyOn()) { toyMoved = Date.now(); toyMove(TOY_MINE, ...at(ev)); } });
  cv.addEventListener('pointerdown', (ev) => { if (toyOn()) { toyMoved = Date.now(); toyMove(TOY_MINE, ...at(ev)); } });
  cv.addEventListener('click', (ev) => {
    if (!toyOn() || pass(ev)) return;
    ev.stopImmediatePropagation(); // 노는 동안에는 걷기나 물건 누르기가 되지 않게
    if (touchAt(...at(ev)) === 'toy') end();
  }, true);
  cv.addEventListener('dblclick', (ev) => { if (toyOn()) ev.stopImmediatePropagation(); }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && toyOn()) end(); });
  setInterval(() => {
    const t = Date.now();
    cv.style.touchAction = toyOn() ? 'none' : ''; // 휴대폰에서 화면이 같이 밀리지 않게
    if (toyOn()) toys.get(TOY_MINE).at = t;
    if (toyOn() && t - toyMoved > TOY_IDLE) end();
    for (const [who, o] of toys) if (t - o.at > (o.keep || TOY_LOST)) toys.delete(who);
  }, 250);
}
function toyMsg() { // 손님: 보낼 것이 있으면 { x, y }. 움직이면 0.4초마다, 가만히 있어도 2초마다
  const o = toys.get(TOY_MINE), t = Date.now(), to = o ? `${Math.round(o.tx)},${Math.round(o.ty)}` : '';
  if (!o || t - toySent < (to === toySentTo ? 2000 : 400)) return null;
  toySent = t; toySentTo = to;
  return { x: Math.round(o.tx), y: Math.round(o.ty) };
}

// ---- 쫓아가기(방장 창). 깃털 옆 바닥으로 가고, 자리가 조금 바뀐 것으로는 길을 다시 찾지 않는다 ----
function toyFor(c) {
  if (!toys.size) { c.toyTo = null; return null; }
  const [who, o] = [...toys].sort(([, a], [, b]) => Math.hypot(a.tx - c.x, a.ty - c.y) - Math.hypot(b.tx - c.x, b.ty - c.y))[0], t = Date.now(), old = c.toyTo;
  if (!old || old.who !== who || (t - old.at > 350 && Math.hypot(old.fx - o.tx, old.fy - o.ty) > 8)) {
    const i = cats.indexOf(c), to = snapFloor(o.tx + [-13, 13, 2][i], o.ty + [4, 4, 11][i]);
    c.toyTo = { who, ...to, dir: o.tx < to.x ? -1 : 1, fx: o.tx, fy: o.ty, at: t };
  }
  return { kind: 'toy', who, speed: TOY_SPEED, to: c.toyTo };
}
function toyClear(a, b) { // 곧장 가도 책상을 밟지 않나
  for (let i = 0; i <= 12; i++) {
    const x = a.x + (b.x - a.x) * i / 12, y = a.y + (b.y - a.y) * i / 12;
    if (y < 66 || DESKS.some((d, k) => deskShown(k) && x > d.x && x < d.x + 55 && y > d.y - 12 && y < d.y + 21)) return false;
  }
  return true;
}
function toyRoute(c, to) { return toyClear(c, to) ? [{ x: to.x, y: to.y }] : walkRoute(c, to); }

// ---- 그리기 ----
function drawToyBox(t) {
  const { x, y } = TOY_BOX;
  if (!toyOn()) { for (let i = 0; i < 9; i++) rect(x + 3 + Math.floor(i / 2), y - 8 - i, 1, 1, C.woodLight); rect(x + 8, y - 17, 1, 3, C.paper); toyFeather(x + 8, y - 12 + (Math.floor(t / 600) % 2)); }
  rect(x + 1, y - 9, 3, 3, C.bad); rect(x + 2, y - 9, 1, 1, C.paper); // 공
  rect(x, y - 7, 12, 7, C.wood); rect(x, y - 7, 12, 1, C.woodLight); rect(x, y - 1, 12, 1, C.woodDark);
  rect(x + 5, y - 3, 3, 2, C.paper); rect(x + 4, y - 5, 1, 1, C.paper); rect(x + 6, y - 5, 1, 1, C.paper); rect(x + 8, y - 5, 1, 1, C.paper); // 발바닥
}
function toyFeather(x, y) { rect(x - 2, y, 2, 3, C.catPink); rect(x, y, 2, 4, C.hand); rect(x + 2, y, 1, 3, C.pinTerm); rect(x - 1, y - 1, 3, 1, C.bad); }
function drawToys(t, nameOfToy) {
  for (const [who, o] of toys) {
    const k = who === TOY_MINE ? 1 : 0.12; // 남의 깃털은 띄엄띄엄 와서 부드럽게 따라간다
    o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k;
    const side = o.x > LW - 34 ? -1 : 1, x = Math.round(o.x), y = Math.round(o.y) - 3 + Math.round(Math.sin(t / 160)), tip = { x: x + side * 10, y: y - 22 };
    for (let i = 0; i <= 20; i++) rect(x + side * 10 * (i / 20) ** 2, y - 22 * (i / 20), 1, 1, C.paper); // 줄
    for (let i = 0; i <= 14; i++) rect(tip.x + side * i, tip.y - Math.round(i * 0.6), 1, 2, C.woodLight); // 대
    toyFeather(x, y);
    const name = who === TOY_MINE ? '' : nameOfToy(who);
    if (name) touchWord(Math.max(20, Math.min(LW - 20, tip.x + side * 14)), tip.y - 11, name);
  }
}
