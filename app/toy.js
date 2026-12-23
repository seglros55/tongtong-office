// 고양이 낚싯대: 장난감 상자를 누르면 판이 열리고, 왔다 갔다 하는 바늘을 녹색 칸에서 멈추면 고른 친구가 깃털을 잡고 호감도가 오른다.
// 호감도는 저마다 자기 컴퓨터(손님은 브라우저)에 쌓이고 점수에 따라 칭호를 얻는다(fun.js). 방장 창과 손님 화면이 같이 쓴다.
// 노는 동안 방에서는 그 친구가 깃털 옆에서 폴짝거린다. 쫓아가는 것은 방장 창의 진짜 고양이가 하고(cat.js가 toyFor를 부른다),
// 손님은 깃털 자리만 보내고 방장 것은 고양이 모습에 실려 간다(visit.js).
'use strict';

const TOY_BOX = { x: 1, y: 170 };
const TOY_MINE = 'me', TOY_IDLE = 25000, TOY_LOST = 6000, TOY_SPEED = 75;
TOUCH.toy = { at: [0, 146, 14, 171], ms: 1 };
const toys = new Map(); // 누구 → { x, y: 지금 그리는 자리, tx, ty: 가려는 자리, at: 마지막 소식, pet: 몇 번째 친구와 노는지(1부터) }
let toySent = 0, toySentTo = '';

function toyOn() { return toys.has(TOY_MINE); }
function toyMove(who, x, y, pet) {
  const o = toys.get(who) || { x, y };
  toys.set(who, Object.assign(o, { tx: Math.max(6, Math.min(LW - 6, x)), ty: Math.max(68, Math.min(174, y)), at: Date.now(), pet: pet || 0 }));
  return o;
}
function toyMsg() { // 손님: 보낼 것이 있으면 { x, y, cat }. 바뀌면 0.4초마다, 그대로여도 2초마다
  const o = toys.get(TOY_MINE), t = Date.now(), to = o ? `${Math.round(o.tx)},${Math.round(o.ty)},${o.pet}` : '';
  if (!o || t - toySent < (to === toySentTo ? 2000 : 400)) return null;
  toySent = t; toySentTo = to;
  return { x: Math.round(o.tx), y: Math.round(o.ty), cat: o.pet };
}

// ---- 호감도 ----
const LOVE_STEPS = [[0, '낯가려요'], [30, '궁금해해요'], [100, '친해졌어요'], [250, '단짝이에요'], [500, '가족이에요']];
const loves = {}; // `몇 번째 자리` + 털 → 점수. 다른 친구로 바꾸면 새로 사귄다
try { for (const [k, n] of Object.entries(JSON.parse(localStorage.getItem('petLove')) || {})) if (/^[1-3][a-z]{1,16}$/.test(k) && n > 0) loves[k] = Math.floor(n); } catch {}
function loveKey(i) { return `${i + 1}${catPlay.list()[i].coat}`; }
function loveOf(i) { return loves[loveKey(i)] || 0; }
function loveTotal() { return Object.values(loves).reduce((a, b) => a + b, 0); }
function loveStep(n) { return LOVE_STEPS.reduce((k, [min], i) => (n >= min ? i : k), 0); }
function loveAdd(i, n) {
  const key = loveKey(i);
  loves[key] = (loves[key] || 0) + n;
  try { localStorage.setItem('petLove', JSON.stringify(loves)); } catch {}
}

// ---- 판 ----
const PLAY = { x: 36, y: 22, w: 248, h: 150 }, PLAY_BAR = { x: 56, y: 146, w: 208, h: 11 }, PLAY_TURNS = 10;
// 자리마다 성격이 다르다. ms: 바늘이 끝에서 끝까지 가는 시간, wide: 녹색 칸 너비(막대의 몇 할), drift: 녹색 칸도 움직인다, plus: 덤
const TEMPERS = [
  { name: '장난꾸러기', ms: 1250, wide: 0.2, drift: 0, plus: 0 },
  { name: '도도해요', ms: 950, wide: 0.16, drift: 0, plus: 1 },
  { name: '느긋해요', ms: 1500, wide: 0.22, drift: 0.1, plus: 0 },
];
// phase: aim(바늘이 움직인다) → show(잡았는지 보여 준다) → aim … → end(결과)
const catPlay = { on: false, pet: 0, phase: 'aim', at: 0, turn: 0, gain: 0, combo: 0, best: 0, hit: null, zone: 0.5, stop: 0, acted: 0, up: '', told: false, list: () => [], spot: () => [150, 92], end() {}, brag: null };
function closeUp() { return tankOpen || catPlay.on; } // 방을 가리는 큰 그림이 떠 있다
function petCalled(i) { const c = catPlay.list()[i]; return c.name || CAT_FUR[c.coat].name; }
function petHere(i) { const c = catPlay.list()[i]; return Boolean(c) && c.on !== false; } // on은 손님 화면에만 있다
function openCatPlay() {
  const first = petHere(catPlay.pet) ? catPlay.pet : [0, 1, 2].find(petHere);
  closeTank();
  catPlay.on = true;
  newRound(first);
}
function closeCatPlay() {
  if (!catPlay.on) return;
  catPlay.on = false;
  toys.delete(TOY_MINE);
  catPlay.end(catPlay.told);
  catPlay.told = false;
}
function newRound(i) {
  Object.assign(catPlay, { pet: i, turn: 0, gain: 0, combo: 0, best: 0, hit: null, up: '', from: loveOf(i) });
  nextTurn(Date.now());
}
function nextTurn(t) {
  const wide = TEMPERS[catPlay.pet].wide;
  Object.assign(catPlay, { phase: 'aim', at: t, acted: t, zone: wide / 2 + 0.1 + Math.random() * (0.8 - wide), hit: null });
}
function needleAt(t) { // 0~1. 뒤로 갈수록 조금씩 빨라진다
  const k = ((t - catPlay.at) / (TEMPERS[catPlay.pet].ms * (1 - catPlay.turn * 0.03))) % 2;
  return k < 1 ? k : 2 - k;
}
function zoneAt(t) { return catPlay.zone + Math.sin((t - catPlay.at) / 900) * TEMPERS[catPlay.pet].drift * Math.min(1, (0.9 - Math.abs(catPlay.zone - 0.5) * 2)); }
function swingFeather(t) { // 바늘을 멈춘다
  const f = catPlay, m = TEMPERS[f.pet], pos = needleAt(t), zone = zoneAt(t), off = Math.abs(pos - zone);
  const kind = off <= m.wide / 6 ? 'best' : off <= m.wide / 2 ? 'good' : off <= m.wide / 2 + 0.06 ? 'near' : 'miss';
  const caught = kind === 'best' || kind === 'good';
  f.combo = caught ? f.combo + 1 : 0;
  const n = { best: 5, good: 3, near: 1, miss: 0 }[kind] + (caught ? m.plus + (f.combo >= 3 ? 1 : 0) : 0), was = loveStep(loveOf(f.pet));
  if (kind === 'best') f.best++;
  if (n) loveAdd(f.pet, n);
  f.up = loveStep(loveOf(f.pet)) > was ? LOVE_STEPS[loveStep(loveOf(f.pet))][1] : f.up;
  Object.assign(f, { phase: 'show', at: t, acted: t, stop: pos, held: zone, gain: f.gain + n, hit: { kind, n, caught }, told: true });
  fishTune(caught ? 'fishGet' : kind === 'near' ? 'fishBite' : 'clock');
}
function playStep(t) {
  const f = catPlay;
  if (f.phase !== 'show' || t - f.at < 1100) return;
  if (++f.turn < PLAY_TURNS) return nextTurn(t);
  f.phase = 'end'; f.at = t;
  honorCount.love = loveTotal(); saveHonors();
  fishTune('fishNew');
}
function playTabs() { return [0, 1, 2].filter(petHere).map((i, n) => ({ i, x: PLAY.x + 6 + n * 72, y: PLAY.y + 5, w: 70, h: 20 })); }
const PLAY_AGAIN = { x: 92, y: 134, w: 62, h: 16 }, PLAY_BRAG = { x: 166, y: 134, w: 62, h: 16 };
function inBox(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
function playOut(x, y) { return !inBox({ x: PLAY.x - 4, y: PLAY.y - 4, w: PLAY.w + 8, h: PLAY.h + 8 }, x, y) || (x > PLAY.x + PLAY.w - 16 && y < PLAY.y + 16); }
function playClick(x, y) { // 단추들. 바늘 멈추기는 누르는 순간(pointerdown)에 한다
  if (playOut(x, y)) return closeCatPlay();
  const tab = playTabs().find((b) => inBox(b, x, y));
  if (tab) { if (tab.i !== catPlay.pet) { saveLoveHonor(); newRound(tab.i); } return; }
  if (catPlay.phase !== 'end') return;
  if (inBox(PLAY_AGAIN, x, y)) return newRound(catPlay.pet);
  if (inBox(PLAY_BRAG, x, y) && catPlay.brag && catPlay.brag.can()) {
    const n = loveOf(catPlay.pet);
    catPlay.brag.say(`🪶 ${petCalled(catPlay.pet)} 호감도 ${n}점! 이제 「${LOVE_STEPS[loveStep(n)][1]}」`);
  }
}
function saveLoveHonor() { if (honorCount.love !== loveTotal()) { honorCount.love = loveTotal(); saveHonors(); } }
// 방 그림에 건다. 다른 누르기보다 먼저 받게 office.js와 guestplay.js가 먼저 부른다. at(ev)는 방 안 자리, how는 catPlay에 채울 것
function bindCatPlay(at, how) {
  Object.assign(catPlay, how);
  const busy = () => catPlay.on && !(typeof stripOn === 'function' && stripOn());
  let swung = false;
  cv.addEventListener('pointerdown', (ev) => {
    swung = false;
    if (!busy() || ev.button) return;
    ev.stopImmediatePropagation();
    const [x, y] = at(ev);
    if (catPlay.phase === 'end' || playOut(x, y) || playTabs().some((b) => inBox(b, x, y))) return;
    swung = true;
    if (catPlay.phase === 'aim') swingFeather(Date.now());
  }, true);
  cv.addEventListener('click', (ev) => {
    if (!busy() && !swung) return;
    ev.stopImmediatePropagation();
    if (!swung) playClick(...at(ev));
    swung = false;
  }, true);
  cv.addEventListener('dblclick', (ev) => { if (busy()) ev.stopImmediatePropagation(); }, true);
  cv.addEventListener('mousemove', (ev) => { if (busy()) { ev.stopImmediatePropagation(); cv.style.cursor = 'pointer'; } }, true);
  window.addEventListener('keydown', (ev) => {
    if (!busy() || ev.target.closest?.('input, textarea, button, select')) return;
    if (ev.key === 'Escape') closeCatPlay();
    else if (ev.key !== ' ') return;
    else if (!ev.repeat && catPlay.phase === 'aim') swingFeather(Date.now());
    else if (!ev.repeat && catPlay.phase === 'end' && Date.now() - catPlay.at > 600) newRound(catPlay.pet);
    ev.preventDefault(); ev.stopImmediatePropagation();
  }, true);
  setInterval(() => {
    const t = Date.now();
    if (busy() && t - catPlay.acted < TOY_IDLE) toyMove(TOY_MINE, ...catPlay.spot(), catPlay.pet + 1); // 방에서도 놀고 있는 모습
    else toys.delete(TOY_MINE); // 판만 열어 두고 가만히 있으면 방의 친구는 놓아준다
    if (busy() && !petHere(catPlay.pet)) closeCatPlay();
    for (const [who, o] of toys) if (t - o.at > (o.keep || TOY_LOST)) toys.delete(who);
  }, 250);
}

// ---- 판 그리기 ----
function drawPlayHeart(x, y, on) { const c = on ? C.ramen : C.metal; rect(x, y, 2, 2, c); rect(x + 3, y, 2, 2, c); rect(x, y + 1, 5, 1, c); rect(x + 1, y + 2, 3, 1, c); rect(x + 2, y + 3, 1, 1, c); }
function playButton(b, text) { rect(b.x, b.y, b.w, b.h, C.trim); rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, C.hand); fishText(text, b.x + b.w / 2, b.y + 10.5, 7, C.bubbleText); }
function drawCatPlay(t) {
  if (!catPlay.on) return;
  playStep(t);
  const f = catPlay, { x, y, w, h } = PLAY, c = f.list()[f.pet];
  ctx.save();
  ctx.globalAlpha = 0.55; rect(0, 14, LW, LH - 14, C.bg); ctx.globalAlpha = 1;
  rect(x - 4, y - 4, w + 8, h + 8, C.trim); rect(x - 3, y - 3, w + 6, h + 6, C.metal);
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  rect(x, y, w, h, C.wall); rect(x, y + 74, w, h - 74, C.wood); rect(x, y + 74, w, 2, C.woodDark);
  for (let i = 1; i < 4; i++) rect(x, y + 74 + i * 20, w, 1, C.woodDark);
  rect(x + 44, y + 98, 160, 14, C.ribbon); rect(x + 48, y + 96, 152, 18, C.ribbon); rect(x + 52, y + 100, 144, 10, C.catPink); // 깔개
  for (const b of playTabs()) {
    const n = loveStep(loveOf(b.i)), on = b.i === f.pet;
    rect(b.x, b.y, b.w, b.h, C.trim); rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, on ? C.hand : C.bubble);
    fishText([...petCalled(b.i)].slice(0, 7).join(''), b.x + b.w / 2, b.y + 9, 7, C.bubbleText);
    for (let i = 0; i < 4; i++) drawPlayHeart(b.x + b.w / 2 - 14 + i * 7, b.y + 12, i < n);
  }
  rect(x + w - 13, y + 3, 10, 10, C.trim); // 닫기
  for (let i = 0; i < 5; i++) { rect(x + w - 10 + i, y + 6 + i, 1, 1, C.text); rect(x + w - 6 - i, y + 6 + i, 1, 1, C.text); }
  if (f.phase === 'end') drawPlayEnd(t); else drawPlayTurn(t, c);
  ctx.restore();
}
function drawPlayTurn(t, c) {
  const f = catPlay, m = TEMPERS[f.pet], aim = f.phase === 'aim', age = t - f.at, pos = aim ? needleAt(t) : f.stop, zone = aim ? zoneAt(t) : f.held;
  const mid = PLAY.x + PLAY.w / 2, floor = PLAY.y + 110, close = Math.abs(pos - zone) <= m.wide / 2;
  const fx = mid + (pos - 0.5) * 130, fy = PLAY.y + 56 + Math.sin(t / 150) * 2, dir = fx < mid ? -1 : 1;
  let cx = mid, cy = floor, pose = 'sit', face = dir;
  if (aim) { if (close) cx += Math.floor(t / 60) % 2 ? 1 : -1; } // 덮칠까 말까 씰룩씰룩
  else if (f.hit.caught) { const k = Math.min(1, age / 420); cx = mid + (fx - mid) * 0.7 * k; cy = floor - Math.sin(k * Math.PI) * 34; pose = k < 1 ? 'poke' : 'pet'; }
  else if (f.hit.kind === 'near') pose = 'poke';
  else face = -dir; // 흥
  ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); ctx.scale(4, 4); drawCatAt(0, 0, face, pose, t, c.coat); ctx.restore();
  const held = !aim && f.hit.caught && age > 200, tx = held ? cx + face * 14 : fx, ty = held ? cy - 24 : fy; // 잡힌 깃털은 앞발에
  for (let i = 0; i <= 60; i++) { const k = i / 60; rect(PLAY.x + PLAY.w - 6 + (tx + 10 - PLAY.x - PLAY.w + 6) * k, PLAY.y + 62 + (PLAY.y + 32 - PLAY.y - 62) * k - Math.sin(k * Math.PI) * 4, 4, 2, k < 0.2 ? C.woodDark : C.woodLight); } // 대
  for (let i = 0; i <= 20; i++) rect(tx + 10 - 10 * (i / 20) ** 2, PLAY.y + 32 + (ty - PLAY.y - 32) * (i / 20), 1, 2, C.paper); // 줄
  ctx.save(); ctx.translate(Math.round(tx), Math.round(ty)); ctx.scale(2, 2); toyFeather(0, 0); ctx.restore();
  // 게이지
  const b = PLAY_BAR, seg = (a, z, color) => { const l = Math.max(0, a), r = Math.min(1, z); rect(b.x + l * b.w, b.y, (r - l) * b.w, b.h, color); };
  rect(b.x - 2, b.y - 2, b.w + 4, b.h + 4, C.trim); rect(b.x, b.y, b.w, b.h, C.metalDark);
  seg(zone - m.wide / 2 - 0.06, zone + m.wide / 2 + 0.06, C.hand); seg(zone - m.wide / 2, zone + m.wide / 2, C.plant); seg(zone - m.wide / 6, zone + m.wide / 6, C.pinTerm);
  const nx = b.x + pos * b.w; rect(nx - 2, b.y - 5, 4, b.h + 9, C.trim); rect(nx - 1, b.y - 4, 2, b.h + 7, C.paper);
  fishText(`${f.turn + 1}/${PLAY_TURNS}`, PLAY.x + 14, b.y - 6, 7, C.paper); fishText(`+${f.gain}`, PLAY.x + PLAY.w - 16, b.y - 6, 7, C.hand);
  if (aim) {
    if (!f.turn) playLine('녹색 칸에 올 때 누르세요. 가운데일수록 좋아해요');
    else if (f.combo >= 2) playLine(`${f.combo}번 연달아 성공!`);
    return;
  }
  const say = { best: '완벽해요!', good: '잡았다!', near: '아깝다!', miss: '흥!' }[f.hit.kind], up = Math.min(8, age / 60);
  fishText(say, mid, PLAY.y + 42 - up, 12, f.hit.caught ? C.hand : C.paper);
  if (f.hit.n) fishText(`호감도 +${f.hit.n}`, mid, PLAY.y + 53 - up, 7, C.paper);
  if (f.hit.caught && age > 420) for (let i = 0; i < 3; i++) drawHeart(cx - 24 + i * 24, cy - 46 + (i % 2) * 8, PET_MS - age);
}
function playLine(text) { fishText(text, PLAY.x + PLAY.w / 2, PLAY.y + PLAY.h - 4.5, 7, C.paper); }
function drawPlayEnd(t) {
  const f = catPlay, mid = PLAY.x + PLAY.w / 2, n = loveOf(f.pet), k = loveStep(n), next = LOVE_STEPS[k + 1], c = f.list()[f.pet];
  rect(mid - 88, PLAY.y + 30, 176, 114, C.trim); rect(mid - 86, PLAY.y + 32, 172, 110, C.bubble);
  ctx.save(); ctx.translate(mid - 60, PLAY.y + 74); ctx.scale(2, 2); drawCatAt(0, 0, 1, f.gain ? 'pet' : 'sit', t, c.coat); ctx.restore();
  fishText(`호감도 +${f.gain}`, mid + 18, PLAY.y + 47, 11, C.bubbleText);
  fishText(f.up ? `이제 「${f.up}」!` : `${n}점, ${LOVE_STEPS[k][1]}`, mid + 18, PLAY.y + 59, 7, f.up ? C.bad : C.bubbleText);
  const from = LOVE_STEPS[k][0], part = next ? (n - from) / (next[0] - from) : 1;
  rect(mid - 30, PLAY.y + 65, 100, 6, C.trim); rect(mid - 29, PLAY.y + 66, 98, 4, C.metal); rect(mid - 29, PLAY.y + 66, 98 * part, 4, C.ramen);
  fishText(next ? `「${next[1]}」까지 ${next[0] - n}점` : '더없이 친한 사이예요', mid + 20, PLAY.y + 80, 6, C.woodDark);
  const total = loveTotal(), title = LOVE_TITLES.map((id) => HONORS[id]).reverse().find((o) => o.need > total);
  fishText(title ? `모두 ${total}점, 칭호 「${title.name}」까지 ${title.need - total}점` : `모두 ${total}점, 호감도 칭호를 다 모았어요`, mid, PLAY.y + 96, 6.5, C.bubbleText);
  playButton(PLAY_AGAIN, '한 판 더');
  if (f.brag && f.brag.can()) playButton(PLAY_BRAG, '채팅에 자랑');
}

// ---- 쫓아가기(방장 창). 깃털 옆 바닥으로 가고, 자리가 조금 바뀐 것으로는 길을 다시 찾지 않는다 ----
function toyFor(c) {
  const mine = [...toys].filter(([, o]) => !o.pet || cats[o.pet - 1] === c); // 고른 친구만 온다
  if (!mine.length) { c.toyTo = null; return null; }
  const [who, o] = mine.sort(([, a], [, b]) => Math.hypot(a.tx - c.x, a.ty - c.y) - Math.hypot(b.tx - c.x, b.ty - c.y))[0], t = Date.now(), old = c.toyTo;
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
    const name = who ? '' : nameOfToy(who); // 방장 것만. 손님은 제 캐릭터가 들고 있다
    if (name) touchWord(Math.max(20, Math.min(LW - 20, tip.x + side * 14)), tip.y - 11, name);
  }
}
