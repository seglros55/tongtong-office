// 편집 열쇠와 인계 상자: 「지금 이 저장소를 누가 고치는 중이지?」를 보여 준다. 막지는 않는다.
// 기록의 repo(고친 파일의 저장소 이름)와 git: 'commit'(성공한 커밋)만 쓴다.
'use strict';

const KEY_FLY_MS = 650;
const KEY_EDIT = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const keys = new Map(); // 저장소 이름 → { repo, holder, lastEdit, files, box, slot, pos }
const keyWarned = new Map(); // 저장소|sid → 경고한 때

function keyColor(repo) {
  return (cfg.keyRepoColors || {})[repo] || SHIRTS[hash(repo) % SHIRTS.length];
}

function keyOf(repo) {
  let k = keys.get(repo);
  if (k) return k;
  // 걸이는 다섯 칸: 가득 차면 아무도 안 쓰는 가장 오래된 열쇠를 뺀다
  const used = new Set([...keys.values()].map((x) => x.slot));
  let slot = [...Array(KEY_SLOTS).keys()].find((i) => !used.has(i));
  if (slot === undefined) {
    const old = [...keys.values()].filter((x) => !x.holder && !x.box).sort((a, b) => a.lastEdit - b.lastEdit)[0];
    if (!old) return null;
    keys.delete(old.repo);
    slot = old.slot;
  }
  k = { repo, holder: null, lastEdit: 0, files: new Set(), box: null, slot, pos: null };
  keys.set(repo, k);
  return k;
}

function holderOf(k) {
  const p = k.holder && people.get(k.holder);
  return p && !p.out ? p : null;
}

function keyEvent(e, live) {
  if (!e.repo) return;
  const p = people.get(e.sid);
  if (e.ev === 'PostToolUse' && e.git === 'commit') {
    const k = keys.get(e.repo);
    if (!k || (!k.holder && !k.box)) return;
    if (live) pushTicker(p ? nameOf(p) : '직원', '일을 저장하고 열쇠를 돌려놨어요', keyColor(e.repo), true);
    Object.assign(k, { holder: null, box: null, files: new Set() });
    return;
  }
  if (e.ev !== 'PreToolUse' || !KEY_EDIT.has(e.tool) || !p) return;
  const k = keyOf(e.repo);
  if (!k) return;
  const h = holderOf(k);
  if (!h || h.leaving) {
    if (k.holder !== e.sid) k.files = new Set();
    k.holder = e.sid; // 마지막 커밋 뒤 처음 고친 직원이 열쇠를 가져간다(새 직원은 주인 것을 같이 쓴다)
  } else if (h.sid !== e.sid) {
    keyWarn(k, p, h, e, live);
    return;
  }
  k.lastEdit = e.t;
  if (e.target) k.files.add(e.target);
}

// 열쇠 없이 같은 저장소를 고치면: 주황 말풍선과 점선, 아래 띠 주황 줄, 경고음
function keyWarn(k, p, h, e, live) {
  const id = `${k.repo}|${p.sid}`;
  if (e.t - (keyWarned.get(id) || 0) < 60000) return;
  keyWarned.set(id, e.t);
  say(p, '다른 직원이 고치는 중이네요', true);
  p.bubbleWarn = true;
  p.keyLineTo = h.sid;
  p.keyLineUntil = now() + 4000;
  if (typeof meeting === 'function' && meeting(p)) return; // 같은 파일이면 회의실이 먼저, 열쇠는 말풍선만
  if (!live) return;
  pushTicker(`${nameOf(h)}, ${nameOf(p)}`, '같은 곳을 같이 고치고 있어요', C.warn, true, 'warn');
  beep('conflict');
}

// 세션이 열쇠를 가진 채 끝나면 책상에 인계 상자
function keyLeave(p) {
  for (const k of keys.values()) {
    if (k.holder !== p.sid) continue;
    k.box = { by: nameOf(p), at: k.lastEdit, files: k.files.size, desk: p.desk };
    k.holder = null;
  }
}

function stale(k, t) { return t - k.lastEdit > cfg.keyStaleMinutes * 60000; }
function boxSpot(box) { const d = DESKS[box.desk]; return { x: d.x + 57, y: d.y + 10 }; }

// 열쇠가 있어야 할 곳: 가진 직원 책상 모서리, 상자 위, 아니면 걸이
function keyTarget(k) {
  const h = holderOf(k);
  if (h) {
    if (h.desk === null) return { x: h.x + 4, y: h.y - 10 };
    const d = DESKS[h.desk];
    return { x: d.x + 50, y: d.y - 1 };
  }
  if (k.box && k.box.desk !== null) { const b = boxSpot(k.box); return { x: b.x + 3, y: b.y - 3 }; }
  return { x: KEY_RACK.x + 2 + k.slot * 4, y: KEY_RACK.y + 3 };
}

// 날아가는 중의 위치(포물선)
function flyAt(pos, t) {
  const a = Math.min(1, (t - pos.at) / KEY_FLY_MS);
  return { x: pos.from.x + (pos.to.x - pos.from.x) * a, y: pos.from.y + (pos.to.y - pos.from.y) * a - Math.sin(a * Math.PI) * 14 };
}
function keyPos(k, t) {
  const to = keyTarget(k);
  if (!k.pos) k.pos = { from: to, to, at: 0 };
  if (k.pos.to.x !== to.x || k.pos.to.y !== to.y) k.pos = { from: flyAt(k.pos, t), to, at: t }; // 자리가 바뀌면 지금 자리에서 다시 날아간다
  return flyAt(k.pos, t);
}

function drawKey(x, y, color, hanging) {
  x = Math.round(x); y = Math.round(y);
  rect(x, y, 3, 3, color); rect(x + 1, y + 1, 1, 1, C.trim); // 머리(구멍)
  if (hanging) { rect(x + 1, y + 3, 1, 4, C.metal); rect(x + 2, y + 5, 1, 1, C.metal); }
  else { rect(x + 3, y + 1, 4, 1, C.metal); rect(x + 5, y + 2, 1, 1, C.metal); }
}

function drawKeys(t) {
  drawKeyRack(); // room.js
  for (const k of keys.values()) {
    const old = (k.holder || k.box) && stale(k, t);
    if (k.box && k.box.desk !== null) {
      const b = boxSpot(k.box);
      rect(b.x, b.y, 10, 7, old ? C.metal : C.cork); rect(b.x, b.y, 10, 1, old ? C.metalDark : C.woodDark);
      rect(b.x + 4, b.y, 2, 7, old ? C.dim : C.paper); // 테이프
    }
    const pos = keyPos(k, t);
    const onRack = !k.holder && !k.box;
    drawKey(pos.x, pos.y, old ? C.metal : keyColor(k.repo), onRack);
  }
  // 열쇠 없이 고치는 직원 → 열쇠 가진 직원: 점선
  for (const p of people.values()) {
    if (!(p.keyLineUntil > t)) continue;
    const h = people.get(p.keyLineTo);
    if (!h) continue;
    for (let a = 0; a <= 1; a += 0.04) {
      if (Math.floor(a * 25 + t / 100) % 2) rect(p.x + (h.x - p.x) * a, p.y - 20 + (h.y - p.y) * a - Math.sin(a * Math.PI) * 8, 1, 1, C.warn);
    }
  }
}

// 상자를 누르면 인계 내용(파일 이름은 보여 주지 않는다)
function boxAt(x, y) {
  for (const k of keys.values()) {
    if (!k.box || k.box.desk === null) continue;
    const b = boxSpot(k.box);
    if (x >= b.x - 1 && x <= b.x + 11 && y >= b.y - 5 && y <= b.y + 8) return k;
  }
  return null;
}
cv.addEventListener('click', (ev) => {
  const k = boxAt(ev.offsetX / S, ev.offsetY / S);
  if (!k) return;
  ev.stopImmediatePropagation();
  const old = stale(k, now());
  const at = new Date(k.box.at);
  document.getElementById('noteFrom').textContent = `${old ? '오래된 인계' : '인계 상자'}: ${k.repo}`;
  document.getElementById('noteText').textContent =
    `${k.box.by}이(가) 커밋하지 않고 남겼어요.\n마지막으로 고친 때 ${at.getHours()}시 ${String(at.getMinutes()).padStart(2, '0')}분, 고친 파일 ${k.box.files}개.\n${old ? '오래돼서 사람이 이미 정리했을 수도 있어요.' : '누군가 이 저장소에서 커밋하면 치워져요.'}`;
  document.getElementById('noteReply').hidden = true; // 인계 상자에는 답장이 없다
  document.getElementById('noteCard').hidden = false;
}, true);
