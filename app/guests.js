// 손님 셋: 창밖 관람객 얼굴과 「👀 N」, 응원 박수, 방명록 공책과 판.
// 보는 사람 표시는 끄는 설정이 없는 안전장치다. 받은 글은 글자로만 그린다.
'use strict';

// ---- 관람객: 지금 내 사무실을 보고 있는 사람(공유로 붙은 모든 사람) ----
function viewers() {
  if (!sharing()) return [];
  return [...peers.entries()].filter(([k, p]) => k.startsWith('peer:') && !p.leaving && !p.crew).map(([, p]) => p);
}
function viewersNow() { // room.js drawViewerFaces가 부른다
  return { list: viewers().map((p) => ({ who: p.title, shirt: p.shirt, hair: p.hair })), max: cfg.share.viewerFacesMax, me: '' };
}

const viewBtn = el('button', 'barbtn', '');
viewBtn.id = 'viewBtn'; viewBtn.hidden = true; viewBtn.title = '지금 내 사무실을 보고 있는 사람';
document.getElementById('linkBtn').after(viewBtn);
const viewCard = document.createElement('div');
viewCard.id = 'viewCard'; viewCard.hidden = true;
document.body.append(viewCard);

function fillViewCard() {
  const list = viewers();
  const top = el('div', 'top');
  const close = el('button', '', '×');
  close.title = '닫기';
  close.addEventListener('click', () => { viewCard.hidden = true; });
  top.append(el('b', '', `보고 있는 사람 ${list.length}명`), close);
  viewCard.replaceChildren(top);
  for (const p of list) {
    const row = el('div', 'row');
    const out = el('button', '', '내보내기');
    out.title = '이 링크가 살아 있는 동안 다시 못 들어와요';
    out.addEventListener('click', () => askKick(row, p.title));
    row.append(el('span', '', p.title), el('small', '', `${minutes(now() - p.joinedAt)} 전에 들어옴`), out);
    viewCard.append(row);
  }
  if (!list.length) viewCard.append(el('small', '', '지금은 아무도 안 보고 있어요'));
  const banned = bannedCount();
  if (banned) {
    const row = el('div', 'row');
    const free = el('button', '', '모두 풀기');
    free.title = '다시 못 오게 한 사람도 이 링크로 다시 들어올 수 있게 해요';
    free.addEventListener('click', () => { window.office.shareUnban(); free.disabled = true; });
    row.append(el('span', '', `다시 못 오게 한 사람 ${banned}명`), free);
    viewCard.append(row);
  }
}
// 내보내기 전에 한 번 묻는다(그 줄이 물음으로 바뀐다)
function askKick(row, who) {
  const yes = el('button', '', '내보내기');
  const no = el('button', '', '그만두기');
  yes.addEventListener('click', () => { window.office.shareKick(who); yes.disabled = no.disabled = true; });
  no.addEventListener('click', fillViewCard);
  row.replaceChildren(el('span', 'ask', `${who}님을 내보낼까요? 이 링크로는 다시 못 들어와요.`), yes, no);
  no.focus();
}
function bannedCount() { return (typeof shareState !== 'undefined' && shareState.webBanned) || 0; }
viewBtn.addEventListener('click', () => { viewCard.hidden = !viewCard.hidden; if (!viewCard.hidden) fillViewCard(); });
let lastViewers = '';
setInterval(() => {
  if (typeof cfg === 'undefined' || !cfg) return;
  const list = viewers();
  viewBtn.hidden = !list.length && !bannedCount(); // 막은 사람이 있으면 0명이어도 풀 수 있게 남긴다
  viewBtn.textContent = `👀 ${list.length}`;
  const key = list.map((p) => p.title).join('|') + '#' + bannedCount();
  if (!viewCard.hidden && key !== lastViewers) fillViewCard();
  if (viewBtn.hidden) viewCard.hidden = true;
  lastViewers = key;
}, 500);

// ---- 응원 박수: 나에게 오면 대표 직원(손 든 직원 먼저, 다음은 가장 바쁜 직원)에게 떨어진다 ----
const CHEER_MS = 3000;
function cheerRep() {
  const mine = [...people.values()].filter((p) => !p.leaving);
  return mine.find((p) => p.hand) || mine.filter((p) => !p.idle).sort((a, b) => b.last - a.last)[0] || mine[0] || null;
}
function onCheer(m) {
  if (m.type !== 'cheer' || hiddenSet().has(m.from)) return; // 숨긴 사람 박수는 안 보인다
  const toMe = m.to === myName();
  const w = toMe ? cheerRep() : walkerOf(m.to);
  if (!w) return;
  w.cheerUntil = now() + CHEER_MS;
  say(w, w.hand ? '힘내' : '👏', true);
  pushTicker(m.from, `${toMe ? '나' : m.to}에게 박수를 보냈어요`, C.hand, true);
}
window.office.onShare(onCheer);

// ---- 방명록: 방장 컴퓨터에만 남고 방장만 본다 ----
let bookCount = 0, bookFresh = false;
const bookPanel = document.getElementById('book');
const bookBody = document.getElementById('bookBody');
function bookItem(t) { // share.js peerItems가 그리기 순서에 끼운다
  return [{ y: BOOK.y + 8, f: () => drawBook(t, bookFresh) }];
}
async function fillBook() {
  const hid = hiddenSet();
  const list = (await window.office.guestbook()).filter((g) => !hid.has(g.from)).reverse(); // 최신이 위
  bookCount = list.length;
  document.getElementById('bookCount').textContent = `${list.length}/${cfg.share.guestbookMax}`;
  bookBody.replaceChildren();
  if (!list.length) bookBody.append(el('p', 'note', '아직 남긴 글이 없어요.'));
  for (const g of list) {
    const row = el('div', 'bookrow');
    const d = new Date(g.at);
    const del = el('button', 'mini', '지우기');
    del.addEventListener('click', () => { window.office.guestbookDel(g.at, g.from); row.remove(); setTimeout(fillBook, 200); });
    row.append(el('b', '', g.from), el('span', '', g.text), el('small', '', `${d.getMonth() + 1}월 ${d.getDate()}일`), del);
    bookBody.append(row);
  }
}
function toggleGuestbook(open) {
  if (open) for (const f of ['toggleShare', 'toggleArcade', 'toggleWear', 'toggleCoffee', 'toggleToss', 'toggleLike', 'toggleFortune', 'toggleShelf', 'toggleSettings']) if (typeof window[f] === 'function') window[f](false); // 판은 한 번에 하나
  if (open) viewCard.hidden = true;
  bookPanel.hidden = !open;
  if (open) { bookFresh = false; fillBook(); }
}
document.getElementById('bookClose').addEventListener('click', () => toggleGuestbook(false));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !bookPanel.hidden) toggleGuestbook(false); });
window.office.onGuestbook((m) => {
  bookFresh = true; bookCount++;
  pushTicker(m.from, '방명록에 한 줄 남겼어요', C.hand, true);
  if (!bookPanel.hidden) fillBook();
});
(function loadBook() {
  if (typeof cfg === 'undefined' || !cfg) return setTimeout(loadBook, 300);
  window.office.guestbook().then((l) => { bookCount = l.length; });
})();
cv.addEventListener('click', (ev) => {
  const x = ev.offsetX / S, y = ev.offsetY / S;
  if (x >= BOOK.x - 1 && x <= BOOK.x + 11 && y >= BOOK.y - 8 && y <= BOOK.y + 9) { ev.stopImmediatePropagation(); toggleGuestbook(bookPanel.hidden); }
}, true);

// 박수 받은 직원 머리 위 별
function drawGuests(t) {
  for (const w of [...people.values(), ...peers.values()]) {
    if (!(w.cheerUntil > t)) continue;
    [[-10, -17], [10, -17], [-9, -8], [9, -8]].forEach(([dx, dy], i) => {
      if ((Math.floor(t / 160) + i) % 3 === 0) return;
      rect(w.x + dx, w.y + dy - 1, 1, 3, C.hand); rect(w.x + dx - 1, w.y + dy, 3, 1, C.hand);
    });
  }
}
