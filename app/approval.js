// 결재판: 권한 요청을 한 장씩 보여 주고, 사람이 직접 누른 답만 보낸다.
'use strict';

const queue = []; // { req, at }
let stamping = false; // 도장 찍는 0.4초 동안은 카드를 바꾸지 않고 단추도 막는다
const card = document.getElementById('card');
const who = document.getElementById('cardWho');
const more = document.getElementById('cardMore');
const what = document.getElementById('cardWhat');
const bar = document.getElementById('cardBar');

const ASK_TEXT = '톡 누르면 허락!'; // 결재판에 가리지 않게 짧게
const LOOK_TEXT = '톡 누르면 앱으로!'; // 결재판에 다 보여 줄 수 없는 요청
const part = document.getElementById('cardPart');
const allowBtn = card.querySelector('[data-d="allow"]');
function askText(p) { const q = queue.find((x) => x.req.sid === p.sid); return q && !(q === queue[0] && !stamping ? allShown() : q.req.full === true) ? LOOK_TEXT : ASK_TEXT; }
// 지금 결재판에 내용이 빠짐없이 보이는지. 훅이 줄였거나 창이 작아 잘렸으면 허락할 수 없다
function allShown() {
  return Boolean(queue[0]) && queue[0].req.full === true && what.scrollHeight <= what.clientHeight + 1 && what.scrollWidth <= what.clientWidth + 1 && card.getBoundingClientRect().top >= 0;
}
function gate() {
  if (stamping || !queue[0]) return;
  const ok = allShown();
  allowBtn.hidden = !ok;
  part.hidden = ok;
}
function asking(p) { return queue.some((q) => q.req.sid === p.sid); }

function showApproval(req) {
  queue.push({ req, at: req.at || Date.now() });
  render(); // 말풍선 글은 결재판에 다 보이는지에 따라 다르다
  const p = people.get(req.sid);
  if (p) { p.hand = true; say(p, askText(p), true); }
}

function dropApproval(id) {
  const i = queue.findIndex((q) => q.req.id === id);
  const p = i >= 0 && people.get(queue.splice(i, 1)[0].req.sid);
  if (p && p.hand && [ASK_TEXT, LOOK_TEXT].includes(p.bubble) && !asking(p)) say(p, '앱에서 확인해 주세요', true); // 시간이 지나 앱 확인 창으로 넘어갔다
  render();
}

let shown = null, shownAt = 0; // 지금 결재판에 보이는 요청과 보이기 시작한 때
function render() {
  if (stamping) return; // 도장이 끝나면 다시 그린다
  const q = queue[0];
  if (q !== shown) { shown = q; shownAt = Date.now(); }
  card.hidden = !q;
  if (!q) return;
  const p = people.get(q.req.sid);
  who.textContent = `${p ? nameOf(p) : q.req.proj || '세션'}${q.req.sub ? ' 새 직원' : ''}`;
  more.textContent = queue.length > 1 ? `${queue.length - 1}건 더 기다려요` : '';
  what.replaceChildren();
  const code = document.createElement('code');
  code.textContent = q.req.tool;
  what.append(code, q.req.what ? ` ${q.req.what}` : '');
  card.classList.toggle('part', q.req.full !== true); // 어차피 앱에서 볼 요청은 앞부분만 낮게
  part.hidden = true; // 안내 줄 없이 먼저 재어 본다
  gate();
}

// 남은 시간 막대. 시간이 다 되면 훅이 결정 없이 끝나고 앱 확인 창으로 넘어간다.
setInterval(() => {
  const q = queue[0];
  if (!q || !cfg) return;
  gate(); // 창 크기가 바뀌었을 수 있다
  const left = Math.max(0, 1 - (Date.now() - q.at) / (cfg.approvalSeconds * 1000));
  bar.style.width = `${left * 100}%`;
}, 200);

// 사람이 실제로 누른 것만 여기로 온다(결재판 단추, 노란 글자)
function decideFront(ev, d) {
  if (!ev.isTrusted || stamping) return;
  if (d === 'allow' && !allShown()) return;
  const q = queue.shift();
  if (!q) return;
  window.office.decide(q.req.id, d);
  const p = people.get(q.req.sid);
  if (p) {
    const more = asking(p); // 같은 직원이 올린 것이 더 있으면 계속 손을 들고 있는다
    p.hand = more;
    say(p, more ? askText(p) : { allow: '결재 받았어요!', deny: '반려됐어요', pass: '앱에서 확인해 주세요' }[d], true);
    if (d === 'allow') p.thumbUntil = now() + 1800; // 엄지 척
    if (d === 'deny') p.bowUntil = now() + 1800; // 고개 숙임
  }
  if (d === 'pass') { render(); return; } // 넘기기는 도장 없음
  // 승인은 빨간 둥근 도장, 반려는 파란 네모 도장
  const mark = document.createElement('div');
  mark.className = `stamp ${d}`;
  mark.textContent = d === 'allow' ? '승인' : '반려';
  card.append(mark);
  stamping = true;
  setTimeout(() => { mark.remove(); stamping = false; render(); }, 450);
}
card.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', (ev) => {
  if (fishing.on && Date.now() - shownAt < ASK_WAIT) return; // 낚시하다 막 뜬 결재판을 잘못 누르지 않게
  decideFront(ev, btn.dataset.d);
}));

// ───────── 노란 글자(말풍선, 명찰)를 누르면 승인 ─────────
// 결재판에 내용이 보이는 요청만 승인한다. 뒤에 밀린 직원을 누르면 먼저 앞으로 꺼내 보여 주고, 한 번 더 눌러야 승인된다.
const ASK_WAIT = 700; // 결재판이 막 바뀌었을 때 잘못 눌리지 않게
function askAt(x, y) { // 그림 좌표 → 결재를 기다리는 직원. 겹치면 결재판에 떠 있는 직원
  const on = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  const hits = [...people.values()].filter((p) => p.hand && !p.leaving && asking(p) && (on(p.askBox) || on(p.tagBox)));
  return hits.find((p) => queue[0].req.sid === p.sid) || hits[0] || null;
}
function askUnder(ev) {
  if (ev.target !== cv || (tankOpen && !stripOn())) return null;
  if (stripOn()) return askAt(ev.clientX / stripU, stripG - (stripMsg.h - ev.clientY) / stripU); // 띠는 바닥부터 잰다
  return askAt(ev.offsetX / S, ev.offsetY / S);
}
window.addEventListener('click', (ev) => { // 띠 모드와 방의 다른 클릭보다 먼저
  const p = askUnder(ev);
  if (!p) return;
  ev.stopImmediatePropagation();
  if (!ev.isTrusted || stamping) return;
  closeInfo();
  const i = queue.findIndex((q) => q.req.sid === p.sid);
  if (i > 0) {
    queue.unshift(...queue.splice(i, 1));
    render();
    toastNote(allShown() ? '결재판을 보고 한 번 더 누르면 허락돼요' : '한 번 더 누르면 클로드 앱에서 확인할 수 있어요');
  } else if (Date.now() - shownAt >= ASK_WAIT) decideFront(ev, allShown() ? 'allow' : 'pass'); // 다 안 보이면 허락하지 않고 앱으로 넘긴다
}, true);
window.addEventListener('mousemove', (ev) => { // 방에서 손 모양과 풀이(띠는 strip.js의 stripHit)
  if (ev.target !== cv) return;
  const p = askUnder(ev);
  cv.title = p ? (askText(p) === ASK_TEXT ? '누르면 허락해요' : '누르면 클로드 앱에서 확인해요') : '';
  if (p) cv.style.cursor = 'pointer';
});

window.office.onApproval(showApproval);
window.office.onApprovalGone(dropApproval);
