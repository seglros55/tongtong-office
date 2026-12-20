// 오늘의 직원: 벽 액자 둘. 오늘 기록을 세는 함수와 판을 만들 때 쓰는 작은 도우미(el, spotColor)도 여기 있다.
'use strict';

const demoLog = []; // 데모에서는 파일 대신 이 창 안의 가짜 기록을 센다

function dayKey(d = new Date()) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function spotColor(k) { return { shelf: C.pinShelf, term: C.pinTerm, desk: C.pinDesk, phone: C.pinMcp, lectern: C.pinOther, board: C.cork }[k] || C.pinOther; }

function fmtSpan(ms) {
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m}분`;
  return m % 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${Math.floor(m / 60)}시간`;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

// 오늘 도구를 쓴 자리와 손 든 횟수(동료에게 보내는 운용 카드, share.js). 새 직원이 쓴 도구도 그 세션 몫이다.
function countDay(events) {
  const r = { spots: {}, hands: 0, total: 0 };
  for (const e of events) {
    if (e.ev === 'PermissionRequest') r.hands++;
    if (e.ev !== 'PreToolUse' || !e.tool) continue;
    const spot = spotOf(e.tool);
    r.total++; r.spots[spot] = (r.spots[spot] || 0) + 1;
  }
  return r;
}

// ---- 오늘의 직원(12단계): 벽 액자 둘, 가장 오래 일한 직원과 가장 다양하게 쓴 직원 ----
let shownAwards = null; // { label: '오늘' | '어제', long, varied }

// 직원별로 일한 시간(첫 기록부터 마지막까지)과 서로 다른 도구 수를 세어 1등을 고른다
function dayAwards(events, names) {
  const per = new Map();
  for (const e of events) {
    let a = per.get(e.sid);
    if (!a) per.set(e.sid, (a = { sid: e.sid, name: names[e.sid] || e.proj || '세션', first: e.t, last: e.t, tools: new Set() }));
    a.first = Math.min(a.first, e.t); a.last = Math.max(a.last, e.t);
    if (e.ev === 'PreToolUse' && e.tool) a.tools.add(plain(e.tool)[1]);
  }
  const all = [...per.values()];
  const best = (score) => {
    const top = all.filter((a) => score(a) > 0).sort((a, b) => score(b) - score(a) || a.first - b.first)[0];
    return top ? { sid: top.sid, name: top.name, value: score(top) } : null;
  };
  return { long: best((a) => a.last - a.first), varied: best((a) => a.tools.size) };
}

async function refreshAwards() {
  let data;
  if (window.officeDemo) {
    const names = {};
    for (const e of demoLog) { const p = people.get(e.sid); names[e.sid] = p ? nameOf(p) : e.proj; }
    data = { events: demoLog, names };
  } else {
    data = await window.office.today();
  }
  const today = dayAwards(data.events, data.names);
  if (!window.officeDemo) await window.office.award(dayKey(), today); // 자정이 지나면 이 날 기록이 확정된다
  // 정오 전에는 어제 수상자, 정오부터는 오늘 지금까지의 1등
  const past = window.officeDemo ? {} : await window.office.awards();
  const yesterday = past[dayKey(new Date(Date.now() - 86400000))];
  shownAwards = new Date().getHours() < cfg.awardNoonHour && yesterday && (yesterday.long || yesterday.varied)
    ? { label: '어제', ...yesterday } : { label: '오늘', ...today };
}

function startAwards() {
  if (typeof cfg === 'undefined' || !cfg || typeof window.officeDemo === 'undefined') return setTimeout(startAwards, 500);
  refreshAwards();
  setInterval(refreshAwards, window.officeDemo ? 5000 : 60000);
}
startAwards();

function drawAwards() {
  for (const f of AWARD_FRAMES) {
    const w = shownAwards && shownAwards[f.key];
    drawFrame(f, w ? makeWalker(w.sid, 0, 0) : null); // 직원과 같은 셔츠와 머리 색(room.js)
  }
}

function awardAt(mx, my) {
  const x = mx / S, y = my / S;
  return y >= AWARD_Y && y <= AWARD_Y + 15 ? AWARD_FRAMES.find((f) => x >= f.x && x <= f.x + 12) : null;
}

cv.addEventListener('mousemove', (ev) => { if (awardAt(ev.offsetX, ev.offsetY)) cv.style.cursor = 'pointer'; });
cv.addEventListener('click', (ev) => { // 액자를 누르면 누구인지 알려 준다
  const f = awardAt(ev.offsetX, ev.offsetY);
  if (!f) return;
  const w = shownAwards && shownAwards[f.key], title = `${shownAwards ? shownAwards.label : '오늘'} 가장 ${f.key === 'long' ? '오래' : '다양하게'}`;
  toastNote(w ? `${title}: ${w.name}(${f.key === 'long' ? fmtSpan(w.value) : `${w.value}가지 일`})` : `${title}: 아직 없어요`);
});
