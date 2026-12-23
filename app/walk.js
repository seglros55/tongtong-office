// 손님 걷기: 바닥 아무 곳, 책장, 커피 머신, 창문, 소파. 앱(visit.js)과 손님 화면(guestplay.js)이 같이 쓴다.
// 책상을 뚫고 다니지 않게 책상 사이 통로로 돌아간다.
'use strict';

const AISLES = [9, 81, 159, 237, 311]; // 책상 섬 사이 통로
const CROSS = [84, 133, 174]; // 가로로 다닐 수 있는 길(책상 위, 두 줄 사이, 책상 아래)
const ACTS = {
  shelf: { x: 34, y: 76, text: '책 구경 중' },
  coffee: { x: 146, y: 76, text: '커피 한 잔' },
  window: { x: 241, y: 76, text: '창밖 구경 중' },
  game: { text: '딱 한 판만!' }, // 제자리(소파)에 앉아서 한다
  sofa: { text: '' }, // 제자리(소파)로 돌아가기
};

function aisle(x) { return x > 232 && x < 297 ? x : /* 오른쪽 빈 바닥은 곧장 */ AISLES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); }
function walkBand(y) { return y <= 95 ? 0 : y >= 171 ? 2 : y >= 129 && y <= 137 ? 1 : -1; }

// 누른 곳에서 가장 가까운, 설 수 있는 바닥
function snapFloor(x, y) {
  x = Math.max(6, Math.min(LW - 6, x)); y = Math.max(70, Math.min(176, y));
  if (x > 274 && x <= 296 && y > 156) x = 270; // 휴지통
  if (x > 296 && y > 137) y = 134; // 캣타워 자리
  if (x > 160 && x < 188 && y < 86) y = 86; // 게임기 TV 앞
  if (x > 182 && x < 236 && y < 84) y = 84; // 소파와 방명록 탁자 앞
  const d = DESKS.find((k, i) => (typeof deskShown !== 'function' || deskShown(i)) && x > k.x - 2 && x < k.x + 57 && y > k.y - 13 && y < k.y + 22);
  if (d) {
    const to = [{ x, y: d.y - 14 }, { x, y: d.y + 23 }, { x: Math.max(6, d.x - 3), y }, { x: Math.min(LW - 6, d.x + 58), y }]
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    ({ x, y } = to);
  }
  return { x: Math.round(x), y: Math.round(y) };
}

function walkRoute(from, to) {
  const a = walkBand(from.y), b = walkBand(to.y);
  if (a >= 0 && a === b) {
    if (a === 0 && Math.abs(from.x - to.x) > 12) return [{ x: from.x, y: CROSS[0] }, { x: to.x, y: CROSS[0] }, to];
    return [to];
  }
  const out = [], there = aisle(to.x);
  let here = there;
  if (a >= 0) out.push({ x: from.x, y: CROSS[a] }, { x: here, y: CROSS[a] });
  else {
    here = aisle(from.x);
    out.push({ x: here, y: from.y });
    if (here !== there) {
      const y = CROSS.reduce((p, q) => (Math.abs(q - from.y) < Math.abs(p - from.y) ? q : p));
      out.push({ x: here, y }, { x: there, y });
    }
  }
  if (b >= 0) out.push({ x: there, y: CROSS[b] }, { x: to.x, y: CROSS[b] }, to);
  else out.push({ x: there, y: to.y }, to);
  return out;
}

// 손님 제자리: 소파 셋, 그다음은 커피 머신 앞, 오른쪽 빈 바닥, 책상 사이 통로. 얼굴과 이름표가 안 겹치게 띄운다
const STAND = [[118, 80], [138, 80], [158, 86]];
for (const y of [92, 123, 154]) for (const x of [244, 264, 284]) STAND.push([x, y]);
STAND.push([81, 92], [81, 123], [159, 123], [81, 154], [159, 154], [101, 86]);
function guestSeat(i) {
  if (i < 3) return { x: SOFA.x + 7 + Math.max(0, i) * 9, y: SOFA.y + 9 };
  const k = i - 3, [x, y] = STAND[k % STAND.length], again = Math.floor(k / STAND.length);
  return { x: x + again * 5, y: y + again * 3 }; // 자리보다 많으면 조금 비켜서
}

// 손님이 맡은 책상(이름 → 책상). 손님이나 방장이 비울 때까지 그대로다. 방장 창(visit.js)이 정하고 손님 화면은 받아 쓴다
const lent = new Map();
const MAT_NAME = '손님'; // 손님 책상 팻말의 기본 글자. 방장이 환경설정에서 바꾼다(settings.js)
let guestSign = MAT_NAME;
const HOST_MAT = '공용'; // 방장 책상 팻말의 기본 글자(부서 이름이 없는 직원 자리)
let hostSign = HOST_MAT;
// 책상은 맡았는데 지금 앉아 있지 않은 손님들. sitters: 앉아 있는 이름들
function lentEmpty(sitters) {
  return [...lent].filter(([who]) => !sitters.has(who)).map(([who, desk]) => ({ sid: `lent:${who}`, peer: true, guest: true, lent: true, who, title: who, proj: who, desk, x: DESKS[desk].x + 28, y: DESKS[desk].y + 6, path: [], idle: true, spot: 'desk', shirt: SHIRTS[hash(`peer-${who}`) % SHIRTS.length] }));
}

// 책상 의자 자리
function sitAt(k) { const d = DESKS[k]; return d ? { x: d.x + 26, y: d.y - 2 } : null; }
// 놀러 온 손님이 앉은 책상의 깔개. 위아래 둘 다 손님이면 하나로 잇는다
function drawGuestMats(desks) {
  for (const k of desks) {
    const x = DESKS[k].x + 1, below = k + DESK_COLS, y = k < DESK_COLS ? 92 : 134;
    if (k >= DESK_COLS && desks.includes(k - DESK_COLS)) continue; // 윗줄에서 같이 그렸다
    if (desks.includes(below)) drawMat(x, y, x + 54, 170, C.paper, guestSign);
    else if (below < DESKS.length && deskShown(below)) { ctx.save(); ctx.globalAlpha = 0.28; rect(x, y, 54, 36, C.paper); ctx.restore(); } // 팻말이 아랫사람 얼굴에 가린다
    else drawMat(x, y, x + 54, y + 36, C.paper, guestSign);
  }
}

// 손님 명찰(찻잔과 이름)을 한꺼번에: 겹치면 왼쪽 사람부터 한 줄씩 아래로 내린다
// faces: 책상에 앉은 사람들. 이름표가 얼굴을 가리게 되면 손님 머리 위로 올린다
function drawGuestTags(tags, faces = []) { // [{ x, y, text, color }]
  ctx.save(); ctx.font = `700 5px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const put = [];
  for (const g of [...tags].sort((a, b) => a.x - b.x)) {
    const w = Math.ceil(ctx.measureText(g.text).width) + 10;
    const x = Math.max(1, Math.min(LW - w - 1, Math.round(g.x - w / 2)));
    let y = Math.round(g.y + 2), hit;
    if (faces.some((f) => x < f.x + 6 && x + w > f.x - 6 && y < f.y - 5 && y + 7 > f.y - 21)) y = Math.round(g.y - 30);
    while ((hit = put.find((o) => x < o.x + o.w + 1 && x + w + 1 > o.x && y < o.y + 8 && y + 8 > o.y))) y = hit.y + 8;
    put.push({ x, y, w });
    rect(x, y, w, 7, g.color);
    drawCup(x + 2, y + 2);
    ctx.fillStyle = C.bubbleText; ctx.fillText(g.text, x + 7, y + 4);
  }
  ctx.restore();
}

// 이 손님이 설 곳. 같은 자리에 여럿이면 조금씩 비켜 선다
function walkSpot(who, m) {
  const a = ACTS[m.act];
  if (!a) return { x: m.x, y: m.y };
  return a.x ? { x: a.x + ((hash(who) % 5) - 2) * 4, y: a.y } : null;
}

// 걸어간 손님 그리기: 자리마다 하는 일이 다르다
function drawVisitor(w, t, seated) {
  if (w.arrive && !w.moving && !w.path.length) { say(w, w.arrive, true); w.arrive = ''; } // 도착하면 한마디
  if (w.frozenUntil > t) return drawFrozen(w); // 눈사람(fun.js)
  const act = w.roam && !w.moving ? w.roam.act : '';
  const like = act === 'shelf' ? { spot: 'shelf' } : act === 'coffee' ? { spot: 'coffee', coffeeUntil: 1 } : null;
  drawWalker(like ? Object.assign(Object.create(w), like) : w, t, seated);
  if (act === 'game') { const x = Math.round(w.x), y = Math.round(w.y), press = Math.floor(t / 180) % 2; rect(x - 4, y - 9, 8, 3, C.metalDark); rect(x - 3 + press, y - 8, 1, 1, C.bad); rect(x + 2 - press, y - 8, 1, 1, C.hand); } // 조종기
  if (act === 'window') { const x = Math.round(w.x), y = Math.round(w.y); rect(x - 3, y - 18, 6, 6, w.hair); if (w.look === 'f') rect(x - 4, y - 17, 8, 8, w.hair); drawWear(w, (dx, dy, ww, hh, c) => rect(x + dx, y + dy, ww, hh, c), true); } // 창을 보는 뒤통수
}
