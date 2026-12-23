// 방 안 물건 눌러 보기(방장 창): 무엇이 어떻게 움직이는지는 room.js의 TOUCH에 있다. 여기서는 누르기와 짧은 소리만.
'use strict';

const TOUCH_TUNES = {
  praise: [[784, 0], [988, 0.08], [1175, 0.16], [1568, 0.24]], // 직원 칭찬하기(info.js)
  door: [[196, 0], [196, 0.16]], phone: [[988, 0], [1319, 0.06], [988, 0.12], [1319, 0.18]], clock: [[784, 0], [622, 0.22]],
  tree: [[1047, 0], [1319, 0.08], [1568, 0.16]], plant: [[659, 0], [784, 0.1], [988, 0.2]], window: [[1568, 0], [1319, 0.08], [1047, 0.16], [784, 0.24]],
  shelf: [[523, 0], [659, 0.1]], coffee: [[330, 0], [392, 0.12], [440, 0.24]], shredder: [[147, 0], [139, 0.08], [147, 0.16]],
  fishBite: [[1175, 0], [1568, 0.07]], fishGet: [[659, 0], [784, 0.08], [1047, 0.16]], fishNew: [[659, 0], [784, 0.08], [1047, 0.16], [1319, 0.26], [1568, 0.36]], // 어항 낚시(fishing.js)
  toy: [[880, 0], [1175, 0.07], [1568, 0.14]], fortune: [[262, 0], [330, 0.1], [262, 0.2], [1047, 0.5], [1319, 0.6]], cork: [[988, 0], [1319, 0.07]], board: [[880, 0], [932, 0.1]], term: [[1175, 0], [880, 0.05], [1397, 0.1]], tower: [[1760, 0], [2093, 0.1]], tank: [[523, 0], [784, 0.07], [659, 0.14], [1047, 0.22]], lights: [[1047, 0], [1175, 0.08], [1319, 0.16], [1568, 0.24]],
};
function touchTune(id) {
  if (muted || window.hiddenByKey) return;
  audio = audio || new AudioContext();
  const vol = Math.max(0, Math.min(1, (cfg.sound || {}).volume ?? 0.4)) * 0.3;
  for (const [freq, at0] of TOUCH_TUNES[id] || []) {
    const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + at0;
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
    o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.17);
  }
}
// 사람, 고양이, 밥그릇, 책상 위 상자가 먼저다
function touchUnder(ev) {
  if (personAt(ev.offsetX, ev.offsetY) || catUnder(ev) || dishAt(ev)) return '';
  const x = ev.offsetX / S, y = ev.offsetY / S;
  return boxAt(x, y) ? '' : touchAt(x, y);
}
// 게임기 TV: 고르면 휴대폰만 한 창이 따로 뜬다(main.cjs). 방 안의 판은 한 번에 하나
const arcadePanel = document.getElementById('arcade');
function toggleArcade(open) {
  if (open) { toggleShare(false); toggleGuestbook(false); toggleShelf(false); toggleSettings(false); toggleFortune(false); toggleWear(false); }
  arcadePanel.hidden = !open;
  seatPlayer();
}
// 고양이 낚싯대(toy.js)
function putToy() {
  if (toyStop() > 3000) honorCare();
  toastNote('낚싯대를 내려놓았어요');
}
// 운세 자판기(fortune.js)
const fortunePanel = document.getElementById('fortune');
function toggleFortune(open) {
  if (open) { toggleShare(false); toggleGuestbook(false); toggleArcade(false); toggleShelf(false); toggleSettings(false); toggleWear(false); fillFortune(document.getElementById('fortuneBody'), (n) => (cats[n] ? cats[n].name : ''), chatting); }
  fortunePanel.hidden = !open;
}
document.getElementById('fortuneClose').addEventListener('click', () => toggleFortune(false));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !fortunePanel.hidden) toggleFortune(false); });
// 게임하는 「나」: TV를 누르면 문으로 들어와 소파 맨 왼쪽에 앉고, 게임 창을 닫으면 나간다
let gameOpen = false;
function seatPlayer() {
  const want = gameOpen || !arcadePanel.hidden, here = player && !player.leaving;
  if (want && !here) {
    player = player || Object.assign(makeWalker(`me-${myName()}`, PLACES.door.x, PLACES.door.y), { sid: 'player', guest: true, title: '나', desk: null, honor: honorOn });
    dress(player, shareState.wear);
    player.leaving = false;
    player.path = walkRoute(player, guestSeat(0));
  }
  if (!want && here) { player.leaving = true; player.arrive = ''; player.path = walkRoute(player, PLACES.door); }
  if (player) {
    const on = gameOpen && !player.leaving;
    if (on && !player.roam) player.arrive = ACTS.game.text;
    player.roam = on ? { act: 'game' } : null;
  }
  if (want !== Boolean(here)) for (const p of peers.values()) if (p.guest && !p.leaving && !p.talkUntil) guestBack(p); // 손님들이 한 칸씩 비켜 앉는다
}
function setGameOpen(on) {
  if (on === gameOpen) return;
  gameOpen = on;
  seatPlayer();
  if (cfg && sharing()) window.office.shareMine(myState()); // 손님 화면에도 바로
}
window.office.onGameOpen(setGameOpen);
window.office.gameOpen().then(setGameOpen);
fillArcade(document.getElementById('arcadeBody'), (id) => { setGameOpen(true); toggleArcade(false); window.office.playGame(id); });
document.getElementById('arcadeClose').addEventListener('click', () => toggleArcade(false));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !arcadePanel.hidden) toggleArcade(false); });
cv.addEventListener('mousemove', (ev) => { if (touchUnder(ev)) cv.style.cursor = 'pointer'; });
cv.addEventListener('click', (ev) => {
  const id = touchUnder(ev);
  if (!id) return;
  ev.stopImmediatePropagation();
  closeInfo();
  touchThing(id);
  touchTune(id);
  if (id === 'tower') catCall();
  if (id === 'lp') nextRecord();
  if (id === 'arcade') toggleArcade(true);
  if (id === 'fortune') toggleFortune(true);
  if (id === 'toy') { toyStart(toastNote); pushTicker(myName(), careText('toy', cats), C.hand, true); }
  if (id === 'shelf') toggleShelf(true);
}, true);
