// 띠 모드: 방 대신 작업 표시줄 위 투명한 띠에 직원, 고양이, 트리, 눈사람이 선다.
// 직원 상태는 office.js 것을 그대로 쓰고, 여기서는 어디에 서는지와 그리기만 한다.
// 빈 곳은 클릭이 아래 창으로 지나간다. 캐릭터나 카드 위에 마우스가 있을 때만 창이 클릭을 받는다(main.cjs의 stripHot).
'use strict';

let stripMsg = null; // main이 보낸 마지막 상태 { on, w, h, dpr, displays, top }
let stripK = 3, stripU = 3; // 그림 1칸이 실제 몇 픽셀인지, 화면 단위(css)로 몇 칸인지
let stripW = 640, stripG = 100; // 논리 폭, 바닥 높이
let stripDrawn = 0, stripHotNow = false, stripMouse = null, stripInfoUntil = 0;
const stripSpots = new Map(); // sid → { x, to, until, moving, p, gone }
const stripCat = { x: -20, to: 120, until: 0, dir: 1, petUntil: 0, meals: [], there: null, coat: cats[0].coat };
const stripEmperor = { x: -20, to: 60, until: 0, dir: 1, petUntil: 0, meals: [], there: null, coat: cats[1].coat, aloof: true };
const stripSnowy = { x: -20, to: 180, until: 0, dir: 1, petUntil: 0, meals: [], there: null, coat: cats[2].coat, aloof: true };
const stripCats = [stripCat, stripEmperor, stripSnowy]; // cat.js의 cats와 같은 차례
const stripSign = document.getElementById('stripSign');
const STRIP_STAND = new Set(['shelf', 'phone', 'coffee', 'shredder', 'lectern', 'board']); // 책상 없이 서서 하는 일
const SIGN_W = 190; // 안내판 자리(css)

function stripOn() { return Boolean(stripMsg && stripMsg.on); }

function setStrip(m) {
  const was = stripOn();
  stripMsg = m;
  if (was !== m.on) for (const c of stripCats) Object.assign(c, { meals: [], there: null });
  document.documentElement.classList.toggle('strip', m.on);
  stripSign.hidden = !m.on;
  if (!m.on) {
    if (was) catReturn(Math.min(1, Math.max(0, stripCat.x / stripRight())));
    stripHotNow = false;
    cv.style.width = `${LW * S}px`; cv.style.height = `${LH * S}px`;
    for (const k of ['left', 'bottom']) card.style[k] = ''; // 결재판을 원래 자리로
    closeInfo();
    return; // 그림판 크기는 뒤따라 오는 zoom이 맞춘다
  }
  if (!was) {
    closeInfo();
    closeCatPlay(); toggleArcade(false); toggleFortune(false); toggleWear(false); toggleCoffee(false); toggleToss(false); toggleLike(false);
    toggleSettings(false);
    stripSpots.clear();
  }
  stripK = Math.max(1, Math.round(cfg.strip.scale * m.dpr));
  stripU = stripK / m.dpr;
  cv.width = Math.round(m.w * m.dpr); cv.height = Math.round(m.h * m.dpr);
  cv.style.width = `${m.w}px`; cv.style.height = `${m.h}px`;
  stripW = Math.floor(cv.width / stripK); stripG = Math.floor(cv.height / stripK);
  if (!was || stripCat.x < 0) Object.assign(stripCat, { x: 12 + catRatio() * (stripRight() - 24), until: 0 });
  stripCats.forEach((c, i) => { if (i && (!was || c.x < 0)) Object.assign(c, { x: 12 + Math.min(1, Math.max(0, cats[i].x / LW)) * (stripRight() - 24), until: 0 }); });
  stripDrawn = 0;
  document.getElementById('stripNext').hidden = m.displays < 2;
  const pin = document.getElementById('stripPin');
  pin.classList.toggle('on', m.top);
  pin.title = m.top ? '지금은 항상 위예요(누르면 다른 창 뒤로)' : '지금은 다른 창 뒤로 가요(누르면 항상 위)';
}

// ───────── 움직임 ─────────
function stripWalk(s, dt, speed) {
  const d = s.to - s.x, m = speed * dt;
  s.moving = Math.abs(d) > m;
  if (s.moving) { s.dir = Math.sign(d); s.x += s.dir * m; } else s.x = s.to;
}
function stripRight() { return stripW - Math.ceil(SIGN_W / stripU); } // 안내판 앞까지
function stripDecor() { // 오른쪽부터 눈사람, 트리, 츄르통, 밥그릇. end는 직원이 다니는 끝
  const r = stripRight(), d = decor.tree ? { tree: r - 62, snowman: r - 26, end: r - 78 } : { end: r };
  return { ...d, churu: d.end - 6, bowl: d.end - 46, end: d.end - 60 };
}

function stripMove(t, dt) {
  const list = [...people.values(), ...(typeof peers === 'undefined' ? [] : [...peers.values()].filter((p) => !p.me))];
  const end = stripDecor().end, gap = Math.min(110, (end - 20) / Math.max(1, list.length));
  const here = new Set();
  list.forEach((p, i) => {
    here.add(p.sid);
    const home = 30 + gap * i;
    let s = stripSpots.get(p.sid);
    if (!s) stripSpots.set(p.sid, s = { x: snapStrip ? home : -12, to: home, until: 0 });
    s.p = p;
    s.busy = !p.idle && !p.leaving && !p.away;
    if (p.leaving) s.to = p.waveUntil > t ? s.x : -14; // 손을 흔들고 나간다
    else if (p.hand || s.busy) s.to = home;
    else if (t > s.until) { s.to = Math.max(12, Math.min(end, home + (Math.random() - 0.5) * 120)); s.until = t + 8000 + Math.random() * 14000; }
    stripWalk(s, dt, p.leaving ? 60 : 34);
  });
  snapStrip = false;
  for (const [k, s] of stripSpots) {
    if (here.has(k)) continue; // 방에서 먼저 사라진 직원은 띠 끝까지 마저 걸어 나간다
    s.p = { ...s.p, hand: false, idle: true, bubble: '', leaving: true, spot: 'desk' }; s.busy = false; s.to = -14;
    stripWalk(s, dt, 60);
    if (!s.moving) stripSpots.delete(k);
  }
  for (const c of stripCats) stripCatMove(c, dt, t);
}
function stripCatMove(c, dt, t) {
  c.there = null;
  const duty = t > c.petUntil ? catDuty(c) : null;
  if (duty) return stripServe(c, duty, dt, t);
  if (t > c.until && t > c.petUntil) {
    c.to = 12 + Math.random() * (stripRight() - 24); c.until = t + 15000 + Math.random() * 25000;
  }
  if (t > c.petUntil) stripWalk(c, dt, 22); else c.moving = false;
}
// 먹을 것이나 직원 왼쪽에 가서 선다(cat.js의 볼일)
function stripServe(c, duty, dt, t) {
  const m = duty.meal;
  const s = m ? null : stripSpots.get(duty.who.owner || duty.who.sid);
  const at = m ? m.x : s ? s.to : c.x;
  const gap = m ? 11 : s && s.busy && !s.p.hand && !STRIP_STAND.has(s.p.spot) ? 22 : 15; // 책상에 앉은 직원은 책상 옆
  const left = at - gap >= 8;
  if (m || s) c.to = left ? at - gap : at + gap;
  c.until = t + 2500;
  stripWalk(c, dt, duty.speed);
  if (c.moving || (!m && !s)) return;
  c.dir = left ? 1 : -1;
  c.there = duty;
  if (m) catEat(c, m);
}
let snapStrip = true; // 처음 켤 때는 이미 있던 직원을 제자리에 세운다

// ───────── 그리기 ─────────
function stripAt(x, y, fn) { ctx.save(); ctx.translate(Math.round(x), Math.round(y)); fn(); ctx.restore(); }
function stripTag(x, y, text, bg, fg, border) {
  ctx.save();
  ctx.font = `600 5.2px ${FONT}`; ctx.textAlign = 'center';
  const w = Math.ceil(ctx.measureText(text).width) + 6;
  x = Math.round(Math.max(w / 2 + 2, Math.min(stripW - w / 2 - 2, x)));
  if (border) rect(x - w / 2 - 1, y - 1, w + 2, 9, border);
  rect(x - w / 2, y, w, 7, bg);
  ctx.fillStyle = fg; ctx.fillText(text, x, y + 5.5);
  ctx.restore();
  return { x: x - w / 2, y, w, h: 7 };
}
function stripDesk(p, typing, t) {
  rect(-15, -10, 30, 2, C.woodLight); rect(-14, -8, 28, 4, C.wood);
  rect(-13, -4, 2, 4, C.woodDark); rect(11, -4, 2, 4, C.woodDark);
  rect(5, -17, 9, 7, C.metalDark); if (typing) rect(6, -16, 7, 1, C.glow);
  if (typing && Math.floor(t / 180) % 2) rect(-5, -10, 5, 1, C.bubble);
  rect(-11, -13, 3, 3, p.shirt);
}
function stripSnowman() {
  const ball = (x, y, w, h) => { rect(x - 1, y, w + 2, h, C.snowEdge); rect(x, y - 1, w, h + 1, C.snowEdge); rect(x, y, w, h, C.snow); }; // 밝은 배경에서도 보이게 테두리
  ball(-8, -11, 16, 11); ball(-6, -20, 12, 9); ball(-4, -28, 8, 8);
  rect(-5, -30, 10, 2, C.hair); rect(-3, -34, 6, 4, C.hair);
  rect(-2, -25, 1, 1, C.hair); rect(1, -25, 1, 1, C.hair); rect(-1, -24, 3, 1, C.warn);
  rect(-5, -20, 10, 2, C.ramen); rect(3, -18, 2, 5, C.ramen);
  rect(-12, -17, 5, 1, C.woodDark); rect(7, -17, 5, 1, C.woodDark);
}
function stripDrawCat(c, t) {
  const pet = t < c.petUntil, duty = c.there;
  const pose = pet ? 'pet' : c.moving ? 'walk' : !duty ? 'sleep' : duty.meal ? (duty.meal.kind === 'churu' ? 'lick' : 'eat') : 'sit';
  if (CAT_FUR[c.coat].pale) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) drawCatAt(Math.round(c.x) + dx, stripG + dy, c.dir, pose, t, c.coat, true); // 밝은 배경에서도 보이게 테두리
  drawCatAt(c.x, stripG, c.dir, pose, t, c.coat); // 같은 고양이(cat.js)
  if (pet) drawHeart(c.x, stripG - 20, c.petUntil - t);
  else if (duty) {
    if (catMeows(duty)) drawMeow(...(c.x > 26 ? [c.x - c.dir * 15, stripG - 9] : [c.x, stripG - 18]), isDog(c));
    else if (duty.kind === 'sad' && t % 5000 < PET_MS) drawHeart(c.x, stripG - 20, PET_MS - (t % 5000));
  } else if (!c.moving && Math.floor(t / 700) % 3) stripTag(c.x + 8 * (c.dir || 1), stripG - 19 - Math.floor((t / 400) % 3), 'z', C.trim, C.text);
}

function stripPerson(s, t) {
  const p = s.p, stand = STRIP_STAND.has(p.spot);
  const sit = s.busy && !s.moving && !p.hand && !stand;
  const x = Math.round(s.x);
  // 아직 걷는 중이면 커피잔이나 책은 도착해서 든다
  drawWalker({ ...p, x, y: sit ? stripG - 6 : stripG, moving: s.moving, spot: p.spot === 'lectern' ? 'shelf' : p.spot }, t, sit);
  if (sit) stripAt(x, stripG, () => stripDesk(p, true, t));
  const top = stripG - (sit ? 35 : 30) - (p.rainLevel ? 7 : 0);
  if (p.leaving && s.x < 4) return;
  p.askBox = null;
  p.tagBox = stripTag(x, top, shortText(nameOf(p), 12) + (p.away ? ' · 자리 비움' : ''), p.hand ? C.hand : C.trim, p.hand ? C.bubbleText : C.text, p.peer ? cfg.share.peerColor : p.dept ? p.dept.color : null);
  if (p.bubble && (p.hand || t - p.bubbleAt < (p.bubbleMs || BUBBLE_MS))) p.askBox = stripTag(x, top - 11, shortText(p.bubble, 24), p.hand ? C.hand : C.bubble, C.bubbleText);
}

// office.js의 draw가 띠 모드일 때 대신 부른다. 초당 cfg.strip.fps번만 그린다.
function drawStrip() {
  const t = now();
  if (stripDrawn && t - stripDrawn < 1000 / cfg.strip.fps - 4) return;
  const dt = Math.min(0.2, stripDrawn ? (t - stripDrawn) / 1000 : 0);
  stripDrawn = t;
  stripMove(t, dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  // 바닥을 화면 아래 끝에 딱 맞춘다(나눠떨어지지 않는 높이는 위에 남긴다)
  ctx.setTransform(stripK, 0, 0, stripK, 0, cv.height - stripG * stripK);
  ctx.imageSmoothingEnabled = false;
  const d = stripDecor();
  if (d.tree) stripAt(d.tree - 7, stripG - 65, () => drawTree(t));
  if (d.snowman) stripAt(d.snowman, stripG, stripSnowman);
  const meals = stripCats.flatMap((c) => c.meals), meal = (kind) => meals.find((m) => m.kind === kind);
  drawChuruCan(d.churu, stripG);
  for (const c of stripCats) stripDrawCat(c, t);
  drawBowl(d.bowl, stripG, meal('bowl')); // 먹을 때 얼굴이 그릇 뒤로
  for (const m of meals) drawMeal({ ...m, y: stripG });
  larderTag(d.bowl, stripG, d.churu, stripG, t);
  const front = (s) => (s.p.hand ? 2 : s.p.leaving ? 0 : 1); // 손 든 직원이 맨 앞, 나가는 직원이 맨 뒤
  for (const s of [...stripSpots.values()].sort((a, b) => front(a) - front(b))) stripPerson(s, t);
  const n = new Map();
  for (const h of hires.values()) { // 새 직원은 데려온 세션 옆에
    const s = stripSpots.get(h.owner);
    if (!s) continue;
    const i = n.get(h.owner) || 0; n.set(h.owner, i + 1);
    drawWalker({ ...h, x: s.x + 21 + i * 10, y: stripG, moving: s.moving, spot: h.spot === 'lectern' ? 'shelf' : h.spot }, t, false);
  }
  stripSignText();
  showWaiting();
  stripPlaceCard();
  if (infoSid && t > stripInfoUntil) closeInfo(); // 띠에서는 바깥을 눌러 닫을 수 없어 스스로 닫힌다
  else if (infoSid) placeInfo();
  stripHot();
}

function stripSignText() {
  const d = new Date(), wait = [...people.values()].filter((p) => p.hand).length;
  const set = (id, text) => { const e = document.getElementById(id); if (e.textContent !== text) e.textContent = text; };
  set('stripClock', d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }));
  set('stripCount', wait ? `기다림 ${wait}` : people.size ? `직원 ${people.size}명` : '모두 퇴근');
  stripSign.classList.toggle('wait', wait > 0);
}

// ───────── 카드 자리 ─────────
function stripAnchor(sid, width) {
  const s = stripSpots.get(sid);
  const x = s ? s.x * stripU : stripMsg.w - SIGN_W;
  return Math.max(4, Math.min(stripMsg.w - width - 4, x - width / 2));
}
function stripPlaceCard() { // 결재판은 손 든 직원 머리 위에
  if (card.hidden || !queue[0]) return;
  const w = card.offsetWidth;
  card.style.left = `${stripAnchor(queue[0].req.sid, w) + w / 2}px`; // 카드는 가운데 기준
  card.style.bottom = `${50 * stripU}px`;
}
function placeStripInfo(p) {
  info.style.left = `${stripAnchor(p.sid, info.offsetWidth)}px`;
  info.style.top = `${Math.max(4, stripMsg.h - 50 * stripU - info.offsetHeight)}px`;
}

// ───────── 마우스 ─────────
function stripHit(mx, my) {
  const x = mx / stripU, up = (stripMsg.h - my) / stripU; // 바닥에서 얼마나 위인지
  if (up < 0) return null;
  const ask = askAt(x, stripG - up); // 결재를 기다리는 노란 글자(approval.js)
  if (ask) return ask;
  const d = stripDecor(); // 고양이나 직원이 앞에 있어도 그릇은 눌린다
  if (Math.abs(x - d.churu) <= 5 && up <= 15) return 'churu';
  if (Math.abs(x - d.bowl) <= 6 && up <= 7) return 'bowl';
  for (const s of [...stripSpots.values()].reverse()) if (!s.p.leaving && Math.abs(x - s.x) <= 9 && up <= 37) return s.p;
  return (up <= 13 && stripCats.find((c) => Math.abs(x - c.x) <= 10)) || null;
}
function stripHot() {
  const m = stripMouse;
  const e = m && document.elementFromPoint(m.x, m.y);
  const onCard = Boolean(e && e !== cv && e !== document.body && e !== document.documentElement);
  const hit = e === cv ? stripHit(m.x, m.y) : null;
  if (onCard && info.contains(e)) stripInfoUntil = now() + 6000;
  cv.style.cursor = hit ? 'pointer' : 'default';
  const hot = onCard || Boolean(hit);
  if (hot !== stripHotNow) { stripHotNow = hot; window.office.stripHot(hot); }
}
// 방의 마우스 처리(명찰, 도감 등)보다 먼저 받아서 띠에서는 여기서 끝낸다
window.addEventListener('mousemove', (ev) => {
  if (!stripOn()) return;
  stripMouse = { x: ev.clientX, y: ev.clientY };
  stripHot();
  if (ev.target === cv) ev.stopImmediatePropagation();
}, true);
document.documentElement.addEventListener('mouseleave', () => { if (stripOn()) { stripMouse = null; stripHot(); } });
window.addEventListener('click', (ev) => {
  if (!stripOn() || ev.target !== cv) return;
  ev.stopImmediatePropagation();
  const hit = stripHit(ev.clientX, ev.clientY);
  if (stripCats.includes(hit)) { hit.petUntil = now() + PET_MS; honorCare(); closeInfo(); }
  else if (hit === 'bowl') serveMine('bowl', stripDecor().bowl, 0, true);
  else if (hit === 'churu') serveMine('churu', stripDecor().churu - 12, 0, true);
  else if (hit) { stripInfoUntil = now() + 6000; openInfo(hit); } else closeInfo();
}, true);

window.addEventListener('dblclick', (ev) => { // 빈 곳은 아래 창 몫이라 간식은 고양이를 두 번 눌러 준다
  if (!stripOn() || ev.target !== cv) return;
  ev.stopImmediatePropagation();
  const c = stripHit(ev.clientX, ev.clientY);
  if (stripCats.includes(c)) giveMeal(c, 'snack', c.x + (c.x > stripRight() - 30 ? -18 : 18));
}, true);

document.getElementById('stripBtn').addEventListener('click', () => window.office.stripMode(true));
document.getElementById('stripRoom').addEventListener('click', () => window.office.stripMode(false));
document.getElementById('stripNext').addEventListener('click', () => window.office.stripNext());
document.getElementById('stripPin').addEventListener('click', () => window.office.stripPin());
document.getElementById('stripClose').addEventListener('click', () => window.office.close());
window.office.onStrip((m) => { if (cfg) setStrip(m); else stripMsg = m; }); // 설정을 읽기 전이면 office.js가 시작할 때 적용한다
