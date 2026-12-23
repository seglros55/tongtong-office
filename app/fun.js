// 손님끼리 놀기 그림: 날아가는 눈, 머리에 쌓인 눈, 눈사람이 된 사람, 가위바위보 손. 앱과 손님 화면이 같이 쓴다.
'use strict';

// ---- 칭호: 손님도 방장도 얻는다. for가 있으면 그쪽만. have(c, b): 지금까지 한 수(c 센 것, b 물고기 수첩) ----
const HONORS = {
  fish: { name: '낚시왕', how: '어항 낚시 수첩을 모두 채우기', need: 13, have: (_c, b) => Object.keys(b).length },
  angler: { name: '초보 낚시꾼', how: '물고기 다섯 가지 낚기', need: 5, have: (_c, b) => Object.keys(b).length },
  gold: { name: '황금손', how: '황금잉어 낚기', need: 1, have: (_c, b) => (b.gold ? 1 : 0) },
  butler: { name: '동물 집사', how: '동물 친구 서른 번 돌보기', need: 30, have: (c) => c.care },
  // 낚싯대로 쌓은 호감도를 모두 더한 점수(toy.js). 높은 것부터 적는다
  lovee: { name: '마성의 집사', how: '낚싯대 호감도 모두 2000점', need: 2000, have: (c) => c.love },
  loved: { name: '동물 마음 도둑', how: '낚싯대 호감도 모두 1000점', need: 1000, have: (c) => c.love },
  lovec: { name: '동물 단짝', how: '낚싯대 호감도 모두 500점', need: 500, have: (c) => c.love },
  loveb: { name: '놀이 친구', how: '낚싯대 호감도 모두 200점', need: 200, have: (c) => c.love },
  lovea: { name: '낚싯대 새내기', how: '낚싯대 호감도 모두 50점', need: 50, have: (c) => c.love },
  fan: { name: '원기획 1호 팬', how: '서로 다른 날 일곱 번 좋아요 누르기', need: 7, have: (c) => c.like },
  sniper: { name: '백발백중', how: '종이공 던지기 한 판에 45점', need: 45, have: (c) => c.tossTop },
  tosser: { name: '골인 장인', how: '종이공 백 번 골인', need: 100, have: (c) => c.toss },
  barista: { name: '바리스타', how: '커피 열 잔 선물하기', need: 10, have: (c) => c.gift },
  rps: { for: 'guest', name: '가위바위보왕', how: '가위바위보 다섯 번 이기기', need: 5, have: (c) => c.rps },
  talk: { name: '수다왕', how: '채팅 쉰 번 쓰기', need: 50, have: (c) => c.talk },
  regular: { for: 'guest', name: '단골손님', how: '서로 다른 날 다섯 번 놀러 오기', need: 5, have: (c) => c.days },
  daily: { for: 'host', name: '개근왕', how: '서로 다른 날 다섯 번 사무실 열기', need: 5, have: (c) => c.days },
  crowd: { for: 'host', name: '인기 방장', how: '이름이 다른 손님 다섯 명 맞이하기', need: 5, have: (c) => c.met.length },
};
const LOVE_TITLES = ['lovee', 'loved', 'lovec', 'loveb', 'lovea'];
// 이 컴퓨터(손님은 이 브라우저)에서 센다. 다 모으면 얻고, 얻은 것 가운데 하나를 이름 앞에 단다.
// 알리는 일(sendHonor, honorNews)은 손님 화면은 guestplay.js, 방장 창은 settings.js가 한다
const honorSide = window.office ? 'host' : 'guest';
const honorCount = { care: 0, rps: 0, talk: 0, days: 0, love: 0, gift: 0, toss: 0, tossTop: 0, like: 0, day: '', met: [] };
let honorGot = [], honorOn = '';
function myHonors() { return Object.keys(HONORS).filter((id) => !HONORS[id].for || HONORS[id].for === honorSide); }
try {
  const k = JSON.parse(localStorage.getItem('honors')) || {}, c = k.count || {};
  for (const n of ['care', 'rps', 'talk', 'days', 'love', 'gift', 'toss', 'tossTop', 'like']) honorCount[n] = Math.max(0, Math.floor(Number(c[n]) || 0));
  honorCount.day = String(c.day || '');
  honorCount.met = (Array.isArray(c.met) ? c.met : []).map(String).slice(0, 5);
  honorGot = (Array.isArray(k.got) ? k.got : []).filter((id) => myHonors().includes(id));
  if (honorGot.includes(k.on)) honorOn = k.on;
} catch {}
function saveHonors() { try { localStorage.setItem('honors', JSON.stringify({ count: honorCount, got: honorGot, on: honorOn })); } catch {} fillHonors(); }
function honorAdd(what) { honorCount[what]++; saveHonors(); }
function honorDay() { const day = new Date().toDateString(); if (honorCount.day !== day) { honorCount.day = day; honorAdd('days'); } }
function wearHonor(id) { honorOn = id; saveHonors(); sendHonor(id); }
function checkHonors() {
  const fresh = myHonors().filter((id) => !honorGot.includes(id) && HONORS[id].have(honorCount, fishBook) >= HONORS[id].need);
  if (!fresh.length) return;
  honorGot.push(...fresh);
  wearHonor(fresh[0]); // 새로 얻은 것을 바로 단다. 한꺼번에 얻으면 위에 적힌 것부터
  honorNews(`칭호 ${fresh.map((id, i) => (i < fresh.length - 1 ? `「${HONORS[id].name}」` : honorGet(HONORS[id].name))).join(', ')} 얻었어요`);
}
function fillHonors() {
  const list = document.getElementById('honorList'), how = document.getElementById('honorHow');
  const pick = (id, text) => { const b = mk('button', `play${honorOn === id ? ' on' : ''}`, text); b.type = 'button'; b.setAttribute('aria-pressed', honorOn === id); return b; };
  const none = pick('', '안 달기');
  none.addEventListener('click', () => { how.textContent = ''; wearHonor(''); });
  list.replaceChildren(none, ...myHonors().map((id) => {
    const h = HONORS[id], got = honorGot.includes(id), b = pick(id, got ? `🏅 ${h.name}` : `🔒 ${h.name} ${Math.min(h.need, h.have(honorCount, fishBook))}/${h.need}`);
    b.classList.toggle('locked', !got);
    b.addEventListener('click', () => { how.textContent = `${h.name}: ${h.how}`; if (got) wearHonor(id); });
    return b;
  }));
}
function honorOf(w) { return w && Object.hasOwn(HONORS, w.honor || '') ? HONORS[w.honor].name : ''; }
function honorGet(name) { return `「${name}」${josa(name, '을', '를').slice(name.length)}`; } // 「동물 집사」를
// 이름 앞에 칭호. max보다 길면 이름만(책상 명찰은 좁다)
function honored(w, name, max = 99) { const h = honorOf(w), full = h ? `${h} ${name}` : name; return [...full].length > max ? name : full; }

const HANDS = { scissors: '✌️', rock: '✊', paper: '🖐️' };
const BALL_FLY = 600;
const funBalls = []; // { x, y, tx, ty, at }
const funSplats = []; // { x, y, at }
let snowBoard = [];

// find(이름) → 그 사람. 다룬 것이면 true
function onFun(m, find, everyone) {
  const t = now();
  if (m.type === 'snowers') {
    const on = new Set(m.who);
    for (const w of everyone()) w.snower = on.has(w.who || w.title);
    snowBoard = m.board || [];
    return true;
  }
  if (m.type === 'snowball') {
    const w = find(m.who);
    if (w) { funBalls.push({ x: w.x, y: w.y - 12, tx: m.x, ty: m.y - 12, at: t }); w.waveUntil = t + 200; }
    return true;
  }
  if (m.type === 'snowhit') {
    const w = find(m.to);
    if (!w) return true;
    w.shakeUntil = t + 600; w.snowUntil = t + 6000;
    if (m.ice) { Object.assign(w, { x: m.x, y: m.y, path: [], moving: false, arrive: '', frozenUntil: t + m.ice, roam: { act: '', x: m.x, y: m.y }, target: null }); say(w, '꽁꽁!', true); }
    else say(w, '앗 차가워!', true);
    return true;
  }
  if (m.type === 'rpsshow') {
    for (const [who, hand] of [[m.a, m.ha], [m.b, m.hb]]) {
      const w = find(who);
      if (!w) continue;
      w.rps = { hand, win: m.win === who, until: t + 3500 };
      say(w, !m.win ? '비겼다!' : m.win === who ? '이겼다!' : '졌다…', true);
    }
    return true;
  }
  return false;
}

// 눈사람이 된 손님. 옷 색 목도리로 누구인지 알아본다
function drawFrozen(w) {
  const x = Math.round(w.x), y = Math.round(w.y);
  rect(x - 7, y - 10, 14, 10, C.snowEdge); rect(x - 6, y - 10, 12, 9, '#ffffff');
  rect(x - 5, y - 18, 10, 8, C.snowEdge); rect(x - 4, y - 18, 8, 8, '#ffffff');
  rect(x - 4, y - 20, 8, 2, w.hair); rect(x - 6, y - 18, 12, 1, w.hair);
  rect(x - 2, y - 15, 1, 1, C.bubbleText); rect(x + 1, y - 15, 1, 1, C.bubbleText); rect(x, y - 13, 3, 1, C.warn);
  rect(x - 5, y - 11, 10, 2, w.shirt); rect(x + 2, y - 9, 2, 4, w.shirt);
  rect(x - 1, y - 7, 1, 1, C.bubbleText); rect(x - 1, y - 4, 1, 1, C.bubbleText);
}
function drawFun(t, everyone) {
  for (const w of everyone) {
    const x = Math.round(w.x), y = Math.round(w.y);
    if (!w.out && !(w.frozenUntil > t)) {
      if (w.snowUntil > t) { rect(x - 3, y - 20, 6, 2, '#ffffff'); rect(x - 4, y - 18, 2, 1, '#ffffff'); rect(x + 2, y - 11, 3, 1, '#ffffff'); }
      if (w.snower) { rect(x + 5, y - 9, 3, 3, '#ffffff'); rect(x + 5, y - 7, 3, 1, C.snowEdge); } // 손에 든 눈 = 눈싸움 중
    }
    if (w.rps && w.rps.until > t && w.rps.hand) {
      rect(x - 6, y - 45, 12, 11, w.rps.win ? C.hand : C.paper);
      ctx.save(); ctx.font = `8px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = C.bubbleText; ctx.fillText(HANDS[w.rps.hand] || '', x, y - 36.5); ctx.restore();
    }
  }
  for (let i = funBalls.length - 1; i >= 0; i--) {
    const b = funBalls[i], k = (t - b.at) / BALL_FLY;
    if (k >= 1) { funBalls.splice(i, 1); funSplats.push({ x: b.tx, y: b.ty, at: t }); continue; }
    const x = b.x + (b.tx - b.x) * k, y = b.y + (b.ty - b.y) * k - Math.sin(k * Math.PI) * 18;
    rect(x - 2, y - 1, 4, 2, '#ffffff'); rect(x - 1, y - 2, 2, 4, '#ffffff'); rect(x - 1, y + 1, 2, 1, C.snowEdge);
  }
  for (let i = funSplats.length - 1; i >= 0; i--) {
    const s = funSplats[i], k = (t - s.at) / 350;
    if (k >= 1) { funSplats.splice(i, 1); continue; }
    for (let n = 0; n < 7; n++) { const a = (n / 7) * Math.PI * 2; rect(s.x + Math.cos(a) * 9 * k, s.y + Math.sin(a) * 7 * k + k * k * 5, 1, 1, '#ffffff'); }
  }
}
