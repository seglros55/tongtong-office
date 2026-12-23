// 환경설정(방장 창): 손님 책상 팻말, 방장 칭호, 그리고 같이 사는 친구 셋을 고양이와 강아지 가운데서 고르고 이름을 짓는다. 고르면 바로 바뀌고 손님 화면에도 간다(visit.js).
// 어떤 친구가 있는지는 catart.js의 CAT_FUR, 바꾸고 저장하는 것은 cat.js의 setPet과 renamePet이 맡는다.
'use strict';

const setPanel = document.getElementById('settings'), petCards = document.getElementById('petCards'), petPick = document.getElementById('petPick');
const setBtn = document.getElementById('setBtn');
const PET_JOBS = ['결재 알림과 위로 담당', '높은 곳이나 깔개를 좋아해요', '어항 구경을 좋아해요'];
let petSlot = 0; // 고르는 중인 자리

// 방에 그리는 그림을 작은 판에 그대로 그린다
function petPicture(coat, k) {
  const small = document.createElement('canvas'), room = ctx, dress = decor;
  small.width = 22 * k; small.height = 20 * k;
  ctx = small.getContext('2d');
  decor = {}; // 산타 모자는 벗고
  try { ctx.scale(k, k); ctx.translate(12, 19); drawCatAt(0, 0, 1, 'sit', 1000, coat); } finally { ctx = room; decor = dress; }
  return small;
}
function petButton(cls, on, press) {
  const b = mk('button', cls);
  b.type = 'button'; b.setAttribute('aria-pressed', on); b.classList.toggle('on', on);
  b.addEventListener('click', press);
  return b;
}
function fillPets() {
  petCards.replaceChildren(...cats.map((c, i) => {
    const box = mk('div', 'petcard'), face = petButton('petface', i === petSlot, () => { petSlot = i; fillPets(); });
    const name = document.createElement('input');
    face.title = '누르고 아래에서 친구를 골라요';
    face.append(petPicture(c.coat, 3), mk('span', '', CAT_FUR[c.coat].name));
    name.maxLength = 10; name.value = c.name; name.placeholder = firstName(c) || '이름 짓기'; name.setAttribute('aria-label', `${i + 1}번째 친구 이름`);
    name.addEventListener('change', () => { renamePet(c, name.value); name.value = c.name; });
    name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) name.blur(); });
    box.append(face, name, mk('small', '', PET_JOBS[i]));
    return box;
  }));
  const part = (title, dog) => {
    const grid = mk('div', 'petgrid');
    for (const [coat, f] of Object.entries(CAT_FUR)) {
      if (Boolean(f.dog) !== dog) continue;
      const b = petButton('petkind', cats[petSlot].coat === coat, () => { setPet(petSlot, coat); fillPets(); });
      b.append(petPicture(coat, 2), mk('span', '', f.name));
      grid.append(b);
    }
    return [mk('h4', '', title), grid];
  };
  petPick.replaceChildren(...part('고양이', false), ...part('강아지', true));
}

// 책상 앞 팻말 글자(내 책상, 손님 책상). 쓰는 대로 바로 바뀌고 저장된다. 비우면 처음 글자
const SIGNS = [
  { box: document.getElementById('mineText'), key: 'hostSign', first: HOST_MAT, get: () => hostSign, set: (v) => { hostSign = v; } },
  { box: document.getElementById('signText'), key: 'guestSign', first: MAT_NAME, get: () => guestSign, set: (v) => { guestSign = v; } },
];
let signWait = 0;
for (const s of SIGNS) {
  s.box.placeholder = s.first;
  s.box.addEventListener('focus', () => setTimeout(() => s.box.select())); // 누르면 통째로 골라져서 바로 새로 쓴다
  s.box.addEventListener('input', () => {
    s.set(cleanText(s.box.value, 8) || s.first);
    localStorage.setItem(s.key, s.get());
    clearTimeout(signWait); signWait = setTimeout(sendLent, 300); // 손님 화면에도(visit.js)
  });
  s.box.addEventListener('blur', () => { s.box.value = s.get(); });
  s.box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) s.box.blur(); });
}

// 방장 칭호(fun.js). 손님 화면의 내 이름표와 이 창의 「나」 앞에 붙는다
function sendHonor(id) {
  for (const w of [peers.get('me'), player]) if (w) w.honor = id;
  if (cfg && sharing()) window.office.shareMine(myState());
}
function honorNews(text) { toastNote(`${text}!`); pushTicker(myName(), text, C.hand, true); }
let caredAt = 0;
function honorCare() { const t = Date.now(); if (t - caredAt >= 1500) { caredAt = t; honorAdd('care'); } } // 연달아 누른 것은 한 번
function honorMet(who) { if (honorCount.met.length < 5 && !honorCount.met.includes(who)) { honorCount.met.push(who); saveHonors(); } }
setInterval(() => { if (cfg) { honorDay(); checkHonors(); } }, 1000);

// 캐릭터 코디(wear.js): 「나」는 손님 화면과 게임할 때의 모습이고, 직원은 세션마다 따로 고른다
const wearPanel = document.getElementById('wear');
function plainOf(w) { return w.plain || { shirt: w.shirt, hair: w.hair }; }
function fillWardrobe(sid) {
  const p = people.get(sid), tabs = document.getElementById('wearWho');
  const tab = (name, id) => { const b = el('button', `weartext${id === (p ? sid : '') ? ' on' : ''}`, name); b.type = 'button'; b.addEventListener('click', () => fillWardrobe(id)); return b; };
  tabs.replaceChildren(tab('나', ''), ...[...people.values()].filter((w) => !w.leaving).map((w) => tab(nameOf(w), w.sid)));
  document.getElementById('wearNote').textContent = p ? '이 직원이 일하는 동안 이 모습이에요. 새 세션은 새 모습으로 와요.' : '손님 화면과 게임기 앞에서 내가 이 모습으로 보여요.';
  const mine = { plain: plainOf(makeWalker(`peer-${myName()}`, 0, 0)), look: shareState.look, wear: shareState.wear, set: (look, wear) => {
    Object.assign(shareState, { look, wear }); dress(player, wear); // 저장이 돌아오기 전에도 바로
    window.office.shareSave({ look, wear });
    if (cfg && chatting()) window.office.shareMine(myState());
  } };
  const staff = p && { plain: plainOf(p), look: lookOf(p), wear: p.wear, set: (look, wear) => {
    if (look !== lookOf(p)) setStaffLook(p, look);
    dress(p, wear);
    delete staffWear[sid];
    staffWear = Object.fromEntries([...Object.entries(staffWear), [sid, wear]].slice(-300));
    localStorage.setItem('staffWear', JSON.stringify(staffWear));
  } };
  fillWear(document.getElementById('wearBody'), staff || mine);
}
function toggleWear(open, sid = '') {
  if (open) { toggleShare(false); toggleGuestbook(false); toggleShelf(false); toggleSettings(false); toggleArcade(false); toggleFortune(false); toggleCoffee(false); toggleToss(false); toggleLike(false); fillWardrobe(sid); }
  wearPanel.hidden = !open;
}
document.getElementById('wearBtn').addEventListener('click', () => toggleWear(true));
document.getElementById('wearClose').addEventListener('click', () => toggleWear(false));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !wearPanel.hidden) toggleWear(false); });

function toggleSettings(open) {
  if (open) { toggleShare(false); toggleGuestbook(false); toggleArcade(false); toggleFortune(false); toggleWear(false); toggleCoffee(false); toggleToss(false); toggleLike(false); toggleShelf(false); viewCard.hidden = true; closeInfo(); }
  if (open === !setPanel.hidden) return;
  if (!open && setPanel.contains(document.activeElement)) document.activeElement.blur(); // 쓰던 이름도 저장된다
  setPanel.hidden = !open;
  setBtn.classList.toggle('on', open);
  if (open) { fillPets(); fillHonors(); for (const s of SIGNS) s.box.value = s.get(); }
}
setBtn.addEventListener('click', () => toggleSettings(setPanel.hidden));
document.getElementById('setClose').addEventListener('click', () => toggleSettings(false));
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !setPanel.hidden) toggleSettings(false); });
