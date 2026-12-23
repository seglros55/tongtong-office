// 탕비실 담소: 공유 중일 때 사람끼리 가볍게 한마디, 이모지, 오늘의 한마디, 쪽지.
// 사람이 직접 친 글만 오간다. 한마디는 채팅 기록으로 방장 컴퓨터에 남고, 쪽지는 저장하지 않는다(읽으면 사라짐).
'use strict';

const talkBtn = document.getElementById('talkBtn');
const talkBar = document.getElementById('talkBar');
const talkTo = document.getElementById('talkTo');
const talkInput = document.getElementById('talkInput');
const noteCard = document.getElementById('noteCard');
const TALK_FLOOR = { x: 138, y: 62, w: 44, h: 22 }; // 커피 머신 앞 바닥 = 탕비실
const NOTE_SPOT = { x: 138, y: 80 }; // 받은 쪽지가 쌓이는 자리(커피 머신 왼쪽 바닥)
const EMOTE_KEYS = { '👋': 'wave', '☕': 'coffee', '😂': 'laugh', '🔥': 'fire' };
const inbox = []; // 받은 쪽지(이 창 메모리에만)
let noteFor = null; // 쪽지(또는 포스트잇) 쓰는 중이면 받는 사람 이름
let noteMode = 'note'; // note, reply, sticky
let lastSaid = 0;

function cleanText(s, max) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function hiddenSet() { return new Set(shareState.hidden || []); }
function myName() { return shareState.name || (shareState.role === 'guest' ? '손님' : '방장'); }

// 내 대표 직원: 쉬는 직원, 없으면 문 앞에서 「나」가 들어온다
function myRep() {
  const idle = [...people.values()].find((p) => !p.leaving && !p.hand && p.idle);
  if (idle) return idle;
  let me = peers.get('me');
  if (!me || me.leaving) {
    me = Object.assign(makeWalker(`me-${myName()}`, PLACES.door.x, PLACES.door.y), {
      sid: 'me', peer: true, me: true, title: '나', desk: null, spot: 'coffee', heard: Infinity, joinedAt: now(), sessions: 0, honor: honorOn,
    });
    peers.set('me', me);
  }
  return me;
}

function talkOn(w, text) {
  const until = now() + cfg.share.talkSeconds * 1000;
  if (!(w.guest && w.desk !== null)) w.talkUntil = until; // 책상에 앉은 손님은 앉은 채 말한다
  if (w === player || !w.talkUntil) {} // 게임하던 자리에서 말한다
  else if (w.peer) goTo(w, spotPos(w, 'coffee'));
  else { w.spot = 'coffee'; w.coffeeUntil = until; goTo(w, spotPos(w, 'coffee')); }
  say(w, text, true);
  w.bubbleMs = cfg.share.talkSeconds * 1000;
  w.bubbleMax = cfg.share.talkShowChars;
}

function emoteOn(w, e) {
  const t = now();
  if (e === 'wave') w.waveUntil = t + 1800;
  else { w.emote = e; w.emoteUntil = t + 1800; }
  if (w.me && !(w.talkUntil > t)) w.talkUntil = t + 3000;
}

// ---- 받기 ----
function onTalk(m) {
  if (m.type === 'note') {
    if (hiddenSet().has(m.from)) return;
    inbox.push({ from: m.from, text: m.text, reply: m.reply === true });
    pushTicker(m.from, m.reply ? '답장이 날아왔어요' : '쪽지 비행기가 날아왔어요', C.hand, true);
    callMe();
    return;
  }
  if (m.type !== 'talk' && m.type !== 'emote') return;
  if (hiddenSet().has(m.who)) return; // 숨긴 사람은 내 화면에서만 안 보인다
  const p = peers.get(`peer:${m.who}`);
  if (!p || p.leaving) return;
  if (m.type === 'talk') { talkOn(p, m.text); pushTicker(m.who, '탕비실에서 한마디', p.shirt, true); }
  else emoteOn(p, m.emote);
}

// ---- 보내기 ----
function openTalk(to, mode) {
  if (!chatting()) return;
  noteFor = to || null;
  noteMode = mode || 'note';
  const sticky = noteMode === 'sticky';
  talkTo.textContent = !noteFor ? '채팅' : sticky ? `${noteFor} 등에 포스트잇` : noteMode === 'reply' ? `${noteFor}에게 답장` : `${noteFor}에게 쪽지`;
  talkInput.maxLength = !noteFor ? cfg.share.talkMaxChars : sticky ? cfg.share.prankMaxChars : cfg.share.noteMaxChars;
  talkInput.placeholder = !noteFor ? '탕비실에서 한마디' : sticky ? '본인은 못 봐요' : '읽으면 사라져요';
  talkBar.querySelectorAll('.emo').forEach((b) => { b.hidden = Boolean(noteFor); });
  talkBar.hidden = false;
  chatLog.hidden = Boolean(noteFor);
  if (!noteFor) fillChat();
  talkInput.value = '';
  talkInput.focus();
}
function closeTalk() { talkBar.hidden = chatLog.hidden = true; noteFor = null; }

// ---- 채팅 기록(방장): 입력 줄 위에 펼쳐지고, 한 줄씩 또는 모두 지울 수 있다 ----
const chatLog = document.getElementById('chatLog');
async function fillChat() {
  const hid = hiddenSet();
  const list = (await window.office.chat()).filter((c) => !hid.has(c.who));
  const top = el('div', 'top');
  top.append(el('b', '', '채팅'), el('small', '', shareState.branch ? '본점 채팅에 모여요. 여기에는 남지 않아요' : cfg.share.chatKeepDays > 0 ? `${cfg.share.chatKeepDays}일 동안 남아요` : '지우기 전까지 남아요'));
  if (list.length && !shareState.branch) { // 지우기는 본점에서만
    const all = el('button', '', '모두 지우기');
    all.addEventListener('click', () => {
      if (all.dataset.sure) return window.office.chatDel(0);
      all.dataset.sure = '1'; all.textContent = '정말 모두 지우기';
    });
    top.append(all);
  }
  const rows = list.map((c) => {
    const row = el('div', 'row');
    const del = el('button', '', '×');
    del.title = '이 줄 지우기(손님 화면에서도 사라져요)';
    del.addEventListener('click', () => window.office.chatDel(c.at));
    row.append(el('b', '', c.who), el('span', '', c.text), el('small', '', chatTime(c.at)), ...(shareState.branch ? [] : [del]));
    return row;
  });
  chatLog.replaceChildren(top, ...(rows.length ? rows : [el('small', '', '아직 나눈 이야기가 없어요')]));
  chatLog.scrollTop = chatLog.scrollHeight;
}
window.office.onChat(() => { if (!chatLog.hidden) fillChat(); chatNews(); });
// 창을 안 보고 있을 때 남이 말을 걸면 작업 표시줄 아이콘이 깜빡인다(main.cjs). 환경설정에서 끌 수 있다
let chatBlink = localStorage.getItem('chatBlink') !== 'off', chatSeen = Date.now();
function callMe() { if (chatBlink) window.office.flashChat(); }
async function chatNews() {
  const list = await window.office.chat(), c = list[list.length - 1];
  if (!c || c.at <= chatSeen) return; // 지운 것이거나 옛 채팅을 옮겨 온 것
  chatSeen = c.at;
  if (c.who !== myName() && !hiddenSet().has(c.who)) callMe();
}
{
  const box = document.getElementById('blinkOn');
  box.checked = chatBlink;
  box.addEventListener('change', () => { chatBlink = box.checked; localStorage.setItem('chatBlink', chatBlink ? 'on' : 'off'); });
}

function sendTalk() {
  if (noteFor && noteMode === 'sticky') {
    const text = cleanText(talkInput.value, cfg.share.prankMaxChars);
    if (text) sendPrank(noteFor, 'sticky', text);
    return closeTalk();
  }
  if (noteFor) {
    const text = cleanText(talkInput.value, cfg.share.noteMaxChars);
    if (!text) return;
    window.office.shareSay({ type: 'note', to: noteFor, text, reply: noteMode === 'reply' });
    onPrank({ type: 'plane', from: myName(), to: noteFor }); // 내 화면에서도 비행기가 날아간다
    pushTicker(myName(), `${noteFor}에게 ${noteMode === 'reply' ? '답장을' : '쪽지를'} 날렸어요`, C.hand, true);
    return closeTalk();
  }
  if (sayChat(talkInput.value)) talkInput.value = '';
}
function sayChat(said) { // 채팅에 한 줄. 보냈으면 true
  const text = cleanText(said, cfg.share.talkMaxChars);
  if (!text || Date.now() - lastSaid < cfg.share.talkGapSeconds * 1000) return false;
  lastSaid = Date.now();
  window.office.shareSay({ type: 'talk', text });
  honorAdd('talk');
  const w = player && !player.leaving ? player : myRep();
  talkOn(w, text);
  pushTicker(myName(), '탕비실에서 한마디', w.shirt, true);
  return true;
}

function sendEmote(e) {
  window.office.shareSay({ type: 'emote', emote: e });
  emoteOn(player && !player.leaving ? player : myRep(), e);
}

// ---- 그리기: 이모지 동작, 동료 오늘의 한마디, 받은 쪽지 ----
function drawTalk(t) {
  const hid = hiddenSet();
  for (const w of [...people.values(), ...peers.values(), ...(player ? [player] : [])]) {
    if (!(w.emoteUntil > t)) continue;
    const x = Math.round(w.x), y = Math.round(w.y);
    if (w.emote === 'coffee') { rect(x + 5, y - 10, 3, 4, C.bubble); rect(x + 8, y - 9, 1, 2, C.bubble); rect(x + 6, y - 13 - (t / 200) % 2, 1, 2, C.cloud); }
    if (w.emote === 'fire') {
      const f = Math.floor(t / 120) % 2;
      rect(x - 2, y - 24, 5, 3, C.ramen); rect(x - 1, y - 27 - f, 3, 3, C.warn); rect(x, y - 29 - f, 1, 2, C.hand);
    }
  }
  ctx.save();
  ctx.font = `500 4.4px ${FONT}`;
  ctx.textAlign = 'center';
  for (const p of peers.values()) {
    if (!p.motto || p.desk === null || hid.has(p.title)) continue;
    const d = DESKS[p.desk];
    ctx.fillStyle = C.dim;
    ctx.fillText(shortText(p.motto, cfg.share.mottoShowChars), d.x + 28, d.y + 19); // 전체는 정보 카드에
  }
  ctx.restore();
  // 받은 쪽지: 노란 쪽지가 접혀 쌓인다(사장님 쪽지와 색만 다름)
  for (let k = 0; k < Math.min(4, inbox.length); k++) {
    const x = NOTE_SPOT.x + (k % 2), y = NOTE_SPOT.y - k * 2;
    rect(x, y, 6, 3, C.hand); rect(x, y + 1, 6, 1, C.warn);
  }
  if (inbox.length && Math.floor(t / 500) % 2) rect(NOTE_SPOT.x + 7, NOTE_SPOT.y - 5, 1, 3, C.hand);
}

function hop(w, t) { return (w.emote === 'laugh' && w.emoteUntil > t) || w.laughUntil > t ? -Math.abs(Math.sin(t / 90)) * 3 : 0; }

// ---- 쪽지 읽기 ----
function openNote() {
  const n = inbox.shift();
  if (!n) return;
  document.getElementById('noteFrom').textContent = n.reply ? `${n.from}의 답장` : `${n.from}이(가) 날린 쪽지`;
  document.getElementById('noteText').textContent = n.text; // 글자로만
  const reply = document.getElementById('noteReply');
  reply.hidden = false;
  reply.onclick = () => { noteCard.hidden = true; openTalk(n.from, 'reply'); };
  noteCard.hidden = false;
}

// 동료 정보 카드 아래 단추(info.js)
function peerActs(p) {
  if (p.me) return [];
  if (p.crew) return [praiseBtn(p)]; // 내 다른 컴퓨터의 직원
  const up = el('button', 'mini', '책상 비우기');
  up.title = '맡은 책상을 치워요';
  up.addEventListener('click', () => { freeUp(p.title); fillInfo(); });
  if (p.lent) return [up];
  const hid = hiddenSet().has(p.title);
  const note = el('button', 'mini', '쪽지');
  note.addEventListener('click', () => openTalk(p.title));
  const hide = el('button', 'mini', hid ? '숨김 풀기' : '숨기기');
  hide.title = '내 화면에서만 이 사람의 한마디, 이모지, 쪽지가 안 보여요';
  hide.addEventListener('click', () => {
    const list = new Set(shareState.hidden || []);
    if (hid) list.delete(p.title); else list.add(p.title);
    window.office.shareSave({ hidden: [...list] });
  });
  const desk = lent.has(p.title) ? [up] : [];
  return hid ? [...desk, hide] : [...desk, note, ...(typeof prankActs === 'function' ? prankActs(p) : []), hide];
}

function talkShow(on) {
  talkBtn.hidden = !on;
  if (!on) { closeTalk(); inbox.length = 0; noteCard.hidden = true; if (typeof pranksReset === 'function') pranksReset(); }
}

talkBtn.addEventListener('click', () => (talkBar.hidden ? openTalk() : closeTalk()));
document.getElementById('talkClose').addEventListener('click', closeTalk);
document.getElementById('noteClose').addEventListener('click', () => { noteCard.hidden = true; });
talkInput.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); sendTalk(); }
  if (ev.key === 'Escape') { ev.stopPropagation(); closeTalk(); }
});
talkBar.querySelectorAll('.emo').forEach((b) => b.addEventListener('click', () => sendEmote(EMOTE_KEYS[b.textContent])));
// 탕비실 바닥을 누르면 한마디, 쪽지 더미를 누르면 쪽지 읽기
cv.addEventListener('click', (ev) => {
  if (!chatting()) return;
  const x = ev.offsetX / S, y = ev.offsetY / S;
  const onNotes = inbox.length && x >= NOTE_SPOT.x - 2 && x <= NOTE_SPOT.x + 9 && y >= NOTE_SPOT.y - 9 && y <= NOTE_SPOT.y + 4;
  const onFloor = x >= TALK_FLOOR.x && x <= TALK_FLOOR.x + TALK_FLOOR.w && y >= TALK_FLOOR.y && y <= TALK_FLOOR.y + TALK_FLOOR.h;
  if (!onNotes && (!onFloor || touchAt(x, y) === 'arcade')) return; // 게임기 TV는 touch.js가 받는다
  if (typeof personAt === 'function' && personAt(ev.offsetX, ev.offsetY)) return; // 사람을 누른 것
  ev.stopImmediatePropagation();
  if (onNotes) openNote(); else openTalk();
}, true);
window.office.onShare(onTalk);
