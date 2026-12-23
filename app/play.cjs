// 손님 놀이(방장 앱 쪽): 걸어 다니기, 고양이 돌보기. share.cjs가 부른다.
// 손님이 보낸 것은 정해진 칸만 다시 만들고 너무 잦으면 버린다.
'use strict';

const ACTS = new Set(['', 'shelf', 'coffee', 'window', 'sofa', 'game']);
const CAT_GAP = { pet: 1500, snack: 4000, churu: 10000, bowl: 10000, call: 8000 };
const POSES = new Set(['walk', 'sleep', 'pet', 'sit', 'poke', 'eat', 'lick', 'play']);
const MEALS = new Set(['bowl', 'churu', 'snack']);

const versus = require('./versus.cjs'); // 가위바위보, 눈싸움

let api;
const drinks = new Map(); // 받은 사람 → { from, code, until }. 커피 한 잔(drink.js)
const DRINK_MS = 600000;
const TOSS = new Set(['best', 'good', 'near', 'miss']), TOSS_MAX = 80;
let tosses = []; // 종이공 던지기 오늘의 순위 [이름, 점수]. 방장 창이 알려 준다
let hearts = { type: 'likes', n: 0, today: [] }; // 원기획 좋아요. 방장 창이 센다
const gaming = new Map(); // 누구 → 하고 있는 오락실 게임
const places = new Map(); // 이름 → 걸어간 곳
let sign = '', mine = ''; // 손님 책상과 방장 책상 팻말 글자
let owned = []; // 손님이 맡은 책상 [이름, 책상]. 방장 창이 알려 준다
const lastAt = new Map(); // `이름|무엇` → 마지막 때
let lastCat = null;

const num = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round((Number(v) || 0) * 10) / 10));
const petNo = (n) => (n === 1 || n === 2 || n === 3 ? n : 0); // 몇 번째 동물 친구인지
function tooSoon(who, what, ms) {
  const k = `${who}|${what}`, t = Date.now();
  if (t - (lastAt.get(k) || 0) < ms) return true;
  if (lastAt.size > 500) lastAt.clear();
  lastAt.set(k, t);
  return false;
}

// 손님이 보낸 것. 여기서 다루는 것이면 true
function take(who, m) {
  if (m.type === 'walk') {
    if (versus.frozen(who) || tooSoon(who, 'walk', 250)) return true;
    const act = ACTS.has(m.act) ? m.act : '';
    const at = { type: 'walk', who, act, x: num(m.x, 6, 314), y: num(m.y, 70, 176) };
    places.set(who, at);
    versus.walked(at);
    api.relay(at, who);
    return true;
  }
  if (m.type === 'sit') { // 빈 책상 고르기는 직원 자리를 아는 방장 창(visit.js)이 한다
    if (!versus.frozen(who) && !tooSoon(who, 'sit', 500)) api.send('share', { type: 'sit', who, off: m.off === true });
    return true;
  }
  if (m.type === 'catdo') {
    if (Object.hasOwn(CAT_GAP, m.do) && !tooSoon(who, m.do, CAT_GAP[m.do])) api.send('share', { type: 'catdo', who, do: m.do, cat: m.cat === 2 || m.cat === 3 ? m.cat : 1 });
    return true;
  }
  if (m.type === 'drink') { // 커피 한 잔: 나 또는 함께 있는 사람에게
    const to = api.clean(m.to || '') || who, no = (why) => { api.reply(who, { type: 'drink', no: why }); return true; };
    if (typeof m.code !== 'string' || !/^[0-3][0-3][01][0-3]$/.test(m.code)) return true;
    if (to !== who && to !== api.hostName() && !api.has(to)) return no('gone');
    if (to !== who && api.noPrank(to)) return no('off');
    if (tooSoon(who, 'drink', 3000)) return no('soon');
    drinks.set(to, { from: who, code: m.code, until: Date.now() + DRINK_MS });
    api.relay({ type: 'drink', who: to, from: who, code: m.code, left: DRINK_MS });
    return true;
  }
  if (m.type === 'like') { // 하루 한 번인지는 방장 창(touch.js)이 본다
    if (!tooSoon(who, 'like', 1000)) api.send('share', { type: 'like', who });
    return true;
  }
  if (m.type === 'play') { // 오락실 게임을 시작하거나('') 그만함
    const id = typeof m.id === 'string' && /^[a-z-]{3,20}$/.test(m.id) ? m.id : '';
    if (id && tooSoon(who, 'play', 2000)) return true;
    if (id) gaming.set(who, id); else if (!gaming.delete(who)) return true;
    api.relay({ type: 'play', who, id }, who);
    return true;
  }
  if (m.type === 'toss') { // 종이공 던지기: 한 번 던진 것(hit)이나 한 판 점수(n)
    if (Number.isInteger(m.n) && m.n > 0 && m.n <= TOSS_MAX) { if (!tooSoon(who, 'tossn', 8000)) api.relay({ type: 'toss', who, n: m.n }, who); }
    else if (TOSS.has(m.hit) && !tooSoon(who, 'toss', 700)) api.relay({ type: 'toss', who, hit: m.hit }, who);
    return true;
  }
  if (m.type === 'toy') { // 고양이 낚싯대의 깃털 자리
    if (m.off === true || !tooSoon(who, 'toy', 250)) api.relay(m.off === true ? { type: 'toy', who, off: true } : { type: 'toy', who, x: num(m.x, 6, 314), y: num(m.y, 68, 174), cat: petNo(m.cat) }, who);
    return true;
  }
  if (m.type === 'rps') { if (!tooSoon(who, 'rps', 150)) versus.rps(who, m); return true; }
  if (m.type === 'snow') { if (m.do === 'throw' || !tooSoon(who, 'snow', 500)) versus.snowTake(who, m); return true; }
  return false;
}
// 심판이 손님을 옮긴다(가위바위보 자리, 얼어붙은 자리). 본인 화면에도 보낸다
function moveTo(who, x, y, stay) {
  if (stay && (places.get(who) || {}).act === 'desk') return; // 앉은 채 얼었다. 자리는 그대로
  const at = { type: 'walk', who, act: '', x, y, force: true };
  places.set(who, at);
  if (!stay) { versus.walked(at); api.relay(at); }
}
// 방장 창이 정한 손님 책상. list는 맡은 책상 전부, desk가 -1이면 비우기, 없으면 빈 책상이 없다는 뜻. ask는 창을 새로 띄웠을 때 자리 되묻기
function desk(m) {
  if (!m || typeof m !== 'object') return;
  if (Number.isInteger(m.likes) && m.likes >= 0) {
    hearts = { type: 'likes', n: m.likes, today: (Array.isArray(m.today) ? m.today : []).slice(0, 30).map((s) => api.clean(s)) };
    return api.broadcast(m.who ? { ...hearts, who: api.clean(m.who) } : hearts);
  }
  if (Array.isArray(m.toss)) {
    tosses = m.toss.filter((o) => Array.isArray(o) && Number.isInteger(o[1]) && o[1] > 0 && o[1] <= TOSS_MAX).slice(0, 10).map(([who, n]) => [api.clean(who), n]);
    return api.broadcast({ type: 'tosses', list: tosses });
  }
  if (Array.isArray(m.list)) {
    owned = m.list.filter((o) => Array.isArray(o) && versus.seatOf(o[1])).slice(0, 6).map(([who, k]) => [api.clean(who), k]);
    [sign, mine] = [m.sign, m.mine].map((s) => [...api.clean(s)].slice(0, 8).join(''));
    return api.broadcast({ type: 'desks', list: owned, sign, mine });
  }
  const who = String(m.who || '');
  if (!api.has(who)) return;
  if (m.ask) { const at = places.get(who); if (at) api.send('share', at); return; }
  if (!Number.isInteger(m.desk)) return api.to(who, { type: 'desk', say: 'full' });
  const up = m.desk < 0;
  if (up && !m.self) api.to(who, { type: 'desk', say: 'up' });
  if (up && (places.get(who) || {}).act !== 'desk') return;
  if (!up && !versus.seatOf(m.desk)) return;
  const at = up ? { type: 'walk', who, act: 'sofa', x: 0, y: 0, force: true } : { type: 'walk', who, act: 'desk', desk: m.desk, ...versus.seatOf(m.desk), force: true };
  places.set(who, at);
  versus.walked(at);
  api.relay(at);
}
function back(who) { const o = owned.find(([n]) => n === who); if (o) desk({ who, desk: o[1] }); } // 다시 온 손님은 맡아 둔 책상으로
function welcome(who, seat) {
  api.to(who, { type: 'desks', list: owned, sign, mine });
  api.to(who, { type: 'tosses', list: tosses });
  api.to(who, hearts);
  for (const [k, id] of gaming) api.to(who, { type: 'play', who: k, id, old: true });
  versus.join(who, seat);
  for (const at of places.values()) api.to(who, at);
  if (lastCat) api.to(who, lastCat);
  for (const [k, d] of drinks) { const left = d.until - Date.now(); if (left > 0) api.to(who, { type: 'drink', who: k, from: d.from, code: d.code, left, old: true }); else drinks.delete(k); }
  versus.welcome(who);
}
function left(who) {
  places.delete(who); drinks.delete(who); gaming.delete(who);
  versus.left(who);
}
function reset() { versus.reset(); places.clear(); drinks.clear(); gaming.clear(); lastAt.clear(); lastCat = null; }

// 방장 화면의 고양이 모습. 정해진 칸만 나눠 준다
function cat(m) {
  if (!m || typeof m !== 'object') return;
  const pt = (p) => ({ x: num(p && p.x, -10, 330), y: num(p && p.y, 60, 180) });
  const one = (m) => ({
    name: typeof m.name === 'string' ? [...m.name.replace(/[\u0000-\u001f\u007f]/g, '')].slice(0, 10).join('') : '', coat: typeof m.coat === 'string' && /^[a-z]{1,16}$/.test(m.coat) ? m.coat : '', ...pt(m), dir: m.dir < 0 ? -1 : 1, pose: POSES.has(m.pose) ? m.pose : 'sit', speed: num(m.speed, 1, 120),
    desk: Number.isInteger(m.desk) && m.desk >= 0 && m.desk < 8 ? m.desk : -1,
    path: (Array.isArray(m.path) ? m.path : []).slice(0, 12).map(pt),
    meals: (Array.isArray(m.meals) ? m.meals : []).slice(0, 8).filter((k) => k && MEALS.has(k.kind)).map((k) => ({ kind: k.kind, ...pt(k), eat: num(k.eat, -1, 60000) })),
    pet: num(m.pet, 0, 10000), host: m.host === true, meow: m.meow === true,
  });
  lastCat = { type: 'cat', ...one(m), ...(m.toy && typeof m.toy === 'object' ? { toy: { x: num(m.toy.x, 6, 314), y: num(m.toy.y, 68, 174), cat: petNo(m.toy.cat) } } : {}), stock: { bowl: num(m.stock && m.stock.bowl, 0, 99), churu: num(m.stock && m.stock.churu, 0, 99), parcel: num(m.stock && m.stock.parcel, -1, 120000) }, ...(m.second && typeof m.second === 'object' ? { second: one(m.second) } : {}), ...(m.third && typeof m.third === 'object' ? { third: one(m.third) } : {}) }; // second, third: 둘째와 셋째(coat는 catart.js의 CAT_FUR)
  api.broadcast(lastCat);
}

function init(options) { api = options.api; versus.init({ api, moveTo }); }
module.exports = { init, take, desk, back, welcome, left, reset, cat };
