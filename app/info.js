// 직원 정보 카드: 직원이나 명찰을 누르면 뜬다. 이름 바꾸기는 카드 안 연필 단추로 한다.
'use strict';

const info = document.getElementById('info');
const infoName = document.getElementById('infoName');
const infoList = document.getElementById('infoList');
let infoSid = null; // 카드에 띄운 세션 id

// 화면 좌표 → 누른 직원(명찰 또는 몸)
function personAt(mx, my) {
  const x = mx / S, y = my / S;
  const all = [...people.values(), ...(typeof peers === 'undefined' ? [] : [...peers.values(), ...lentAway()])];
  for (const p of all) {
    if (p.me) continue; // 탕비실에 잠깐 나온 「나」
    const d = p.desk === null ? null : DESKS[p.desk];
    const onTag = d && x >= d.x + 4 && x <= d.x + 52 && y >= d.y + 5 && y <= d.y + 14;
    const onBody = Math.abs(x - p.x) <= 6 && y >= p.y - 20 && y <= p.y + 1;
    if (onTag || (onBody && !p.lent)) return (p.lent && peers.get(`peer:${p.title}`)) || p;
  }
  return null;
}

function minutes(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  return m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간 ${m % 60}분`;
}

function cardPerson() { return people.get(infoSid) || (typeof peers === 'undefined' ? null : peers.get(infoSid) || lentAway().find((p) => p.sid === infoSid)); }

// 카드에 적는 말. 첫 줄은 지금 무엇을 하는지, 둘째 줄부터는 꼭 필요할 때만 한마디씩
const PEER_DOING = { shelf: 'Read', term: 'Bash', phone: 'mcp__', lectern: 'Skill', board: 'TodoWrite' }; // 동료는 자리만 알 수 있어 그 자리에서 하는 일로 말한다
function nowLine(p) {
  if (p.leaving) return '👋 퇴근하는 중이에요';
  if (p.away) return '🚪 자리를 비웠어요';
  if (p.hand) return '✋ 결재를 기다려요';
  if (p.coffeeUntil) return '☕ 커피 마시며 쉬는 중이에요';
  if (p.idle) return '😴 잠깐 쉬는 중이에요';
  return `💪 ${p.peer ? label({ tool: PEER_DOING[p.spot] || 'Edit' }) : p.doing || '일하고 있어요'}`;
}
function since(ms, text) { return ms < 60000 ? '방금 왔어요' : `${minutes(ms)}${text}`; }
function peerNote(p, t) {
  if (p.lent) return ['🪑 맡아 둔 책상이에요', '지금은 나가 있어요'];
  const hireN = (p.staff || []).reduce((k, s) => k + s.hires, 0);
  return [p.guest ? (p.desk === null ? lent.has(p.title) ? '🪑 책상을 맡아 두고 놀고 있어요' : '👀 구경 중이에요' : '🪑 책상을 빌려 쓰고 있어요') : nowLine(p), since(t - p.joinedAt, '째 함께 있어요'),
    honorOf(p) && `🏅 ${honorOf(p)}`,
    !p.guest && hireN && `새 직원 ${hireN}명과 함께예요`,
    p.motto && !(shareState.hidden || []).includes(p.title) && `「${p.motto}」`];
}
function myNote(p, t) {
  const hireN = [...hires.values()].filter((h) => h.owner === p.sid && !h.leaving).length, wait = t - p.last;
  const full = ctxRatio(p) >= (cfg.contextFull ?? 0.9); // 책상 위 서류 더미가 빨갛게 깜빡일 때
  return [nowLine(p),
    full ? '서류가 산더미예요. 곧 정리해야 해요'
      : p.hand ? (wait < 60000 ? '방금 손을 들었어요' : `${minutes(wait)}째 손 들고 있어요`)
        : since(t - p.first, p.idle ? ' 일했어요' : '째 일하고 있어요') + (p.todoAll ? `, 할 일 ${p.todoDone}/${p.todoAll}` : ''),
    hireN && `새 직원 ${hireN}명과 함께예요`,
    p.broughtBy && `「${p.broughtBy}」 소개로 왔어요`];
}

function fillInfo() {
  const p = cardPerson();
  if (!p) return closeInfo();
  const t = now();
  document.getElementById('infoEdit').hidden = Boolean(p.peer);
  infoName.textContent = p.peer ? p.title : nameOf(p);
  infoName.style.borderColor = p.peer ? cfg.share.peerColor : (p.dept || deptOf(p)).color;
  showActs(p);
  infoList.replaceChildren(...(p.peer ? peerNote(p, t) : myNote(p, t)).filter(Boolean).map((line) => el('div', '', line)));
}

// 직원마다 고른 남녀(세션 id → 'm' 또는 'f'). 안 고른 직원은 공유 판의 「내 캐릭터」를 따른다
let staffWear = {}; // 세션 id → 코디
try { staffWear = JSON.parse(localStorage.getItem('staffWear')) || {}; } catch {}
let staffLook = {};
try { staffLook = JSON.parse(localStorage.getItem('staffLook')) || {}; } catch {}
function lookOf(p) { return (p.look || shareState.look) === 'f' ? 'f' : 'm'; }
function setStaffLook(p, look) {
  p.look = look;
  delete staffLook[p.sid]; // 다시 넣어 맨 뒤로. 오래된 것부터 버린다
  staffLook = Object.fromEntries([...Object.entries(staffLook), [p.sid, look]].slice(-300));
  localStorage.setItem('staffLook', JSON.stringify(staffLook));
}
function lookBtns(p) {
  const box = el('span', 'looks');
  for (const [look, name] of [['m', '남자'], ['f', '여자']]) {
    const b = el('button', `mini${lookOf(p) === look ? ' on' : ''}`, name);
    b.addEventListener('click', () => {
      setStaffLook(p, look);
      showActs(p);
    });
    box.append(b);
  }
  const more = el('button', 'mini', '코디');
  more.addEventListener('click', () => { closeInfo(); toggleWear(true, p.sid); });
  box.append(more);
  return box;
}

// 칭찬하기: 별이 반짝이고 통통 튀며 좋아한다(이 화면에서만). 손 든 직원은 결재 말풍선을 그대로 둔다
const PRAISED = ['헤헤, 고마워요!', '더 잘할게요!', '오늘 기분 최고예요', '칭찬은 언제나 좋아요', '힘이 불끈 나요!'];
function praiseBtn(p) {
  const b = el('button', 'mini', '👏 칭찬하기');
  b.addEventListener('click', () => {
    const t = now();
    if (p.cheerUntil > t) return;
    p.cheerUntil = p.laughUntil = t + CHEER_MS;
    p.praised = (p.praised ?? hash(p.sid)) + 1;
    if (!p.hand) say(p, PRAISED[p.praised % PRAISED.length], true);
    touchTune('praise');
  });
  return b;
}

// 카드 아래 단추: 내 직원은 남자와 여자, 칭찬하기, 동료는 쪽지와 숨기기(talk.js). 매초 다시 만들지 않게 바뀔 때만.
function showActs(p) {
  const acts = document.getElementById('infoActs');
  const gap = typeof prankGapLeft === 'function' && prankGapLeft(p.title) > 0; // 장난 단추가 흐려지고 다시 켜질 때 다시 만든다
  const key = p.peer ? `${p.sid}|${(shareState.hidden || []).includes(p.title)}|${gap}|${p.noPrank}|${p.away}|${lent.has(p.title)}` : `mine|${p.sid}|${lookOf(p)}`;
  if (acts.dataset.key === key) return;
  acts.dataset.key = key;
  acts.replaceChildren(...(p.peer && typeof peerActs === 'function' ? peerActs(p) : p.peer ? [] : [lookBtns(p), praiseBtn(p)]));
}

// 직원 위에 띄우고, 위가 모자라면 아래에 띄운다. 위쪽 띠(끌기)는 가리지 않는다.
function placeInfo() {
  const p = cardPerson();
  if (!p) return;
  if (stripOn()) return placeStripInfo(p); // 띠 모드(strip.js)
  const w = info.offsetWidth, h = info.offsetHeight;
  const left = Math.max(4, Math.min(LW * S - w - 4, p.x * S - w / 2));
  let top = (p.y - 24) * S - h;
  if (top < 32) top = Math.min(LH * S - h - 4, (p.y + 4) * S);
  info.style.left = `${left}px`;
  info.style.top = `${top}px`;
}

function openInfo(p) {
  if (editing) finish(true);
  infoSid = p.sid;
  info.hidden = false;
  fillInfo();
  placeInfo();
}

function closeInfo() {
  if (editing) finish(false);
  infoSid = null;
  info.hidden = true;
}

cv.addEventListener('mousemove', (ev) => {
  cv.style.cursor = personAt(ev.offsetX, ev.offsetY) ? 'pointer' : 'default';
});
cv.addEventListener('click', (ev) => {
  const p = personAt(ev.offsetX, ev.offsetY);
  if (p) openInfo(p); else closeInfo();
});
document.getElementById('infoClose').addEventListener('click', closeInfo);
document.getElementById('infoEdit').addEventListener('click', () => {
  const p = people.get(infoSid);
  if (p) startRename(p);
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && infoSid) closeInfo(); });
setInterval(() => { if (infoSid) { fillInfo(); placeInfo(); } }, 1000);
