// 사무실 고양이와 강아지(환경설정에서 고른다, settings.js): 방을 돌아다니다 빈 책상에서 자고, 창밖을 보고, 파쇄기를 건드린다. 띠 모드(strip.js)에서도 같은 고양이다.
// 손님 화면에는 이 고양이의 모습만 보낸다(visit.js). 일하는 직원과는 상관없이 움직인다.
'use strict';

const CAT_Y = 84; // 고양이가 다니는 복도(발 기준)
const CAT_SPEED = 24;
const cat = { x: 150, y: CAT_Y, dir: 1, path: [], spot: null, until: 0, petUntil: 0, at: 0, meals: [], goal: null, coat: 'orange', name: '', hover: false };
// 러시안 블루 「황제」: 먹을 것에는 오지만 결재와 위로는 치즈 고양이에게 맡기고, 캣타워를 좋아한다
const emperor = { x: 40, y: CAT_Y, dir: 1, path: [], spot: null, until: 0, petUntil: 0, at: 0, meals: [], goal: null, coat: 'blue', name: '황제', aloof: true, loves: 'tower', hover: false };
// 하얀 고양이: 이름은 방장이 짓는다. 볼일은 둘째처럼 먹을 것만 챙기고, 어항 구경을 좋아한다
const snowy = { x: 240, y: CAT_Y, dir: -1, path: [], spot: null, until: 0, petUntil: 0, at: 0, meals: [], goal: null, coat: 'white', name: '', aloof: true, loves: 'tank', hover: false };
const cats = [cat, emperor, snowy]; // 차례는 손님 화면과 저장된 이름에서도 같다. 새 고양이는 뒤에 붙인다
// 방장이 지어 준 이름(catname.js). 비우면 처음 이름으로 돌아간다
const CAT_FIRST = cats.map((c) => ({ coat: c.coat, name: c.name }));
function firstName(c) { const f = CAT_FIRST[cats.indexOf(c)]; return f.coat === c.coat ? f.name : ''; } // 다른 친구로 바꾸면 처음 이름도 없다
try { const k = JSON.parse(localStorage.getItem('petCoats')); cats.forEach((c, i) => { if (k && Object.hasOwn(CAT_FUR, k[i])) { c.coat = k[i]; c.name = firstName(c); } }); } catch {}
try { const k = JSON.parse(localStorage.getItem('catNames')); cats.forEach((c, i) => { if (k && typeof k[i] === 'string' && k[i]) c.name = k[i]; }); } catch {}
function savePets() {
  localStorage.setItem('petCoats', JSON.stringify(cats.map((c) => c.coat)));
  localStorage.setItem('catNames', JSON.stringify(cats.map((c) => (c.name === firstName(c) ? '' : c.name))));
}
function renamePet(c, text) {
  const was = c.name;
  c.name = [...text.replace(/\s+/g, ' ').trim()].slice(0, 10).join('') || firstName(c);
  savePets();
  if (c.name !== was) c.petUntil = Date.now() + PET_MS; // 마음에 든다고 하트와 새 이름표
}
// i번째 친구를 바꾼다. 지어 준 이름은 그대로 두고, 하던 일은 멈추고 인사한다
function setPet(i, coat) {
  const c = cats[i];
  if (c.coat === coat) return;
  const kept = c.name === firstName(c) ? '' : c.name;
  c.coat = stripCats[i].coat = coat;
  c.name = kept || firstName(c);
  if (isDog(c) && c.spot && c.spot.id === 'tower') Object.assign(c, { path: catOut(c), spot: null, until: 0 }); // 강아지는 캣타워에서 내려온다
  c.petUntil = Date.now() + PET_MS;
  savePets();
}

// ───────── 볼일: 먹을 것, 결재, 위로 ─────────
// 방과 띠가 같이 쓴다. 먹을 것은 사람이 방금 준 것이라 가장 먼저 챙기고, 그다음 손 든 직원, 실패한 직원 차례다.
let catWatch = null; // 지켜보는 직원 { who, kind, at }

function giveMeal(c, kind, x, y) {
  if (kind === 'snack' ? c.meals.filter((m) => m.kind === kind).length >= 5 : c.meals.some((m) => m.kind === kind)) return;
  c.meals.push({ kind, x, y, at: Date.now(), eatAt: 0 });
  c.petUntil = 0;
}
// 밥, 츄르, 바닥 간식은 가까운 고양이가 먹는다(밥그릇과 츄르는 한 번에 하나). 먹던 고양이보다 노는 고양이가 먼저
function feedCats(kind, x, y, list = cats) {
  if (kind !== 'snack' && list.some((c) => c.meals.some((m) => m.kind === kind))) return;
  const far = (c) => Math.hypot(c.x - x, (c.y || 0) - (y || 0)) + (c.meals.length ? 1000 : 0);
  giveMeal(list.reduce((a, b) => (far(b) < far(a) ? b : a)), kind, x, y);
}
function catDuty(c) {
  const eating = c.meals.find((m) => m.eatAt); // 먹던 것은 마저 먹는다
  const meal = eating || c.meals.find((m) => m.kind === 'churu') || c.meals[0];
  if (meal) return { kind: 'meal', meal, speed: MEALS[meal.kind].speed };
  if (c.aloof) return toyFor(c);
  const t = now();
  const keep = (kind, list) => {
    if (!list.length) return null;
    if (!catWatch || catWatch.kind !== kind || !list.includes(catWatch.who)) catWatch = { kind, who: list[0], at: Date.now() };
    return { kind, who: catWatch.who, at: catWatch.at, speed: kind === 'hand' ? 70 : 40 };
  };
  const hands = [...people.values()].filter((p) => p.hand && !p.leaving);
  const front = queue[0] && hands.find((p) => p.sid === queue[0].req.sid); // 결재판에 떠 있는 직원부터
  if (front && catWatch && catWatch.who !== front) catWatch = null;
  const sad = [...people.values(), ...hires.values()].filter((w) => w.sadAt && t - w.sadAt < cfg.cat.comfortSeconds * 1000 && !w.leaving && !w.idle);
  const duty = keep('hand', front ? [front, ...hands] : hands) || keep('sad', sad);
  if (!duty) catWatch = null;
  return duty || toyFor(c); // 볼일이 없으면 낚싯대(toy.js)
}
// 다 먹었으면 치우고 하트를 띄운다
function catEat(c, meal) {
  const t = Date.now();
  if (!meal.eatAt) meal.eatAt = t;
  if (t - meal.eatAt < MEALS[meal.kind].ms) return;
  c.meals.splice(c.meals.indexOf(meal), 1);
  c.petUntil = t + PET_MS;
}
function catMeows(duty) {
  const wait = Date.now() - duty.at - cfg.cat.meowSeconds * 1000;
  return duty.kind === 'hand' && wait > 0 && wait % 6000 < 2500;
}

// 갈 곳. way는 복도에서 그 자리까지 가는 길(나올 때는 거꾸로), pose는 도착해서 하는 일
function catSpots() {
  // 책상이 없는 빈자리 바닥에서 낮잠
  const desks = DESKS.map((d, i) => ({ desk: i, pose: 'sleep', way: [{ x: Math.max(10, d.x - 8), y: CAT_Y }, { x: Math.max(10, d.x - 8), y: d.y + 4 }, { x: d.x + 12, y: d.y + 1 }] })).filter((s) => !deskShown(s.desk));
  const floor = [
    { id: 'shredder', pose: 'poke', dir: 1, way: [{ x: 76, y: CAT_Y }, { x: 76, y: 74 }] },
    { id: 'rug', pose: 'sleep', way: [{ x: 130, y: CAT_Y }, { x: 130, y: 91 }] },
    { id: 'shelf', pose: 'sit', dir: 1, way: [{ x: 20, y: CAT_Y }, { x: 20, y: 76 }] },
  ];
  const up = [{ x: TOWER.x, y: CAT_Y }, { x: TOWER.x, y: TOWER.top }]; // 캣타워 꼭대기(오른쪽 벽 통로로)
  floor.push({ id: 'tower', pose: 'sleep', dir: -1, way: up }, { id: 'tower', pose: 'sit', dir: -1, way: up });
  floor.push({ id: 'tank', pose: 'poke', dir: 1, way: [{ x: TOWER.x, y: CAT_Y }, { x: TOWER.x, y: 131 }, { x: 296, y: 130 }] }); // 어항 구경
  return { desks, floor };
}
const CAT_LANES = [10, 84, 162, 240, TOWER.x]; // 책상 섬 왼쪽 통로와 오른쪽 벽 통로
function catLane(x) { return CAT_LANES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); }
function catUpper(y) { return y <= 93; } // 책상 위쪽 바닥은 가로질러 다닌다
function catOut(c) { // 지금 자리에서 복도까지
  if (catUpper(c.y)) return [{ x: c.x, y: CAT_Y }];
  const l = catLane(c.x);
  return [{ x: l, y: c.y }, { x: l, y: CAT_Y }];
}
function catRoute(c, to) {
  if (catUpper(c.y) && catUpper(to.y)) return [to];
  if (catUpper(to.y)) return [...catOut(c), to];
  const l = catLane(to.x), here = catLane(c.x);
  const start = catUpper(c.y) ? [{ x: l, y: CAT_Y }] : here === l ? [{ x: l, y: c.y }] : [...catOut(c), { x: l, y: CAT_Y }];
  return [...start, { x: l, y: to.y }, to];
}
// 볼일 있는 곳 바로 옆. 오른쪽에 자리가 없으면 왼쪽
function catBeside(duty) {
  if (duty.kind === 'toy') return duty.to;
  if (duty.kind === 'meal') {
    const m = duty.meal, left = m.x >= 24;
    return { x: m.x + (left ? -11 : 11), y: m.y, dir: left ? 1 : -1 };
  }
  const w = duty.who, right = w.x < 285;
  return { x: Math.round(w.x) + (right ? 14 : -14), y: Math.round(w.y), dir: right ? -1 : 1 };
}
function catServe(c, duty, dt) {
  const to = catBeside(duty), what = duty.meal || duty.who, g = c.goal;
  if (!g || g.what !== what || g.kind !== duty.kind || Math.hypot(g.x - to.x, g.y - to.y) > 2) {
    c.goal = { what, kind: duty.kind, ...to }; c.path = duty.kind === 'toy' ? toyRoute(c, to) : catRoute(c, to); c.spot = null;
  }
  if (c.path.length) { catWalk(c, dt, duty.speed); if (c.path.length) return; }
  c.dir = to.dir;
  if (duty.meal) catEat(c, duty.meal);
}
function catWalk(c, dt, speed) {
  let m = speed * dt;
  while (c.path.length && m > 0) {
    const p = c.path[0], dx = p.x - c.x, dy = p.y - c.y, dist = Math.hypot(dx, dy);
    if (Math.abs(dx) > 1) c.dir = Math.sign(dx);
    if (dist > m) { c.x += (dx / dist) * m; c.y += (dy / dist) * m; return; }
    c.x = p.x; c.y = p.y; c.path.shift(); m -= dist;
  }
}
function catGo(c, t) {
  const all = catSpots(), desks = all.desks, dog = isDog(c);
  const floor = dog ? all.floor.filter((s) => s.id !== 'tower') : all.floor; // 캣타워는 고양이만 오른다
  const love = dog && c.loves === 'tower' ? 'rug' : c.loves;
  const pool = desks.length && Math.random() < 0.45 ? desks : floor;
  const others = cats.filter((o) => o !== c && o.spot).map((o) => o.spot); // 다른 고양이가 있는 자리는 피한다
  const free = (s) => !others.some((o) => s.id === o.id && s.desk === o.desk);
  const fond = love && Math.random() < 0.3 ? floor.filter((s) => s.id === love) : []; // 좋아하는 자리
  const list = (fond.length && free(fond[0]) ? fond : pool).filter((s) => free(s) && (!c.spot || (s.id !== c.spot.id || s.desk !== c.spot.desk)));
  const rest = list.length ? list : floor.filter(free);
  const next = rest[Math.floor(Math.random() * rest.length)];
  c.rush = false;
  c.path = [...catOut(c), ...next.way];
  c.spot = next;
  c.until = t + 20000 + Math.random() * 40000; // 도착한 뒤에도 조금 더 머문다
}
// 캣타워를 누르면 모두 모인다: 고양이 하나는 꼭대기, 나머지는 그 앞(강아지뿐이면 모두 앞). 먹는 중이거나 결재를 알리는 고양이는 하던 일을 한다(touch.js, visit.js)
function catCall() {
  const t = Date.now(), climbers = [emperor, cat, snowy].filter((c) => !isDog(c)), top = climbers.find((c) => c.spot && c.spot.id === 'tower') || climbers[0];
  let foot = 0;
  for (const c of cats) {
    const n = c === top ? 0 : ++foot, x = 310 - n * 20; // 앞자리는 나란히
    if (c.goal || c.meals.length) continue;
    const id = n ? `towerFoot${n}` : 'tower';
    if (c.spot && c.spot.id === id) { if (!c.path.length) c.petUntil = t + PET_MS; continue; }
    const way = id === 'tower' ? [{ x: TOWER.x, y: CAT_Y }, { x: TOWER.x, y: TOWER.top }] : [{ x: 240, y: CAT_Y }, { x: 240, y: 176 }, { x, y: 176 }];
    Object.assign(c, { path: [...catOut(c), ...way], spot: { id, pose: 'sit', dir: id === 'tower' ? -1 : 1 }, until: t + 40000, petUntil: 0, rush: true });
  }
}

// ───────── 살림: 남은 사료와 츄르, 택배(그림과 시간표는 petcare.js) ─────────
try { const k = JSON.parse(localStorage.getItem('catLarder')) || {}; for (const id of ['bowl', 'churu']) if (Number.isInteger(k[id])) larder[id] = k[id]; } catch {} // 창을 껐다 켜도 남은 양은 그대로
function larderSave() { localStorage.setItem('catLarder', JSON.stringify({ bowl: larder.bowl, churu: larder.churu })); }
// 밥그릇, 츄르통을 누르거나 손님이 줄 때. 돌려주는 값: fed(줬다), order(떨어져서 주문했다), wait(오는 중), busy(먹는 중)
function serveCats(kind, x, y, strip) {
  const list = strip ? stripCats : cats, busy = list.some((c) => c.meals.some((m) => m.kind === kind));
  if (kind !== 'bowl' && kind !== 'churu') { feedCats(kind, x, y, list); return 'fed'; }
  if (busy) return 'busy';
  if (larder[kind] <= 0) {
    if (larder.parcelAt) return 'wait';
    larder.parcelAt = Date.now();
    return 'order';
  }
  larder[kind]--; larderSave();
  feedCats(kind, x, y, list);
  return 'fed';
}
const SERVED = { order: '다 떨어져서 주문했어요. 곧 택배가 와요', wait: '택배가 오고 있어요' };
function serveMine(kind, x, y, strip) {
  const r = serveCats(kind, x, y, strip);
  if (!SERVED[r]) honorCare();
  if (SERVED[r]) toastNote(SERVED[r]);
  if (r === 'order') pushTicker(petWord(cats), '밥이 다 떨어져서 택배를 주문했어요', C.hand, true);
}
setInterval(() => {
  const t = Date.now();
  if (larder.parcelAt && t - larder.parcelAt >= PARCEL_OPEN && !larder.parcelIn) { // 상자가 열리면 채워진다
    larder.parcelIn = true; larder.bowl = larder.churu = PACK; larderSave();
    pushTicker(petWord(cats), '사료와 츄르 택배가 왔어요', C.hand, true);
  }
  if (larder.parcelAt && t - larder.parcelAt >= PARCEL_MS) { larder.parcelAt = 0; larder.parcelIn = false; }
}, 500);
function catStep(c) {
  const t = Date.now();
  const dt = Math.min(1.2, c.at ? (t - c.at) / 1000 : 0); // 창을 내려 두면 1초에 한 번만 움직인다
  c.at = t;
  if (t < c.petUntil || naming === c) return; // 쓰다듬는 중이거나 이름을 짓는 중
  const duty = catDuty(c);
  if (duty) return catServe(c, duty, dt);
  if (c.goal) { if (c.goal.kind === 'toy') c.petUntil = t + PET_MS; c.goal = null; c.rush = false; c.path = []; c.spot = null; c.until = t + 2500; } // 볼일이 끝나면 잠깐 앉았다 간다
  if (!c.path.length) {
    const taken = c.spot && c.spot.desk !== undefined && deskShown(c.spot.desk); // 여기에 책상이 놓이면 비켜 준다
    if (taken || t > c.until) catGo(c, t);
    return;
  }
  catWalk(c, dt, c.rush ? 75 : CAT_SPEED);
  if (!c.path.length && c.rush) { c.rush = false; c.petUntil = t + PET_MS; } // 부른 곳에 왔다고 하트
  if (!c.path.length && c.spot) { c.dir = c.spot.dir || c.dir; c.until = Math.max(c.until, t + 15000); }
}

// 방의 그리기 순서(y)에 끼운다. 책상 위에 있으면 책상보다 나중에.
function catPose(t, c = cat) {
  const g = c.goal, there = g && !c.path.length;
  return t < c.petUntil ? 'pet' : there && g.kind === 'meal' ? (g.what.kind === 'churu' ? 'lick' : 'eat') : there && g.kind === 'toy' ? 'play' : c.path.length ? 'walk' : c.spot ? c.spot.pose : 'sit';
}
function catItem(c) {
  catStep(c);
  const t = Date.now(), pet = t < c.petUntil;
  const g = c.goal, there = g && !c.path.length;
  const pose = catPose(t, c);
  const d = c.spot && c.spot.desk !== undefined ? DESKS[c.spot.desk] : null;
  return { y: d && c.y <= d.y + 4 && c.y >= d.y ? d.y + 1.5 : towerY(c.x, c.y), f: () => {
    drawCatAt(c.x, c.y, c.dir, pose, t, c.coat);
    if (pet) drawHeart(c.x, c.y - 19, Math.min(PET_MS, c.petUntil - t));
    else if (there && catWatch && g.kind === 'hand' && catMeows(catWatch)) drawMeow(c.x - c.dir * 15, c.y - 9, isDog(c));
    else if (there && g.kind === 'sad' && t % 5000 < PET_MS) drawHeart(c.x, c.y - 20, PET_MS - (t % 5000));
    else if (pose === 'sleep' && Math.floor(t / 700) % 3) {
      ctx.save(); ctx.font = `600 5px ${FONT}`; ctx.fillStyle = C.text; ctx.fillText('z', c.x + 9 * c.dir, c.y - 11 - (t / 400) % 4); ctx.restore();
    }
  } };
}

// 밥그릇, 츄르통, 떨어진 간식
function catThings() {
  const meals = cats.flatMap((c) => c.meals), meal = (kind) => meals.find((m) => m.kind === kind);
  return [
    { y: TOWER.y, f: () => drawTower(Date.now()) },
    { y: BOWL.y, f: () => drawBowl(BOWL.x, BOWL.y, meal('bowl')) },
    { y: CHURU.y, f: () => drawChuruCan(CHURU.x, CHURU.y) },
    { y: TANK.y, f: () => drawTank(Date.now()) },
    { y: 998, f: () => { for (const c of cats) c.tag = c.hover || Date.now() < c.petUntil ? drawCatName(c.x, c.y, c.name || '이름 짓기', true) : null; } }, // 이름표는 책상보다 위에. 누르면 고친다(catname.js)
    { y: 999, f: () => larderTag(BOWL.x, BOWL.y, CHURU.x, CHURU.y, Date.now()) },
    ...parcelItems(Date.now()),
    ...meals.map((m) => ({ y: m.y + 0.5, f: () => drawMeal(m) })),
  ];
}

// 띠와 방을 오갈 때 같은 쪽에 있게 한다(왼쪽 0 ~ 오른쪽 1)
function catRatio() { return Math.min(1, Math.max(0, cat.x / LW)); }
function catReturn(ratio) { Object.assign(cat, { x: 10 + ratio * (LW - 20), y: CAT_Y, path: [], spot: null, until: 0, meals: [], goal: null }); }

function dishAt(ev) {
  if (personAt(ev.offsetX, ev.offsetY)) return null;
  const x = ev.offsetX / S, y = ev.offsetY / S;
  if (Math.abs(x - CHURU.x) <= 5 && y >= CHURU.y - 15 && y <= CHURU.y + 1) return 'churu';
  return Math.abs(x - BOWL.x) <= 6 && y >= BOWL.y - 7 && y <= BOWL.y + 1 ? 'bowl' : null;
}
// 간식을 떨어뜨릴 수 있는 바닥인지(책상, 탕비실, 방명록 탁자는 뺀다)
function snackFloor(x, y) {
  if (x < 4 || x > LW - 4 || y < 70 || y > 174) return false;
  if (DESKS.some((d, i) => (typeof deskShown !== 'function' || deskShown(i)) && x >= d.x - 2 && x <= d.x + 52 && y >= d.y - 18 && y <= d.y + 22)) return false;
  if (Math.abs(x - TOWER.x) <= 12 && y >= 102) return false; // 캣타워와 어항
  if (Math.abs(x - TOSS_BIN.x) <= 8 && y >= 157) return false; // 휴지통
  if (x >= TALK_FLOOR.x && x <= TALK_FLOOR.x + TALK_FLOOR.w && y <= TALK_FLOOR.y + TALK_FLOOR.h) return false;
  return !(Math.abs(x - BOOK.x - 5) <= 7 && y <= BOOK.y + 9);
}
function catUnder(ev) {
  if (personAt(ev.offsetX, ev.offsetY)) return null;
  const x = ev.offsetX / S, y = ev.offsetY / S;
  return cats.find((c) => Math.abs(x - c.x) <= 10 && y >= c.y - 14 && y <= c.y + 1) || null;
}
cv.addEventListener('mousemove', (ev) => { const c = catUnder(ev); for (const k of cats) k.hover = k === c || onCatTag(k, ev); if (c || dishAt(ev) || cats.some((k) => k.hover)) cv.style.cursor = 'pointer'; });
cv.addEventListener('click', (ev) => {
  const dish = dishAt(ev);
  if (dish) {
    ev.stopImmediatePropagation();
    closeInfo();
    return dish === 'bowl' ? serveMine('bowl', BOWL.x, BOWL.y) : serveMine('churu', CHURU.x - 12, CHURU.y);
  }
  const c = catUnder(ev);
  if (!c) return;
  ev.stopImmediatePropagation();
  closeInfo();
  c.petUntil = Date.now() + PET_MS;
  honorCare();
}, true);
cv.addEventListener('mouseleave', () => { for (const c of cats) c.hover = false; });
// 바닥이나 고양이를 두 번 누르면 간식
cv.addEventListener('dblclick', (ev) => {
  if (dishAt(ev)) return;
  const c = catUnder(ev);
  if (c || (snackFloor(ev.offsetX / S, ev.offsetY / S) && !personAt(ev.offsetX, ev.offsetY))) honorCare();
  if (c) return giveMeal(c, 'snack', c.x + (c.x > LW - 30 ? -14 : 14), c.y);
  const x = ev.offsetX / S, y = ev.offsetY / S;
  if (snackFloor(x, y) && !personAt(ev.offsetX, ev.offsetY)) feedCats('snack', x, y);
});
