// 브라우저 손님 화면(PC와 휴대폰): 공유 상태만으로 사무실을 다시 그린다. 사람 한 명 = 직원 한 명.
// 방장 화면을 그대로 받지 않는다(세션 이름, 파일, 명령은 애초에 오지 않는다). 받은 글은 글자로만 그린다.
'use strict';

const cv = document.getElementById('c');
let ctx = cv.getContext('2d'); // wear.js가 작은 그림을 그릴 때 잠깐 바꾼다
const VIEW_H = LH; // 방장 창처럼 아래 띠(최근 소식)까지
let cfg = { skyHours: {} }; // room.js가 하늘 시각을 읽는다
let setup = { viewerFacesMax: 5, cheerGapSeconds: 5, guestbookMaxChars: 60, talkMaxChars: 100, talkShowChars: 40, talkGapSeconds: 1, noteMaxChars: 80, mottoMaxChars: 100, mottoShowChars: 12, talkSeconds: 60, prankMaxChars: 12, prankGapSeconds: 30, stickySeconds: 600, coffeeBoostSeconds: 60 };
const stickies = new Map(); // 붙은 사람 → { text, until }(내 등 것은 글 없이 온다)
const lastPrankTo = new Map();
let myStickyFrom = '';
const CORRIDOR = 80, SPEED = 55;
const EMOJI = { wave: '👋', coffee: '☕', laugh: '😂', fire: '🔥' };
const EMOTE_OF = { '👋': 'wave', '☕': 'coffee', '😂': 'laugh', '🔥': 'fire' };
const staff = new Map(); // 이름 → 직원
let me = '';
let stream = null;
let pop = null; // 「따로 띄우기」 작은 창(있으면 사무실과 한마디 줄이 그쪽으로 간다)
let hover = null; // 마우스를 올린 사람
const KEY = decodeURIComponent(location.hash.slice(1)); // 초대 링크의 # 뒤 열쇠(서버 요청 줄에는 안 실린다)
const RELAY = document.documentElement.dataset.relay === '1'; // 인터넷 중계 서버에서 열렸다(relay/build.mjs가 붙인다)
let dark = false; // 불 꺼진 사무실(방장 사무실이 꺼져 있음)
const wide = matchMedia('(min-width: 900px)');
const flat = matchMedia('(min-width: 560px) and (max-height: 500px) and (orientation: landscape)'); // 눕힌 휴대폰(guest.html과 같은 조건)

const $ = (id) => document.getElementById(id);
const talkInput = $('talk'); // 「따로 띄우기」로 다른 문서에 가 있어도 잡히게
function now() { return Date.now(); }

// ---- 내 캐릭터(남자, 여자). 이 브라우저가 기억한다 ----
let myLook = 'm', myWear = '', wearWait = 0;
try { if (localStorage.getItem('officeLook') === 'f') myLook = 'f'; myWear = wearOf(localStorage.getItem('officeWear')); } catch {}
function showLook() { document.querySelectorAll('[data-look]').forEach((b) => { const on = b.dataset.look === myLook; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
document.querySelectorAll('[data-look]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.look === myLook) return;
  setMine(b.dataset.look, myWear);
}));
function setMine(look, wear) {
  myLook = look; myWear = wear;
  try { localStorage.setItem('officeLook', look); localStorage.setItem('officeWear', wear); } catch {}
  showLook();
  const w = staff.get(me);
  if (!w) return;
  w.look = look; dress(w, wear); // 내 화면에서는 바로, 보내는 것은 고르기를 잠깐 멈추면
  clearTimeout(wearWait); wearWait = setTimeout(() => post({ type: 'look', look: myLook, wear: myWear }), 300);
}
$('wearBtn').addEventListener('click', () => { openSheet('wearSheet'); const w = walker(me); fillWear($('wearBody'), { plain: { shirt: w.shirt, hair: w.hair }, look: myLook, wear: myWear, set: setMine }); });

// ---- 위쪽 띠의 단추와 판: 방장 창처럼 누르면 방 위에 뜨고 한 번에 하나만 ----
const sheets = [...document.querySelectorAll('.panel')], sheetBtns = [...document.querySelectorAll('[data-sheet]')];
let unread = 0;
// 다른 탭이나 앱을 보는 동안 온 채팅과 쪽지: 탭 제목이 번갈아 바뀐다. 돌아오면 멈춘다
const TITLE = document.title;
let missed = 0;
function watching() { return document.hasFocus() || Boolean(pop && pop.document.hasFocus()); }
function missOne() { if (!watching()) missed++; }
setInterval(() => {
  if (missed && watching()) missed = 0;
  const title = missed && Math.floor(now() / 1000) % 2 ? `💬 새 글 ${missed}개` : TITLE;
  if (document.title !== title) document.title = title;
  if (pop && pop.document.title !== title) pop.document.title = title;
}, 500);
function openSheet(id) { // ''이면 모두 닫기
  for (const s of sheets) s.hidden = s.id !== id;
  if (id === 'chatSheet') { unread = 0; $('chatLog').scrollTop = $('chatLog').scrollHeight; }
  showBar();
}
function showBar() {
  for (const b of sheetBtns) { const on = !$(b.dataset.sheet).hidden; b.classList.toggle('on', on); b.setAttribute('aria-expanded', on); }
  $('chatWord').textContent = unread ? `채팅 ${unread}` : '채팅';
}
for (const b of sheetBtns) b.addEventListener('click', () => {
  const open = $(b.dataset.sheet).hidden;
  openSheet(open ? b.dataset.sheet : '');
  if (open && wide.matches && !flat.matches) { const i = $(b.dataset.sheet).querySelector('input'); if (i) i.focus(); }
});
for (const b of document.querySelectorAll('.panel .close')) b.addEventListener('click', () => openSheet(''));
document.addEventListener('keydown', (ev) => { // Enter는 채팅 열기, Esc는 판 닫기
  if ($('room').hidden || dark || ev.isComposing) return;
  if (ev.key === 'Escape') openSheet('');
  if (ev.key === 'Enter' && document.activeElement === document.body && !pop) { ev.preventDefault(); openSheet('chatSheet'); talkInput.focus(); }
});
// 위쪽 띠의 알림 글은 잠깐 보이고 사라진다(끊겨서 다시 붙는 중일 때만 남는다)
let toastTimer = null;
new MutationObserver(() => { clearTimeout(toastTimer); if ($('roomMsg').textContent !== '다시 붙는 중이에요') toastTimer = setTimeout(() => { $('roomMsg').textContent = ''; }, 4000); }).observe($('roomMsg'), { childList: true });

// ---- 아래 띠의 최근 소식(방 안에서 보이는 일만) ----
let newsList = [];
function news(who, text, color) { newsList = [{ who, text, color: color || (staff.get(who) || {}).shirt || C.hand }, ...newsList].slice(0, 3); }

// ---- 들어가기 ----
$('join').addEventListener('submit', (ev) => { ev.preventDefault(); join(); });
async function join() {
  $('joinMsg').textContent = '';
  if (!KEY) { $('joinMsg').textContent = '방장에게 받은 초대 링크로 열어 주세요'; return; }
  const name = $('name').value.trim();
  if (!name) { $('name').focus(); return; }
  try { localStorage.setItem('officeName', name); } catch {}
  const res = await call('/join', { name, look: myLook, wear: myWear, key: KEY, ...(RELAY ? { mark: browserMark() } : {}) });
  if (RELAY && !res && dark) return; // 불이 켜지면 저절로 들어간다
  if (!res) { $('joinMsg').textContent = '방장 컴퓨터에 닿지 못했어요'; return; }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { $('joinMsg').textContent = body.error || '들어가지 못했어요'; return; }
  if (!RELAY) wroteBook = false; // 새 입장 표는 오늘 방명록을 한 번 더 쓸 수 있다
  if (!RELAY) connect();
}

// 방장에게 한 번 묻고 답 받기. 같은 와이파이면 fetch, 인터넷이면 열어 둔 연결로 보낸다.
function call(path, body) {
  if (RELAY) return relayCall(path, body);
  return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).catch(() => null);
}

// ---- 인터넷 연결(중계 서버) ----
const asks = new Map(); // 번호 → 답을 기다리는 함수
let askNo = 0, relayTries = 0, relayTimer = null, relayPing = null;
function browserMark() { // 이 브라우저 표: 같은 브라우저로 두 번 들어오면 앞 창을 닫고, 내보낸 브라우저를 알아본다
  try {
    let m = localStorage.getItem('officeMark');
    if (!m) { m = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join(''); localStorage.setItem('officeMark', m); }
    return m;
  } catch { return ''; }
}
// 서버에 새 화면이 올라왔으면 새로고침한다. 열어 둔 창이 예전 화면으로 남지 않게
async function freshPage() {
  const mine = document.documentElement.dataset.build;
  if (!mine) return;
  try {
    const now = (await (await fetch('/', { cache: 'no-store' })).text()).match(/data-build="(\w+)"/);
    if (!now || now[1] === mine || sessionStorage.getItem('officeBuild') === now[1]) return; // 같은 판으로 두 번 새로고침하지 않는다
    sessionStorage.setItem('officeBuild', now[1]);
    location.reload();
  } catch {}
}
function openRelay() {
  clearTimeout(relayTimer);
  if (stream) return;
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  stream = ws;
  ws.onmessage = (ev) => {
    if (stream !== ws || ev.data === 'pong') return;
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.rid !== undefined) { const f = asks.get(m.rid); asks.delete(m.rid); if (f) f(m); return; }
    if (m.type === 'dark') { freshPage(); return setDark(true); }
    if (m.type === 'lit') {
      freshPage();
      relayTries = 0; setDark(false); if ($('name').value.trim()) join(); else { showForm(''); $('name').focus(); } return; }
    onMsg(m);
  };
  ws.onclose = () => {
    if (stream !== ws) return; // 내가 닫은 것
    stream = null;
    clearInterval(relayPing);
    for (const f of asks.values()) f(null);
    asks.clear();
    clearChat();
    $('roomMsg').textContent = $('joinMsg').textContent = '다시 붙는 중이에요';
    relayTimer = setTimeout(openRelay, Math.min(30000, 1000 * 2 ** Math.min(relayTries++, 5)) + Math.random() * 1000);
  };
  clearInterval(relayPing);
  relayPing = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25000);
}
function relayCall(path, body) {
  if (!stream) openRelay(); // 나갔다가 다시 들어가기: 연결되면 lit이 와서 들어간다
  if (stream.readyState !== 1) return Promise.resolve(null);
  return new Promise((resolve) => {
    const rid = ++askNo;
    const timer = setTimeout(() => { asks.delete(rid); resolve(null); }, 8000);
    asks.set(rid, (m) => { clearTimeout(timer); resolve(m && { ok: m.status >= 200 && m.status < 300, status: m.status, json: async () => m.body || {} }); });
    stream.send(JSON.stringify({ rid, path, body: body || {} }));
  });
}
function setDark(on) {
  if (on === dark && !on) return;
  dark = on;
  document.documentElement.classList.toggle('dark', on);
  if (!on) { $('room').hidden = true; return; }
  for (const f of asks.values()) f(null);
  asks.clear();
  if (pop) pop.close();
  staff.clear(); stickies.clear(); newsList = []; clearChat(); playReset();
  $('join').hidden = true; $('room').hidden = false;
}
function showForm(msg) { $('room').hidden = true; $('join').hidden = false; $('joinMsg').textContent = msg; }

function connect() {
  if (stream) stream.close();
  stream = new EventSource('/events');
  stream.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg(m); };
  stream.onerror = () => {
    if (stream.readyState === EventSource.CLOSED) { showJoin('연결이 끊겼어요. 다시 들어와 주세요.'); return; }
    clearChat();
    $('roomMsg').textContent = '다시 붙는 중이에요';
  };
}

function showJoin(msg) {
  if (stream) { const s = stream; stream = null; s.close(); } // 먼저 비워야 다시 붙지 않는다
  clearInterval(relayPing); clearTimeout(relayTimer); clearChat();
  for (const w of staff.values()) w.leaving = true;
  $('room').hidden = true; $('join').hidden = false;
  $('joinMsg').textContent = msg || '';
}

function onMsg(m) {
  if (m.type === 'setup') { cfg = { skyHours: m.skyHours || {} }; useTheme(m.theme); setup = { ...setup, ...m }; talkInput.maxLength = setup.talkMaxChars; $('motto').maxLength = setup.mottoMaxChars; $('bookText').maxLength = setup.guestbookMaxChars; return; }
  if (m.type === 'welcome') { me = m.who; $('join').hidden = true; $('room').hidden = false; $('roomMsg').textContent = ''; newsList = []; clearChat(); enteredAt = now(); openSheet(wide.matches || flat.matches ? '' : 'chatSheet'); playReset(); honorCome(); return; }
  if (m.type === 'full') return showJoin('방이 다 찼어요');
  if (m.type === 'bye') return showJoin('방장이 링크를 끊었어요');
  if (m.type === 'moved') return showJoin('다른 창에서 들어와서 여기는 닫았어요');
  if (m.type === 'kicked') return showJoin('방장이 내보냈어요');
  if (m.type === 'state') return onState(m);
  if (m.type === 'gone') { const w = staff.get(m.who); if (w && !w.leaving) { w.leaving = true; news(m.who, '나갔어요'); } fillNoteTo(); return; }
  if (m.type === 'chat' || m.type === 'chatdel') return onChat(m);
  if (m.type === 'talk') { const w = staff.get(m.who); if (w) { sayLong(w, m.text); news(m.who, '탕비실에서 한마디'); } return; }
  if (m.type === 'emote') { const w = staff.get(m.who); if (w) emote(w, m.emote); return; }
  if (m.type === 'note') return addNote(m.reply ? `${m.from}의 답장` : m.from, m.text);
  if (m.type === 'prank') return onPrank(m);
  if (m.type === 'cheer') { const w = staff.get(m.to); if (w) { say(w, '👏'); w.cheerUntil = now() + 3000; } if (m.from) news(m.from, `${m.to}에게 박수를 보냈어요`, C.hand); return; }
  onPlay(m); // 걷기, 고양이(guestplay.js)
}

// ---- 사람과 자리 ----
function walker(who) {
  const h = hash(`peer-${who}`); // 방장 화면의 동료 색과 같게
  return { who, x: PLACES.door.x, y: PLACES.door.y, path: [], shirt: SHIRTS[h % SHIRTS.length], hair: HAIRS[(h >>> 3) % HAIRS.length], bubble: '', bubbleAt: 0, joined: now() };
}

let enteredAt = 0; // 들어온 직후에 받는 사람들은 원래 있던 사람
function onState(m) {
  let w = staff.get(m.who);
  if (!w || w.out) { w = walker(m.who); staff.set(m.who, w); fillNoteTo(); if (now() - enteredAt > 2000) news(m.who, '들어왔어요'); }
  else if (m.sessions) { // 방장과 동료: 하는 일은 오지 않으니 보이는 것만
    if (m.hand === true && !w.hand) news(m.who, '손 들었어요');
    else if (m.idle === true && !w.idle) news(m.who, '일 끝, 커피 타임');
    else if (m.idle !== true && w.idle) news(m.who, '다시 일해요');
  }
  w.leaving = false;
  const before = `${w.guest}|${w.spot}|${w.away}`, play = m.game === true, swap = play !== Boolean(w.play);
  if (swap) { w.play = play; w.roam = play ? { act: 'game' } : null; w.arrive = play ? ACTS.game.text : ''; } // 방장이 소파에서 게임한다
  if (m.honor && m.honor !== w.honor && now() - w.joined > 5000 && honorOf(m)) news(m.who, `칭호 ${honorGet(honorOf(m))} 달았어요`, C.hand);
  Object.assign(w, { crew: m.crew === true, honor: m.honor || '', noPrank: m.noPrank === true, guest: !m.sessions, spot: m.spot || 'desk', hand: m.hand === true, idle: m.idle === true, away: m.away === true, motto: m.motto || '', look: m.look, heard: now() });
  dress(w, m.wear);
  if (w.hand && !w.handShown) { w.handShown = true; say(w, '결재 대기'); } // 결재 내용은 오지 않는다. 말풍선만.
  if (!w.hand) w.handShown = false;
  if (before !== `${w.guest}|${w.spot}|${w.away}` || swap || !w.placed) { w.placed = true; seatAll(); }
}

// 주인 있는 책상만 보인다(빈 책상은 안 그린다). 자리는 방장 창처럼 왼쪽 아래부터.
function deskShown(k) { return [...staff.values()].some((w) => w.desk === k && !w.leaving) || [...lent.values()].includes(k); } // walk.js도 본다

function deskGuest(w) { return Boolean(w.guest && w.roam && w.roam.act === 'desk'); } // 책상을 빌려 앉은 손님(guestplay.js)

// 세션 있는 사람은 들어온 순서대로 책상, 손님은 소파(차면 커피 머신 앞)
function seatAll() {
  const list = [...staff.values()].filter((w) => !w.leaving);
  const used = new Set(lent.values());
  for (const w of list.filter((x) => !x.guest)) {
    if (w.desk === undefined || w.desk === null || used.has(w.desk)) w.desk = DESK_ORDER.find((k) => !used.has(k) && !list.some((o) => o !== w && o.desk === k && !o.guest)) ?? null;
    if (w.desk !== null) used.add(w.desk);
  }
  let g = list.some((w) => w.play) ? 1 : 0; // 게임하는 방장이 맨 왼쪽, 손님은 한 칸씩 비켜 앉는다
  for (const w of list) {
    if (w.guest && w.play) { w.desk = null; w.home = guestSeat(0); }
    else if (w.guest) { if (!deskGuest(w)) w.desk = null; w.home = guestSeat(g++); }
    else if (w.desk === null) w.home = { x: PLACES.door.x + 8, y: 74 };
    else { const d = DESKS[w.desk]; w.home = { x: d.x + 26, y: d.y - 2 }; }
    const roam = w.guest && w.roam && walkSpot(w.who, w.roam);
    const at = w.play ? guestSeat(0) : w.guest || w.away || w.spot === 'desk' || !PLACES[w.spot] ? w.home : { x: PLACES[w.spot].x + ((hash(w.who) % 5) - 2) * 3, y: PLACES[w.spot].y };
    goTo(w, roam || at);
  }
}

function goTo(w, pos) {
  if (w.target && w.target.x === pos.x && w.target.y === pos.y) return;
  w.target = pos;
  if (w.guest) { w.path = walkRoute(w, pos); return; }
  w.path = Math.abs(w.x - pos.x) > 4 ? [{ x: w.x, y: CORRIDOR }, { x: pos.x, y: CORRIDOR }, pos] : [pos];
}

function step(w, dt) {
  if (!w.path.length) { w.moving = false; return; }
  const t = w.path[0], dx = t.x - w.x, dy = t.y - w.y, dist = Math.hypot(dx, dy), mv = SPEED * dt;
  if (dist <= mv) { w.x = t.x; w.y = t.y; w.path.shift(); } else { w.x += (dx / dist) * mv; w.y += (dy / dist) * mv; }
  w.moving = true;
}

function say(w, text) { w.bubble = text; w.bubbleAt = now(); w.bubbleMs = 0; w.bubbleMax = 0; }
function sayLong(w, text) { say(w, text); w.bubbleMs = setup.talkSeconds * 1000; w.bubbleMax = setup.talkShowChars; }
function emote(w, e) {
  if (!EMOJI[e]) return;
  if (e === 'wave') w.waveUntil = now() + 1800;
  say(w, EMOJI[e]);
}

// ---- 그리기 ----
// 넓은 창과 따로 띄운 창은 들어가는 가장 큰 정수 배율로(픽셀이 또렷하게), 휴대폰처럼 좁으면 폭 맞춤
const barAt = {};
function rescale() {
  const w = cv.ownerDocument.defaultView, dpr = w.devicePixelRatio || 1;
  let s;
  if (!pop && flat.matches) { // 눕힌 휴대폰: 맨 위 빈 줄(14칸)을 잘라 내고 높이나 폭에 꽉 맞춘다
    const k = Math.min($('room').clientWidth / LW, $('room').clientHeight / (VIEW_H - 14)), css = `${LW * k}px`;
    if (cv.style.width !== css) { cv.style.width = css; document.documentElement.style.setProperty('--cut', `${14 * k}px`); }
    s = Math.max(1, Math.ceil(k * dpr));
  } else if (pop || wide.matches) {
    const room = pop ? { w: w.innerWidth - 8, h: w.innerHeight - 52 } : { w: $('room').clientWidth, h: w.innerHeight };
    s = Math.max(1, Math.floor(Math.min((room.w * dpr) / LW, (room.h * dpr) / VIEW_H)));
    const css = `${(LW * s) / dpr}px`;
    if (cv.style.width !== css) cv.style.width = css;
    if (!pop) { // 위쪽 띠를 방 그림 맨 위 빈 줄(14칸)에 맞춘다
      const r = cv.getBoundingClientRect(), put = { '--x': r.left, '--y': r.top, '--w': r.width, '--h': Math.max(28, (14 * s) / dpr) };
      for (const [k, v] of Object.entries(put)) if (barAt[k] !== v) { barAt[k] = v; document.documentElement.style.setProperty(k, `${v}px`); }
    }
  } else {
    if (cv.style.width) cv.style.width = '';
    s = Math.max(1, Math.round((cv.clientWidth * dpr) / LW));
  }
  if (cv.width !== LW * s) { cv.width = LW * s; cv.height = VIEW_H * s; }
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.imageSmoothingEnabled = false;
}

function seated(w) { if (deskGuest(w)) return !w.moving; return !w.moving && w.desk !== null && w.desk !== undefined && !w.guest && Math.abs(w.x - w.home.x) < 1 && Math.abs(w.y - w.home.y) < 1; }

function draw(t) {
  rescale();
  const list = [...staff.values()];
  drawRoom(t, list);
  drawBoardStand();
  drawCork([C.pinShelf, C.pinTerm, C.pinDesk, C.pinMcp, C.pinOther, C.pinDesk, C.pinTerm]); // 도감 내용은 오지 않아서 장식
  drawKeyRack();
  const here = list.filter((w) => !w.leaving);
  AWARD_FRAMES.forEach((f, i) => drawFrame(f, here[i])); // 액자에는 지금 방에 있는 사람
  drawTouches(t); // 눌러 본 물건(room.js)
  const owners = new Map(list.filter((w) => w.desk !== null && w.desk !== undefined && !w.leaving).map((w) => [w.desk, w]));
  for (const o of lentEmpty(new Set(list.filter((w) => deskGuest(w) && !w.leaving).map((w) => w.who)))) if (!owners.has(o.desk)) owners.set(o.desk, o); // 주인이 자리를 비운 책상
  const host = here.find((w) => !w.guest && !w.crew);
  for (const [k, o] of owners) if (!o.guest) drawMat(DESKS[k].x + 1, k < DESK_COLS ? 92 : 134, DESKS[k].x + 55, k < DESK_COLS ? 128 : 170, o === host ? C.common : C.pinDesk, o === host ? hostSign : '동료');
  drawGuestMats([...owners].filter(([, o]) => o.guest).map(([k]) => k));
  if (skyPhase() === 'night') { ctx.save(); for (const [k, o] of owners) if (seated(o)) drawDeskGlow(DESKS[k]); ctx.restore(); }
  const items = [{ y: SOFA.y + 7, f: drawSofa }, { y: BOOK.y + 8, f: () => drawBook(t, false) }, { y: LP.y, f: () => drawLp(t) }, { y: FORTUNE_BOX.y, f: () => drawFortuneBox(t) }, { y: TOY_BOX.y, f: () => drawToyBox(t) }, { y: TOSS_BIN.y, f: drawTossBin }, { y: TV.y, f: () => drawTv(t, list.some((w) => w.roam && w.roam.act === 'game')) }, { y: 84, f: () => drawLecternStand(t, list.some((w) => w.spot === 'lectern' && !w.moving && !w.guest)) }];
  DESKS.forEach((d, i) => {
    const o = owners.get(i);
    if (!o) return;
    items.push({ y: d.y - 8, f: () => drawSeatBack(i) });
    items.push({ y: d.y + 1, f: () => { drawDeskBase(i, seated(o) && !o.idle, o.shirt, t); drawNameTag(i, honored(o, o.who, 11), o.who === me ? C.hand : null, o.hand); motto(d, o.motto); } });
  });
  for (const w of list) items.push({ y: w.y, f: () => { drawVisitor(w, t, seated(w)); if (w.guest && !w.moving) { if (!w.roam && !drinkOf(w)) drawCup(w.x + 4, w.y - 11); } } });
  items.push(...catItems(t));
  items.sort((a, b) => a.y - b.y).forEach((it) => it.f());
  drawGuestTags(list.filter((w) => (w.guest || w.play) && !deskGuest(w) && !w.moving).map((w) => ({ x: w.x, y: w.y, text: w.motto ? `${honored(w, w.who)}: ${shortText(w.motto, setup.mottoShowChars)}` : honored(w, w.who), color: w.who === me ? C.hand : C.paper })), list.filter((w) => !w.guest || deskGuest(w)));
  for (const w of list) { if (w.away && !w.play && !w.bubble) awaySign(w); drawBubble(w, t); }
  drawStickies(t);
  drawFun(t, staff.values());
  if (hover && staff.get(hover.who) === hover && !hover.bubble) hoverTag(hover);
  drawTossFlying(t); drawToys(t, (who) => who || (host && host.who) || '방장');
  drawTouchWords(t);
  drawTankView(t); // 어항 가까이 보기(petcare.js)
  drawCatPlay(t);
  drawNews(newsList, '방에서 생긴 일이 여기에 나와요');
  drawLogBook(!$('chatSheet').hidden, unread > 0 && Math.floor(t / 700) % 2 === 0); // 누르면 채팅 기록
}

// 책상 명찰 아래 오늘의 한마디
function motto(d, text) {
  if (!text) return;
  ctx.save(); ctx.font = `500 4.5px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = C.dim;
  ctx.fillText(shortText(text, setup.mottoShowChars), d.x + 28, d.y + 19); ctx.restore();
}

function awaySign(w) {
  rect(w.x - 9, w.y - 31, 18, 7, C.paper);
  ctx.save(); ctx.font = `700 4.5px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = C.bubbleText; ctx.fillText('자리 비움', w.x, w.y - 26); ctx.restore();
}

// 불 꺼진 사무실: 창으로 들어오는 빛과 꺼진 팻말만 보인다
function drawDark(t) {
  ctx.save();
  ctx.globalAlpha = 0.78; rect(0, 0, LW, VIEW_H, '#0b0916');
  ctx.globalAlpha = 0.1; ctx.fillStyle = C.star;
  ctx.beginPath(); ctx.moveTo(198, 46); ctx.lineTo(234, 46); ctx.lineTo(206, 178); ctx.lineTo(120, 178); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  rect(298, 48, 8, 2, Math.floor(t / 900) % 2 ? C.glow : C.metalDark); // 서버 불빛만 깜빡
  rect(112, 80, 96, 22, C.woodDark); rect(114, 82, 92, 18, C.paper);
  ctx.textAlign = 'center'; ctx.fillStyle = C.bubbleText;
  ctx.font = `700 8px ${FONT}`; ctx.fillText('오늘은 불 꺼짐', 160, 92);
  ctx.font = `500 5px ${FONT}`; ctx.fillText('방장이 오면 저절로 켜져요', 160, 98);
  ctx.restore();
}

let prev = now();
function loop() {
  const t = now();
  const dt = Math.min(0.1, (t - prev) / 1000);
  prev = t;
  for (const w of staff.values()) {
    if (!w.leaving && t - (w.heard || t) > 30000) w.leaving = true; // 소식이 끊기면 나간다
    if (w.leaving && !w.out) { w.out = true; w.desk = null; goTo(w, PLACES.door); }
    step(w, dt);
    if (w.out && !w.path.length) { staff.delete(w.who); fillNoteTo(); }
  }
  stepCat(dt, t);
  if (!$('room').hidden) { draw(t); if (dark) drawDark(t); }
  (pop || window).requestAnimationFrame(loop); // 따로 띄운 창이 앞에 있으면 그 창 박자로(뒤 탭은 멈추니까)
}
loop();

// ---- 탕비실 담소 보내기 ----
async function post(m) {
  const res = await call('/say', m);
  $('roomMsg').textContent = res && res.ok ? '' : '보내지 못했어요';
  return res && res.ok;
}
let lastTalk = 0;
function sendTalk() {
  if (sayChat(talkInput.value)) talkInput.value = ''; // 너무 빠르면 글을 칸에 그대로 둔다
}
function sayChat(said) { // 채팅에 한 줄. 보냈으면 true
  const text = said.trim().slice(0, setup.talkMaxChars);
  if (!text || now() - lastTalk < setup.talkGapSeconds * 1000 + 200) return false;
  lastTalk = now();
  post({ type: 'talk', text });
  honorAdd('talk');
  const w = staff.get(me); if (w) { sayLong(w, text); news(me, '탕비실에서 한마디'); } // 내 말은 바로 그린다(서버는 보낸 사람에게 되돌려 주지 않는다)
  return true;
}
$('talkBtn').addEventListener('click', sendTalk);
talkInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) sendTalk(); });

// ---- 채팅: 들어와 있는 동안의 새 줄만 받는다. 연결이 끊기면 비우고, 지난 줄은 방장만 본다 ----
let chat = [];
function clearChat() { unread = 0; showBar(); onChat({ type: 'chatdel', at: 0 }); }
function onChat(m) {
  if (m.type === 'chat' && m.who !== me) missOne();
  if (m.type === 'chat') { chat = [...chat, m].slice(-300); if ($('chatSheet').hidden && m.who !== me && !pop) { unread++; showBar(); } }
  else chat = m.at ? chat.filter((c) => c.at !== m.at) : [];
  const box = $('chatLog'), stay = box.scrollHeight - box.scrollTop - box.clientHeight > 40; // 위로 올려 읽는 중이면 그대로
  const top = box.scrollTop;
  box.replaceChildren(...(chat.length ? chat.map(chatLine) : [Object.assign(document.createElement('p'), { className: 'none', textContent: '아직 나눈 이야기가 없어요. 먼저 인사해 보세요!' })]));
  box.scrollTop = stay ? top : box.scrollHeight;
}
function chatLine(c) { // 받은 글은 글자로만
  const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('small');
  b.textContent = c.who; s.textContent = chatTime(c.at);
  if (c.who === me) p.className = 'me';
  p.append(b, document.createTextNode(c.text), s);
  return p;
}
// Enter는 보내기, Esc는 입력 비우고 닫기(PC는 키보드가 기본)
$('noteText').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) $('noteBtn').click(); });
$('motto').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) $('mottoBtn').click(); });
for (const i of [talkInput, $('noteText'), $('motto')]) i.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { i.value = ''; i.blur(); } });
document.querySelectorAll('.emo').forEach((b) => b.addEventListener('click', () => {
  const e = EMOTE_OF[b.textContent];
  if (!e) return; // 장난과 박수 단추도 같은 모양(.emo)이라 이모지 넷만
  post({ type: 'emote', emote: e });
  const w = staff.get(me); if (w) emote(w, e);
}));
$('mottoBtn').addEventListener('click', () => { post({ type: 'motto', text: $('motto').value.slice(0, setup.mottoMaxChars) }); });

// ---- 장난(포스트잇, 커피, 종이공). 방장이 한 번 더 막는다. ----
function onPrank(m) {
  const w = staff.get(m.to);
  if (m.kind === 'sticky') {
    if (m.to === me) { // 글은 끝까지 모른다
      myStickyFrom = m.from; $('itchBtn').hidden = false;
      setTimeout(() => { $('itchBtn').hidden = true; }, m.left || setup.stickySeconds * 1000);
      return;
    }
    stickies.set(m.to, { text: m.text || '', until: now() + (m.left || setup.stickySeconds * 1000) });
    return;
  }
  if (m.kind === 'unstick') { stickies.delete(m.from); return; }
  if (!w) return;
  if (m.kind === 'coffee') { say(w, `${m.from}이(가) 쏜 커피`); w.boostUntil = now() + setup.coffeeBoostSeconds * 1000; }
  if (m.kind === 'ball') { say(w, '콩!'); w.shakeUntil = now() + 800; }
}
function shake(w, t) { return w.shakeUntil > t ? (Math.floor(t / 100) % 2 ? 1 : -1) : 0; } // room.js drawWalker가 부른다
function drawStickies(t) {
  ctx.save(); ctx.font = `700 4px ${FONT}`; ctx.textAlign = 'center';
  for (const [name, s] of stickies) {
    const w = staff.get(name);
    if (!w || t > s.until) { stickies.delete(name); continue; }
    const tw = Math.min(30, Math.ceil(ctx.measureText(s.text).width) + 3);
    rect(w.x - tw / 2, w.y - 10, tw, 5, C.hand);
    ctx.fillStyle = C.bubbleText; ctx.fillText(s.text, w.x, w.y - 6, tw - 1);
  }
  for (const w of staff.values()) if (w.cheerUntil > t) [[-7, -26], [0, -30], [7, -26]].forEach(([dx, dy], i) => { if ((Math.floor(t / 160) + i) % 3) { rect(w.x + dx, w.y + dy - 1, 1, 3, C.hand); rect(w.x + dx - 1, w.y + dy, 3, 1, C.hand); } });
  for (const w of staff.values()) if (w.boostUntil > t) { rect(w.x + 5, w.y - 10, 3, 4, C.bubble); rect(w.x + 6, w.y - 13 - (t / 180) % 3, 1, 2, C.cloud); }
  ctx.restore();
}
async function prank(kind, text) {
  const to = $('noteTo').value, w = staff.get(to);
  if (!to) return;
  if (w && w.noPrank) { $('roomMsg').textContent = `${to}은(는) 장난을 받지 않아요`; return; }
  const left = setup.prankGapSeconds * 1000 - (now() - (lastPrankTo.get(to) || 0));
  if (left > 0) { $('roomMsg').textContent = `${Math.ceil(left / 1000)}초 뒤에 또 할 수 있어요`; return; }
  lastPrankTo.set(to, now());
  if (await post({ type: 'prank', to, kind, ...(text ? { text } : {}) })) {
    onPrank({ from: me, to, kind, text }); // 내 화면에 바로
    $('roomMsg').textContent = kind === 'sticky' ? `${to} 등에 포스트잇을 붙였어요` : kind === 'coffee' ? `${to}에게 커피를 쐈어요` : `${to}에게 종이공을 던졌어요`;
  }
}
$('stickyBtn').addEventListener('click', () => {
  const text = $('noteText').value.trim().slice(0, setup.prankMaxChars);
  if (!text) { $('roomMsg').textContent = '쪽지 내용 칸에 포스트잇 글을 먼저 써요'; return; }
  $('noteText').value = '';
  prank('sticky', text);
});
$('coffeeBtn').addEventListener('click', () => prank('coffee'));
$('ballBtn').addEventListener('click', () => prank('ball'));
$('itchBtn').addEventListener('click', () => { post({ type: 'prank', to: myStickyFrom, kind: 'unstick' }); $('itchBtn').hidden = true; });

// ---- 마우스: 사람 위에 올리면 손가락과 이름, 누르면 쪽지 받는 사람으로 ----
function personAt(ev) {
  const x = (ev.offsetX / cv.clientWidth) * LW, y = (ev.offsetY / cv.clientHeight) * VIEW_H;
  let best = null, bd = 99;
  for (const w of staff.values()) {
    if (w.leaving || w.who === me) continue;
    const d = Math.abs(w.x - x) + Math.abs(w.y - 10 - y) * 0.6 - (snowOn && w.snower ? 30 : 0); // 눈싸움 중이면 상대가 먼저
    if (Math.abs(w.x - x) <= 7 && y >= w.y - 22 && y <= w.y + 3 && d < bd) { best = w; bd = d; }
  }
  return best;
}
cv.addEventListener('mousemove', (ev) => { hover = personAt(ev); cv.style.cursor = hover ? 'pointer' : ''; });
cv.addEventListener('mouseleave', () => { hover = null; cv.style.cursor = ''; });
cv.addEventListener('click', (ev) => {
  const w = personAt(ev);
  if (!w || throwAt(w)) return;
  fillNoteTo();
  $('noteTo').value = w.who;
  if (!pop) { openSheet('noteSheet'); if (wide.matches && !flat.matches) $('noteText').focus(); }
});
// 탁자 위 공책은 방명록, 아래 띠의 일지는 채팅 기록
function bookAt(ev) {
  const x = (ev.offsetX / cv.clientWidth) * LW, y = (ev.offsetY / cv.clientHeight) * VIEW_H;
  if (x >= BOOK.x - 1 && x <= BOOK.x + 11 && y >= BOOK.y - 8 && y <= BOOK.y + 9) return 'bookSheet';
  return x >= LOG_ICON.x - 4 && y >= 178 ? 'chatSheet' : '';
}
cv.addEventListener('click', (ev) => {
  const id = !dark && !pop && bookAt(ev);
  if (!id) return;
  ev.stopImmediatePropagation();
  openSheet($(id).hidden ? id : '');
}, true);
function hoverTag(w) {
  ctx.save(); ctx.font = `700 5px ${FONT}`; ctx.textAlign = 'center';
  const tw = Math.ceil(ctx.measureText(w.who).width) + 6;
  rect(Math.round(w.x - tw / 2), Math.round(w.y - 31), tw, 7, C.hand);
  ctx.fillStyle = C.bubbleText; ctx.fillText(w.who, w.x, w.y - 26);
  ctx.restore();
}

// ---- 따로 띄우기: 사무실과 한마디 한 줄을 작은 창으로 옮긴다 ----
// 문서 PIP(늘 위에 뜨는 창)는 https나 localhost에서만 되고 이 주소(http 사설 주소)에서는 안 돼서, 보통 팝업 창을 쓴다.
const talkRow = $('talkRow'); // 작은 창으로 갔다가 돌아오는 한마디 줄(다른 문서로 가면 $로 못 찾는다)
$('popBtn').addEventListener('click', () => {
  if (pop) { pop.close(); return; }
  const w = window.open('', 'officeMini', 'popup,width=680,height=520');
  if (!w) { $('roomMsg').textContent = '팝업이 막혔어요. 주소창의 팝업 허용을 눌러 주세요.'; return; }
  pop = w;
  w.document.title = '통통사무실';
  const style = w.document.createElement('style');
  style.textContent = "body{margin:0;background:#1d1b26;color:#f4ecd8;font:15px Pretendard,'Malgun Gothic',sans-serif;text-align:center}canvas{display:block;margin:4px auto 0;image-rendering:pixelated}.row{display:flex;gap:6px;padding:6px 8px}.row input{flex:1;min-width:0;font:inherit;padding:6px 8px;border:2px solid #453e60;border-radius:6px;background:#fffaf0;color:#2a2639}.row button{font:700 14px inherit;font-family:inherit;padding:6px 12px;border:2px solid #2a2639;border-radius:6px;background:#fffaf0;color:#2a2639;cursor:pointer}.row button:hover{background:#f0e8d8}.row button:active{background:#ffd23f}";
  w.document.head.append(style);
  w.document.body.append(cv, talkRow);
  openSheet('');
  $('popBtn').textContent = '합치기';
  w.addEventListener('pagehide', () => {
    $('frame').prepend(cv);
    $('chatLog').after(talkRow);
    pop = null;
    $('popBtn').textContent = '따로';
    setTimeout(() => { if (now() - prev > 150) requestAnimationFrame(loop); }, 200); // 작은 창 박자가 끊겼으면 원래 창에서 다시
  });
});
window.addEventListener('pagehide', () => { if (pop) pop.close(); });
$('popBtn').hidden = matchMedia('(pointer: coarse)').matches; // 휴대폰에서는 따로 띄울 창이 없다

// ---- 손님 셋: 창밖 관람객, 박수, 방명록, 나가기 ----
function viewersNow() { // room.js drawViewerFaces가 부른다. 방장 말고 구경 온 사람들(나 포함).
  return { list: [...staff.values()].filter((w) => w.guest && !w.leaving).map((w) => ({ who: w.who, shirt: w.shirt, hair: w.hair })), max: setup.viewerFacesMax, me };
}
let lastCheer = 0;
$('cheerBtn').addEventListener('click', async () => {
  const to = $('noteTo').value;
  if (!to) return;
  const left = setup.cheerGapSeconds * 1000 - (now() - lastCheer);
  if (left > 0) { $('roomMsg').textContent = `${Math.ceil(left / 1000)}초 뒤에 또 칠 수 있어요`; return; }
  lastCheer = now();
  if (await post({ type: 'cheer', to })) {
    const w = staff.get(to); if (w) { say(w, '👏'); w.cheerUntil = now() + 3000; }
    $('roomMsg').textContent = `${to}에게 박수를 보냈어요`;
    news(me, `${to}에게 박수를 보냈어요`, C.hand);
  }
});
let wroteBook = false, leaveAfter = false;
async function writeBook() {
  const text = $('bookText').value.trim().slice(0, setup.guestbookMaxChars);
  if (!text) { $('bookText').focus(); return; }
  const res = await call('/say', { type: 'guestbook', text });
  const body = res ? await res.json().catch(() => ({})) : {};
  if (res && (res.ok || res.status === 409)) wroteBook = true;
  $('bookMsg').textContent = res && res.ok ? '방명록에 남겼어요. 고마워요!' : body.error || '보내지 못했어요';
  if (res && res.ok) $('bookText').value = '';
  if (leaveAfter && wroteBook) goOut();
}
$('bookBtn').addEventListener('click', writeBook);
$('bookText').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) writeBook(); if (ev.key === 'Escape') { $('bookText').value = ''; $('bookText').blur(); } });
// 나가기: 오늘 방명록을 안 썼으면 한 번만 물어본다(건너뛰기 가능)
$('leaveBtn').addEventListener('click', () => {
  if (wroteBook || !$('leaveAsk').hidden) return goOut();
  openSheet('bookSheet');
  $('leaveAsk').hidden = false; leaveAfter = true;
  $('bookText').focus();
});
$('leaveSkip').addEventListener('click', goOut);
async function goOut() {
  if (pop) pop.close();
  await call('/leave');
  $('leaveAsk').hidden = true; leaveAfter = false;
  showJoin('나갔어요. 다시 들어오려면 「들어가기」를 눌러요.');
}

function fillNoteTo() {
  const sel = $('noteTo'), keep = sel.value;
  const names = [...staff.keys()].filter((n) => n !== me && !staff.get(n).leaving && !staff.get(n).crew);
  sel.replaceChildren(...names.map((n) => new Option(`${n}에게`, n)));
  if (names.includes(keep)) sel.value = keep;
}
$('noteBtn').addEventListener('click', async () => {
  const to = $('noteTo').value, text = $('noteText').value.trim().slice(0, setup.noteMaxChars);
  if (!to || !text) return;
  if (await post({ type: 'note', to, text })) { $('noteText').value = ''; $('roomMsg').textContent = `${to}에게 쪽지를 남겼어요`; }
});
function addNote(from, text) {
  missOne();
  const p = document.createElement('p');
  const b = document.createElement('b');
  b.textContent = from;
  p.append(b, document.createTextNode(text));
  p.addEventListener('click', () => p.remove());
  $('notes').prepend(p);
}

// ---- 시작 ----
startPlay();
startVersus();
// 이름을 기억하고 있으면 바로 들어간다
try { $('name').value = localStorage.getItem('officeName') || ''; } catch {}
showLook();
if (!KEY) $('joinMsg').textContent = '방장에게 받은 초대 링크로 열어 주세요';
else if (RELAY) openRelay(); // 불이 켜져 있다고 하면 들어간다
else if ($('name').value) join();
else $('name').focus();
