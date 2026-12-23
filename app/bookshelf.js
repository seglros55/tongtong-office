// 내 책장(방장 창): 책장을 누르면 시, 수필, 그림일기를 쓰고 다시 읽는다. 읽을거리(library.js)도 여기서 편다. 저장은 books.cjs, 펼쳐 보기는 books.js.
'use strict';

const shelfPanel = document.getElementById('shelf'), shelfBody = document.getElementById('shelfBody');
const shelfTitle = document.getElementById('shelfTitle'), shelfNote = document.getElementById('shelfCount'), shelfBack = document.getElementById('shelfBack');
let myBooks = [], turnPage = null;

// 쓰던 글: 판을 닫거나 사무실이 꺼져도 남는다. 열쇠는 고치는 책의 id, 새 책이면 종류
let drafts = {};
try { drafts = JSON.parse(localStorage.getItem('bookDrafts')) || {}; } catch {}
function keepDraft(key, d) {
  if (d && (d.title.trim() || d.text.trim() || /[a-l]/.test(d.pic))) drafts[key] = d; else delete drafts[key];
  try { localStorage.setItem('bookDrafts', JSON.stringify(drafts)); } catch {}
}

async function loadBooks() {
  myBooks = await window.office.books();
  shelfBooks = myBooks.map((b) => bookColor(b.id)); // 방 안 책장 아래 칸(room.js)
}

function toggleShelf(open) {
  if (open) { toggleShare(false); toggleGuestbook(false); toggleArcade(false); toggleFortune(false); toggleWear(false); toggleCoffee(false); toggleToss(false); toggleLike(false); toggleSettings(false); viewCard.hidden = true; }
  if (open === !shelfPanel.hidden) return;
  shelfPanel.hidden = !open;
  if (open) shelfList(); else { turnPage = null; shelfBody.replaceChildren(); }
}
function shelfHead(title, note, back) { shelfTitle.textContent = title; shelfNote.textContent = note; shelfBack.hidden = !back; turnPage = null; shelfBody.scrollTop = 0; }

async function shelfList() {
  await loadBooks();
  if (shelfPanel.hidden) return;
  shelfHead('내 책장', myBooks.length ? `${myBooks.length}권` : '', false);
  const row = mk('div', 'writes');
  for (const [kind, name] of Object.entries(BOOK_KINDS)) {
    const b = mk('button', 'mini', drafts[kind] ? `${name} 이어 쓰기` : `${name} 쓰기`);
    b.addEventListener('click', () => shelfWrite({ kind }));
    row.append(b);
  }
  const covers = mk('div', 'covers');
  fillCovers(covers, myBooks, shelfRead);
  shelfBody.replaceChildren(row, myBooks.length ? covers : mk('p', 'empty', '아직 꽂힌 책이 없어요. 첫 책을 써 볼까요?'));
  addLibrary(shelfBody, libraryRead);
}
function libraryRead(b) {
  shelfHead(LIB_KINDS[b.kind], '', true);
  const pages = mk('div', 'pages');
  shelfBody.replaceChildren(pages);
  turnPage = openPages(pages, b);
}

function shelfRead(id) {
  const b = myBooks.find((x) => x.id === id);
  if (!b) return shelfList();
  shelfHead(BOOK_KINDS[b.kind], '', true);
  const pages = mk('div', 'pages'), acts = mk('div', 'acts');
  const show = mk('button', 'mini'), edit = mk('button', 'mini', drafts[id] ? '이어 고치기' : '고치기'), del = mk('button', 'mini', '지우기');
  const label = () => { show.textContent = b.show ? '손님에게 보여주는 중' : '손님에게 보여주기'; show.classList.toggle('on', b.show); };
  label();
  show.addEventListener('click', async () => { if (await window.office.bookShow(id, !b.show)) { b.show = !b.show; label(); } });
  edit.addEventListener('click', () => shelfWrite(b));
  let sure = false;
  del.addEventListener('click', async () => {
    if (!sure) { sure = true; del.textContent = '정말 지울까요?'; setTimeout(() => { sure = false; del.textContent = '지우기'; }, 4000); return; }
    if (await window.office.bookDel(id)) { keepDraft(id, null); shelfList(); }
  });
  acts.append(show, edit, del);
  shelfBody.replaceChildren(pages, acts);
  turnPage = openPages(pages, b);
  edit.before(pages.querySelector('.turn')); // 쪽 넘기기도 한 줄에
}

function shelfWrite(book) {
  const key = book.id || book.kind, d = drafts[key] || { title: book.title || '', text: book.text || '', pic: book.pic || '' };
  shelfHead(`${BOOK_KINDS[book.kind]} ${book.id ? '고치기' : '쓰기'}`, '', true);
  const title = mk('input', 'title'), text = mk('textarea'), msg = mk('p', 'warn'), done = mk('button', 'mini done', '책장에 꽂기');
  title.maxLength = 30; title.placeholder = '제목'; title.value = d.title;
  text.maxLength = cfg.bookMaxChars; text.value = d.text; text.rows = book.kind === 'diary' ? 3 : 9;
  text.placeholder = { poem: '떠오르는 대로 한 줄씩 적어 보세요', essay: '오늘 든 생각을 편하게 적어 보세요', diary: '오늘 무슨 일이 있었나요?' }[book.kind];
  const keep = () => keepDraft(key, { title: title.value, text: text.value, pic: pad ? pad.pic() : '' });
  const pad = book.kind === 'diary' ? paintPad(d.pic, keep) : null;
  title.addEventListener('input', keep); text.addEventListener('input', keep);
  done.addEventListener('click', async () => {
    done.disabled = true;
    const r = await window.office.bookSave({ id: book.id, kind: book.kind, title: title.value, text: text.value, pic: pad ? pad.pic() : '' });
    done.disabled = false;
    if (!r || r.error) { msg.textContent = r ? r.error : '저장하지 못했어요. 쓰던 글은 그대로 있어요.'; return; }
    keepDraft(key, null);
    touchTune('shelf');
    await loadBooks();
    if (!shelfPanel.hidden) shelfRead(r.id);
  });
  const acts = mk('div', 'acts');
  acts.append(msg, done);
  if (pad) { pad.side.append(acts); shelfBody.replaceChildren(title, pad.box, text); } else shelfBody.replaceChildren(title, text, acts);
  (title.value ? text : title).focus();
}

// 도트 그림판
function paintPad(start, changed) {
  let cells = (start || '.'.repeat(PIC_W * PIC_H)).split(''), tool = 'pen', color = 'a', last = null;
  const past = [], box = mk('div', 'pad'), cv2 = mk('canvas'), side = mk('div', 'side'), inks = mk('div', 'inks'), tools = mk('div', 'tools');
  cv2.width = PIC_W * 7; cv2.height = PIC_H * 7;
  const paint = () => drawPic(cv2, cells.join(''));
  const ink = () => (tool === 'rub' ? '.' : color);
  const put = (x, y) => { // 펜은 한 칸, 지우개는 세 칸 네모
    const r = tool === 'rub' ? 1 : 0;
    for (let j = y - r; j <= y + r; j++) for (let i = x - r; i <= x + r; i++) if (i >= 0 && j >= 0 && i < PIC_W && j < PIC_H) cells[j * PIC_W + i] = ink();
  };
  const fill = (x, y) => {
    const from = cells[y * PIC_W + x], todo = [[x, y]];
    if (from === color) return;
    while (todo.length) {
      const [i, j] = todo.pop();
      if (i < 0 || j < 0 || i >= PIC_W || j >= PIC_H || cells[j * PIC_W + i] !== from) continue;
      cells[j * PIC_W + i] = color;
      todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
    }
  };
  const at = (ev) => { const r = cv2.getBoundingClientRect(); return [Math.floor(((ev.clientX - r.left) / r.width) * PIC_W), Math.floor(((ev.clientY - r.top) / r.height) * PIC_H)]; };
  cv2.addEventListener('pointerdown', (ev) => {
    if (ev.button) return;
    const [x, y] = at(ev);
    past.push(cells.slice()); if (past.length > 50) past.shift();
    if (tool === 'fill') { if (x >= 0 && y >= 0 && x < PIC_W && y < PIC_H) fill(x, y); changed(); } else { cv2.setPointerCapture(ev.pointerId); last = [x, y]; put(x, y); }
    paint(); undo.disabled = false;
  });
  cv2.addEventListener('pointermove', (ev) => {
    if (!last) return;
    const [x, y] = at(ev), n = Math.max(Math.abs(x - last[0]), Math.abs(y - last[1]));
    for (let i = 1; i <= n; i++) put(Math.round(last[0] + ((x - last[0]) * i) / n), Math.round(last[1] + ((y - last[1]) * i) / n)); // 빨리 그어도 끊기지 않게
    last = [x, y]; paint();
  });
  for (const e of ['pointerup', 'pointercancel']) cv2.addEventListener(e, () => { if (last) { last = null; changed(); } });
  const marks = () => {
    for (const b of inks.children) b.classList.toggle('on', tool !== 'rub' && b.dataset.c === color);
    for (const b of tools.children) b.classList.toggle('on', b.dataset.t === tool);
  };
  PAINTS.forEach((c, i) => {
    const b = mk('button', 'ink'); b.style.background = c; b.dataset.c = String.fromCharCode(97 + i);
    b.addEventListener('click', () => { color = b.dataset.c; if (tool === 'rub') tool = 'pen'; marks(); });
    inks.append(b);
  });
  for (const [t, name] of [['pen', '펜'], ['fill', '채우기'], ['rub', '지우개']]) {
    const b = mk('button', 'mini', name); b.dataset.t = t;
    b.addEventListener('click', () => { tool = t; marks(); });
    tools.append(b);
  }
  const undo = mk('button', 'mini', '되돌리기'); undo.disabled = true;
  undo.addEventListener('click', () => { if (past.length) cells = past.pop(); undo.disabled = !past.length; paint(); changed(); });
  tools.append(undo);
  side.append(inks, tools); box.append(cv2, side);
  marks(); paint();
  return { box, side, pic: () => cells.join('') };
}

shelfBack.addEventListener('click', shelfList);
document.getElementById('shelfClose').addEventListener('click', () => toggleShelf(false));
document.addEventListener('keydown', (ev) => {
  if (shelfPanel.hidden || ev.isComposing) return;
  if (ev.key === 'Escape') toggleShelf(false); // 쓰던 글은 남아 있다
  if (turnPage && ev.key === 'ArrowRight') turnPage(1);
  if (turnPage && ev.key === 'ArrowLeft') turnPage(-1);
});
loadBooks();
