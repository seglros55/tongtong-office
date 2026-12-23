// 커피 내리기와 선물하기: 커피 머신을 누르면 바탕, 우유, 온도, 올리는 것을 골라 한 잔 내리고, 내가 마시거나 함께 있는 사람에게 건넨다.
// 받은 사람은 10분 동안 그 컵을 들고 있다. 음료는 숫자 네 개로 주고받는다(순서는 BREW와 같다). 방장 창과 손님 화면이 같이 쓴다.
'use strict';

const BREW = [
  { name: '바탕', items: ['진한 원두', '고소한 원두', '녹차', '초코'] },
  { name: '우유', items: ['안 넣기', '우유', '귀리 우유', '바닐라 우유'] },
  { name: '온도', items: ['따뜻하게', '얼음 넣기'] },
  { name: '위에 올리기', items: ['없음', '휘핑크림', '시나몬', '마시멜로'] },
];
const BREW_BASE = [
  { word: '', plain: '아메리카노', milk: '라떼', ink: '#3b2216', soft: '#b98a5e' }, { word: '고소한', plain: '아메리카노', milk: '라떼', ink: '#5a3520', soft: '#cba377' },
  { word: '', plain: '녹차', milk: '녹차 라떼', ink: '#7fa650', soft: '#b4cf8c' }, { word: '', plain: '초코', milk: '초코 라떼', ink: '#4a271c', soft: '#a06a4c' },
];
const BREW_MS = 2400;
const drinks = new Map(); // 누구(drinkKey) → { code, until }

function brewOf(v) { return typeof v === 'string' && v.length === BREW.length && [...v].every((c, i) => /\d/.test(c) && Number(c) < BREW[i].items.length) ? v : ''; }
function brewName(code) {
  const [b, m, ice, top] = [...code].map(Number), base = BREW_BASE[b];
  return [top ? `${BREW[3].items[top]} 올린` : '', ice ? '아이스' : '따뜻한', base.word, ['', '', '귀리', '바닐라'][m], m ? base.milk : base.plain].filter(Boolean).join(' ');
}
function brewInk(code) { const b = BREW_BASE[code[0]]; return code[1] === '0' ? b.ink : b.soft; }
function drinkKey(w) {
  if (!window.office) return w.who || '';
  if (w === player || w.me) return myName();
  return w.peer || w.guest ? w.title : `sid:${w.sid}`;
}
function drinkOf(w) { const d = drinks.size ? drinks.get(drinkKey(w)) : null; return d && d.until > Date.now() ? d.code : ''; }
function holdDrink(key, code, ms) {
  const t = Date.now();
  for (const [k, d] of drinks) if (d.until < t) drinks.delete(k);
  drinks.set(key, { code, until: t + ms });
}
// 사람이 든 컵(room.js drawWalker가 부른다). 발 기준
function drawHeld(P, code, t) {
  const ink = brewInk(code), ice = code[2] === '1', top = code[3];
  if (ice) { P(4, -13, 4, 5, C.cloud); P(5, -12, 2, 4, ink); P(6, -16, 1, 4, C.bad); }
  else { P(4, -12, 4, 4, C.paper); P(8, -11, 1, 2, C.paper); P(4, -12, 4, 1, ink); if (top === '0') P(5 + Math.floor(t / 400) % 2, -15 - Math.floor(t / 250) % 2, 1, 2, C.cloud); }
  const y = ice ? -14 : -13;
  if (top === '1') { P(4, y, 4, 1, C.paper); P(5, y - 1, 2, 1, C.paper); }
  if (top === '2') { P(4, y, 4, 1, C.paper); P(5, y, 1, 1, C.wood); P(7, y, 1, 1, C.wood); }
  if (top === '3') { P(4, y, 1, 1, C.paper); P(6, y, 1, 1, C.catPink); }
}
// 판에 크게 그리는 컵. k: 0(빈 컵) ~ 1(다 됨)
function brewPicture(small, code, k, t) {
  const room = ctx, z = 4, ink = brewInk(code), ice = code[2] === '1', milk = code[1] !== '0', base = BREW_BASE[code[0]].ink;
  small.width = 34 * z; small.height = 38 * z;
  ctx = small.getContext('2d');
  try {
    ctx.scale(z, z);
    rect(6, 0, 22, 5, C.metalDark); rect(14, 5, 6, 3, C.metal); // 커피 머신 꼭지
    rect(2, 35, 30, 3, C.wood); rect(2, 35, 30, 1, C.woodLight);
    const pour = Math.min(1, k / 0.75), h = Math.round(16 * pour), glass = ice ? C.cloud : C.paper;
    if (!ice) { rect(26, 21, 4, 2, C.paper); rect(29, 21, 2, 8, C.paper); rect(26, 28, 4, 2, C.paper); }
    rect(8, 15, 18, 20, glass); rect(9, 15, 16, 19, C.jar);
    if (h) { const low = milk ? Math.max(1, Math.round(h * 0.45)) : 0; rect(9, 34 - h, 16, h, k < 0.95 ? base : ink); if (low && k < 0.95) rect(9, 34 - low, 16, low, C.paper); }
    if (!ice) { rect(8, 19, 18, 16, C.paper); rect(14, 25, 2, 2, C.bad); rect(18, 25, 2, 2, C.bad); rect(14, 26, 6, 2, C.bad); rect(15, 28, 4, 1, C.bad); rect(16, 29, 2, 1, C.bad); } // 머그
    else if (h > 6) for (const [x, y] of [[11, 1], [18, 3], [14, 7]]) { rect(x, 35 - h + y, 4, 4, C.cloud); rect(x + 1, 36 - h + y, 2, 2, C.paper); }
    if (k > 0 && k < 0.75) { rect(16, 8, 2, 26 - h, base); if (milk) rect(18, 8, 1, 26 - h, C.paper); }
    if (k > 0.85) {
      if (code[3] === '1') { rect(8, 15, 18, 3, C.paper); rect(10, 12, 14, 3, C.paper); rect(13, 10, 8, 2, C.paper); rect(16, 8, 2, 2, C.bad); }
      if (code[3] === '2') { rect(9, 16, 16, 2, C.paper); for (const x of [10, 13, 15, 19, 22]) rect(x, 16 + (x % 2), 1, 1, C.wood); }
      if (code[3] === '3') { rect(10, 14, 4, 4, C.paper); rect(15, 13, 4, 4, C.catPink); rect(20, 14, 4, 4, C.paper); }
      if (ice) { rect(22, 8, 2, 12, C.bad); }
      else if (code[3] === '0') for (let i = 0; i < 3; i++) rect(12 + i * 4 + Math.round(Math.sin(t / 250 + i)), 11 - Math.floor(t / 180 + i) % 3, 1, 3, C.cloud);
    }
  } finally { ctx = room; }
}

// ---- 판 ----
let brewCode = '0100';
try { brewCode = brewOf(localStorage.getItem('brew')) || brewCode; } catch {}
let brewTick = 0, brewSaid = null;
function brewSay(text) { if (brewSaid) brewSaid.textContent = text; }
function stopBrew() { clearInterval(brewTick); brewTick = 0; }
// how: { friends(): [{ key, name, off(못 주는 까닭) }], give(key 또는 ''(나), code) }
function fillBrew(box, how) {
  const cup = document.createElement('canvas');
  cup.className = 'brewcup'; cup.setAttribute('role', 'img');
  const text = (name, on, press) => {
    const b = mk('button', `weartext${on ? ' on' : ''}`, name); b.type = 'button'; b.setAttribute('aria-pressed', Boolean(on));
    b.addEventListener('click', press); return b;
  };
  const big = (name, press) => { const b = mk('button', 'fortunebtn', name); b.type = 'button'; b.addEventListener('click', press); return b; };
  const top = (...side) => { const o = mk('div', 'weartop'), s = mk('div', 'brewside'); s.append(mk('b', '', brewName(brewCode)), ...side); o.append(cup, s); return o; };
  const show = (k) => { brewPicture(cup, brewCode, k, Date.now()); cup.setAttribute('aria-label', brewName(brewCode)); };
  function choose() {
    stopBrew();
    const put = (code) => { brewCode = code; try { localStorage.setItem('brew', code); } catch {} choose(); };
    const had = box.contains(document.activeElement) ? document.activeElement.textContent : '', at = box.scrollTop;
    const rows = BREW.map((p, i) => {
      const row = mk('div', 'wearrow');
      row.append(...p.items.map((name, n) => text(name, brewCode[i] === String(n), () => put(brewCode.slice(0, i) + n + brewCode.slice(i + 1)))));
      return [mk('h4', '', p.name), row];
    });
    const go = mk('div', 'wearside');
    go.append(big('내리기', brew), text('🎲 아무거나', false, () => put(BREW.map((p) => Math.floor(Math.random() * p.items.length)).join(''))));
    box.replaceChildren(top(go), ...rows.flat());
    box.scrollTop = at; show(1);
    if (had) [...box.querySelectorAll('button')].find((b) => b.textContent === had)?.focus({ preventScroll: true });
  }
  function brew() {
    const from = Date.now();
    touchThing('coffee'); fishTune('coffee');
    box.replaceChildren(top(mk('p', 'note', '쪼르륵 내리는 중이에요')));
    box.scrollTop = 0; show(0);
    brewTick = setInterval(() => { const k = (Date.now() - from) / BREW_MS; show(Math.min(1, k)); if (k >= 1) { stopBrew(); done(); } }, 60);
  }
  function done() {
    fishTune('fishGet');
    const list = how.friends(), row = mk('div', 'wearrow'), side = mk('div', 'wearside');
    const give = (key, name) => { for (const b of box.querySelectorAll('button')) b.disabled = true; brewSay(key ? `${name}에게 건네는 중이에요` : ''); how.give(key, brewCode); };
    side.append(big('내가 마시기', () => give('', '')), text('다시 고르기', false, choose));
    row.append(...list.map((f) => { const b = text(f.name, false, () => give(f.key, f.name)); if (f.off) { b.disabled = true; b.title = f.off; } return b; }));
    brewSaid = mk('p', 'note', ''); brewSaid.setAttribute('aria-live', 'polite');
    box.replaceChildren(top(side), mk('h4', '', '선물하기'), list.length ? row : mk('p', 'note', '지금은 줄 사람이 없어요. 친구가 들어오면 건넬 수 있어요.'), brewSaid);
    show(1);
    brewTick = setInterval(() => show(1), 180); // 김이 오른다
    box.again = done;
  }
  choose();
}
// 한 잔을 소식 띠에 알리는 말. m: { who: 받은 사람, from, code }
function drinkLine(m) { const what = josa(brewName(m.code), '을', '를'); return m.who === m.from ? `${what} 마셔요` : `${m.who}에게 ${what} 선물했어요`; }
const DRINK_NO = { soon: '조금 있다가 다시 건네 주세요', gone: '그 사람이 방금 나갔어요', off: '지금은 받지 않는 사람이에요' };
