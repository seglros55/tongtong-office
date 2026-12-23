// 손님 놀이(방장 화면 쪽): 걸어 다니는 손님, 손님이 돌보는 고양이. 고양이 모습은 손님 화면에도 보낸다.
'use strict';

// 놀러 온 손님은 남는 책상을 맡는다. 걸어 다니거나 나갔다 와도, 사무실을 껐다 켜도 손님이나 방장이 비울 때까지 그대로다
const SIT_ORDER = [5, 2, 4, 1, 0]; // 손님 화면에서 방장이 쓰는 3번은 뺀다
const LEND_MAX = 3; // 나머지 셋은 직원 몫으로 남긴다
try { for (const [who, k] of JSON.parse(localStorage.getItem('guestDesks')) || []) if (typeof who === 'string' && SIT_ORDER.includes(k) && lent.size < LEND_MAX && ![...lent.values()].includes(k)) lent.set(who, k); } catch {}
function sendLent() { window.office.shareDesk({ list: [...lent], sign: guestSign, mine: hostSign }); }
function saveLent() { localStorage.setItem('guestDesks', JSON.stringify([...lent])); sendLent(); }
guestSign = cleanText(localStorage.getItem('guestSign') || '', 8) || MAT_NAME;
hostSign = cleanText(localStorage.getItem('hostSign') || '', 8) || HOST_MAT;
sendLent();
function lentAway() { return lentEmpty(new Set([...peers.values()].filter(atDesk).map((p) => p.title))); }
function atDesk(p) { return Boolean(p.guest && p.desk !== null); }
function freeDesk() {
  if (lent.size >= LEND_MAX) return undefined;
  const free = SIT_ORDER.filter((k) => !deskShown(k)); // 인계 상자가 놓인 책상도 뺀다
  return free.find((i) => islandOwner[DESKS[i].col] === null) ?? free[0]; // 되도록 부서 구역 밖
}
function guestSit(p) {
  if (atDesk(p)) return;
  const mine = lent.get(p.title), k = mine ?? freeDesk();
  if (mine === undefined && k !== undefined) { lent.set(p.title, k); saveLent(); }
  window.office.shareDesk({ who: p.title, desk: k });
}
function freeUp(who, self) { // 책상 비우기. self: 손님이 스스로
  if (!lent.delete(who)) return;
  saveLent();
  const p = peers.get(`peer:${who}`);
  if (p && atDesk(p)) { p.desk = null; p.roam = null; roamTo(p, null); }
  window.office.shareDesk({ who, desk: -1, self });
}
function roamTo(p, roam) {
  if (p.talkUntil && !atDesk(p)) return; // 한마디가 끝나면 peerSpotPos가 이 자리로 데려다 준다
  const to = (roam && walkSpot(p.title, roam)) || sofaSeat(p);
  p.path = walkRoute(p, to);
  p.arrive = (roam && ACTS[roam.act] && ACTS[roam.act].text) || '';
}
function onVisit(m) {
  if (onFun(m, (who) => { const w = peers.get(`peer:${who}`); return w && !w.leaving ? w : null; }, () => peers.values())) {
    if (m.type === 'rpsshow' && m.win) pushTicker(m.win, `가위바위보에서 ${m.win === m.a ? m.b : m.a}님을 이겼어요`, C.hand, true);
    return;
  }
  if (m.type === 'toy') { // 손님의 낚싯대
    const p = peers.get(`peer:${m.who}`);
    if (m.off || !p || p.leaving || hiddenSet().has(m.who)) { toys.delete(m.who); return; }
    if (!toys.has(m.who)) pushTicker(m.who, careText('toy', cats), p.shirt, true);
    toyMove(m.who, m.x, m.y, m.cat);
    return;
  }
  if (!['walk', 'catdo', 'sit'].includes(m.type)) return;
  const p = peers.get(`peer:${m.who}`);
  if (!p || p.leaving) return;
  const hid = hiddenSet().has(m.who);
  if (m.type === 'sit') return m.off ? freeUp(p.title, true) : guestSit(p);
  if (m.type === 'walk' && m.act === 'desk') {
    if (lent.get(p.title) !== m.desk) return; // 그사이 비운 책상
    p.desk = m.desk;
    p.talkUntil = 0; // 말하던 중이어도 바로 앉는다
  } else if (m.type === 'walk' && p.guest) p.desk = null;
  if (m.type === 'walk') { p.roam = m.act === 'sofa' ? null : { act: m.act, x: m.x, y: m.y }; roamTo(p, p.roam); }
  if (m.type === 'catdo' && !hid) careCat(p, m.do, cats[m.cat - 1] ? m.cat - 1 : 0);
}
function careCat(p, what, which) { // which: 몇 번째 고양이인지(cats의 차례)
  const last = p.path.length ? p.path[p.path.length - 1] : p; // 걷는 중이면 도착할 곳
  const side = last.x > LW - 24 ? -8 : 8;
  if (what === 'pet') {
    const wait = Math.min(4500, (Math.hypot(last.x - p.x, last.y - p.y) / 55) * 1000); // 손님이 걸어올 때까지 기다려 준다
    cats[which].petUntil = Date.now() + PET_MS + wait;
    if (stripOn()) stripCats[which].petUntil = now() + PET_MS;
    return;
  }
  if (what === 'call') { catCall(); pushTicker(p.title, careText('call', cats), p.shirt, true); return; }
  const r = what === 'bowl' ? serveCats('bowl', BOWL.x, BOWL.y) : serveCats(what, last.x + side, Math.max(72, last.y));
  if (r === 'fed' && stripOn()) feedCats(what, what === 'bowl' ? stripDecor().bowl : what === 'churu' ? stripDecor().churu - 12 : stripCat.x + (stripCat.x > stripRight() - 30 ? -18 : 18), 0, stripCats);
  if (r === 'fed' || r === 'order') pushTicker(p.title, r === 'order' ? `${careText('order', cats)}. 곧 택배가 와요` : careText(what, cats), p.shirt, true);
}

// 고양이 모습 보내기: 달라졌을 때만. 명령이 실패한 직원을 위로하는 중이라는 것은 알리지 않는다(그냥 앉아 있는 고양이).
let catSent = '', catSentAt = 0;
function catView(c, t) {
  const g = c.goal, host = Boolean(g && g.kind === 'hand'), there = host && !c.path.length;
  return {
    name: c.name, coat: c.coat, x: c.x, y: c.y, dir: c.dir, pose: catPose(t, c), path: c.path, speed: g && g.kind === 'hand' ? 70 : g && g.kind === 'meal' ? MEALS[g.what.kind].speed : g && g.kind === 'toy' ? TOY_SPEED : g ? 40 : c.rush ? 75 : CAT_SPEED,
    desk: c.spot && c.spot.desk !== undefined ? c.spot.desk : -1, pet: Math.max(0, c.petUntil - t), host, meow: Boolean(there && catWatch && catMeows(catWatch)),
    meals: c.meals.map((k) => ({ kind: k.kind, x: k.x, y: k.y, eat: k.eatAt ? t - k.eatAt : -1 })),
  };
}
function catSign(m) {
  const end = m.path[m.path.length - 1] || m;
  return [m.name, m.coat, m.pose, m.desk, m.host, m.meow, Math.round(end.x), Math.round(end.y), m.meals.map((k) => [k.kind, k.eat >= 0])];
}
setInterval(() => {
  if (!sharing() || !viewers().length) { catSent = ''; return; }
  const t = Date.now();
  for (const c of cats) if (t - c.at > 400) catStep(c); // 띠 모드나 내려 둔 창에서도 손님 화면의 고양이는 움직인다
  const m = { ...catView(cat, t), second: catView(emperor, t), third: catView(snowy, t), stock: { bowl: larder.bowl, churu: larder.churu, parcel: larder.parcelAt ? t - larder.parcelAt : -1 } };
  const toy = toys.get(TOY_MINE);
  if (toy) m.toy = { x: Math.round(toy.tx), y: Math.round(toy.ty), cat: toy.pet };
  const sign = JSON.stringify([catSign(m), catSign(m.second), catSign(m.third), larder, m.toy]);
  if (sign === catSent && t - catSentAt < 15000) return;
  catSent = sign; catSentAt = t;
  window.office.shareCat(m);
}, 250);
window.office.onShare(onVisit);
