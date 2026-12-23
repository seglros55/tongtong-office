// 종이공 던지기: 휴지통을 누르면 판이 열리고, 왔다 갔다 하는 바늘을 녹색 칸에서 멈추면 종이공이 휴지통에 들어간다. 한 판은 열 번.
// 바늘 자리가 곧 공이 떨어지는 자리다. 뒤로 갈수록 휴지통이 멀어지거나 작아지고 마지막 셋은 청소기를 타고 돌아다닌다.
// 오늘의 순위는 방장 창이 모아 나눠 준다. 사람에게 던지는 종이공 장난은 pranks.js. 방장 창과 손님 화면이 같이 쓴다.
'use strict';

const TOSS_BIN = { x: 287, y: 174 }; // 방 안 휴지통(발 가운데)
const TOSS_TURNS = 10, TOSS_MAX = 80, TOSS_W = 220, TOSS_H = 124, TOSS_FLOOR = 88, TOSS_FROM = 54, TOSS_SPAN = 154;
const TOSS_POINT = { best: 5, good: 3, near: 1, miss: 0 };
TOUCH.bin = { at: [280, 158, 295, 175], ms: 1 };

// ---- 오늘의 순위. 한 사람에 가장 높은 점수 하나 ----
let tossBoard = []; // [이름, 점수], 높은 것부터
function tossClean(list) { return (Array.isArray(list) ? list : []).filter((o) => Array.isArray(o) && typeof o[0] === 'string' && Number.isInteger(o[1]) && o[1] > 0 && o[1] <= TOSS_MAX).slice(0, 10).map(([who, n]) => [who, n]); }
function tossRank(list, who, n) { // 점수를 끼운 새 순위. 자기 기록보다 낮으면 그대로
  if ((list.find(([k]) => k === who) || [0, 0])[1] >= n) return list;
  return [...list.filter(([k]) => k !== who), [who, n]].sort((a, b) => b[1] - a[1]).slice(0, 10);
}

// ---- 방에서 보이는 모습 ----
const tossFlying = []; // 휴지통으로 날아가는 공 { x, y, hit, at }
function tossFly(w, hit) { if (w && tossFlying.length < 12) tossFlying.push({ x: w.x, y: w.y - 18, hit, at: Date.now() }); }
function drawTossBin() {
  const { x, y } = TOSS_BIN;
  rect(x - 7, y - 1, 2, 2, C.paper); rect(x + 7, y - 2, 2, 2, C.paper); // 빗나간 공
  tossBasket(x, y, 12, 13);
}
function tossBasket(x, y, w, h) {
  rect(x - w / 2 + 2, y - h - 2, 3, 3, C.paper); rect(x, y - h - 1, 3, 2, C.paper);
  rect(x - w / 2, y - h, w, 2, C.trim); rect(x - w / 2 + 1, y - h + 2, w - 2, h - 2, C.metalDark);
  for (let i = 2; i < w - 2; i += 3) rect(x - w / 2 + i, y - h + 3, 1, h - 4, C.metal);
  rect(x - w / 2 + 1, y - 1, w - 2, 1, C.trim);
}
function drawTossFlying(t) {
  for (let i = tossFlying.length - 1; i >= 0; i--) {
    const b = tossFlying[i], k = (t - b.at) / 800, end = { best: 0, good: 1, near: -7, miss: -16 }[b.hit], into = TOSS_POINT[b.hit] >= 3;
    if (k >= (into ? 1 : 2)) { tossFlying.splice(i, 1); continue; }
    const m = Math.min(1, k), ty = into ? TOSS_BIN.y - 13 : TOSS_BIN.y - 1;
    rect(b.x + (TOSS_BIN.x + end - b.x) * m - 1, b.y + (ty - b.y) * m - Math.sin(m * Math.PI) * 34 - 1, 3, 3, C.paper);
  }
}

// ---- 판 ----
let tossTick = 0;
function stopToss() { clearInterval(tossTick); tossTick = 0; }
// how: { me(): { shirt, hair, look, wear }, name(), threw(hit), done(점수), brag(글) 또는 null }
function fillToss(box, how) {
  stopToss();
  const pic = document.createElement('canvas'), note = mk('p', 'tossnote', ''), go = mk('button', 'fortunebtn', '던지기'), brag = mk('button', 'weartext', '채팅에 자랑하기'), rank = mk('div', 'tossrank'), row = mk('div', 'wearside');
  pic.className = 'tosspic'; pic.width = TOSS_W * 3; pic.height = TOSS_H * 3; pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', '휴지통에 종이공 던지기');
  note.setAttribute('aria-live', 'polite'); go.type = brag.type = 'button'; brag.hidden = true;
  row.append(go, ...(how.brag ? [brag] : []), note);
  box.replaceChildren(pic, row, mk('h4', '', '오늘의 순위'), rank);
  const me = how.me();
  let turn = 0, sum = 0, combo = 0, state = 'aim', at = Date.now(), bin = null, hit = null, last = '';

  function next() {
    const far = Math.min(1, 0.25 + turn * 0.07 + Math.random() * 0.35), wide = 0.2 - turn * 0.007;
    bin = { spot: Math.min(0.92, Math.max(0.2, far)), wide, ride: turn >= TOSS_TURNS - 3, plus: far > 0.72 ? 1 : 0 };
    state = 'aim'; at = Date.now(); hit = null;
  }
  const needle = (t) => { const k = ((t - at) / (1300 - turn * 35)) % 2; return k < 1 ? k : 2 - k; };
  const binAt = (t) => (bin.ride ? Math.max(0.16, Math.min(0.92, bin.spot + Math.sin((t - at) / 700) * 0.1)) : bin.spot);
  function toss() {
    if (state === 'end') { if (Date.now() - at > 500) start(); return; }
    if (state !== 'aim') return;
    const t = Date.now(), pos = needle(t), spot = binAt(t), off = Math.abs(pos - spot);
    const kind = off <= bin.wide / 6 ? 'best' : off <= bin.wide / 2 ? 'good' : off <= bin.wide / 2 + 0.05 ? 'near' : 'miss', into = TOSS_POINT[kind] >= 3;
    combo = into ? combo + 1 : 0;
    const n = TOSS_POINT[kind] + (into ? bin.plus + (combo >= 3 ? 1 : 0) : 0);
    hit = { kind, into, n, pos, spot, told: false }; state = 'fly'; at = t;
    how.threw(kind);
  }
  function start() { turn = 0; sum = 0; combo = 0; brag.hidden = true; go.textContent = '던지기'; next(); }
  function finish() {
    state = 'end'; at = Date.now();
    honorCount.tossTop = Math.max(honorCount.tossTop, sum); saveHonors();
    fishTune('fishNew');
    go.textContent = '한 판 더'; brag.hidden = !sum; brag.disabled = false;
    if (sum) how.done(sum);
  }
  function step(t) {
    if (state === 'fly') {
      if (!hit.told && t - at > 700) { hit.told = true; sum += hit.n; if (hit.into) honorAdd('toss'); fishTune(hit.into ? 'fishGet' : hit.kind === 'near' ? 'fishBite' : 'clock'); }
      if (t - at > 1500) { if (++turn < TOSS_TURNS) next(); else finish(); }
    }
    const say = state === 'end' ? `${sum}점! 휴지통이 뿌듯해해요` : state === 'fly' && hit.told ? `${{ best: '한가운데 쏙!', good: '골인!', near: '통! 테두리에 맞았어요', miss: '빗나갔어요' }[hit.kind]}${hit.n ? ` ${hit.n}점` : ''}`
      : bin.ride ? '휴지통이 청소기를 타고 돌아다녀요!' : combo >= 2 ? `${combo}번 연달아 골인!` : bin.plus ? '멀어요! 넣으면 1점 더 받아요' : '바늘이 녹색 칸에 올 때 누르세요';
    if (say !== last) note.textContent = last = say;
    const key = JSON.stringify(tossBoard) + how.name();
    if (rank.key !== key) {
      rank.key = key;
      rank.replaceChildren(...(tossBoard.length ? tossBoard.slice(0, 5).map(([who, n], i) => { const p = mk('p', who === how.name() ? 'me' : ''); p.append(mk('b', '', `${i + 1}등`), mk('span', '', who), mk('i', '', `${n}점`)); return p; }) : [mk('p', 'note', '아직 아무도 안 던졌어요. 첫 기록을 남겨 보세요!')]));
    }
  }
  function draw(t) {
    const room = ctx, X = (p) => TOSS_FROM + p * TOSS_SPAN;
    const pos = state === 'aim' ? needle(t) : hit.pos, spot = state === 'aim' ? binAt(t) : hit.spot, bx = X(spot), size = 14 + bin.wide * 50;
    ctx = pic.getContext('2d');
    ctx.save();
    try {
      ctx.scale(3, 3);
      rect(0, 0, TOSS_W, TOSS_H, C.wall); rect(0, 62, TOSS_W, TOSS_H - 62, C.wood); rect(0, 62, TOSS_W, 2, C.woodDark);
      for (let i = 0; i < 6; i++) rect(i * 40 + 12, 0, 1, 62, C.trim);
      for (const y of [76, 92]) rect(0, y, TOSS_W, 1, C.woodDark);
      rect(150, 14, 44, 28, C.woodDark); rect(152, 16, 40, 24, C.paper); fishText('쓰레기는', 172, 26, 7, C.bubbleText); fishText('휴지통에!', 172, 35, 7, C.bad); // 벽보
      // 던지는 나
      const wind = state === 'fly' && t - at < 260;
      ctx.save(); ctx.translate(22, TOSS_FLOOR + 6); ctx.scale(2, 2); drawWalker({ x: 0, y: 0, ...me, hand: wind }, t, false); ctx.restore();
      if (state === 'aim') tossPaper(33, TOSS_FLOOR - 14 + Math.floor(t / 300) % 2);
      for (let i = 0; i < TOSS_TURNS - turn - 1; i++) tossPaper(8 + (i % 5) * 6, TOSS_FLOOR + 8 - Math.floor(i / 5) * 5);
      if (bin.ride) { rect(bx - 13, TOSS_FLOOR + 1, 26, 5, C.trim); rect(bx - 12, TOSS_FLOOR, 24, 4, C.metal); rect(bx + 6, TOSS_FLOOR + 1, 2, 2, Math.floor(t / 300) % 2 ? C.pinTerm : C.plant); }
      const k = state === 'fly' ? (t - at) / 700 : 0, thump = k > 1 && k < 1.3 && hit.kind !== 'miss' ? 1 : 0;
      ctx.save(); ctx.translate(Math.round(bx), TOSS_FLOOR + thump); tossBasket(0, 0, 2 * Math.round(size / 2), 24); ctx.restore();
      if (state === 'fly') {
        const m = Math.min(1, k), rest = Math.max(0, Math.min(1, (k - 1) / 0.6)), side = hit.pos < hit.spot ? -1 : 1;
        const tx = hit.into ? X(hit.spot) + (X(hit.pos) - X(hit.spot)) * 0.5 : hit.kind === 'near' ? X(hit.spot) + side * size / 2 : X(hit.pos), ty = hit.kind === 'miss' ? TOSS_FLOOR : TOSS_FLOOR - 25;
        if (k <= 1 || !hit.into) tossPaper(36 + (tx - 36) * m + (hit.into ? 0 : side * 14 * rest), 60 + (ty - 60) * m - Math.sin(m * Math.PI) * 46 + (hit.kind === 'near' ? (TOSS_FLOOR - ty) * rest - Math.sin(rest * Math.PI) * 10 : 0));
        if (k > 1) { const up = Math.min(8, (k - 1) * 14); fishText({ best: '쏙!', good: '골인!', near: '통!', miss: '휙~' }[hit.kind], Math.min(TOSS_W - 20, bx), TOSS_FLOOR - 32 - up, 12, hit.into ? C.hand : C.paper); if (hit.kind === 'best') for (let i = 0; i < 6; i++) rect(bx + Math.cos(i * 1.05) * (8 + up * 2), TOSS_FLOOR - 28 + Math.sin(i * 1.05) * (5 + up), 2, 2, [C.hand, C.pinTerm, C.catPink][i % 3]); }
      }
      // 게이지: 바늘 자리가 그대로 떨어지는 자리
      const seg = (a, z, c) => { const l = Math.max(0, a), r = Math.min(1, z); rect(X(l), 106, (r - l) * TOSS_SPAN, 10, c); };
      rect(TOSS_FROM - 2, 104, TOSS_SPAN + 4, 14, C.trim); rect(TOSS_FROM, 106, TOSS_SPAN, 10, C.metalDark);
      seg(spot - bin.wide / 2 - 0.05, spot + bin.wide / 2 + 0.05, C.hand); seg(spot - bin.wide / 2, spot + bin.wide / 2, C.plant); seg(spot - bin.wide / 6, spot + bin.wide / 6, C.pinTerm);
      if (state !== 'end') { rect(X(pos) - 2, 101, 4, 19, C.trim); rect(X(pos) - 1, 102, 2, 17, C.paper); }
      fishText(`${Math.min(TOSS_TURNS, turn + 1)}/${TOSS_TURNS}`, 24, 111, 8, C.paper); fishText(`${sum}점`, 24, 120, 8, C.hand);
      if (state === 'end') { rect(50, 24, 120, 44, C.trim); rect(52, 26, 116, 40, C.bubble); fishText(`${sum}점`, 110, 46, 18, C.bubbleText); fishText(sum >= 45 ? '백발백중이에요!' : sum >= 25 ? '던지는 솜씨가 좋아요' : '몸이 덜 풀렸나 봐요', 110, 59, 8, C.woodDark); }
    } finally { ctx.restore(); ctx = room; }
  }
  pic.addEventListener('pointerdown', (ev) => { if (ev.button) return; ev.preventDefault(); if (state !== 'end') toss(); });
  go.addEventListener('click', toss);
  brag.addEventListener('click', () => { if (how.brag(`🗑️ 종이공 던지기 ${sum}점! 휴지통이 나를 무서워해요`)) brag.disabled = true; });
  start();
  const sheet = box.closest('.sheet');
  tossTick = setInterval(() => { if (sheet.hidden) return stopToss(); const t = Date.now(); step(t); draw(t); }, 33);
  step(Date.now()); draw(Date.now());
  go.focus({ preventScroll: true }); // 스페이스로도 던진다
}
function tossPaper(x, y) { rect(x - 2, y - 2, 5, 4, C.paper); rect(x - 1, y - 3, 3, 6, C.paper); rect(x, y - 1, 2, 1, C.dim); rect(x - 1, y + 1, 1, 1, C.dim); }
