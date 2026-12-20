// 고양이 이름 짓기: 고양이 이름표를 누르거나 고양이를 오른쪽 클릭하면 이름 칸이 뜬다. 방장만 고칠 수 있고 손님에게도 같은 이름이 보인다.
'use strict';

const catNameBox = document.getElementById('catName');
const catNameInput = document.getElementById('catNameInput');
let naming = null; // 이름을 짓는 중인 고양이(그동안 가만히 있는다)

function onCatTag(c, ev) {
  const x = ev.offsetX / S, y = ev.offsetY / S, g = c.tag;
  return Boolean(g && x >= g.x && x <= g.x + g.w && y >= c.y && y <= g.y + g.h + 1);
}
function nameCat(c) {
  closeInfo();
  naming = c;
  const first = CAT_NAMES[cats.indexOf(c)];
  catNameInput.value = c.name;
  catNameInput.placeholder = first || '이름을 지어 주세요';
  document.getElementById('catNameHint').textContent = first ? `Enter 저장, Esc 취소, 비우면 「${first}」` : 'Enter 저장, Esc 취소, 비우면 이름 없음';
  catNameBox.hidden = false;
  const r = cv.getBoundingClientRect(), w = catNameBox.offsetWidth, h = catNameBox.offsetHeight;
  catNameBox.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left + c.x * S - w / 2))}px`;
  catNameBox.style.top = `${Math.max(40, Math.min(innerHeight - h - 6, r.top + (c.y + 4) * S))}px`;
  catNameInput.focus(); catNameInput.select();
}
function nameDone(save) {
  if (!naming) return;
  const c = naming;
  naming = null;
  catNameBox.hidden = true;
  if (!save) return;
  const was = c.name;
  c.name = [...catNameInput.value.replace(/\s+/g, ' ').trim()].slice(0, 10).join('') || CAT_NAMES[cats.indexOf(c)];
  localStorage.setItem('catNames', JSON.stringify(cats.map((k, i) => (k.name === CAT_NAMES[i] ? '' : k.name))));
  if (c.name === was) return;
  c.petUntil = Date.now() + PET_MS; // 마음에 든다고 하트와 새 이름표
}
catNameInput.addEventListener('keydown', (ev) => {
  if (ev.isComposing) return; // 한글을 조합하는 중의 Enter
  if (ev.key === 'Enter') nameDone(true);
  if (ev.key === 'Escape') { ev.stopPropagation(); nameDone(false); }
});
catNameInput.addEventListener('blur', () => nameDone(true));
window.addEventListener('click', (ev) => { // 이름표는 바닥이나 책상 위에 떠 있으니 방의 다른 클릭보다 먼저
  if (ev.target !== cv || stripOn() || tankOpen || catUnder(ev)) return;
  const c = cats.find((k) => onCatTag(k, ev));
  if (c) { ev.stopImmediatePropagation(); nameCat(c); }
}, true);
cv.addEventListener('contextmenu', (ev) => {
  if (stripOn() || tankOpen) return;
  const c = catUnder(ev) || cats.find((k) => onCatTag(k, ev));
  if (c) { ev.preventDefault(); nameCat(c); }
});
