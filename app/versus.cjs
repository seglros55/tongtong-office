// 손님끼리 놀기(방장 앱 쪽): 가위바위보와 눈싸움의 심판. play.cjs가 부른다.
// 가위바위보는 상대가 받아야 시작하고, 눈은 눈싸움에 들어온 사람끼리만 맞는다. 전적은 오늘 하루 메모리에만 둔다.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// 걷는 길은 화면과 같은 코드(room.js, walk.js)로 계산해야 눈이 맞았는지 화면과 어긋나지 않는다
const geo = vm.runInNewContext(`${['room.js', 'walk.js'].map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^'use strict';/m, '')).join('\n')}\n({ walkRoute, walkSpot, guestSeat, sitAt, PLACES });`, {});

const ASK_MS = 20000, PICK_MS = 10000, RESULT_MS = 1500;
const BALL_MS = 600, BALL_HIT = 12, THROW_GAP = 900, FREEZE_HITS = 3, FREEZE_MS = 5000, SPEED = 55;
const BEATS = { scissors: 'paper', rock: 'scissors', paper: 'rock' };
const SLOTS = [160, 112, 208, 64, 256]; // 가위바위보 하는 자리(책상 위쪽 복도)

let api, moveTo;
const walkers = new Map(); // 이름 → { x, y, path, at }
const matches = new Set(); // { a, b, phase, picks, ties, slot, timer }
const asked = new Map(); // `신청한 사람|상대` → 다시 물을 수 있는 때
const snowers = new Map(); // 이름 → { hits, frozen, at }
let wins = new Map(), snow = new Map(), day = '';

function newDay() { const d = new Date().toDateString(); if (d !== day) { day = d; wins = new Map(); snow = new Map(); } }

// ---- 손님이 지금 어디쯤인지 ----
function join(who, seat) { const to = geo.guestSeat(seat); walkers.set(who, { x: geo.PLACES.door.x, y: geo.PLACES.door.y, path: geo.walkRoute(geo.PLACES.door, to), at: Date.now(), seat: to }); }
function where(who) {
  const w = walkers.get(who);
  if (!w) return null;
  const t = Date.now();
  let m = (SPEED * (t - w.at)) / 1000;
  w.at = t;
  while (w.path.length && m > 0) {
    const p = w.path[0], d = Math.hypot(p.x - w.x, p.y - w.y);
    if (d > m) { w.x += ((p.x - w.x) / d) * m; w.y += ((p.y - w.y) / d) * m; return w; }
    w.x = p.x; w.y = p.y; w.path.shift(); m -= d;
  }
  return w;
}
function walked(at) { const w = where(at.who); if (w) w.path = geo.walkRoute(w, geo.walkSpot(at.who, at) || w.seat); }
function seatOf(k) { return geo.sitAt(k); }
function frozen(who) { const s = snowers.get(who); return Boolean(s && s.frozen > Date.now()); }

// ---- 가위바위보 ----
function matchOf(who) { return [...matches].find((m) => m.a === who || m.b === who); }
function tell(who, msg) { api.to(who, { type: 'rps', ...msg }); }
function close(m, why) { // why: { 이름: 할 말 }
  clearTimeout(m.timer);
  matches.delete(m);
  for (const who of [m.a, m.b]) if (walkers.has(who)) tell(who, { phase: 'off', say: (why && why[who]) || '' });
}
function ask(who, to) {
  if (to === who || !walkers.has(to)) return;
  const no = (say) => tell(who, { phase: 'off', say });
  if (matchOf(who)) return;
  if (matchOf(to)) return no(`${to}님은 지금 다른 가위바위보 중이에요`);
  if ((asked.get(`${who}|${to}`) || 0) > Date.now()) return no(`${to}님에게는 조금 뒤에 다시 신청해요`);
  if (asked.size > 500) asked.clear();
  asked.set(`${who}|${to}`, Date.now() + 5000);
  const m = { a: who, b: to, phase: 'ask', picks: {}, ties: 0, slot: -1 };
  m.timer = setTimeout(() => close(m, { [who]: `${to}님이 답하지 않았어요` }), ASK_MS);
  matches.add(m);
  tell(who, { phase: 'wait', foe: to, left: ASK_MS });
  tell(to, { phase: 'ask', foe: who, left: ASK_MS });
}
function begin(m) { // 둘이 마주 보게 세우고 고르게 한다
  if (m.slot < 0) {
    const used = new Set([...matches].map((k) => k.slot));
    const spots = [...walkers.keys()].filter((who) => who !== m.a && who !== m.b).map((who) => { const w = where(who); return w.path.length ? w.path[w.path.length - 1] : w; });
    const empty = (i) => !spots.some((p) => Math.abs(p.y - 92) < 10 && Math.abs(p.x - SLOTS[i]) < 26);
    const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i));
    m.slot = free.find(empty) ?? free[0] ?? -1; // 되도록 아무도 안 선 자리
    if (m.slot >= 0) for (const [who, dx] of [[m.a, -14], [m.b, 14]]) if (!frozen(who)) moveTo(who, SLOTS[m.slot] + dx, 92);
  }
  m.phase = 'pick'; m.picks = {};
  clearTimeout(m.timer);
  m.timer = setTimeout(() => judge(m), PICK_MS);
  for (const [who, foe] of [[m.a, m.b], [m.b, m.a]]) tell(who, { phase: 'pick', foe, left: PICK_MS, tie: m.ties });
}
function judge(m) {
  clearTimeout(m.timer);
  const { a, b } = m, ha = m.picks[a] || '', hb = m.picks[b] || '';
  if (!ha && !hb) return close(m, { [a]: '아무도 안 내서 끝났어요', [b]: '아무도 안 내서 끝났어요' });
  const win = ha === hb ? '' : !hb || BEATS[ha] === hb ? a : b;
  m.phase = 'show';
  api.relay({ type: 'rpsshow', a, b, ha, hb, win });
  if (!win && m.ties < 4) { m.ties++; m.timer = setTimeout(() => begin(m), RESULT_MS); return; } // 비기면 바로 한 판 더
  if (!win) return close(m, { [a]: '계속 비겨서 무승부예요', [b]: '계속 비겨서 무승부예요' });
  newDay();
  const lose = win === a ? b : a;
  for (const [who, k] of [[win, 'w'], [lose, 'l']]) { const r = wins.get(who) || { w: 0, l: 0 }; r[k]++; wins.set(who, r); }
  const rec = (who) => { const r = wins.get(who); return `오늘 ${r.w}승 ${r.l}패`; };
  const quit = m.picks[lose] ? '' : '안 내서 ';
  close(m, { [win]: `${lose}님을 이겼어요! ${rec(win)}`, [lose]: `${quit}${win}님에게 졌어요. ${rec(lose)}` });
}
function rps(who, msg) {
  if (msg.do === 'ask') return ask(who, api.clean(msg.to));
  const m = matchOf(who);
  if (!m) return;
  if (msg.do === 'yes' && m.phase === 'ask' && m.b === who) return begin(m);
  if (msg.do === 'no' && (m.phase === 'ask')) {
    if (m.b === who) asked.set(`${m.a}|${m.b}`, Date.now() + 60000); // 거절하면 1분 동안 같은 사람이 다시 못 묻는다
    return close(m, m.b === who ? { [m.a]: `${m.b}님이 다음에 하재요` } : { [m.b]: `${m.a}님이 신청을 거뒀어요` });
  }
  if (msg.do === 'pick' && m.phase === 'pick' && Object.hasOwn(BEATS, msg.hand) && !m.picks[who]) {
    m.picks[who] = msg.hand;
    if (m.picks[m.a] && m.picks[m.b]) judge(m); else tell(who, { phase: 'picked', foe: who === m.a ? m.b : m.a, hand: msg.hand });
  }
}

// ---- 눈싸움 ----
function snowState() {
  newDay();
  return { type: 'snowers', who: [...snowers.keys()], board: [...snow.entries()].map(([who, n]) => ({ who, n })).sort((a, b) => b.n - a.n).slice(0, 5) };
}
function snowball(who, to) {
  const s = snowers.get(who), at = where(to), t = Date.now();
  if (!s || !at || to === who || !snowers.has(to) || frozen(who) || frozen(to) || t - s.at < THROW_GAP) return;
  s.at = t;
  const x = Math.round(at.x), y = Math.round(at.y);
  api.relay({ type: 'snowball', who, x, y });
  setTimeout(() => { // 떨어질 때 그 자리에 있어야 맞는다. 움직이면 피한다
    const now = where(to), d = snowers.get(to);
    if (!now || !d || !snowers.has(who) || frozen(to) || Math.hypot(now.x - x, now.y - y) > BALL_HIT) return;
    newDay();
    if (snow.size < 200 || snow.has(who)) snow.set(who, (snow.get(who) || 0) + 1);
    d.hits++;
    const ice = d.hits >= FREEZE_HITS;
    if (ice) { d.hits = 0; d.frozen = Date.now() + FREEZE_MS; now.path = []; }
    api.relay({ type: 'snowhit', who, to, ice: ice ? FREEZE_MS : 0, x: Math.round(now.x), y: Math.round(now.y) });
    if (ice) moveTo(to, Math.round(now.x), Math.round(now.y), true);
    api.relay(snowState());
  }, BALL_MS);
}
function snowTake(who, msg) {
  if (msg.do === 'throw') return snowball(who, api.clean(msg.to));
  if (msg.do === 'on' && !snowers.has(who)) snowers.set(who, { hits: 0, frozen: 0, at: 0 });
  else if (msg.do === 'off' && snowers.has(who) && !frozen(who)) snowers.delete(who);
  else return;
  api.relay(snowState());
}

function left(who) {
  const m = matchOf(who);
  walkers.delete(who);
  if (m) { const foe = m.a === who ? m.b : m.a; close(m, { [foe]: `${who}님이 나갔어요` }); }
  if (snowers.delete(who)) api.relay(snowState());
}
function reset() { for (const m of matches) clearTimeout(m.timer); matches.clear(); asked.clear(); snowers.clear(); walkers.clear(); }
function welcome(who) { if (snowers.size) api.to(who, snowState()); }

function init(options) { api = options.api; moveTo = options.moveTo; }
module.exports = { init, join, walked, seatOf, frozen, rps, snowTake, left, reset, welcome };
