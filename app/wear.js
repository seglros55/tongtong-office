// 캐릭터 코디: 머리색, 옷 색, 모자, 얼굴, 목에 두르는 것. 그리기와 고르는 판을 방장 창과 손님 화면이 같이 쓴다.
// 고른 것은 글자 다섯 개로 주고받는다(순서는 WEAR와 같고 0은 처음 모습). 모르는 글자는 안 그린다.
'use strict';

const HAIR_INK = [['검정', '#1f1f2a'], ['갈색', '#6b4226'], ['밝은 갈색', '#a86b3c'], ['금색', '#e6c25a'], ['주황', '#d9703a'], ['분홍', '#f08ab0'], ['하늘', '#6cb8e8'], ['보라', '#8f6ad0'], ['은색', '#cfd3de']];
const TOP_INK = [['빨강', '#e0605a'], ['주황', '#e08a5a'], ['노랑', '#e8c452'], ['초록', '#5fae5a'], ['민트', '#5ad0c4'], ['하늘', '#5aa0e0'], ['남색', '#3f569c'], ['보라', '#b57ae0'], ['분홍', '#ee8fb8'], ['하양', '#f4f1e8'], ['검정', '#34324a']];
// P(dx, dy, 너비, 높이, 색): 발 기준. 머리는 -3..2, -18..-12, 몸은 -4..3, -11..-6
const WEAR = [
  { name: '머리색', ink: HAIR_INK },
  { name: '옷 색', ink: TOP_INK },
  { name: '머리 장식', items: [
    ['캡모자', (P) => { P(-3, -20, 6, 3, C.bad); P(-4, -18, 8, 1, C.trim); P(-1, -20, 2, 1, C.paper); }],
    ['털모자', (P) => { P(-3, -20, 6, 3, C.pinDesk); P(-4, -18, 8, 1, C.paper); P(-1, -22, 2, 2, C.paper); }],
    ['리본', (P) => { P(-4, -21, 3, 3, C.catPink); P(1, -21, 3, 3, C.catPink); P(-1, -20, 2, 2, C.bad); }],
    ['왕관', (P) => { P(-3, -20, 6, 2, C.hand); P(-3, -22, 1, 2, C.hand); P(-1, -22, 2, 2, C.hand); P(2, -22, 1, 2, C.hand); P(-1, -20, 2, 1, C.bad); }],
    ['밀짚모자', (P) => { P(-3, -21, 6, 3, C.pinShelf); P(-3, -19, 6, 1, C.bad); P(-5, -18, 10, 1, C.pinShelf); }],
    ['고양이 귀', (P, w) => { for (const x of [-4, 1]) { P(x, -20, 3, 3, w.hair); P(x + 1, -21, 1, 1, w.hair); P(x + 1, -19, 1, 1, C.catPink); } }],
    ['헤드폰', (P) => { P(-3, -19, 6, 1, C.metalDark); P(-4, -18, 1, 3, C.metalDark); P(3, -18, 1, 3, C.metalDark); P(-5, -16, 2, 4, C.bad); P(3, -16, 2, 4, C.bad); }],
    ['새싹', (P) => { P(0, -20, 1, 2, C.plantDark); P(-3, -22, 3, 2, C.plant); P(1, -22, 3, 2, C.plant); }],
  ] },
  { name: '얼굴', items: [
    ['안경', (P) => { P(-3, -15, 6, 1, C.trim); for (const x of [-3, 0, 2]) P(x, -14, 1, 1, C.trim); P(-2, -14, 2, 1, C.cloud); P(1, -14, 1, 1, C.cloud); P(-1, -14, 1, 1, C.bubbleText); }],
    ['선글라스', (P) => { P(-3, -15, 6, 1, C.trim); P(-3, -14, 2, 1, C.trim); P(0, -14, 3, 1, C.trim); P(1, -15, 1, 1, C.metal); P(-2, -15, 1, 1, C.metal); }],
    ['볼 빨강', (P) => { P(-3, -13, 1, 1, C.catPink); P(2, -13, 1, 1, C.catPink); }],
    ['콧수염', (P) => { P(-2, -13, 4, 1, C.hair); P(-3, -12, 1, 1, C.hair); P(2, -12, 1, 1, C.hair); }],
  ] },
  { name: '목과 옷', items: [
    ['목도리', (P) => { P(-4, -11, 8, 2, C.bad); P(1, -9, 2, 3, C.bad); P(1, -7, 2, 1, C.paper); }],
    ['넥타이', (P) => { P(-1, -11, 2, 1, C.trim); P(-1, -10, 2, 4, C.trim); }],
    ['나비넥타이', (P) => { P(-3, -11, 2, 2, C.bad); P(1, -11, 2, 2, C.bad); P(-1, -11, 2, 1, C.trim); }],
    ['멜빵바지', (P) => { P(-3, -11, 1, 3, TOP_INK[6][1]); P(2, -11, 1, 3, TOP_INK[6][1]); P(-3, -8, 6, 3, TOP_INK[6][1]); P(-3, -9, 1, 1, C.hand); P(2, -9, 1, 1, C.hand); }],
    ['앞치마', (P) => { P(-2, -11, 4, 2, C.paper); P(-3, -9, 6, 4, C.paper); P(-1, -8, 2, 1, C.bad); }],
  ] },
];
function wearOf(v) { return typeof v === 'string' && /^[0-9a-z]{5}$/.test(v) && v !== '00000' ? v : ''; }
function wearAt(wear, i) { return wear ? parseInt(wear[i], 36) : 0; }
// 사람에게 입힌다. 처음 색을 기억해 두었다가 0을 고르면 돌려준다
function dress(w, v) {
  const wear = wearOf(v);
  if (!w || (w.wear || '') === wear) return;
  w.plain = w.plain || { shirt: w.shirt, hair: w.hair };
  w.wear = wear;
  w.hair = (HAIR_INK[wearAt(wear, 0) - 1] || [0, w.plain.hair])[1];
  w.shirt = (TOP_INK[wearAt(wear, 1) - 1] || [0, w.plain.shirt])[1];
}
function drawWear(w, P, back) { // back: 창밖을 보는 뒷모습에는 머리에 쓴 것만
  for (const i of back ? [2] : [4, 3, 2]) { const it = WEAR[i].items[wearAt(w.wear, i) - 1]; if (it) it[1](P, w); }
}

// ---- 고르는 판 ----
function wearPicture(plain, look, wear, k) { // 방에 그리는 그림을 작은 판에 그대로
  const small = document.createElement('canvas'), room = ctx, w = { x: 0, y: 0, look, ...plain };
  small.width = 14 * k; small.height = 24 * k;
  dress(w, wear);
  ctx = small.getContext('2d');
  try { ctx.scale(k, k); ctx.translate(7, 23); drawWalker(w, 1000, false); } finally { ctx = room; }
  return small;
}
// who: { plain: { shirt, hair }, look, wear, set(look, wear) }
function fillWear(box, who) {
  let { look } = who, wear = wearOf(who.wear) || '00000';
  const put = (l, v) => { look = l; wear = v; who.set(look, wearOf(wear)); show(); };
  const swap = (i, n) => wear.slice(0, i) + n.toString(36) + wear.slice(i + 1);
  const button = (cls, name, on, press) => {
    const b = mk('button', cls); b.type = 'button'; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', on); b.classList.toggle('on', on);
    b.addEventListener('click', press); return b;
  };
  const text = (name, on, press) => { const b = button('weartext', name, on, press); b.textContent = name; return b; };
  function show() {
    const at = box.scrollTop, top = mk('div', 'weartop'), side = mk('div', 'wearside');
    side.append(text('남자', look !== 'f', () => put('m', wear)), text('여자', look === 'f', () => put('f', wear)),
      text('🎲 아무거나', false, () => put(look, WEAR.map((p, i) => Math.floor(Math.random() * ((p.ink || p.items).length + 1)).toString(36)).join(''))),
      text('처음 모습', wear === '00000', () => put(look, '00000')));
    top.append(wearPicture(who.plain, look, wear, 5), side);
    const rows = WEAR.map((p, i) => {
      const row = mk('div', 'wearrow'), now1 = wearAt(wear, i);
      if (p.ink) row.append(...[['처음 색', who.plain[i ? 'shirt' : 'hair']], ...p.ink].map(([name, c], n) => { const b = button(`wearink${n ? '' : ' first'}`, `${p.name} ${name}`, n === now1, () => put(look, swap(i, n))); b.style.backgroundColor = c; return b; }));
      else row.append(...[['없음'], ...p.items].map(([name], n) => { const b = button('wearitem', `${p.name} ${name}`, n === now1, () => put(look, swap(i, n))); b.append(wearPicture(who.plain, look, swap(i, n), 2), mk('span', '', name)); return b; }));
      return [mk('h4', '', p.name), row];
    });
    const had = box.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : '';
    box.replaceChildren(top, ...rows.flat());
    box.scrollTop = at;
    if (had) [...box.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === had)?.focus({ preventScroll: true }); // 키보드로 골라도 자리를 잃지 않게
  }
  show();
}
