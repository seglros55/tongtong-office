// 손님끼리 놀기 그림: 날아가는 눈, 머리에 쌓인 눈, 눈사람이 된 사람, 가위바위보 손. 앱과 손님 화면이 같이 쓴다.
'use strict';

// ---- 손님 칭호: 얻는 법은 여기, 세고 고르는 것은 손님 화면(guestplay.js). have(c, b): 지금까지 한 수(c 센 것, b 물고기 수첩) ----
const HONORS = {
  fish: { name: '낚시왕', how: '어항 낚시 수첩을 모두 채우기', need: 13, have: (_c, b) => Object.keys(b).length },
  angler: { name: '초보 낚시꾼', how: '물고기 다섯 가지 낚기', need: 5, have: (_c, b) => Object.keys(b).length },
  gold: { name: '황금손', how: '황금잉어 낚기', need: 1, have: (_c, b) => (b.gold ? 1 : 0) },
  butler: { name: '동물 집사', how: '동물 친구 서른 번 돌보기', need: 30, have: (c) => c.care },
  rps: { name: '가위바위보왕', how: '가위바위보 다섯 번 이기기', need: 5, have: (c) => c.rps },
  talk: { name: '수다왕', how: '채팅 쉰 번 쓰기', need: 50, have: (c) => c.talk },
  regular: { name: '단골손님', how: '서로 다른 날 다섯 번 놀러 오기', need: 5, have: (c) => c.days },
};
function honorOf(w) { return w && Object.hasOwn(HONORS, w.honor || '') ? HONORS[w.honor].name : ''; }
function honorGet(name) { return `「${name}」${josa(name, '을', '를').slice(name.length)}`; } // 「동물 집사」를
// 이름 앞에 칭호. max보다 길면 이름만(책상 명찰은 좁다)
function honored(w, name, max = 99) { const h = honorOf(w), full = h ? `${h} ${name}` : name; return [...full].length > max ? name : full; }

const HANDS = { scissors: '✌️', rock: '✊', paper: '🖐️' };
const BALL_FLY = 600;
const funBalls = []; // { x, y, tx, ty, at }
const funSplats = []; // { x, y, at }
let snowBoard = [];

// find(이름) → 그 사람. 다룬 것이면 true
function onFun(m, find, everyone) {
  const t = now();
  if (m.type === 'snowers') {
    const on = new Set(m.who);
    for (const w of everyone()) w.snower = on.has(w.who || w.title);
    snowBoard = m.board || [];
    return true;
  }
  if (m.type === 'snowball') {
    const w = find(m.who);
    if (w) { funBalls.push({ x: w.x, y: w.y - 12, tx: m.x, ty: m.y - 12, at: t }); w.waveUntil = t + 200; }
    return true;
  }
  if (m.type === 'snowhit') {
    const w = find(m.to);
    if (!w) return true;
    w.shakeUntil = t + 600; w.snowUntil = t + 6000;
    if (m.ice) { Object.assign(w, { x: m.x, y: m.y, path: [], moving: false, arrive: '', frozenUntil: t + m.ice, roam: { act: '', x: m.x, y: m.y }, target: null }); say(w, '꽁꽁!', true); }
    else say(w, '앗 차가워!', true);
    return true;
  }
  if (m.type === 'rpsshow') {
    for (const [who, hand] of [[m.a, m.ha], [m.b, m.hb]]) {
      const w = find(who);
      if (!w) continue;
      w.rps = { hand, win: m.win === who, until: t + 3500 };
      say(w, !m.win ? '비겼다!' : m.win === who ? '이겼다!' : '졌다…', true);
    }
    return true;
  }
  return false;
}

// 눈사람이 된 손님. 옷 색 목도리로 누구인지 알아본다
function drawFrozen(w) {
  const x = Math.round(w.x), y = Math.round(w.y);
  rect(x - 7, y - 10, 14, 10, C.snowEdge); rect(x - 6, y - 10, 12, 9, '#ffffff');
  rect(x - 5, y - 18, 10, 8, C.snowEdge); rect(x - 4, y - 18, 8, 8, '#ffffff');
  rect(x - 4, y - 20, 8, 2, w.hair); rect(x - 6, y - 18, 12, 1, w.hair);
  rect(x - 2, y - 15, 1, 1, C.bubbleText); rect(x + 1, y - 15, 1, 1, C.bubbleText); rect(x, y - 13, 3, 1, C.warn);
  rect(x - 5, y - 11, 10, 2, w.shirt); rect(x + 2, y - 9, 2, 4, w.shirt);
  rect(x - 1, y - 7, 1, 1, C.bubbleText); rect(x - 1, y - 4, 1, 1, C.bubbleText);
}
function drawFun(t, everyone) {
  for (const w of everyone) {
    const x = Math.round(w.x), y = Math.round(w.y);
    if (!w.out && !(w.frozenUntil > t)) {
      if (w.snowUntil > t) { rect(x - 3, y - 20, 6, 2, '#ffffff'); rect(x - 4, y - 18, 2, 1, '#ffffff'); rect(x + 2, y - 11, 3, 1, '#ffffff'); }
      if (w.snower) { rect(x + 5, y - 9, 3, 3, '#ffffff'); rect(x + 5, y - 7, 3, 1, C.snowEdge); } // 손에 든 눈 = 눈싸움 중
    }
    if (w.rps && w.rps.until > t && w.rps.hand) {
      rect(x - 6, y - 45, 12, 11, w.rps.win ? C.hand : C.paper);
      ctx.save(); ctx.font = `8px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = C.bubbleText; ctx.fillText(HANDS[w.rps.hand] || '', x, y - 36.5); ctx.restore();
    }
  }
  for (let i = funBalls.length - 1; i >= 0; i--) {
    const b = funBalls[i], k = (t - b.at) / BALL_FLY;
    if (k >= 1) { funBalls.splice(i, 1); funSplats.push({ x: b.tx, y: b.ty, at: t }); continue; }
    const x = b.x + (b.tx - b.x) * k, y = b.y + (b.ty - b.y) * k - Math.sin(k * Math.PI) * 18;
    rect(x - 2, y - 1, 4, 2, '#ffffff'); rect(x - 1, y - 2, 2, 4, '#ffffff'); rect(x - 1, y + 1, 2, 1, C.snowEdge);
  }
  for (let i = funSplats.length - 1; i >= 0; i--) {
    const s = funSplats[i], k = (t - s.at) / 350;
    if (k >= 1) { funSplats.splice(i, 1); continue; }
    for (let n = 0; n < 7; n++) { const a = (n / 7) * Math.PI * 2; rect(s.x + Math.cos(a) * 9 * k, s.y + Math.sin(a) * 7 * k + k * k * 5, 1, 1, '#ffffff'); }
  }
}
