// 장난 묶음: 종이비행기 쪽지와 답장, 포스트잇, 커피 쏘기, 종이공. 화면 안에서만 놀고 저장하지 않는다.
// 상대의 세션, 결재, 일에는 닿지 않는다. 받은 글은 글자로만 그린다.
'use strict';

const BALL_FLY_MS = 700, BALL_STAY_MS = 10000, STICKY_FALL_MS = 1200;
const flights = []; // 날아가는 쪽지 비행기 { fromW, toName, at }
const balls = []; // 날아가거나 바닥에 구르는 종이공 { sx, sy, toName, at, hit, fx, fy }
const stickies = new Map(); // 붙은 사람 이름 → { from, text, until }
const lastPrankTo = new Map(); // 받는 사람 → 내가 마지막으로 장난 건 때
const hitsFrom = new Map(); // 던진 사람 → 나를 맞힌 때들
let myStickyUntil = 0; // 내 등에 붙은 포스트잇(글은 모른다)
let myStickyFrom = '';
let returnTo = null, returnUntil = 0; // 되던지기

const itchBtn = el('button', 'barbtn', '등이 좀 근질근질해요');
itchBtn.id = 'itchBtn'; itchBtn.hidden = true; itchBtn.title = '누르면 등에 붙은 걸 떼요(뭐라고 쓰였는지는 못 봐요)';
const backBtn = el('button', 'barbtn', '되던지기');
backBtn.id = 'backBtn'; backBtn.hidden = true;
document.getElementById('talkBtn').after(itchBtn, backBtn);

// 이름 → 화면의 직원. 나라면 내 대표 직원.
function walkerOf(name) {
  if (name === myName()) { const me = peers.get('me'); return [...people.values()].find((p) => !p.leaving) || (me && !me.leaving ? me : null); }
  const p = peers.get(`peer:${name}`);
  return p && !p.leaving ? p : null;
}
function headOf(w) { return { x: w.x, y: w.y - 20 }; }

// ---- 보내기 ----
function prankGapLeft(name) { return cfg.share.prankGapSeconds * 1000 - (Date.now() - (lastPrankTo.get(name) || 0)); }
function sendPrank(to, kind, text) {
  if (kind !== 'unstick') {
    if (prankGapLeft(to) > 0) return;
    lastPrankTo.set(to, Date.now());
  }
  const m = { type: 'prank', to, kind, ...(text ? { text } : {}) };
  window.office.shareSay(m);
  onPrank({ ...m, from: myName(), mine: true }); // 내 화면에는 바로 그린다
}

// 정보 카드 아래 장난 단추(talk.js peerActs가 부른다). 받지 않기, 자리 비움이면 흐리게.
function prankActs(p) {
  const gap = prankGapLeft(p.title);
  const mk = (label, kind, why) => {
    const b = el('button', 'mini', label);
    const off = p.noPrank ? '장난을 받지 않는 사람이에요' : gap > 0 ? `${Math.ceil(gap / 1000)}초 뒤에 또 할 수 있어요` : why || '';
    if (off) { b.disabled = true; b.title = off; b.style.opacity = 0.45; }
    b.addEventListener('click', () => {
      if (kind === 'sticky') return openTalk(p.title, 'sticky');
      sendPrank(p.title, kind);
      if (typeof fillInfo === 'function') fillInfo();
    });
    return b;
  };
  const away = p.away ? '자리 비움이라 지금은 안 돼요' : '';
  return [mk('포스트잇', 'sticky'), mk('커피', 'coffee', away), mk('종이공', 'ball', away)];
}

// ---- 받기(내가 보낸 것도 여기로) ----
function onPrank(m) {
  if (m.type === 'note') m = { type: 'plane', from: m.from, to: myName() }; // 받은 쪽지도 비행기로 날아온다(글은 talk.js 더미에)
  if (m.type === 'plane') {
    if (hiddenSet().has(m.from)) return;
    const w = walkerOf(m.from);
    if (w) flights.push({ fromW: w, sx: w.x, sy: w.y - 16, toName: m.to, at: now() });
    return;
  }
  if (m.type !== 'prank' || hiddenSet().has(m.from)) return; // 숨긴 사람의 장난은 내 화면에서 전부 안 보인다
  const t = now();
  const target = walkerOf(m.to);
  const toMe = m.to === myName();
  if (m.kind === 'sticky') {
    if (toMe) {
      myStickyUntil = Date.now() + (m.left || cfg.share.stickySeconds * 1000); myStickyFrom = m.from;
      itchBtn.hidden = false;
      return;
    }
    stickies.set(m.to, { from: m.from, text: m.text || '', until: t + (m.left || cfg.share.stickySeconds * 1000) });
    if (m.mine) pushTicker(myName(), `${m.to} 등에 포스트잇을 붙였어요`, C.hand, true);
    return;
  }
  if (m.kind === 'unstick') { const s = stickies.get(m.from); if (s) s.until = Math.min(s.until, t); return; }
  if (m.kind === 'ball' && toMe) { // 60초 안에 같은 사람에게 두 번째로 맞으면 되던지기
    const list = (hitsFrom.get(m.from) || []).filter((x) => Date.now() - x < 60000);
    list.push(Date.now());
    hitsFrom.set(m.from, list);
    if (list.length >= 2) { returnTo = m.from; returnUntil = Date.now() + 10000; backBtn.hidden = false; backBtn.title = `${m.from}에게 바로 되던져요`; }
  }
  if (!target) return;
  const from = walkerOf(m.from);
  if (m.kind === 'coffee') {
    if (m.mine) deliverCoffee(myRep(), target);
    target.boostUntil = t + cfg.share.coffeeBoostSeconds * 1000;
    say(target, `${m.from}이(가) 쏜 커피`, true);
    pushTicker(m.from, `${m.to}에게 커피를 쐈어요`, C.hand, true);
    return;
  }
  if (m.kind === 'ball') {
    const s = from ? headOf(from) : { x: PLACES.door.x, y: PLACES.door.y - 20 };
    balls.push({ sx: s.x, sy: s.y, toName: m.to, at: t, hit: false });
  }
}

// 커피 배달: 커피 머신에 들렀다가 받는 사람 옆에 내려놓는다. 새 기록이 오면 원래 일로 돌아간다(apply가 길을 덮어씀).
function deliverCoffee(rep, target) {
  rep.path = [];
  rep.carryUntil = now() + 15000;
  goTo(rep, spotPos(rep, 'coffee'));
  goTo(rep, { x: target.x + 10, y: target.y + 2 });
  if (rep.me) rep.talkUntil = now() + 12000; // 「나」는 배달하고 나간다
  else setTimeout(() => { if (rep.idle && !rep.leaving && !rep.hand) { rep.spot = 'desk'; goTo(rep, deskSeat(rep)); } }, 12000);
}

// ---- 그리기 ----
function drawPlane(x, y, color) {
  rect(x - 3, y, 7, 1, color); rect(x - 2, y - 1, 4, 1, color); rect(x + 1, y + 1, 3, 1, C.dim);
}

function drawPranks(t) {
  // 날아가는 쪽지 비행기(분홍): 보낸 사람에게서 받는 사람 머리 위로
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i], to = walkerOf(f.toName);
    const k = Math.min(1, (t - f.at) / (cfg.planeSeconds * 1000));
    if (!to || k >= 1) { flights.splice(i, 1); continue; }
    const h = headOf(to);
    drawPlane(f.sx + (h.x - f.sx) * k, f.sy + (h.y - 6 - f.sy) * k - Math.sin(k * Math.PI) * 18, C.planePink);
  }
  // 안 읽은 쪽지: 내 직원 머리 위에서 빙빙 돈다
  if (inbox.length) {
    const me = walkerOf(myName());
    if (me) { const a = t / 400; drawPlane(me.x + Math.cos(a) * 7, me.y - 28 + Math.sin(a) * 2, C.planePink); }
  }
  // 커피를 든 배달 직원, 커피 받은 직원(김이 오르고 반짝)
  for (const w of [...people.values(), ...peers.values()]) {
    if (w.carryUntil > t && w.moving) { rect(w.x + 5, w.y - 10, 3, 4, C.bubble); rect(w.x + 5, w.y - 10, 3, 1, C.woodDark); }
    if (w.boostUntil > t) {
      rect(w.x + 5, w.y - 10, 3, 4, C.bubble); rect(w.x + 8, w.y - 9, 1, 2, C.bubble);
      rect(w.x + 6 + Math.sin(t / 200), w.y - 13 - (t / 180) % 3, 1, 2, C.cloud);
      if (Math.floor(t / 300) % 4 === 0) rect(w.x - 7, w.y - 18, 1, 1, C.hand);
    }
  }
  // 포스트잇: 등에 노란 네모와 글(붙은 본인 화면에는 애초에 없다). 시간이 지나면 바닥으로 팔랑 떨어진다.
  ctx.save(); ctx.font = `700 4px ${FONT}`; ctx.textAlign = 'center';
  for (const [name, s] of stickies) {
    const w = walkerOf(name);
    if (!w) { stickies.delete(name); continue; }
    const fall = t - s.until;
    if (fall > STICKY_FALL_MS) { stickies.delete(name); continue; }
    const tw = Math.min(30, Math.ceil(ctx.measureText(s.text).width) + 3);
    const x = w.x - tw / 2 + (fall > 0 ? Math.sin(fall / 120) * 3 : 0);
    const y = w.y - 10 + (fall > 0 ? (fall / STICKY_FALL_MS) * 10 : 0);
    rect(x, y, tw, 5, C.hand);
    ctx.fillStyle = C.bubbleText; ctx.fillText(s.text, x + tw / 2, y + 4, tw - 1);
  }
  ctx.restore();
  // 종이공: 포물선으로 날아가 머리에 콩, 바닥에 구르다 사라진다
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    const k = (t - b.at) / BALL_FLY_MS;
    if (!b.hit) {
      const to = walkerOf(b.toName);
      if (!to) { balls.splice(i, 1); continue; }
      const h = headOf(to);
      if (k >= 1) {
        b.hit = true; b.at = t; b.fx = h.x + ((hash(b.sx + '' + t) % 13) - 6); b.fy = to.y + 3;
        to.shakeUntil = t + 800;
        say(to, '콩!', true);
        continue;
      }
      rect(b.sx + (h.x - b.sx) * k - 1, b.sy + (h.y - b.sy) * k - Math.sin(k * Math.PI) * 16 - 1, 3, 3, C.paper);
    } else {
      if (t - b.at > BALL_STAY_MS) { balls.splice(i, 1); continue; }
      const roll = Math.min(1, (t - b.at) / 600);
      rect(b.fx + roll * 4, b.fy, 3, 3, C.paper); rect(b.fx + roll * 4 + 1, b.fy + 1, 1, 1, C.dim);
    }
  }
  while (balls.filter((b) => b.hit).length > cfg.share.ballMax) balls.splice(balls.findIndex((b) => b.hit), 1); // 바닥에는 최대 ballMax개
  // 바 단추: 내 등 포스트잇, 되던지기
  if (!itchBtn.hidden && Date.now() > myStickyUntil) itchBtn.hidden = true;
  if (!backBtn.hidden && Date.now() > returnUntil) backBtn.hidden = true;
}

// 맞으면 좌우로 두리번(room.js drawWalker가 부른다)
function shake(w, t) { return w.shakeUntil > t ? (Math.floor(t / 100) % 2 ? 1 : -1) : 0; }

itchBtn.addEventListener('click', () => {
  window.office.shareSay({ type: 'prank', to: myStickyFrom, kind: 'unstick' });
  myStickyUntil = 0; itchBtn.hidden = true;
  pushTicker(myName(), '등에 붙은 걸 뗐어요', C.hand, true);
});
backBtn.addEventListener('click', () => {
  if (!returnTo) return;
  lastPrankTo.delete(returnTo); // 되던지기는 막기 시간과 상관없이(방장도 한 번은 막을 수 있음)
  sendPrank(returnTo, 'ball');
  backBtn.hidden = true; returnTo = null;
});

// 머리 위에서 도는 비행기를 누르면 쪽지 읽기
cv.addEventListener('click', (ev) => {
  if (!inbox.length) return;
  const me = walkerOf(myName());
  if (!me) return;
  const x = ev.offsetX / S, y = ev.offsetY / S;
  if (Math.abs(x - me.x) <= 10 && y >= me.y - 34 && y <= me.y - 20) { ev.stopImmediatePropagation(); openNote(); }
}, true);

function pranksReset() {
  flights.length = 0; balls.length = 0; stickies.clear();
  myStickyUntil = 0; itchBtn.hidden = true; backBtn.hidden = true;
}

window.office.onShare(onPrank);
