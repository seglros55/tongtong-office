// 동료 공유 화면: 같은 와이파이 동료가 동료 섬(오른쪽 끝)에 직원으로 앉는다.
// 동료 기록은 결재판, 도감에 섞지 않는다. 화면에 보이기만 한다.
'use strict';

const peers = new Map(); // 'peer:이름' → 동료 직원
const PEER_ISLAND = DESK_COLS - 1; // 오른쪽 끝 섬(책상 둘)
let shareState = { on: false };
let player = null; // 소파에서 게임하는 「나」(touch.js)
const shareBtn = document.getElementById('shareBtn');
const linkBtn = document.getElementById('linkBtn');
const sharePanel = document.getElementById('share');
const shareBody = document.getElementById('shareBody');

function sharing() { return Boolean(shareState.on); }
function chatting() { return sharing() || Boolean(shareState.branchLive); } // 본점에 이어져 있으면 채팅은 본점으로 간다(crew.js)
function peerIsland() { return sharing() && [...peers.values()].some((p) => !p.guest) ? PEER_ISLAND : -1; } // 앉을 동료가 있을 때만 비워 둔다
function peerDesks() { return new Set([...peers.values()].map((p) => p.desk).filter((k) => k !== null)); }

// 동료 자리: 동료 섬의 빈 책상, 없으면 문 옆에 선다
function peerSeat(p) {
  if (p.guest) { p.desk = null; return; } // 손님 책상은 손님이 앉겠다고 할 때 정한다(visit.js)
  const used = new Set([...people.values()].map((x) => x.desk).filter((k) => k !== null));
  for (const q of peers.values()) if (q !== p && q.desk !== null) used.add(q.desk);
  for (const k of lent.values()) used.add(k);
  const k = ISLANDS[PEER_ISLAND].find((d) => !used.has(d)) ?? DESK_ORDER.find((d) => !used.has(d));
  p.desk = k === undefined ? null : k;
}

// 소파 자리(SOFA, drawSofa는 room.js)
function sofaSeat(p) {
  const guests = [...peers.values()].filter((q) => q.guest && !q.leaving);
  return guestSeat(guests.indexOf(p) + (player && !player.leaving ? 1 : 0)); // walk.js
}

function peerSpotPos(p) {
  if (p.guest) return (p.roam && walkSpot(p.title, p.roam)) || sofaSeat(p); // 걸어간 자리(visit.js)
  if (p.away || p.spot === 'desk' || !PLACES[p.spot]) return deskSeat(p);
  return spotPos(p, p.spot);
}

function guestBack(p) { const to = peerSpotPos(p); if (p.path.length || Math.hypot(p.x - to.x, p.y - to.y) > 1) p.path = walkRoute(p, to); } // 이미 제자리면 안 움직인다

function onPeer(m) {
  if (m.type === 'reset') { for (const p of peers.values()) peerLeave(p); return; }
  const key = `peer:${m.who}`;
  if (m.type === 'gone') { const p = peers.get(key); if (p) peerLeave(p); return; }
  if (m.type !== 'state' || !m.who) return;
  let p = peers.get(key);
  if (!p) {
    p = Object.assign(makeWalker(`peer-${m.who}`, PLACES.door.x, PLACES.door.y), {
      sid: key, peer: true, title: m.who, proj: m.who, dept: { name: '동료', color: cfg.share.peerColor },
      desk: null, joinedAt: now(), first: now(), last: now(), spot: 'desk',
    });
    peers.set(key, p);
    peerSeat(p);
    window.office.shareDesk({ who: m.who, ask: true }); // 창을 새로 띄웠으면 앉아 있던 자리를 되찾는다
    if (m.sessions === 0) honorMet(m.who);
    if (typeof hearPeer === 'function') hearPeer(p);
    pushTicker(m.who, m.crew ? '출근했어요' : '동료가 들어왔어요', p.shirt);
  }
  if (p.leaving) { p.roam = null; p.leaving = p.out = false; p.waveUntil = 0; peerSeat(p); }
  const guest = !m.sessions; // 세션 0개 = 손님(구경 중)
  const moved = p.spot !== m.spot || p.away !== m.away || p.guest !== guest;
  if (p.guest !== guest) { p.guest = guest; peerSeat(p); }
  if (m.honor && m.honor !== p.honor && now() - p.joinedAt > 5000 && honorOf(m)) pushTicker(m.who, `칭호 ${honorGet(honorOf(m))} 달았어요`, C.hand, true);
  Object.assign(p, { crew: m.crew === true, honor: m.honor || '', sessions: m.sessions, spot: m.spot, idle: m.idle || m.away, away: m.away, motto: m.motto || '', heard: now(),
    noPrank: m.noPrank === true, look: m.look, staff: m.staff || [], plan: m.plan || 0, waits: m.waits || 0, day: m.day || null });
  dress(p, m.wear);
  if (m.hand && !p.hand) say(p, m.crew ? '결재 대기' : '동료 결재 대기', true); // 결재판에는 절대 안 뜬다
  p.hand = m.hand;
  if (moved && !(p.talkUntil > now())) { // 탕비실에서 말하는 동안은 그대로
    if (guest) guestBack(p); else goTo(p, peerSpotPos(p));
    if (!p.away && !guest && m.spot !== 'desk') say(p, SPOT_LABEL[m.spot] || '');
  }
}

function peerLeave(p) {
  if (p.leaving) return;
  p.leaving = true; p.hand = false;
  p.waveUntil = now() + WAVE_MS;
}

function tickPeers(dt) {
  const t = now();
  for (const p of peers.values()) {
    if (!p.leaving && t - p.heard > cfg.share.goneSeconds * 1000) peerLeave(p); // 소식이 끊기면 나간다
    if (p.talkUntil && t > p.talkUntil) { p.talkUntil = 0; if (p.me) peerLeave(p); else if (!p.leaving) { if (p.guest) guestBack(p); else goTo(p, peerSpotPos(p)); } } // 한마디 끝(talk.js)
    if (p.leaving && !p.out && t > p.waveUntil) { p.out = true; p.desk = null; goTo(p, PLACES.door); }
    step(p, dt);
    if (p.out && !p.path.length) peers.delete(p.sid);
  }
  if (player) { step(player, dt); if (player.leaving && !player.path.length) player = null; }
  const zone = peerIsland();
  if (zone < 0 && islandOwner[PEER_ISLAND] === '동료') islandOwner[PEER_ISLAND] = null;
  if (zone >= 0 && islandOwner[zone] === null && ISLANDS[zone].every((k) => ![...people.values()].some((x) => x.desk === k))) islandOwner[zone] = '동료';
}

// 그리기 순서(y)에 끼울 동료 직원. 자리 비움은 팻말을 든다.
function peerItems(t) {
  const book = typeof bookItem === 'function' ? bookItem(t) : []; // 방명록 공책(guests.js)
  return [{ y: SOFA.y + 7, f: drawSofa }, ...book, ...(player ? [{ y: player.y, f: () => drawVisitor(player, t, !player.moving) }] : []), ...[...peers.values()].map((p) => ({
    y: p.y,
    f: () => {
      const s = p.guest && !atDesk(p) ? sofaSeat(p) : deskSeat(p);
      const seated = !p.moving && Math.abs(p.x - s.x) < 1 && Math.abs(p.y - s.y) < 1;
      drawVisitor(p, t, seated);
      if (p.guest && seated && !atDesk(p) && !drinkOf(p)) drawCup(p.x + 4, p.y - 11); // 찻잔
      if (p.away) {
        rect(p.x - 9, p.y - 31, 18, 7, C.paper);
        ctx.save(); ctx.font = `700 4.5px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = C.bubbleText;
        ctx.fillText('자리 비움', p.x, p.y - 26); ctx.restore();
      }
    },
  }))];
}


// 다른 컴퓨터라는 표시: 명찰 왼쪽 작은 집
function drawPeerMarks(t) {
  for (const p of peers.values()) {
    if (p.guest && !p.leaving) continue; // 손님 명찰은 아래에서 한꺼번에
    if (p.desk === null) continue;
    drawMinis(p, t);
    const d = DESKS[p.desk];
    const x = d.x + 6, y = d.y + 6;
    rect(x + 1, y + 3, 5, 4, C.paper); rect(x, y + 2, 7, 1, C.paper); rect(x + 1, y + 1, 5, 1, C.paper); rect(x + 2, y, 3, 1, C.paper);
    rect(x + 3, y + 5, 1, 2, C.trim);
  }
  drawGuestTags([...peers.values(), ...(player ? [player] : [])].filter((p) => p.guest && !atDesk(p) && !p.leaving && !p.moving).map((p) => ({ x: p.x, y: p.y, text: honored(p, p.title), color: C.paper })), [...people.values(), ...[...peers.values()].filter((p) => !p.guest || atDesk(p))]);
  drawFun(t, peers.values()); // 눈싸움과 가위바위보(fun.js)
}

// 분신: 세션마다 자리 색 점 하나가 책상 위에서 깜빡이고, 새 직원은 그 위 더 작은 점
function drawMinis(p, t) {
  const d = DESKS[p.desk];
  (p.staff || []).forEach((s, i) => {
    const x = d.x + 4 + (i % 4) * 4, y = d.y - 1 - Math.floor(i / 4) * 6; // 책상 왼쪽 위(모니터, 명찰과 안 겹치게)
    const on = Math.floor((t + i * 370) / 600) % 3 !== 0;
    rect(x, y, 3, 3, on ? spotColor(s.spot === 'board' ? 'board' : s.spot) : C.trim);
    for (let k = 0; k < Math.min(s.hires, 3); k++) rect(x + k, y - 2, 1, 1, C.paper);
  });
}

// ---- 내 상태 보내기: 화면에 그린 것에서 정해진 칸만 뽑는다(방식만, 내용은 없음) ----
let dayCount = null; // 오늘 자리 비율과 결재 대기(1분마다 오늘 기록을 다시 센다)
async function refreshDay() {
  if (!sharing()) return;
  try { const d = await window.office.today(); dayCount = d ? countDay(d.events) : null; } catch {}
}
setInterval(refreshDay, 60000);
function myState() {
  const mine = [...people.values()].filter((p) => !p.leaving);
  const busy = mine.find((p) => p.hand) || mine.filter((p) => !p.idle).sort((a, b) => b.last - a.last)[0] || mine[0];
  const spot = busy && PLACES[busy.spot] && busy.spot !== 'door' ? busy.spot : 'desk';
  const staff = mine.slice(0, 8).map((p) => ({
    spot: PLACES[p.spot] && p.spot !== 'door' ? p.spot : 'desk',
    hires: [...hires.values()].filter((h) => h.owner === p.sid && !h.leaving).length,
  }));
  const r = dayCount || { spots: {}, total: 0, hands: 0 };
  const sp = (k) => r.spots[k] || 0;
  const day = { shelf: sp('shelf'), term: sp('term'), desk: sp('desk'), other: Math.max(0, r.total - sp('shelf') - sp('term') - sp('desk')) };
  return { sessions: mine.length, staff, plan: mine.filter((p) => p.planning).length, day, waits: r.hands,
    spot, hand: mine.some((p) => p.hand), idle: !busy || busy.idle, away: Boolean(shareState.away), game: gameOpen, honor: honorOn };
}
(function beat() {
  if (cfg && chatting()) window.office.shareMine(myState());
  setTimeout(beat, (cfg ? cfg.share.heartbeatSeconds : 2) * 1000);
})();

// ---- 공유 판 ----
function shareRow(label, input) {
  const row = el('label', 'field');
  row.append(el('span', '', label), input);
  return row;
}
function inputOf(type, value, placeholder) {
  const i = document.createElement('input');
  i.type = type; i.value = value || ''; i.placeholder = placeholder || '';
  return i;
}

// 나만 방장(share.appGuest false): 「초대 링크 복사」 한 단추, 나머지는 「더 보기」 안에
function fillInvite() {
  const s = shareState;
  document.getElementById('shareWhere').textContent = s.relay ? '인터넷으로 초대' : '같은 와이파이';
  shareBody.replaceChildren();
  const state = !s.on ? (s.relay ? '초대 링크를 복사하면 문이 열려요. 어디서든 PC나 휴대폰 브라우저로 링크를 열면 들어와요.' : '초대 링크를 복사하면 방이 열려요. 같은 와이파이의 PC나 휴대폰 브라우저에서 링크를 열면 들어와요.')
    : s.relay && !s.relayLive ? (s.webError ? '아직 문이 안 열렸어요. 손님은 불 꺼진 사무실을 봐요.' : '중계 서버에 붙는 중이에요.') : `방을 열었어요. 손님 ${s.guests}명이 들어왔어요.`;
  shareBody.append(el('p', 'note', state));
  if (s.error) shareBody.append(el('p', 'warn', s.error));
  if (s.webError) shareBody.append(el('p', 'warn', s.webError));
  const copy = el('button', 'invite', s.on ? '링크 다시 복사' : '초대 링크 복사');
  const said = el('p', 'note', '');
  copy.addEventListener('click', async () => {
    const url = await window.office.shareInvite();
    said.textContent = url ? '복사했어요. 메신저로 손님에게 보내 주세요.' : s.relay ? '링크를 만들지 못했어요' : '와이파이 주소를 못 찾았어요';
  });
  shareBody.append(copy, said);
  if (s.relay) relayRows(s);
  if (s.on && s.webLink && !s.relay) {
    const until = new Date(s.webUntil);
    const day = until.toDateString() === new Date().toDateString() ? '오늘' : '내일';
    shareBody.append(el('p', 'linkline', s.webLink));
    const row = el('div', 'btnrow');
    const cut = el('button', 'mini', '링크 끊기');
    cut.title = '바로 닫혀요. 들어온 손님도 나가요. 다음에 복사하면 새 링크예요.';
    cut.addEventListener('click', () => window.office.shareOn(false));
    row.append(el('span', 'note', `${day} ${until.getHours()}시 ${String(until.getMinutes()).padStart(2, '0')}분까지 쓸 수 있어요`), cut);
    shareBody.append(row);
  }
  // 더 보기: 내 이름, 오늘의 한마디, 자리 비움, 장난 받지 않기
  const more = document.createElement('details');
  more.append(el('summary', '', '더 보기'));
  const name = inputOf('text', s.name, '손님 화면에 보일 내 이름');
  name.maxLength = 12;
  const motto = inputOf('text', s.motto, '명찰 아래 한 줄, 자정에 지워져요');
  motto.maxLength = cfg.share.mottoMaxChars;
  const away = document.createElement('input');
  away.type = 'checkbox'; away.checked = s.away;
  away.addEventListener('change', () => window.office.shareSave({ away: away.checked }));
  const noPrank = document.createElement('input');
  noPrank.type = 'checkbox'; noPrank.checked = s.noPrank;
  noPrank.title = '켜면 포스트잇, 커피, 종이공이 내게 안 와요(쪽지는 받아요)';
  noPrank.addEventListener('change', () => window.office.shareSave({ noPrank: noPrank.checked }));
  const look = document.createElement('select'); // 내 직원들과 손님 화면의 방장이 이 모습으로 보인다
  look.append(new Option('남자', 'm'), new Option('여자', 'f'));
  look.value = s.look;
  look.addEventListener('change', () => window.office.shareSave({ look: look.value }));
  const saveRow = el('div', 'btnrow');
  const saveBtn = el('button', 'mini', '저장');
  saveBtn.addEventListener('click', () => window.office.shareSave({ name: name.value, motto: motto.value }));
  saveRow.append(saveBtn);
  more.append(shareRow('내 이름', name), shareRow('내 캐릭터', look), shareRow('오늘의 한마디', motto), shareRow('자리 비움', away), shareRow('장난 받지 않기', noPrank), saveRow);
  if ((s.hidden || []).length) {
    const row = el('div', 'btnrow');
    const clear = el('button', 'mini', '숨김 모두 풀기');
    clear.addEventListener('click', () => window.office.shareSave({ hidden: [] }));
    row.append(el('span', 'note', `숨긴 손님: ${s.hidden.join(', ')}`), clear);
    more.append(row);
  }
  more.open = shareMoreOpen;
  more.addEventListener('toggle', () => { shareMoreOpen = more.open; });
  shareBody.append(more);
  if (s.relay) shareBody.append(el('p', 'note', '링크를 가진 사람은 누구나 들어올 수 있어요. 아는 사람에게만 보내 주세요. 내 컴퓨터는 서버에 연결만 하고 포트를 열지 않아요.'));
  else shareBody.append(el('p', 'note', '같은 와이파이 안에서만 들어와요. 카페 같은 공용 와이파이에서는 링크를 보내지 마세요. 처음 방을 열면 Windows 방화벽이 개인 네트워크 허용을 물어봐요.'));
  shareBody.append(el('p', 'note', '손님에게 가는 것은 이름, 자리, 손 들기, 졸기, 게임 중인지, 운용 방식 숫자뿐이에요. 결재판과 일 내용은 안 가요.'));
}
// 인터넷 초대(relay.cjs): 링크는 그대로 두고 문만 여닫는다
function relayRows(s) {
  if (s.webLink) shareBody.append(el('p', 'linkline', s.webLink));
  const row = el('div', 'btnrow');
  if (s.on) {
    const shut = el('button', 'mini', '문 닫기');
    shut.title = '손님 화면은 불 꺼진 사무실로 바뀌어요. 링크는 그대로라 다시 열면 또 들어와요.';
    shut.addEventListener('click', () => window.office.shareOn(false));
    row.append(shut);
  }
  const fresh = el('button', 'mini', '새 링크로 바꾸기');
  fresh.title = '옛 링크는 더 못 쓰고, 들어온 손님은 모두 나가요.';
  fresh.addEventListener('click', () => {
    const yes = el('button', 'mini', '바꾸기'), no = el('button', 'mini', '그만두기');
    yes.addEventListener('click', () => { window.office.shareNewLink(); setTimeout(fillShare, 200); });
    no.addEventListener('click', fillShare);
    row.replaceChildren(el('span', 'note', '옛 링크는 못 쓰게 돼요. 바꿀까요?'), yes, no);
  });
  row.append(fresh);
  const auto = document.createElement('input');
  auto.type = 'checkbox'; auto.checked = s.autoOpen;
  auto.title = '켜 두면 사무실 창이 뜰 때마다 손님 문도 같이 열려요';
  auto.addEventListener('change', () => window.office.shareSave({ autoOpen: auto.checked }));
  shareBody.append(row, shareRow('자동으로 열기', auto));
}
let shareMoreOpen = false;

function fillShare() {
  if (!shareState.appGuest) return fillInvite();
  const s = shareState;
  shareBody.replaceChildren();
  const status = el('p', 'note');
  status.textContent = !s.on ? '꺼져 있어요. 켜기 전까지는 아무것도 주고받지 않아요.'
    : s.role === 'host' ? `방을 열었어요. 손님 ${s.guests}명이 들어왔어요.`
      : s.connected ? '방장에 붙었어요.' : '방장에 붙는 중이에요.';
  shareBody.append(status);
  if (s.error) shareBody.append(el('p', 'warn', s.error));

  const role = document.createElement('select');
  role.append(new Option('방장(방을 연다)', 'host'), new Option('손님(방에 들어간다)', 'guest'));
  role.value = s.role;
  const name = inputOf('text', s.name, '동료 화면에 보일 이름');
  name.maxLength = 12;
  const host = inputOf('text', s.host, '예: 192.168.0.12');
  const pw = inputOf('password', '', s.hasPassword ? '저장돼 있어요(바꿀 때만)' : '함께 정한 비밀번호');
  const motto = inputOf('text', s.motto, '명찰 아래 한 줄, 자정에 지워져요');
  motto.maxLength = cfg.share.mottoMaxChars;
  const away = document.createElement('input');
  away.type = 'checkbox'; away.checked = s.away;
  const noPrank = document.createElement('input');
  noPrank.type = 'checkbox'; noPrank.checked = s.noPrank;
  noPrank.title = '켜면 포스트잇, 커피, 종이공이 내게 안 와요(쪽지는 받아요)';
  noPrank.addEventListener('change', () => window.office.shareSave({ noPrank: noPrank.checked }));
  const hostRow = shareRow('방장 주소', host);
  hostRow.hidden = role.value !== 'guest';
  role.addEventListener('change', () => { hostRow.hidden = role.value !== 'guest'; });
  shareBody.append(shareRow('역할', role), shareRow('내 이름', name), hostRow, shareRow('비밀번호', pw), shareRow('오늘의 한마디', motto), shareRow('자리 비움', away), shareRow('장난 받지 않기', noPrank));
  if ((s.hidden || []).length) {
    const row = el('div', 'btnrow');
    const clear = el('button', 'mini', '숨김 모두 풀기');
    clear.addEventListener('click', () => window.office.shareSave({ hidden: [] }));
    row.append(el('span', 'note', `숨긴 동료: ${s.hidden.join(', ')}`), clear);
    shareBody.append(row);
  }
  if (s.role === 'host' && s.addresses.length) shareBody.append(el('p', 'note', `손님에게 알려 줄 내 주소: ${s.addresses.join(', ')}(포트 ${s.port})`));
  // 브라우저로 초대(web.cjs): 방장이 방을 열었을 때만. 켜면 초대 링크가 나온다.
  if (s.role === 'host' && s.on) {
    const row = el('div', 'btnrow');
    const webBtn = el('button', 'mini', s.webOn ? '브라우저 초대 끄기' : '브라우저로 초대');
    webBtn.addEventListener('click', () => window.office.shareSave({ web: !s.webOn }));
    row.append(el('span', 'note', s.webOn ? 'PC나 휴대폰 브라우저에서 아래 링크를 열어요.' : 'Claude 없는 가족이나 친구가 브라우저로 구경 와요.'), webBtn);
    shareBody.append(row);
    if (s.webOn) shareBody.append(el('p', 'linkline', s.webLink || '와이파이 주소를 못 찾았어요'));
    if (s.webError) shareBody.append(el('p', 'warn', s.webError));
  }

  const btns = el('div', 'btnrow');
  const saveBtn = el('button', 'mini', '저장');
  const goBtn = el('button', 'mini', s.on ? '공유 끄기' : '저장하고 켜기');
  const save = () => window.office.shareSave({ role: role.value, name: name.value, host: host.value, password: pw.value, away: away.checked, motto: motto.value });
  saveBtn.addEventListener('click', save);
  goBtn.addEventListener('click', () => { if (!s.on) save(); window.office.shareOn(!s.on); });
  away.addEventListener('change', () => window.office.shareSave({ away: away.checked }));
  btns.append(saveBtn, goBtn);
  shareBody.append(btns);
  shareBody.append(el('p', 'note', '같은 와이파이 안에서만 연결돼요. 카페 같은 공용 와이파이에서는 켜지 마세요. 처음 방을 열면 Windows 방화벽이 개인 네트워크 허용을 물어봐요.'));
  shareBody.append(el('p', 'note', '보내는 것은 이름, 자리, 손 들기, 졸기, 게임 중인지, 운용 방식 숫자뿐이에요. 회사 동료와 쓸 때는 회사 보안 규칙을 먼저 확인해 주세요.'));
}

function showShareState(s) {
  const was = sharing();
  if (shareState.branch && !s.branch && s.branchWhy) toastNote(s.branchWhy); // 본점과 저절로 끊겼다
  shareState = s;
  shareBtn.classList.toggle('on', s.on || Boolean(s.branch));
  const waiting = Boolean(s.branch ? !s.branchLive : s.on && s.relay && !s.relayLive);
  shareBtn.classList.toggle('wait', waiting);
  shareBtn.setAttribute('aria-checked', String(s.on || Boolean(s.branch)));
  document.getElementById('shareWord').textContent = s.branch ? '본점' : waiting ? '여는 중' : '공유';
  shareBtn.title = s.branch ? (s.branchLive ? '본점 사무실에 이어져 있어요. 손님은 본점 링크로 초대해 주세요' : s.branchWhy || '본점에 붙는 중이에요') : s.appGuest ? '손님을 초대하고 동료와 공유' : `${s.on ? '누르면 공유를 꺼요' : '누르면 문을 열고 초대 링크를 복사해요'}. 오른쪽 클릭: 공유 설정`;
  linkBtn.hidden = !s.on || s.appGuest;
  const wrong = s.error || s.webError || ''; // 설정 판이 안 떠 있어도 문제는 알린다
  if (wrong && wrong !== shareWrong && !s.appGuest) toastNote(wrong);
  shareWrong = wrong;
  if (was && !s.on) {
    for (const p of peers.values()) peerLeave(p);
    if (islandOwner[PEER_ISLAND] === '동료') islandOwner[PEER_ISLAND] = null;
  }
  if (typeof talkShow === 'function') talkShow(chatting());
  if (typeof fillCrew === 'function') fillCrew();
  if (typeof player !== 'undefined') dress(player, s.wear);
  if (!sharePanel.hidden && document.activeElement?.closest?.('#share') == null) fillShare();
}

function toggleShare(open) {
  if (open) for (const f of ['toggleGuestbook', 'toggleArcade', 'toggleWear', 'toggleCoffee', 'toggleToss', 'toggleLike', 'toggleFortune', 'toggleShelf', 'toggleSettings']) if (typeof window[f] === 'function') window[f](false); // 판은 한 번에 하나
  sharePanel.hidden = !open;
  if (open) fillShare();
}

// 단추는 스위치: 켜면 문이 열리고 초대 링크가 복사된다. 이름과 새 링크 같은 설정은 오른쪽 클릭.
let shareWrong = '', closeAskAt = 0;
async function copyInvite() {
  const url = await window.office.shareInvite();
  toastNote(url ? '초대 링크를 복사했어요. 메신저에 붙여 넣어 주세요' : shareState.relay ? '링크를 만들지 못했어요' : '와이파이 주소를 못 찾았어요');
}
shareBtn.addEventListener('click', () => {
  if (shareState.branch) return openCrew();
  if (shareState.appGuest) return toggleShare(sharePanel.hidden);
  if (!sharing()) return copyInvite();
  const n = viewers().length; // 손님이 있으면 한 번 더 눌러야 닫힌다
  if (n && now() - closeAskAt > 4000) { closeAskAt = now(); return toastNote(`손님 ${n}명이 있어요. 한 번 더 누르면 문을 닫아요`); }
  closeAskAt = 0;
  window.office.shareOn(false);
  toastNote(shareState.relay ? '공유를 껐어요. 링크는 다음에도 그대로예요' : '공유를 껐어요');
});
linkBtn.addEventListener('click', copyInvite);
shareBtn.addEventListener('contextmenu', (ev) => { ev.preventDefault(); if (shareState.branch) openCrew(); else toggleShare(sharePanel.hidden); });
document.getElementById('shareClose').addEventListener('click', () => toggleShare(false));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !sharePanel.hidden) toggleShare(false); });
window.office.onShare(onPeer);
window.office.onShareStatus(showShareState);
(function startShare() {
  if (typeof cfg === 'undefined' || !cfg) return setTimeout(startShare, 300);
  window.office.shareStatus().then(showShareState);
})();
