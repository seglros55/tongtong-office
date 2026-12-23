// 픽셀 사무실. 논리 크기 320x200에 그리고 config.scale 배로 키운다.
'use strict';

const CORRIDOR_Y = 80;
const SPEED = 55; // 초당 논리 픽셀

// 도구 → 자리. 여기만 고치면 된다.
const TOOL_SPOT = {
  Read: 'shelf', Grep: 'shelf', Glob: 'shelf', LS: 'shelf', NotebookRead: 'shelf',
  WebFetch: 'shelf', WebSearch: 'shelf',
  Bash: 'term', PowerShell: 'term', BashOutput: 'term', KillShell: 'term', Monitor: 'term',
  Edit: 'desk', Write: 'desk', MultiEdit: 'desk', NotebookEdit: 'desk',
  Skill: 'lectern',
  TodoWrite: 'board', TaskCreate: 'board', TaskUpdate: 'board', TaskList: 'board', TaskGet: 'board',
  EnterPlanMode: 'board', ExitPlanMode: 'board',
};
// MCP 도구(mcp__서버__도구)는 모두 전화기로 간다. 나머지 모르는 도구는 책상.
function spotOf(tool) { return TOOL_SPOT[tool] || (String(tool).startsWith('mcp__') ? 'phone' : 'desk'); }
const SPOT_LABEL = { shelf: '책장', term: '컴퓨터', desk: '책상', coffee: '커피', shredder: '파쇄기', phone: '전화기', lectern: '교재', board: '화이트보드' };
const NARROW = new Set(['shredder', 'phone', 'lectern', 'board']); // 바로 앞에 서야 하는 좁은 자리


// 섬 = 세로 한 줄의 책상들. 부서는 섬 단위로 자리를 차지한다.
const ISLANDS = [...Array(DESK_COLS).keys()].map((col) => DESKS.map((_, i) => i).filter((i) => DESKS[i].col === col));
const islandOwner = ISLANDS.map(() => null); // 섬 → 부서 이름

// 책상은 직원 수만큼만 나온다. 직원이 퇴근해도 인계 상자가 남아 있으면 그대로 둔다.
function deskShown(k) {
  return occupied().has(k) || [...keys.values()].some((x) => x.box && x.box.desk === k);
}

const cv = document.getElementById('c');
let ctx = cv.getContext('2d'); // settings.js가 작은 그림을 그릴 때 잠깐 바꾼다
let S = 2, cfg = null;
bindCatPlay((ev) => [ev.offsetX / S, ev.offsetY / S], { // 고양이 낚싯대 판(toy.js). 다른 누르기보다 먼저 받게 여기서
  list: () => cats, end: (told) => { if (told) { saveLoveHonor(); honorCare(); } }, brag: { can: () => chatting(), say: (text) => toastNote(sayChat(text) ? '채팅에 자랑했어요' : '조금 있다가 다시 눌러 주세요') },
});
let D = 2; // 그림 배율(크게 보기면 커진다). 누른 자리는 화면 단위라 S로 나눈다.

const people = new Map(); // sid → 직원
const hires = new Map(); // agent id → 새 직원
const ticker = []; // 최근 행동 몇 줄

function now() { return Date.now(); }

// ───────── 상태 ─────────
function makeWalker(seed, x, y) {
  const h = hash(seed);
  return { x, y, path: [], shirt: SHIRTS[h % SHIRTS.length], hair: HAIRS[(h >>> 3) % HAIRS.length], jitter: ((h >> 6) % 5) * 7 - 14, bubble: '', bubbleAt: 0, pose: 'stand' };
}

// 새 직원은 문 앞에서 이름(=부서)을 확인한 뒤 자리를 받는다.
function person(e) {
  let p = people.get(e.sid);
  if (!p) {
    p = Object.assign(makeWalker(e.sid, PLACES.door.x, PLACES.door.y), { sid: e.sid, proj: e.proj || '세션', desk: null, spot: 'desk', first: e.t, last: e.t, doing: '', hand: false, idle: true, coffeeUntil: 0, look: staffLook[e.sid] || '' });
    dress(p, staffWear[e.sid]);
    people.set(e.sid, p);
    if (typeof scheduleTitles === 'function') scheduleTitles();
  }
  p.last = Math.max(p.last, e.t);
  if (e.proj) p.proj = e.proj;
  if (p.leaving && e.ev !== 'SessionEnd') { // 퇴근하다 다시 일이 오면 자리로 돌아온다
    p.leaving = p.out = false; p.waveUntil = 0;
    if (typeof scheduleTitles === 'function') scheduleTitles();
  }
  return p;
}

// ───────── 부서 구역 ─────────
// 이름 첫 단어로 부서를 정한다. 목록(config.departments)에 없으면 공용.
function deptOf(p) {
  const first = String(nameOf(p) || '').trim().split(/\s+/)[0].toLowerCase();
  for (const d of cfg.departments) if ([d.name, ...(d.alias || [])].some((n) => n.toLowerCase() === first)) return d;
  return { name: '공용', color: C.common };
}

function occupied() {
  const used = new Set([...people.values()].map((p) => p.desk).filter((k) => k !== null));
  if (typeof peerDesks === 'function') for (const k of peerDesks()) used.add(k); // 동료 자리(share.js)
  if (typeof lent !== 'undefined') for (const k of lent.values()) used.add(k); // 손님이 맡은 책상(walk.js)
  return used;
}
function onPeerIsland(i) { return typeof peerIsland === 'function' && peerIsland() === i; }
function islandFree(i, used) { return !onPeerIsland(i) && islandOwner[i] === null && ISLANDS[i].every((k) => !used.has(k)); }

// 아무도 안 남은 섬은 팻말을 내린다.
function releaseIslands() {
  const used = occupied();
  if (typeof lent !== 'undefined') for (const k of lent.values()) used.delete(k); // 빌려 앉은 손님은 부서가 아니다
  ISLANDS.forEach((ks, i) => { if (!onPeerIsland(i) && ks.every((k) => !used.has(k))) islandOwner[i] = null; });
}

function seat(p) {
  p.dept = deptOf(p);
  if (pickDesk(p)) return;
  evictOldest(p);
  seat(p);
}

function pickDesk(p) {
  const used = occupied();
  const free = (i) => DESK_ORDER.find((k) => ISLANDS[i].includes(k) && !used.has(k));
  const canClaim = (i) => islandFree(i, used) && free(i) !== undefined;
  const mine = islandOwner.map((o, i) => (o === p.dept.name ? i : -1)).filter((i) => i >= 0);
  for (const i of mine) {
    const k = free(i);
    if (k !== undefined) { p.desk = k; return true; }
  }
  // 섬이 찼으면 바로 오른쪽 빈 섬, 없으면 아무 빈 섬
  const last = mine[mine.length - 1];
  const next = last !== undefined && last + 1 < ISLANDS.length && canClaim(last + 1) ? last + 1 : -1;
  const claim = next >= 0 ? next : ISLANDS.findIndex((_, i) => canClaim(i));
  if (claim >= 0) { islandOwner[claim] = p.dept.name; p.desk = free(claim); return true; }
  // 빈 섬도 없으면 아무 빈 책상(명찰 색으로만 부서 표시)
  const any = DESK_ORDER.find((k) => !used.has(k));
  if (any !== undefined) p.desk = any;
  return any !== undefined;
}

function evictOldest(except) {
  let old = null;
  for (const p of people.values()) if (p !== except && p.desk !== null && (!old || p.last < old.last)) old = p;
  if (old) people.delete(old.sid);
  releaseIslands();
}

// 이름을 직접 고치면 새 부서 자리로 옮긴다.
function reseat(p) {
  p.desk = null;
  releaseIslands();
  seat(p);
  if (p.spot === 'desk' && !p.coffeeUntil) goTo(p, deskSeat(p));
}

function deskSeat(p) {
  if (p.desk === null) return { x: PLACES.door.x + p.jitter / 2, y: 74 };
  const d = DESKS[p.desk];
  return { x: d.x + 26, y: d.y - 2 };
}

function spotPos(w, spot, owner) {
  if (spot === 'desk') return deskSeat(owner || w);
  const base = PLACES[spot];
  const side = NARROW.has(spot) ? w.jitter / 4 : spot === 'coffee' ? w.jitter / 2 : w.jitter; // 커피는 옆 게임기 TV에 안 가리게
  return { x: base.x + Math.round(side), y: base.y };
}

function goTo(w, pos) {
  const last = w.path.length ? w.path[w.path.length - 1] : w;
  if (last.x === pos.x && last.y === pos.y) return;
  const from = w.path.length ? last : { x: w.x, y: w.y };
  w.path = w.path.length ? w.path : [];
  if (Math.abs(from.x - pos.x) > 4) w.path.push({ x: from.x, y: CORRIDOR_Y }, { x: pos.x, y: CORRIDOR_Y });
  w.path.push(pos);
}

// 집중 모드(config.focusMode)에서는 권한 요청, 실패, 답변 끝(keep)만 말풍선과 아래 띠에 띄운다.
function quiet(keep) { return cfg.focusMode && !keep; }
function say(w, text, keep) { if (quiet(keep)) return; w.bubble = text; w.bubbleAt = now(); w.ribbon = false; w.bubbleMs = 0; w.bubbleMax = 0; w.bubbleWarn = false; }
// 표시 이름: 내가 붙인 이름, 없으면 앱의 세션 이름, 그것도 없으면 폴더 이름
const customNames = {};
function setNames(map) {
  for (const k of Object.keys(customNames)) delete customNames[k];
  Object.assign(customNames, map || {});
}
function nameOf(p) { return customNames[p.sid] || p.title || p.proj; }

// 하는 일을 쉬운 말로. 파일 이름, 명령, 도구 이름은 화면에 쓰지 않는다(허락을 정하는 결재판만 그대로 보여 준다).
// [일의 종류(오늘의 직원을 고를 때 센다), 말풍선과 아래 띠에 쓰는 말]. 위에서부터 맞는 첫 줄
// 가장 자주 나오는 일이라 20초마다 말을 바꾼다
const WORKING = ['뚝딱뚝딱 작업하고 있어요', '타닥타닥, 손이 안 보여요', '쉿, 지금 초집중 모드예요', '이 정도는 식은 죽 먹기죠', '커피 한 모금 하고 다시 열일!'];
const PLAIN = [
  [/^SendMessage$|__send_message$/, '쪽지 보내기', '쪽지를 보내고 있어요'],
  [/__start_session$/, '채용 공고', '같이 일할 직원을 찾고 있어요'],
  [/^(Agent|Task)$/, '일 나눠 맡기기', '이건 부탁 좀 할게요!'],
  [/^(TodoWrite|Task\w+|\w*PlanMode)$|__(update_plan|mark_chapter)$/, '할 일 정리', '할 일에 줄 긋는 중이에요'],
  [/__wrap_up$/, '마무리', '퇴근이 보여요, 마무리 중!'],
  [/^Read$|^NotebookRead$/, '자료 읽기', '밑줄 쫙 치며 읽고 있어요'],
  [/^(Grep|Glob|LS|ToolSearch)$/, '자료 찾기', '어디 뒀더라… 찾고 있어요'],
  [/^Web/, '인터넷 검색', '인터넷을 샅샅이 뒤지고 있어요'],
  [/^(Edit|Write|MultiEdit|NotebookEdit)$/, '만들고 고치기', '한 땀 한 땀 만들고 있어요'],
  [/^Skill$/, '교재 보기', '벼락치기로 배우고 있어요'],
  [/^AskUserQuestion$/, '물어보기', '궁금한 걸 물어보고 있어요'],
  [/^SendUserFile$|__show_widget$/, '결과 보여 주기', '결과를 보여 주고 있어요'],
  [/browser|chrome|computer-use/i, '화면 확인', '매의 눈으로 확인하고 있어요'],
  [/^(Bash|PowerShell|BashOutput|KillShell|Monitor)$/, '컴퓨터 작업', WORKING],
  [/^mcp__/, '다른 곳에 연락', '여보세요? 연락하고 있어요'],
];
function plain(tool) { return PLAIN.find(([re]) => re.test(String(tool))) || [0, '그 밖의 일', '일하고 있어요']; }
function label(e) {
  if (/^(Bash|PowerShell)$/.test(e.tool)) {
    if (/\bgit (commit|push|merge)\b/.test(e.target || '')) return '날아가기 전에 저장하고 있어요';
    if (/\b(test|lint|check)\b/.test(e.target || '')) return '두근두근, 잘 되나 보고 있어요';
  }
  const line = plain(e.tool)[2];
  return Array.isArray(line) ? line[Math.floor(Date.now() / 20000) % line.length] : line;
}
function sayTool(w, e) { say(w, label(e)); }

function pushTicker(who, text, color, keep, bad) {
  if (quiet(keep)) return;
  if (ticker[0] && ticker[0].who === who && ticker[0].text === text) return; // 같은 말이 줄줄이 쌓이지 않게
  ticker.unshift({ who, text, color, bad });
  ticker.length = Math.min(ticker.length, 3);
}

// 위쪽 띠 아래에 잠깐 뜨는 한 줄
function toastNote(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  setTimeout(() => { if (toast.textContent === text) toast.textContent = ''; }, 3000);
}

// ───────── 나를 기다려요 알림 ─────────
// 소리는 코드로 만든 짧은 삑삑이다(파일 없음). 끈 상태는 창이 기억한다.
const TUNES = { permission: [880, 1175], stop: [660, 880, 1320], conflict: [523, 392, 523] };
let muted = localStorage.getItem('muted') === '1'; // 위쪽 띠의 소리 단추(bgm.js)가 바꾼다
let audio = null, lastBeep = 0, lastWaiting = 0;

function beep(kind) {
  const s = cfg.sound || {};
  if (muted || !s[kind] || window.hiddenByKey) return; // 단축키로 숨긴 동안에는 소리 없이
  const t = now();
  if (t - lastBeep < 1500) return; // 권한 요청과 알림이 겹쳐 와도 한 번만
  lastBeep = t;
  audio = audio || new AudioContext();
  const vol = Math.max(0, Math.min(1, s.volume ?? 0.4)) * 0.25; // 네모파는 커서 줄인다
  TUNES[kind].forEach((freq, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    const at = audio.currentTime + i * 0.09;
    o.type = 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.08);
    o.connect(g).connect(audio.destination);
    o.start(at); o.stop(at + 0.09);
  });
}

// 손 든 직원 수를 위쪽 띠에 띄우고, 늘어나면 작업 표시줄을 깜빡인다.
// 작업 표시줄 아이콘 위 노란 동그라미와 숫자(16칸)
function waitBadgeImage(n) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(8, 8, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2a2639'; g.font = `700 ${n > 9 ? 9 : 12}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(n > 99 ? '99' : String(n), 8, 9);
  return c.toDataURL('image/png');
}

function showWaiting() {
  const n = [...people.values()].filter((p) => p.hand).length;
  if (n === lastWaiting) return;
  const badge = document.getElementById('wait');
  badge.hidden = !n;
  badge.textContent = `기다림 ${n}`;
  if (n > lastWaiting || !n) window.office.flash(n > 0);
  window.office.waitBadge(n, n ? waitBadgeImage(n) : '');
  lastWaiting = n;
}

// 새 기록 한 줄
function feed(e) {
  apply(e, true);
  if (e.dexNew) dexCelebrate(e);
}

function apply(e, live) {
  if (!e || !e.sid) return;
  if (live && typeof planeEvent === 'function') queueMicrotask(() => planeEvent(e)); // 종이비행기와 채용(planes.js)
  if (typeof keyEvent === 'function') queueMicrotask(() => keyEvent(e, live)); // 편집 열쇠(keys.js)
  const p = person(e);
  const clash = e.ev === 'PreToolUse' && TOOL_SPOT[e.tool] === 'desk' && e.target ? checkConflict(p, e, live) : null;

  // 서브에이전트 안에서 난 이벤트는 새 직원이 움직인다.
  if (e.agent && e.ev !== 'SubagentStart' && e.ev !== 'SubagentStop') {
    const h = hire(e, p);
    if (e.ev === 'PreToolUse') {
      h.spot = spotOf(e.tool);
      goTo(h, h.spot === 'desk' ? besideDesk(p, h) : spotPos(h, h.spot));
      sayTool(h, e);
      if (live) pushTicker(`${nameOf(p)} 새 직원`, label(e), h.shirt);
    }
    if (e.ev === 'PostToolUseFailure') { rain(h, e); say(h, '앗, 잘 안 됐어요', true); if (live) pushTicker(`${nameOf(p)} 새 직원`, '잘 안 돼서 다시 해 보고 있어요', h.shirt, true, true); }
    if (e.ev === 'PostToolUse') clearSky(h);
    h.last = e.t;
    if (clash) meet(clash);
    return;
  }
  lateNight(p, e.t);
  planBoard(p, e);

  switch (e.ev) {
    case 'UserPromptSubmit':
      p.hand = false; p.idle = false; p.coffeeUntil = 0;
      if (!meeting(p)) { p.spot = home(p); goTo(p, spotPos(p, p.spot)); }
      say(p, p.planning ? '계획부터 세울게요' : '요청 받았어요');
      p.doing = p.planning ? '계획을 세우고 있어요' : '무엇부터 할지 생각하고 있어요';
      bossNote(p, e.t, live);
      break;
    case 'PreToolUse': {
      p.hand = false; p.idle = false; p.coffeeUntil = 0;
      if (!meeting(p)) {
        p.spot = spotOf(e.tool);
        if (p.spot === 'desk') p.spot = home(p);
        goTo(p, spotPos(p, p.spot));
      }
      sayTool(p, e);
      p.doing = label(e);
      if (live) pushTicker(nameOf(p), label(e), p.shirt);
      break;
    }
    case 'PostToolUse':
      p.hand = false;
      clearSky(p);
      break;
    case 'PostToolUseFailure':
      p.hand = false; say(p, '앗, 잘 안 됐어요', true);
      rain(p, e);
      if (live) pushTicker(nameOf(p), '잘 안 돼서 다시 해 보고 있어요', p.shirt, true, true);
      break;
    case 'PreCompact':
      // 서류 파쇄기: 서류 뭉치를 들고 가서 넣고 자리로 돌아온다
      if (p.leaving) break;
      p.hand = false; p.coffeeUntil = 0;
      p.spot = 'shredder'; p.shredUntil = e.t + cfg.shredSeconds * 1000;
      p.compactAt = e.t; p.ctx = Math.round((p.ctx || 0) * 0.15); // 서류 더미가 낮아진다(새 사용량이 올 때까지)
      goTo(p, spotPos(p, 'shredder'));
      say(p, e.kind === 'manual' ? '정리 요청 받았어요' : '정리 중');
      p.doing = '서류를 정리하고 있어요';
      if (live) pushTicker(nameOf(p), '서류를 정리하고 있어요', p.shirt);
      break;
    case 'PermissionRequest':
      p.hand = true; say(p, typeof asking === 'function' && asking(p) ? ASK_TEXT : '이거 해도 될까요?', true);
      if (live) { pushTicker(nameOf(p), '허락을 기다리고 있어요', p.shirt, true); beep('permission'); }
      break;
    case 'Notification':
      if (e.kind === 'idle_prompt') break; // 쉬는 중 알림은 손을 들지 않는다
      p.hand = true; say(p, '확인해 주세요', true);
      if (live) { pushTicker(nameOf(p), '확인을 기다리고 있어요', p.shirt, true); beep('permission'); }
      break;
    case 'Stop':
      p.hand = false; p.idle = true; p.spot = 'coffee';
      p.coffeeUntil = e.t + cfg.coffeeSeconds * 1000;
      goTo(p, spotPos(p, 'coffee')); say(p, '끝! 커피 한 잔', true);
      if (live) { pushTicker(nameOf(p), '일을 끝내고 커피 마시러 가요', p.shirt, true); beep('stop'); }
      break;
    case 'SubagentStart': {
      const h = hire(e, p);
      say(h, '도와주러 왔어요!');
      if (live) pushTicker(nameOf(p), '새 직원이 도와주러 왔어요', p.shirt);
      break;
    }
    case 'SubagentStop': {
      const h = hires.get(e.agent);
      if (h) { h.leaving = true; goTo(h, PLACES.door); say(h, '퇴근!'); }
      break;
    }
    case 'SessionEnd':
      if (live) { leave(p); break; }
      people.delete(e.sid); // 되감을 때는 바로 지운다
      releaseIslands();
      for (const [id, h] of hires) if (h.owner === e.sid) hires.delete(id);
      break;
  }
  if (clash) meet(clash);
}

// 먹구름: 연달아 실패할수록 커진다(최대 3단계). 성공하면 한 단계씩 작아진다.
function rain(w, e) {
  w.rainLevel = Math.min(3, (w.rainLevel || 0) + 1);
  w.rainUntil = e.t + cfg.rainSeconds * 1000;
  w.sadAt = e.t; // 고양이가 곁에 와서 앉는다(cat.js)
}
function clearSky(w) {
  w.sadAt = 0;
  w.rainLevel = Math.max(0, (w.rainLevel || 0) - 1);
  if (!w.rainLevel) w.rainUntil = 0;
}

// ───────── 회의실과 충돌 번개 ─────────
// 서로 다른 세션이 같은 폴더의 같은 파일을 conflictSeconds 안에 고치면 충돌.
// 새 직원이 고친 것은 데려온 세션 몫이다. 같은 충돌은 conflictSeconds 동안 한 번만 보여 준다.
const edits = new Map(); // 폴더|파일 → Map(sid → 마지막으로 고친 때)
const shownConflicts = new Map(); // 폴더|파일 → 보여 준 때
const bolts = []; // 머리 사이 번개
const BOLT_MS = 1200;
const RUG = { x: 160, y: 90 }; // 복도 가운데가 회의하는 자리

function checkConflict(p, e, live) {
  const key = `${e.proj}|${e.target}`;
  const win = (cfg.conflictSeconds ?? 120) * 1000;
  const who = edits.get(key) || new Map();
  for (const [sid, at] of who) if (e.t - at > win || !people.has(sid)) who.delete(sid);
  who.set(p.sid, e.t);
  edits.set(key, who);
  if (who.size < 2 || !live) return null;
  if (e.t - (shownConflicts.get(key) || 0) < win) return null;
  shownConflicts.set(key, e.t);
  const group = [...who.keys()].map((sid) => people.get(sid)).filter((w) => w && !w.leaving);
  return group.length < 2 ? null : group; // 걸어가는 건 이 이벤트의 자리 옮기기 뒤에(meet)
}

// 회의 중에는 도구를 써도 회의 자리를 떠나지 않는다(meetingSeconds 동안)
function meeting(p) { return p.spot === 'meeting' && p.meetUntil > now(); }

function meet(group) {
  const t = now();
  bolts.push({ group, at: t });
  group.forEach((w, i) => {
    say(w, '우리 같은 걸 고치고 있어요!', true);
    w.doing = '같은 걸 고쳐서 회의하고 있어요';
    if (w.hand) return; // 손 들고 기다리는 직원은 자리를 지킨다(번개만)
    w.spot = 'meeting'; w.coffeeUntil = 0; w.shredUntil = 0;
    w.meetUntil = t + (cfg.meetingSeconds ?? 8) * 1000;
    const x = RUG.x + Math.round((i - (group.length - 1) / 2) * 14);
    w.path = []; goTo(w, { x, y: RUG.y });
  });
  pushTicker(group.map(nameOf).join(', '), '같은 걸 고쳐서 회의하고 있어요', C.warn, true, 'warn');
  beep('conflict');
}

function drawBolts(t) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    const b = bolts[i], age = t - b.at;
    if (age > BOLT_MS) { bolts.splice(i, 1); continue; }
    if (Math.floor(age / 150) % 2) continue; // 두세 번 깜빡
    const heads = b.group.map((w) => ({ x: w.x, y: w.y - 24 }));
    for (let k = 0; k + 1 < heads.length; k++) zigzag(heads[k], heads[k + 1], t);
  }
}
function zigzag(a, b, t) {
  const n = 5;
  let prev = a;
  for (let j = 1; j <= n; j++) {
    const k = j / n;
    const pt = j === n ? b : { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k - 6 + (j % 2 ? -3 : 3) };
    const steps = Math.max(1, Math.ceil(Math.hypot(pt.x - prev.x, pt.y - prev.y)));
    for (let s = 0; s <= steps; s++) rect(prev.x + (pt.x - prev.x) * s / steps, prev.y + (pt.y - prev.y) * s / steps, 1, 1, C.hand);
    prev = pt;
  }
}

// ───────── 계획 화이트보드 ─────────
// 계획 모드(permission_mode가 plan)인 직원은 책상 대신 화이트보드 앞에 선다.
// 할 일 도구를 쓰면 보드에 체크 칸이 생기고, 끝난 칸에 체크가 들어간다. 할 일 글자는 쓰지 않는다.
let boardOwner = null; // 보드에 칸을 띄운 직원 sid
function home(p) { return p.planning ? 'board' : 'desk'; }
function planBoard(p, e) {
  if (e.mode) p.planning = e.mode === 'plan';
  if (e.ev === 'PostToolUse' && e.tool === 'ExitPlanMode') p.planning = false;
  if (e.ev !== 'PostToolUse') return;
  const before = `${p.todoDone}/${p.todoAll}`;
  if (e.todoAll !== undefined) { // TodoWrite: 목록 전체가 온다
    p.todoAll = e.todoAll; p.todoDone = e.todoDone || 0; p.todoIds = new Set();
  } else if (e.todo) { // TaskCreate, TaskUpdate: 하나씩 온다
    p.todoAll = p.todoAll || 0; p.todoDone = p.todoDone || 0; p.todoIds = p.todoIds || new Set();
    const id = String(e.todoId || '');
    if (e.todo === 'add') p.todoAll++;
    else if (e.todo === 'completed' && !p.todoIds.has(id)) { p.todoIds.add(id); p.todoDone++; }
    else if (e.todo === 'deleted') { p.todoAll = Math.max(0, p.todoAll - 1); if (p.todoIds.delete(id)) p.todoDone--; }
    else if (p.todoIds.delete(id)) p.todoDone--; // 다시 진행 중으로
  } else return;
  p.todoDone = Math.min(p.todoDone, p.todoAll);
  if (`${p.todoDone}/${p.todoAll}` !== before) boardOwner = p.sid;
}

const BOARD_BOXES = 8;
function drawBoard(t) {
  drawBoardStand(); // room.js
  const owner = people.get(boardOwner);
  if (owner && owner.todoAll) {
    rect(240, 31, 20, 2, owner.shirt); // 누구 목록인지(셔츠 색 띠)
    const n = Math.min(BOARD_BOXES, owner.todoAll);
    for (let i = 0; i < n; i++) {
      const bx = 242 + (i % 2) * 9, by = 35 + Math.floor(i / 2) * 4;
      rect(bx, by, 3, 3, C.boardInk);
      rect(bx + 1, by + 1, 1, 1, C.board);
      if (i < owner.todoDone) { rect(bx + 1, by + 1, 1, 1, C.check); rect(bx + 2, by, 1, 1, C.check); }
      rect(bx + 4, by + 1, 3, 1, C.boardLine); // 글자 대신 줄
    }
    if (owner.todoAll > BOARD_BOXES) rect(258, 47, 1, 1, C.boardInk); // 더 있음
  }
  // 계획 중인 직원이 보드 앞에 서 있으면 펜으로 끄적인다
  const writing = [...people.values()].some((p) => p.spot === 'board' && !p.moving);
  if (writing) for (let i = 0; i < 3; i++) rect(250 + ((Math.floor(t / 200) + i * 3) % 8), 44 + i, 2, 1, C.boardInk);
}

// ───────── 컨텍스트 서류 더미 ─────────
// 대화 기록의 마지막 응답 사용량(입력 토큰 합)을 contextLimit에 견줘 4단계로 쌓는다. 거의 차면 빨갛게 깜빡인다.
const PILE_LEVELS = 4;
function ctxRatio(p) { return Math.min(1, (p.ctx || 0) / (cfg.contextLimit || 1000000)); }
function drawPile(d, p, t) {
  const r = ctxRatio(p);
  if (!r) return;
  const level = Math.min(PILE_LEVELS, Math.ceil(r * PILE_LEVELS));
  const full = r >= (cfg.contextFull ?? 0.9);
  const hot = full && Math.floor(t / 400) % 2;
  for (let k = 0; k < level; k++) {
    rect(d.x + 4 + (k % 2), d.y - 2 - k * 2, 6, 2, hot ? C.bad : C.paper);
    rect(d.x + 4 + (k % 2), d.y - 1 - k * 2, 6, 1, hot ? C.ramen : C.dim);
  }
}
function applyUsage(map) {
  for (const [id, u] of Object.entries(map || {})) {
    const p = people.get(id);
    if (p && u && u.at >= (p.compactAt || 0)) p.ctx = u.tokens; // 압축 전 기록은 무시
  }
}

// ───────── 사장님 쪽지 ─────────
// 프롬프트가 오면 문 아래 틈에서 접힌 쪽지가 날아와 책상에 떨어진다. 내용은 보여 주지도 남기지도 않는다.
const NOTE_MS = 900;
const flyers = []; // 날아가는 쪽지
function dayOf(t) { return new Date(t).toDateString(); }
function bossNote(p, t, live) {
  if (p.noteDay !== dayOf(t)) { p.noteDay = dayOf(t); p.notes = 0; }
  if (!live || p.desk === null) { p.notes++; return; }
  const d = DESKS[p.desk];
  flyers.push({ p, x0: PLACES.door.x, y0: 64, x1: d.x + 47, y1: d.y - 1, at: now() });
}
function drawFlyers(t) {
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i], k = (t - f.at) / NOTE_MS;
    if (k >= 1) { flyers.splice(i, 1); f.p.notes++; f.p.noteAt = t; continue; }
    const x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k - Math.sin(k * Math.PI) * 14;
    rect(x - 2, y - 1, 4, 3, C.paper);
    rect(x - 2, y, 4, 1, C.dim);
  }
}

// ───────── 야근 컵라면 ─────────
// lateHour가 지나 일한 직원 책상에 컵라면, deepLateHour가 지나면 피곤한 얼굴. 아침(skyHours.dawn)에 치운다.
function hourOf(t) { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; }
function between(h, a, b) { return a <= b ? h >= a && h < b : h >= a || h < b; }
function dawnHour() { return (cfg.skyHours || {}).dawn ?? 6; }
function lateNight(p, t) {
  const h = hourOf(t);
  if (between(h, cfg.lateHour ?? 22, dawnHour())) p.ramen = true;
  if (between(h, cfg.deepLateHour ?? 2, dawnHour())) p.tired = true;
}
function morning(p) {
  if (!between(hourOf(now()), cfg.lateHour ?? 22, dawnHour())) p.ramen = p.tired = false;
}

// 퇴근: 자리를 비우고 손을 흔든 뒤 문으로 걸어 나간다(tick이 문에 닿으면 지운다).
const WAVE_MS = 1500;
function leave(p) {
  if (typeof keyLeave === 'function') keyLeave(p); // 열쇠를 가진 채 퇴근하면 책상에 인계 상자(keys.js)
  Object.assign(p, { leaving: true, out: false, hand: false, idle: true, coffeeUntil: 0, spot: 'leave', desk: null, path: [], waveUntil: now() + WAVE_MS });
  releaseIslands();
  say(p, '퇴근! 내일 봐요');
  pushTicker(nameOf(p), '퇴근했어요', p.shirt);
  for (const h of hires.values()) if (h.owner === p.sid && !h.leaving) { h.leaving = true; goTo(h, PLACES.door); }
}

function besideDesk(p, h) { const s = deskSeat(p); return { x: s.x + 16 + (hash(h.id) % 2) * 8, y: s.y + 6 }; }

function hire(e, p) {
  let h = hires.get(e.agent);
  if (!h) {
    h = Object.assign(makeWalker(e.agent, PLACES.door.x, PLACES.door.y), { id: e.agent, owner: p.sid, small: true, last: e.t, spot: 'desk' });
    hires.set(e.agent, h);
    goTo(h, besideDesk(p, h));
  }
  if (e.agentType) h.agentType = e.agentType; // 직무 모자 색
  return h;
}

// ───────── 움직임 ─────────
function step(w, dt) {
  if (!w.path.length) { w.moving = false; return; }
  const t = w.path[0];
  const dx = t.x - w.x, dy = t.y - w.y, dist = Math.hypot(dx, dy);
  const move = SPEED * dt;
  if (dist <= move) { w.x = t.x; w.y = t.y; w.path.shift(); }
  else { w.x += (dx / dist) * move; w.y += (dy / dist) * move; }
  w.moving = true;
}

function tick(dt) {
  const t = now();
  const cutoff = t - cfg.recentMinutes * 60000;
  for (const p of people.values()) {
    if (p.last < cutoff) { people.delete(p.sid); releaseIslands(); continue; }
    if (p.coffeeUntil && t > p.coffeeUntil) { p.coffeeUntil = 0; p.spot = 'desk'; goTo(p, deskSeat(p)); }
    if (p.shredUntil && t > p.shredUntil) { p.shredUntil = 0; if (!p.leaving) { p.spot = home(p); goTo(p, spotPos(p, p.spot)); } }
    if (p.rainUntil && t > p.rainUntil) { p.rainUntil = 0; p.rainLevel = 0; }
    if (p.ramen || p.tired) morning(p);
    if (p.meetUntil && t > p.meetUntil) { p.meetUntil = 0; if (p.spot === 'meeting') { p.spot = home(p); goTo(p, spotPos(p, p.spot)); } }
    if (p.leaving && !p.out && t > p.waveUntil) { p.out = true; goTo(p, PLACES.door); }
    step(p, dt);
    if (p.out && !p.path.length) { people.delete(p.sid); continue; }
  }
  if (typeof tickPeers === 'function') tickPeers(dt);
  for (const [id, h] of hires) {
    if (h.rainUntil && t > h.rainUntil) { h.rainUntil = 0; h.rainLevel = 0; }
    step(h, dt);
    const gone = (h.leaving && !h.path.length) || !people.has(h.owner) || t - h.last > cfg.newHireSeconds * 1000;
    if (gone) hires.delete(id);
  }
}

// ───────── 그리기 ─────────

// 밤에는 사람이 앉은 책상의 모니터 빛이 바닥에 살짝 번진다.
function drawNightGlow(seated) {
  if (skyPhase() !== 'night') return;
  ctx.save();
  for (const p of people.values()) {
    if (p.desk === null || !seated(p)) continue;
    drawDeskGlow(DESKS[p.desk]);
  }
  ctx.restore();
}

// 교재 독서대(책장 오른쪽 바닥). 사람 앞에 서므로 y 순서에 맞춰 그린다.
function drawLectern(t) {
  const reading = [...people.values(), ...hires.values()].some((w) => w.spot === 'lectern' && !w.moving);
  drawLecternStand(t, reading); // room.js
}

function drawDesk(i, owner, t) {
  const d = DESKS[i];
  // 의자 등받이는 사람 뒤라 먼저 그린다(drawSeatBack)
  drawDeskBase(i, owner && owner.spot === 'desk' && !owner.moving && !owner.idle, owner ? owner.shirt : null, t);
  if (!owner) return;
  // 오늘 받은 쪽지(최대 5장)
  for (let k = 0; k < Math.min(5, owner.notes || 0); k++) rect(d.x + 47 + (k % 2), d.y - 1 - k, 4, 1, k % 2 ? C.dim : C.paper);
  // 야근 컵라면과 김
  drawPile(d, owner, t);
  if (owner.ramen) {
    rect(d.x + 12, d.y - 4, 5, 4, C.paper); rect(d.x + 12, d.y - 3, 5, 1, C.ramen);
    for (let k = 0; k < 2; k++) rect(d.x + 13 + k * 2 + Math.sin(t / 250 + k), d.y - 6 - k * 2 - ((t / 180) % 3), 1, 2, C.cloud);
  }
  owner.tagBox = drawNameTag(i, typeof honored === 'function' ? honored(owner, nameOf(owner), 11) : nameOf(owner), owner.dept ? owner.dept.color : null, owner.hand);
}

// 부서 구역: 같은 부서가 붙은 섬끼리 깔개 하나, 팻말 하나로 묶는다.
function deptColor(name) {
  if (name === '동료') return cfg.share.peerColor;
  const d = cfg.departments.find((x) => x.name === name);
  return d ? d.color : C.common;
}

function drawZones() {
  for (let i = 0; i < ISLANDS.length; i++) {
    const owner = islandOwner[i];
    if (!owner) continue;
    let j = i;
    while (j + 1 < ISLANDS.length && islandOwner[j + 1] === owner) j++;
    const x0 = DESKS[ISLANDS[i][0]].x + 1, x1 = DESKS[ISLANDS[j][0]].x + 55;
    const color = deptColor(owner);
    // 한 줄만 보이면 깔개도 그 줄까지만
    const row = (r) => ISLANDS.slice(i, j + 1).some((ks) => deskShown(ks[r]));
    const y0 = row(0) ? 92 : 134, y1 = row(1) ? 170 : 128;
    drawMat(x0, y0, x1, y1, color, owner === '공용' ? hostSign : owner); // room.js
    i = j;
  }
}

function drawTicker() {
  drawNews(ticker, people.size ? '직원들이 하는 일이 여기에 나와요' : '지금은 조용해요'); // room.js
}

function draw() {
  if (stripOn()) return drawStrip(); // 띠 모드(strip.js)
  const t = now();
  ctx.setTransform(D, 0, 0, D, 0, 0);
  ctx.imageSmoothingEnabled = false;
  drawRoom(t, [...people.values()], [...hires.values()]);
  drawBoard(t);
  drawDexBoard(t);
  if (typeof drawAwards === 'function') drawAwards();
  drawTouches(t); // 눌러 본 물건의 반응(room.js)
  drawZones();
  if (typeof peers !== 'undefined') drawGuestMats([...lent.values()]);
  const seat = (p) => { const s = deskSeat(p); return !p.moving && p.spot === 'desk' && Math.abs(p.x - s.x) < 1 && Math.abs(p.y - s.y) < 1; };
  drawNightGlow(seat);

  const peerList = typeof peers === 'undefined' ? [] : [...peers.values(), ...(player ? [player] : [])];
  const owners = new Map([...people.values(), ...peerList, ...lentAway()].map((p) => [p.desk, p]));
  // y 순서대로 그려서 앞뒤가 맞게 한다.
  const items = [];
  DESKS.forEach((d, i) => {
    if (!deskShown(i)) return;
    items.push({ y: d.y - 8, f: () => drawSeatBack(i) });
    items.push({ y: d.y + 1, f: () => drawDesk(i, owners.get(i), t) });
  });
  for (const p of people.values()) items.push({ y: p.y, f: () => drawWalker(p, t, seat(p)) });
  for (const h of hires.values()) items.push({ y: h.y, f: () => drawWalker(h, t, false) });
  if (typeof peerItems === 'function') items.push(...peerItems(t));
  items.push({ y: 84, f: () => drawLectern(t) }, { y: LP.y, f: () => drawLp(t) }, { y: FORTUNE_BOX.y, f: () => drawFortuneBox(t) }, { y: TOY_BOX.y, f: () => drawToyBox(t) }, { y: TOSS_BIN.y, f: drawTossBin }, { y: TV.y, f: () => drawTv(t, peerList.some((p) => p.guest && p.roam && p.roam.act === 'game')) });
  items.push(...cats.map(catItem), ...catThings()); // 고양이와 밥그릇(cat.js)
  items.sort((a, b) => a.y - b.y).forEach((it) => it.f());
  if (typeof drawPeerMarks === 'function') drawPeerMarks(t);
  if (typeof drawKeys === 'function') drawKeys(t);
  drawFlyers(t);
  drawTossFlying(t);
  drawBolts(t);
  if (typeof drawPlanes === 'function') drawPlanes(t);
  for (const w of [...people.values(), ...hires.values(), ...peerList]) drawBubble(w, t);
  drawToys(t, (who) => who);
  if (typeof drawTalk === 'function') drawTalk(t);
  if (typeof drawPranks === 'function') drawPranks(t);
  if (typeof drawGuests === 'function') drawGuests(t);
  drawTouchWords(t);
  drawTankView(t); // 어항 가까이 보기(petcare.js)
  drawCatPlay(t);
  drawTicker();

  showWaiting();
}

// ───────── 데모(가짜 이벤트) ─────────
function demoFeed() {
  const projs = ['개발 화면', '기획', '개발 서버', '마케팅', '개발 검사']; // 개발이 섬을 넘친다
  const sids = projs.map((p, i) => `demo-${i}`);
  const repos = ['shop-web', 'lab', 'shop-web', 'ads', 'design']; // 개발 화면과 개발 서버은 같은 폴더(충돌 보기)
  // 편집 열쇠: 개발 화면이 먼저 고치고, 개발 서버이 열쇠 없이 같은 저장소를 고치고, 개발 화면 커밋으로 반납, 기획는 고치다 끝나 인계 상자(keys.js)
  const key = (ms, i, ev, tool, target, extra) => setTimeout(() => feed({ t: now(), sid: sids[i], proj: projs[i], ev, tool, target, ...extra }), ms);
  key(3000, 0, 'PreToolUse', 'Edit', 'cart.ts', { repo: 'shop-web' });
  key(9000, 2, 'PreToolUse', 'Write', 'pay.ts', { repo: 'shop-web' });
  key(14000, 1, 'PreToolUse', 'Edit', 'model.py', { repo: 'lab' });
  key(16000, 0, 'PostToolUse', 'Bash', 'git commit -m …', { repo: 'shop-web', git: 'commit' });
  key(19000, 1, 'SessionEnd', '', '');
  // 세션끼리: 기획가 개발 화면에게 쪽지, 개발 서버이 채용 공고를 내고 새 세션이 들어온다(planes.js)
  const once = (ms, e) => setTimeout(() => feed({ t: now(), target: '', tool: '', ...e }), ms);
  once(6000, { sid: sids[1], proj: projs[1], ev: 'PreToolUse', tool: 'SendMessage', target: 'local_demo' });
  once(7500, { sid: sids[0], proj: projs[0], ev: 'UserPromptSubmit', msgFrom: projs[1] });
  once(12000, { sid: sids[2], proj: projs[2], ev: 'PreToolUse', tool: 'mcp__ccd_session__start_session', target: '개발 검수' });
  once(17000, { sid: 'demo-new', proj: '개발 검수', ev: 'PreToolUse', tool: 'Read', target: 'README.md' });
  once(22000, { sid: sids[3], proj: projs[3], ev: 'PreToolUse', tool: 'SendMessage', target: 'local_gone' }); // 받는 쪽이 없으면 창밖으로
  const steps = [
    ['UserPromptSubmit', ''], ['PreToolUse', 'Grep', 'useState'], ['PreToolUse', 'Read', 'App.tsx'],
    ['PreToolUse', 'Edit', 'App.tsx'], ['PreToolUse', 'Bash', 'npm test'], ['PostToolUseFailure', 'Bash', 'npm test'],
    ['PreToolUse', 'Bash', 'npm test'], ['PostToolUseFailure', 'Bash', 'npm test'], ['PreCompact', '', 'auto'], ['PermissionRequest', 'Bash'],
    ['PreToolUse', 'Bash', 'git status'], ['PreToolUse', 'mcp__github__list_issues', 'list_issues'], ['PreToolUse', 'Skill', 'pdf'],
    ['PreToolUse', 'Agent', '버그 원인 찾기'], ['SubagentStart', 'Explore', '', 'a'],
    ['PreToolUse', 'Glob', '**/*.css', 'a'], ['PreToolUse', 'Skill', 'xlsx', 'a'], ['PreToolUse', 'Read', 'theme.css', 'a'], ['SubagentStop', '', '', 'a'],
    ['UserPromptSubmit', '', '', '', 'plan'], ['PreToolUse', 'Read', 'plan.md', '', 'plan'],
    ['PostToolUse', 'TaskCreate', '', '', 'plan', 'add'], ['PostToolUse', 'TaskCreate', '', '', 'plan', 'add'], ['PostToolUse', 'TaskCreate', '', '', 'plan', 'add'],
    ['PostToolUse', 'ExitPlanMode', '', '', 'default'], ['PostToolUse', 'TaskUpdate', '', '', 'default', 'completed'],
    ['PostToolUse', 'TaskUpdate', '', '', 'default', 'completed'],
    ['PreToolUse', 'Agent', '계획 세우기'], ['SubagentStart', 'Plan', '', 'b'],
    ['PreToolUse', 'mcp__notion__search', 'search', 'b'], ['SubagentStop', '', '', 'b'],
    ['PreToolUse', 'Write', 'README.md'], ['Stop'], ['SessionEnd'],
  ];
  const pos = [0, 4, 2, 12, 16]; // 개발 서버이 곧 App.tsx를 같이 고친다
  let n = 0;
  setInterval(() => {
    const i = n++ % sids.length;
    const s = steps[pos[i]++ % steps.length];
    const e = { t: now(), sid: sids[i], proj: repos[i], ev: s[0], tool: s[1] || '', target: s[2] || '' };
    const known = people.get(sids[i]);
    if (!known) person(e).title = projs[i]; // 데모 이름(부서)
    if (s[0] === 'PreCompact') { e.kind = s[2]; e.target = ''; }
    if (s[0] === 'SubagentStart') { e.agentType = s[1]; e.tool = ''; }
    if (s[3]) e.agent = `${sids[i]}-${s[3] === true ? 'a' : s[3]}`; // 새 직원 a, b
    if (s[4]) e.mode = s[4]; // 계획 모드
    if (s[5]) { e.todo = s[5]; e.todoId = String(pos[i]); } // 할 일 칸
    if (s[0] === 'PostToolUse' && s[1].startsWith('Task')) { apply({ ...e, ev: 'PreToolUse' }, true); } // 보드로 걸어간다
    demoDex(e);
    if (typeof demoLog !== 'undefined') demoLog.push(e); // 데모 기록은 이 창 안의 가짜 기록으로
    feed(e);
    const dp = people.get(e.sid); // 데모: 도구를 쓸수록 서류가 쌓인다
    if (dp && e.ev === 'PreToolUse' && !e.agent) dp.ctx = Math.min(cfg.contextLimit, (dp.ctx || 0) + cfg.contextLimit * 0.09);
    if (e.ev === 'PermissionRequest' && typeof showApproval === 'function') {
      const id = `demo-${n}`; // 데모 카드: 누르면 아무 데도 가지 않는다
      showApproval({ id, sid: e.sid, proj: e.proj });
      setTimeout(() => dropApproval(id), 5000);
    }
  }, 1100);
}

// ───────── 세션 이름 ─────────
// 이름을 받아 오고, 아직 자리가 없는 직원은 그 이름의 부서 자리에 앉힌다.
async function refreshTitles() {
  const ids = [...people.keys()];
  const [t, u] = await Promise.all([window.office.titles(ids), window.office.usage(ids)]);
  applyUsage(u);
  for (const [id, title] of Object.entries(t)) {
    const p = people.get(id);
    if (!p) continue;
    if (title) p.title = title;
    if (p.desk === null && !p.leaving) {
      seat(p);
      if (p.spot === 'desk' && !p.coffeeUntil) { p.path = []; goTo(p, deskSeat(p)); }
    }
  }
}
let titlesSoon = null;
function scheduleTitles() {
  if (!titlesSoon) titlesSoon = setTimeout(() => { titlesSoon = null; refreshTitles(); }, 50);
}

// 되감은 뒤에는 바로 제자리에 둔다(켤 때).
function snapAll() {
  for (const w of [...people.values(), ...hires.values()]) {
    const end = w.path[w.path.length - 1]; if (end) { w.x = end.x; w.y = end.y; w.path = []; }
    w.bubbleAt = Math.min(w.bubbleAt, now() - BUBBLE_MS + 3000);
  }
}

// ───────── 창 크기에 맞추기 ─────────
// 화면 전체는 z배(글자, 카드), 방 그림은 k배. 그림판은 그 배율로 새로 그려 선명하게 한다.
function fitRoom({ k, z, dpr }) {
  S = k / z;
  const px = k * dpr, sharp = Math.abs(px - Math.round(px)) < 0.01;
  D = sharp ? Math.round(px) : Math.ceil(px); // 딱 안 떨어지면 조금 크게 그려서 부드럽게 줄인다(픽셀이 들쭉날쭉하지 않게)
  cv.width = LW * D; cv.height = LH * D;
  cv.style.width = `${LW * S}px`; cv.style.height = `${LH * S}px`;
  cv.style.imageRendering = sharp ? '' : 'auto';
  document.documentElement.style.setProperty('--bar', `${14 * S}px`);
}
// 가장자리와 모서리를 끌면 크기가 바뀐다(main.cjs). 모서리를 두 번 누르면 처음 크기로
for (const g of document.querySelectorAll('.grip')) {
  const send = (what) => window.office.winSize(what, g.dataset.e);
  g.addEventListener('pointerdown', (ev) => { if (ev.button === 0) { g.setPointerCapture(ev.pointerId); send('start'); } });
  g.addEventListener('pointermove', (ev) => { if (g.hasPointerCapture(ev.pointerId)) send('move'); });
  g.addEventListener('lostpointercapture', () => send('end'));
  g.addEventListener('dblclick', () => { if (g.dataset.e.length === 2) send('reset'); });
}

// ───────── 시작 ─────────
(async () => {
  const init = await window.office.init();
  cfg = init.config; S = cfg.scale; D = S; useTheme(cfg.theme);
  window.officeDemo = init.demo;
  // 뒤에 붙는 스크립트(dex.js 등)가 다 읽힌 뒤에 부른다
  if (document.readyState === 'loading') await new Promise((r) => document.addEventListener('DOMContentLoaded', r));
  await loadDex();
  fitRoom(init.zoom);
  if (stripMsg) setStrip(stripMsg); // 띠 모드로 켜졌으면 그림판을 띠 크기로(strip.js)
  document.getElementById('close').onclick = () => window.office.close();
  document.getElementById('minBtn').onclick = () => window.office.winMin();
  const hideKey = (cfg.window && cfg.window.hideKey) || '';
  if (hideKey) document.getElementById('minBtn').title = `작게 내리기(숨기기는 ${hideKey})`;
  window.hiddenByKey = Boolean(init.hidden); // 새 버전 반영으로 다시 읽어도 숨김 상태를 이어 간다
  window.office.onHiddenByKey((on) => { window.hiddenByKey = on; });
  const bigBtn = document.getElementById('bigBtn');
  bigBtn.onclick = () => window.office.winBig();
  window.office.onZoom((m) => {
    if (stripOn()) return;
    const { big } = m;
    fitRoom(m);
    bigBtn.textContent = big ? '❐' : '□';
    bigBtn.title = big ? '원래 크기로' : '크게 보기';
    bigBtn.classList.toggle('on', big);
    if (typeof draw === 'function') draw();
  });
  // 자동 띄우기: 켜고 끄기(기억함), ×에 쉬는 시간 안내
  const autoBtn = document.getElementById('autoBtn');
  autoBtn.hidden = !cfg.autoLaunch || init.demo;
  let autoOff = (await window.office.launchState()).off;
  const showAuto = () => { autoBtn.classList.toggle('on', !autoOff); autoBtn.title = autoOff ? '자동 띄우기가 꺼져 있어요(누르면 켜기)' : '세션이 시작되면 이 창을 자동으로 띄워요(누르면 끄기)'; };
  showAuto();
  autoBtn.onclick = () => { autoOff = !autoOff; window.office.launchOff(autoOff); showAuto(); };
  if (cfg.autoLaunch && !init.demo) document.getElementById('close').title = `닫으면 ${cfg.autoLaunchPauseMinutes}분 동안 자동으로 안 떠요`;
  const renewBtn = document.getElementById('renewBtn');
  renewBtn.onclick = () => { renewBtn.classList.add('busy'); renewBtn.disabled = true; toastNote('새 버전을 받고 있어요'); window.office.renew(); };
  const showFresh = () => { renewBtn.classList.add('fresh'); renewBtn.title = '새 버전이 있어요. 누르면 다시 켜요(공유는 잠깐 꺼졌다 켜져요)'; }; // 공유 중에는 스스로 다시 켜지 않는다(main.cjs)
  window.office.onFresh(() => { showFresh(); toastNote('새 버전이 있어요. 편할 때 ↻를 눌러 주세요'); });
  if (init.fresh) showFresh();
  localStorage.removeItem('desks'); // 예전 「책상」 단추가 기억하던 수
  setNames(await window.office.names()); // 직접 붙인 이름을 먼저 알아야 부서 자리가 맞다
  for (const e of init.events) apply(e, false);
  await refreshTitles(); // 이름을 안 뒤 부서 자리에 앉힌다
  for (const h of hires.values()) { const p = people.get(h.owner); if (p && h.spot === 'desk') { h.path = []; goTo(h, besideDesk(p, h)); } }
  snapAll();
  if (init.demo) demoFeed();
  for (const r of init.approvals || []) showApproval(r);
  if (init.hideKeyFail) {
    const toast = document.getElementById('toast');
    toast.textContent = `숨기기 단축키 ${cfg.window.hideKey}를 쓸 수 없어요(config window.hideKey)`;
    setTimeout(() => { toast.textContent = ''; }, 6000);
  }
  if (init.updated) {
    const toast = document.getElementById('toast');
    toast.textContent = init.updated === 'restart' ? '새 버전으로 다시 켰어요' : init.updated === 'stale' ? '새 버전을 못 받아서 그대로 다시 켰어요' : '새 버전 반영';
    setTimeout(() => { toast.textContent = ''; }, 2500);
  } else if (init.auto) {
    const toast = document.getElementById('toast');
    toast.textContent = '출근!'; // 세션이 시작돼서 자동으로 떴다
    setTimeout(() => { toast.textContent = ''; }, 2500);
  }
  setInterval(refreshTitles, 3000);
  setInterval(async () => {
    for (const e of await window.office.poll()) feed(e);
  }, cfg.pollMs);
  let prev = Date.now();
  const loop = () => {
    const r = Date.now();
    tick(Math.min(0.1, (r - prev) / 1000));
    prev = r; draw(); requestAnimationFrame(loop);
  };
  loop();
})();
