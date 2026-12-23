// 손님 화면의 놀이: 바닥을 눌러 걷기, 방장 고양이 돌보기, 게임기 TV. guest.js보다 먼저 읽히고 startPlay()로 켠다.
'use strict';

// ---- 걷기 ----
const OBJECTS = [ // 누르면 하는 일이 있는 물건 [act, x1, y1, x2, y2]
  ['shelf', 14, 18, 58, 72], ['coffee', 144, 32, 177, 70], ['window', 194, 18, 238, 52], ['sofa', 194, 64, 234, 81],
];
let walkAt = 0, walkWait = null;
function setRoam(w, m) {
  w.roam = m.act === 'sofa' ? null : { act: m.act, x: m.x, y: m.y };
  if (w.guest) w.desk = m.act === 'desk' && DESKS[m.desk] ? m.desk : null;
  if (w.who === me) showSit();
  const to = (w.roam && walkSpot(w.who, w.roam)) || w.home;
  if (!to) return;
  w.target = to;
  w.path = walkRoute(w, to);
  w.arrive = (w.roam && ACTS[m.act] && ACTS[m.act].text) || '';
}
function walkMe(m) {
  const w = staff.get(me);
  if (!w || !w.guest || w.frozenUntil > now()) return;
  setRoam(w, m); // 내 화면은 바로 걷고, 서버에는 0.6초에 한 번만 보낸다
  clearTimeout(walkWait);
  const send = () => { walkAt = now(); post({ type: 'walk', act: m.act, x: m.x, y: m.y }); };
  const left = 600 - (now() - walkAt);
  if (left <= 0) send(); else walkWait = setTimeout(send, left);
}

// ---- 책상 빌려 앉기: 어느 책상인지는 방장 창이 정해서 알려 준다 ----
const DOING = ['일하는 중', '공부 중', '독서 중', '쉬는 중'];
function sitting() { const w = staff.get(me); return Boolean(w && w.guest && w.desk !== null && w.desk !== undefined); }
function showSit() {
  $('sitBtn').textContent = sitting() ? '🛋️ 잠깐 일어나기' : lent.has(me) ? '🪑 내 책상에 앉기' : '🪑 책상에 앉기';
  $('sitOff').hidden = !lent.has(me); $('sitDoing').hidden = !sitting();
}
function onDesks({ list, sign, mine }) {
  lent.clear();
  guestSign = sign || MAT_NAME; hostSign = mine || HOST_MAT;
  for (const o of Array.isArray(list) ? list : []) if (Array.isArray(o) && DESKS[o[1]]) lent.set(String(o[0]), o[1]);
  seatAll(); showSit();
}
function dropDesk() { // 책상 비우기
  if (DOING.includes($('motto').value)) setDoing('');
  clearTimeout(walkWait);
  post({ type: 'sit', off: true });
}
function setDoing(text) { $('motto').value = text; post({ type: 'motto', text }); }
function toggleSit() {
  if (sitting()) { if (DOING.includes($('motto').value)) setDoing(''); return walkMe({ act: 'sofa', x: 0, y: 0 }); }
  clearTimeout(walkWait); // 보내려던 걸음이 늦게 가서 도로 일어나지 않게
  post({ type: 'sit' });
}

// ---- 칭호(fun.js) ----
function honorCome() { honorDay(); if (honorOn) sendHonor(honorOn); } // 들어올 때마다: 온 날을 세고 달고 있던 칭호를 알린다
function sendHonor(id) { post({ type: 'honor', id }); }
function honorNews(text) { playSay(`${text}! 「내 캐릭터」에서 바꿔 달 수 있어요`); }

// ---- 고양이: 방장 화면에 있는 그 고양이 ----
const gcat = { on: false, x: 150, y: 84, dir: 1, path: [], pose: 'sit', speed: 24, meals: [], petUntil: 0, host: false, meow: false, end: 1, coat: 'orange' };
const gemperor = { ...gcat, path: [], meals: [], coat: 'blue', name: '황제' }; // 러시안 블루(방장 앱이 예전 판이면 안 온다)
const gsnowy = { ...gcat, path: [], meals: [], coat: 'white', name: '' }; // 하얀 고양이
const gcats = [gcat, gemperor, gsnowy]; // 방장 화면(cat.js)과 같은 차례
const careAt = {}; // 무엇 → 마지막 때
const CARE_GAP = { pet: 1500, snack: 4000, churu: 10000, bowl: 10000, call: 8000 };
function onCat(m) {
  if (m.toy) toyMove('', m.toy.x, m.toy.y, m.toy.cat).keep = 20000; else toys.delete(''); // 방장의 낚싯대. 멈춰 있으면 소식이 15초에 한 번 온다
  catMove(gcat, m);
  if (m.stock) Object.assign(larder, { bowl: m.stock.bowl, churu: m.stock.churu, parcelAt: m.stock.parcel >= 0 ? now() - m.stock.parcel : 0 });
  if (m.second) catMove(gemperor, m.second); else gemperor.on = false;
  if (m.third) catMove(gsnowy, m.third); else gsnowy.on = false;
}
function catMove(c, m) {
  const t = now();
  let path = m.path || [], at = { x: m.x, y: m.y };
  const desk = DESKS[m.desk];
  if (desk && [...staff.values()].some((w) => w.desk === m.desk)) { // 이 화면에서는 주인이 있는 책상이면 옆 바닥에서
    const side = { x: Math.max(10, desk.x - 8), y: desk.y + 4 };
    if (path.length) path = [...path.slice(0, -1), side]; else at = side;
  }
  if (!c.on) Object.assign(c, at);
  const coat = Object.hasOwn(CAT_FUR, m.coat || '') ? m.coat : c.coat;
  if (typeof m.name === 'string' && (m.name !== c.name || coat !== c.coat || !c.on)) { // 방장이 고른 친구와 지어 준 이름
    c.name = m.name; c.coat = coat;
    const b = document.querySelectorAll('[data-care="pet"]')[gcats.indexOf(c)];
    b.textContent = `${isDog(c) ? '🐶' : '🐱'} ${c.name || CAT_FUR[c.coat].name} 쓰다듬기`;
  }
  Object.assign(c, { on: true, pose: m.pose, speed: m.speed, host: m.host, meow: m.meow, end: m.dir, petUntil: m.pet ? t + m.pet : 0,
    meals: m.meals.map((k) => ({ kind: k.kind, x: k.x, y: k.y, at: (c.meals.find((o) => o.kind === k.kind && Math.abs(o.x - k.x) < 1) || { at: t }).at, eatAt: k.eat >= 0 ? t - k.eat : 0 })) });
  c.path = Math.hypot(c.x - at.x, c.y - at.y) > 8 ? [...walkRoute(c, at), ...path] : path.map((p) => ({ ...p }));
  if (toys.size && m.speed === TOY_SPEED && Math.hypot(c.x - at.x, c.y - at.y) < 60) c.path = path.length ? path.map((p) => ({ ...p })) : [at]; // 깃털을 쫓는 동안은 돌아가지 않고 곧장
  if (c.host) c.path = [];
}
function stepCat(dt, t) { for (const c of gcats) if (c.on) stepOne(c, dt, t); }
function stepOne(c, dt, t) {
  if (t < c.petUntil) return;
  if (c.host) { // 손 든 방장 직원 옆으로(이 화면의 자리 기준)
    const boss = [...staff.values()].find((w) => !w.guest && !w.crew && !w.leaving);
    if (boss) {
      const right = boss.x < 285, to = { x: Math.round(boss.x) + (right ? 14 : -14), y: Math.round(boss.y) };
      const goal = c.path.length ? c.path[c.path.length - 1] : c;
      if (Math.hypot(goal.x - to.x, goal.y - to.y) > 3) c.path = walkRoute(c, to);
      c.end = right ? -1 : 1;
    }
  }
  let m = c.speed * dt;
  while (c.path.length && m > 0) {
    const p = c.path[0], dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 1) c.dir = Math.sign(dx);
    if (d > m) { c.x += (dx / d) * m; c.y += (dy / d) * m; return; }
    c.x = p.x; c.y = p.y; c.path.shift(); m -= d;
    if (!c.path.length) c.dir = c.end;
  }
}
function catItems(t) {
  if (!gcat.on) return [];
  const meals = gcats.flatMap((c) => c.meals), meal = (kind) => meals.find((k) => k.kind === kind);
  return [
    { y: TOWER.y, f: () => drawTower(t) },
    { y: BOWL.y, f: () => drawBowl(BOWL.x, BOWL.y, meal('bowl')) },
    { y: CHURU.y, f: () => drawChuruCan(CHURU.x, CHURU.y) },
    { y: TANK.y, f: () => drawTank(t) },
    { y: 998, f: () => { for (const c of gcats) if (c.on && c.name && (t < c.petUntil || c === catHover)) drawCatName(c.x, c.y, c.name); } },
    { y: 999, f: () => larderTag(BOWL.x, BOWL.y, CHURU.x, CHURU.y, t) },
    ...parcelItems(t),
    ...meals.map((k) => ({ y: k.y + 0.5, f: () => drawMeal(k) })),
    ...gcats.filter((c) => c.on).map((c) => oneCat(c, t)),
  ];
}
function oneCat(c, t) {
  const pet = t < c.petUntil, pose = pet ? 'pet' : c.path.length ? 'walk' : c.pose === 'walk' || c.pose === 'pet' ? 'sit' : c.pose;
  const d = DESKS.find((k) => c.x > k.x && c.x < k.x + 52 && c.y >= k.y && c.y <= k.y + 4);
  return { y: d ? d.y + 1.5 : towerY(c.x, c.y), f: () => {
    drawCatAt(c.x, c.y, c.dir, pose, t, c.coat);
    if (pet) drawHeart(c.x, c.y - 19, Math.min(PET_MS, c.petUntil - t));
    else if (c.meow && !c.path.length) drawMeow(c.x - c.dir * 15, c.y - 9, isDog(c));
    else if (pose === 'sleep' && Math.floor(t / 700) % 3) { ctx.save(); ctx.font = `600 5px ${FONT}`; ctx.fillStyle = C.text; ctx.fillText('z', c.x + 9 * c.dir, c.y - 11 - (t / 400) % 4); ctx.restore(); }
  } };
}
let catHover = null;
const CARED = { bowl: () => '밥그릇을 채웠어요', churu: () => `츄르를 내밀었어요. ${petWord(gcats)}가 뛰어와요`, snack: () => '간식을 놓았어요', pet: () => '', call: () => `${petWord(gcats)}들이 캣타워로 모여요` };
async function careFor(what, c = gcat) {
  if (!c.on) return playSay(c.name ? `${josa(c.name, '이', '가')} 아직 안 보여요` : `${petWord(gcats)}가 아직 안 보여요`);
  const left = CARE_GAP[what] - (now() - (careAt[what] || 0));
  if (left > 0) return what === 'pet' ? undefined : playSay(`${Math.ceil(left / 1000)}초 뒤에 또 줄 수 있어요`);
  const empty = (what === 'bowl' || what === 'churu') && larder[what] <= 0;
  if (empty && larder.parcelAt) return playSay('택배가 오고 있어요');
  careAt[what] = now();
  if (what === 'pet') { // 고양이 옆으로 걸어가서 쓰다듬는다
    const side = c.x > 24 ? -13 : 13;
    walkMe({ act: '', x: Math.round(c.x + side), y: Math.round(Math.max(70, c.y)) });
  }
  if (await post({ type: 'catdo', do: what, cat: gcats.indexOf(c) + 1 })) { honorAdd('care'); playSay(empty ? '다 떨어져서 주문했어요. 곧 택배가 와요' : CARED[what]()); news(me, empty ? careText('order', gcats) : what === 'pet' && c.name ? `${josa(c.name, '을', '를')} 쓰다듬었어요` : careText(what, gcats)); }
}

// ---- 게임기 TV: 고른 게임을 방 위에 겹쳐 띄운다. 하는 동안 내 캐릭터는 소파에 앉아 조종기를 잡는다 ----
function playGame(id, name) {
  arcadeNow.set(me, id); post({ type: 'play', id });
  openSheet('');
  const frame = document.createElement('iframe');
  frame.title = name; frame.src = `${ARCADE_URL}/${id}/`;
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox'); // 이 화면을 다른 주소로 옮기지는 못한다
  $('gameName').textContent = name; $('gameOut').href = frame.src;
  $('gameBody').replaceChildren(frame);
  $('gameBox').hidden = false;
  frame.focus();
  walkMe({ act: 'game', x: 0, y: 0 });
}
function stopGame() {
  if ($('gameBox').hidden) return;
  $('gameBox').hidden = true;
  arcadeNow.delete(me); post({ type: 'play', id: '' });
  $('gameBody').replaceChildren(); // 소리까지 멈춘다
  walkMe({ act: 'sofa', x: 0, y: 0 });
}

// ---- 고양이 낚싯대(toy.js) ----
function takeToy() {
  if (!gcats.some((c) => c.on)) return playSay(`${petWord(gcats)}가 아직 안 보여요`);
  openSheet(''); // 다른 판이 방을 가리지 않게
  openCatPlay(); news(me, careText('toy', gcats));
}
function putToy(told) {
  if (told) { saveLoveHonor(); honorAdd('care'); }
  post({ type: 'toy', off: true });
}
function toySpot() { const w = staff.get(me); return w ? [w.x < 34 ? w.x + 14 : w.x - 24, w.y + 22] : [150, 92]; } // 내 캐릭터가 낚싯대를 든 것처럼
function onToy(m) {
  if (m.off) return toys.delete(m.who);
  if (!toys.has(m.who) && staff.get(m.who)) news(m.who, careText('toy', gcats));
  toyMove(m.who, m.x, m.y, m.cat);
}

// ---- 커피 내리기(drink.js). 주는 것은 서버가 정하고 모두에게 알려 준다 ----
function openCoffee() {
  openSheet('coffeeSheet');
  fillBrew($('coffeeBody'), {
    friends: () => [...staff.values()].filter((w) => w.who !== me && !w.crew && !w.leaving).map((w) => ({ key: w.who, name: w.who, off: w.noPrank ? '선물이나 장난을 받지 않는 사람이에요' : '' })),
    give: async (key, code) => { if (!await post({ type: 'drink', to: key, code })) { $('coffeeBody').again(); brewSay('보내지 못했어요. 다시 눌러 주세요'); } },
  });
}
function onDrink(m) {
  if (m.no) { if ($('coffeeSheet').hidden) return; $('coffeeBody').again(); return brewSay(DRINK_NO[m.no] || ''); }
  if (!brewOf(m.code)) return;
  holdDrink(m.who, m.code, m.left);
  if (m.old) return; // 들어오기 전에 받은 것
  const w = staff.get(m.who), gift = m.who !== m.from;
  touchThing('coffee');
  if (w && gift) say(w, `${josa(m.from, '이', '가')} 준 ${brewName(m.code)}`, true);
  news(m.from, drinkLine(m));
  if (m.from === me) { if (gift) honorAdd('gift'); if (!$('coffeeSheet').hidden) openSheet(''); playSay(gift ? `${m.who}에게 건넸어요` : '잘 마실게요!'); }
  else if (m.who === me) playSay(`${josa(m.from, '이', '가')} ${josa(brewName(m.code), '을', '를')} 선물했어요`);
}

// ---- 종이공 던지기(toss.js) ----
function openToss() {
  openSheet('tossSheet');
  fillToss($('tossBody'), {
    me: () => { const w = staff.get(me) || {}; return { shirt: w.shirt || C.ribbon, hair: w.hair || C.woodDark, wear: w.wear, look: w.look }; }, name: () => me,
    threw: (hit) => { tossFly(staff.get(me), hit); post({ type: 'toss', hit }); },
    done: (n) => post({ type: 'toss', n }),
    brag: (text) => { const ok = sayChat(text); playSay(ok ? '채팅에 자랑했어요' : '조금 있다가 다시 눌러 주세요'); return ok; },
  });
}
function tossWalk() { if (!sitting()) walkMe({ act: '', x: 242 + (hash(me) % 3) * 13, y: 142 + (hash(`${me}!`) % 2) * 15 }); } // 책상에 앉아 있으면 앉은 채 던진다
function onToss(m) {
  if (m.n) return news(m.who, `종이공 던지기 ${m.n}점`);
  tossFly(staff.get(m.who), m.hit);
}

// ---- 원기획 좋아요(like.js). 하루에 하나인지는 방장 창이 본다 ----
function openLike() {
  openSheet('likeSheet');
  fillLike($('likeBody'), { name: () => me, press: () => post({ type: 'like' }), arcade: openArcade });
}
function onLikes(m) {
  setLikes(...likesClean(m));
  if (!m.who) return;
  touchThing('like'); news(m.who, `${MAKER}을 좋아해요 💛`);
  if (m.who === me) honorAdd('like');
}
function openArcade() { showGames(); openSheet('arcadeSheet'); }
function showGames() { fillArcade($('arcadeBody'), playGame, (who) => { const w = staff.get(who); return Boolean(w && !w.leaving); }); }
function onGame(m) {
  if (!arcadeGame(m.id)) arcadeNow.delete(m.who); else { arcadeNow.set(m.who, m.id); if (!m.old) news(m.who, arcadeLine(m.id)); }
  if (!$('arcadeSheet').hidden) showGames();
}

function openFortune() { openSheet('fortuneSheet'); fillFortune($('fortuneBody'), (n) => (gcats[n] && gcats[n].on ? gcats[n].name : ''), () => true); }

// ---- 책장: 방장이 보여주는 책만 온다. 글과 그림은 펼칠 때 받는다 ----
let guestBooks = [], bookWant = '';
function onBooks(list) {
  guestBooks = (Array.isArray(list) ? list : []).filter((b) => b && BOOK_KINDS[b.kind]);
  shelfBooks = guestBooks.map((b) => bookColor(b.id));
  if ($('shelfSheet').hidden) return;
  if (!bookWant.startsWith('lib-') && !guestBooks.some((b) => b.id === bookWant)) showShelf(); // 읽던 책을 방장이 거두면 책장으로
}
function showShelf() {
  bookWant = '';
  $('shelfTitle').textContent = `${host() || '방장'}의 책장`; $('shelfBack').hidden = true;
  const covers = mk('div', 'covers');
  fillCovers(covers, guestBooks, (id) => { bookWant = id; post({ type: 'book', id }); });
  $('shelfBody').replaceChildren(...(guestBooks.length ? [covers] : []));
  addLibrary($('shelfBody'), (b) => {
    bookWant = b.id;
    $('shelfTitle').textContent = LIB_KINDS[b.kind]; $('shelfBack').hidden = false;
    openPages($('shelfBody'), b);
  });
}
function host() { const w = [...staff.values()].find((k) => !k.guest && !k.crew && !k.leaving); return w ? w.who : ''; }
function onBook(b) {
  if (b.id !== bookWant || $('shelfSheet').hidden || !BOOK_KINDS[b.kind]) return;
  $('shelfTitle').textContent = BOOK_KINDS[b.kind]; $('shelfBack').hidden = false;
  openPages($('shelfBody'), b);
}

// ---- 받기와 켜기 ----
function onPlay(m) {
  if (onVersus(m)) return; // 가위바위보, 눈싸움(guestvs.js)
  if (m.type === 'walk') { const w = staff.get(m.who); if (w && (m.who !== me || m.force)) setRoam(w, m); }
  if (m.type === 'desk') playSay(m.say === 'up' ? '방장이 책상을 비웠어요' : '지금은 빈 책상이 없어요. 누가 비우면 앉을 수 있어요');
  if (m.type === 'desks') onDesks(m);
  if (m.type === 'cat') onCat(m);
  if (m.type === 'toy') onToy(m);
  if (m.type === 'drink') onDrink(m);
  if (m.type === 'toss') onToss(m);
  if (m.type === 'likes') onLikes(m);
  if (m.type === 'play' && m.who !== me) onGame(m);
  if (m.type === 'tosses') tossBoard = tossClean(m.list);
  if (m.type === 'books') onBooks(m.list);
  if (m.type === 'book') onBook(m);
}
function playSay(text) { $('playMsg').textContent = text; if (text && $('playSheet').hidden) $('roomMsg').textContent = text; }
function playReset() { // 새로 들어왔거나 불이 꺼졌을 때
  for (const c of gcats) { c.on = false; c.path = []; c.meals = []; }
  clearTimeout(walkWait);
  playSay(''); closeCatPlay(); toys.clear(); drinks.clear(); tossBoard = []; arcadeNow.clear();
  lent.clear(); showSit();
  versusReset();
}
function thingAt(x, y, touch) {
  const pad = touch ? 4 : 0;
  if (gcat.on) {
    if (Math.abs(x - CHURU.x) <= 5 + pad && y >= CHURU.y - 17 - pad && y <= CHURU.y + 1) return { care: 'churu' };
    if (Math.abs(x - BOWL.x) <= 6 + pad && y >= BOWL.y - 7 && y <= BOWL.y + 1 + pad) return { care: 'bowl' };
    const c = gcats.find((k) => k.on && Math.abs(x - k.x) <= 10 + pad && y >= k.y - 14 - pad && y <= k.y + 1 + pad);
    if (c) return { care: 'pet', cat: c };
  }
  const o = OBJECTS.find(([, x1, y1, x2, y2]) => x >= x1 && x <= x2 && y >= y1 && y <= y2), touch1 = touchAt(x, y);
  if (o || touch1) return { act: o ? o[0] : '', touch: touch1 };
  return y >= 66 ? { floor: true } : null;
}
function startPlay() {
  $('shelfBack').addEventListener('click', showShelf);
  const touch = matchMedia('(pointer: coarse)').matches;
  const at = (ev) => [(ev.offsetX / cv.clientWidth) * LW, (ev.offsetY / cv.clientHeight) * VIEW_H];
  bindCatPlay(at, { list: () => gcats, spot: toySpot, end: putToy, brag: { can: () => true, say: (text) => playSay(sayChat(text) ? '채팅에 자랑했어요' : '조금 있다가 다시 눌러 주세요') } });
  setInterval(() => { const m = !dark && toyMsg(); if (m) post({ type: 'toy', ...m }); }, 100);
  $('toyBtn').addEventListener('click', takeToy);
  cv.addEventListener('mousemove', (ev) => { catHover = null; if (hover || dark) return; const k = thingAt(...at(ev), false); if (k && k.cat) catHover = k.cat; cv.style.cursor = k && !k.floor ? 'pointer' : ''; });
  cv.addEventListener('click', (ev) => {
    if (dark || personAt(ev)) return; // 사람을 누르면 쪽지 받을 사람 고르기(guest.js)
    const [x, y] = at(ev), k = thingAt(x, y, touch);
    if (!k) return;
    if (k.care) return careFor(k.care, k.cat);
    if (k.touch === 'arcade') return openArcade();
    if (k.touch === 'toy') return takeToy();
    if (k.touch === 'fortune') { openFortune(); walkMe({ act: '', ...snapFloor(8, 134) }); } // 자판기 앞으로 걸어간다
    if (k.touch === 'like') return openLike();
    if (k.touch === 'bin') { openToss(); return tossWalk(); }
    if (k.touch === 'shelf') { openSheet('shelfSheet'); showShelf(); } // 캐릭터도 책장으로 걸어간다
    if (k.touch === 'tower') careFor('call');
    if (k.touch === 'coffee') openCoffee(); // 커피 머신 앞으로 걸어간다
    if (k.touch) touchThing(k.touch); // 내 화면에서만 움직인다
    if (k.touch && !k.act) return;
    walkMe(k.act ? { act: k.act, x: 0, y: 0 } : { act: '', ...snapFloor(x, y) });
  });
  document.querySelectorAll('[data-care]').forEach((b) => b.addEventListener('click', () => careFor(b.dataset.care, gcats[(b.dataset.cat || 1) - 1])));
  $('sitBtn').addEventListener('click', toggleSit);
  $('sitOff').addEventListener('click', dropDesk);
  fillHonors(); setInterval(() => { if (!dark && staff.get(me)) checkHonors(); }, 1000);
  $('sitDoing').append(...DOING.map((text) => { const b = mk('button', 'play', text); b.addEventListener('click', () => setDoing(text)); return b; }));
  $('arcadeBtn').addEventListener('click', openArcade);
  $('likeBtn').addEventListener('click', openLike);
  $('tossBtn').addEventListener('click', () => { openToss(); tossWalk(); });
  $('brewBtn').addEventListener('click', () => { openCoffee(); walkMe({ act: 'coffee', x: 0, y: 0 }); });
  $('fortuneBtn').addEventListener('click', () => { touchThing('fortune'); openFortune(); });
  $('gameClose').addEventListener('click', stopGame);
}
