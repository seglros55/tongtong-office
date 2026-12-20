// 도구 도감: 벽의 코르크 보드와 처음 쓴 도구 반짝이.
'use strict';

let dexEntries = {};
const pinFlash = new Map(); // 칸 이름 → 반짝임이 끝나는 시각
function dexGroup(key) {
  if (key.startsWith('mcp:')) return 'mcp';
  const spot = TOOL_SPOT[key];
  return ['shelf', 'term', 'desk'].includes(spot) ? spot : 'other'; // 교재(Skill) 등은 그 밖
}
function pinColor(key) {
  return { shelf: C.pinShelf, term: C.pinTerm, desk: C.pinDesk, other: C.pinOther, mcp: C.pinMcp }[dexGroup(key)];
}
async function loadDex() {
  if (window.officeDemo) return; // 데모는 메모리에서만 모은다
  const d = await window.office.dex();
  dexEntries = (d && d.entries) || {};
}

// 처음 쓴 도구: 그 직원 머리 위 반짝이, 말풍선, 보드의 새 핀, 아래 띠 노란 줄
function dexCelebrate(e) {
  const p = people.get(e.sid);
  const w = e.agent ? hires.get(e.agent) : p;
  if (w) { w.sparkleUntil = now() + 2500; say(w, '이건 처음 해 봐요!'); }
  if (p) pushTicker(e.agent ? `${nameOf(p)} 새 직원` : nameOf(p), '처음 해 보는 일이에요', p.shirt, false, 'gold');
  pinFlash.set(e.dexNew, now() + 3000);
  loadDex();
}

// 머리 양옆에 번갈아 반짝이는 별 셋(위쪽은 말풍선 자리라 피한다)
function drawSparkle(x, y, t) {
  [[-10, -19], [9, -21], [10, -11]].forEach(([dx, dy], i) => {
    if ((Math.floor(t / 150) + i) % 3 === 0) return;
    rect(x + dx, y + dy - 1, 1, 3, C.hand);
    rect(x + dx - 1, y + dy, 3, 1, C.hand);
  });
}

function drawDexBoard(t) {
  const keys = Object.keys(dexEntries).sort((a, b) => dexEntries[a].first - dexEntries[b].first);
  const slots = cfg.dexBoardSlots;
  const shown = keys.slice(-slots); // 가장 최근에 모은 것들
  drawCork(shown.map((k) => ((pinFlash.get(k) || 0) > t && Math.floor(t / 150) % 2 ? C.hand : pinColor(k)))); // room.js
  if (keys.length > slots) {
    ctx.save();
    ctx.font = `700 5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.bubbleText;
    ctx.fillText(`+${keys.length - slots}`, BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h - 3);
    ctx.restore();
  }
}

// 보드를 누르면 한 장씩 크게 보는 쪽지(room.js의 drawCorkNote). 도구 이름은 쓰지 않고 쉬운 말로 묶는다. 많이 한 일부터
function dexNote(n) {
  const kinds = new Map();
  for (const key of Object.keys(dexEntries)) {
    const it = dexEntries[key], title = plain(key.startsWith('mcp:') ? `mcp__${key.slice(4)}__` : key)[1], k = kinds.get(title);
    if (!k) kinds.set(title, { key, title, first: it.first, by: it.by, count: it.count });
    else { k.count += it.count; if (it.first < k.first) Object.assign(k, { key, first: it.first, by: it.by }); }
  }
  const list = [...kinds.values()].filter((k) => k.title !== plain('')[1]).sort((a, b) => b.count - a.count); // 「그 밖의 일」은 뺀다
  if (!list.length) return null;
  const k = list[n % list.length], d = new Date(k.first);
  const color = { shelf: 'pinShelf', term: 'pinTerm', desk: 'pinDesk', other: 'pinOther', mcp: 'pinMcp' }[dexGroup(k.key)];
  return { color, title: k.title, lines: [`지금까지 ${k.count.toLocaleString()}번`, `${d.getMonth() + 1}월 ${d.getDate()}일에`, `${josa(shortText(k.by || '직원', 12), '이', '가')} 처음 해 봤어요`] };
}

// 데모: 파일에 쓰지 않고 이 창 안에서만 모은다.
function demoDex(e) {
  if (e.ev !== 'PreToolUse' || !e.tool) return;
  const key = e.tool.startsWith('mcp__') ? `mcp:${e.tool.split('__')[1]}` : e.tool;
  const it = dexEntries[key];
  if (it) { it.count++; return; }
  const p = people.get(e.sid);
  dexEntries[key] = { first: e.t, by: p ? nameOf(p) : e.proj, count: 1 };
  e.dexNew = key;
}
