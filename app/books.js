// 책장의 책 그리기와 펼쳐 보기. 앱(bookshelf.js)과 손님 화면(guestplay.js)이 같이 쓴다.
'use strict';

const BOOK_KINDS = { poem: '시', essay: '수필', diary: '그림일기' };
const PIC_W = 40, PIC_H = 24; // 그림일기 도트 칸
// 물감. 그림에는 글자 하나(a~l)로 남는다. 순서를 바꾸면 예전 그림 색이 바뀐다
const PAINTS = ['#2a2639', '#8a5a3b', '#e0605a', '#f09a4a', '#ffd23f', '#7ac46a', '#2f7048', '#8fd0ff', '#3a6fd8', '#b57ae0', '#f6b8c8', '#f2c59f'];

function mk(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
function bookColor(id) { return BOOKS[hash(id) % BOOKS.length]; }
function bookDay(at) { return new Date(at).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }); }

function drawPic(canvas, pic) {
  const g = canvas.getContext('2d'), n = canvas.width / PIC_W;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < PIC_W * PIC_H; i++) {
    const c = PAINTS[(pic || '').charCodeAt(i) - 97];
    if (c) { g.fillStyle = c; g.fillRect((i % PIC_W) * n, Math.floor(i / PIC_W) * n, n, n); }
  }
}

// 읽을거리(library.js): 글이 길어서 책장을 처음 열 때 한 번만 불러온다
const LIB_KINDS = { ...BOOK_KINDS, story: '단편' };
let libKind = 'poem'; // 보던 칸
let libraryLoad = null;
function loadLibrary() {
  return libraryLoad ??= new Promise((done) => {
    const s = document.createElement('script');
    s.src = 'library.js';
    s.onload = () => done(LIBRARY);
    s.onerror = () => { libraryLoad = null; s.remove(); done([]); };
    document.head.append(s);
  });
}
// 내 책 아래에 이어 붙인다. 종류 단추를 누르면 그 종류만 보인다
function addLibrary(box, open) {
  const part = mk('div', 'library'), covers = mk('div', 'covers');
  const kinds = mk('div', 'kinds');
  part.append(mk('h4', '', '읽을거리'), kinds, covers);
  box.append(part);
  loadLibrary().then((all) => {
    if (!all.length) return covers.replaceWith(mk('p', 'empty', '읽을거리를 불러오지 못했어요. 책장을 닫았다 다시 열어 주세요.'));
    const source = mk('p', 'source'), tabs = Object.entries(LIB_KINDS).map(([kind, name]) => {
      const t = mk('button', 'mini', `${name} ${all.filter((b) => b.kind === kind).length}`);
      t.addEventListener('click', () => pick(kind));
      return [kind, t];
    });
    const pick = (kind) => {
      libKind = kind;
      for (const [k, t] of tabs) t.classList.toggle('on', k === kind);
      fillCovers(covers, all.filter((b) => b.kind === kind).reverse(), (id) => open(all.find((b) => b.id === id)));
      source.textContent = kind === 'diary' ? '통통사무실 고양이들이 쓴 그림일기예요.' : '저작권 보호 기간이 끝난 글이에요. 위키문헌에서 가져왔어요.';
    };
    kinds.append(...tabs.map(([, t]) => t));
    part.append(source);
    pick(libKind);
  });
}
// 책갈피: 길어서 여러 번에 나눠 읽는 읽을거리만, 읽던 데를 0~1로 기억한다
let marks = {};
try { marks = JSON.parse(localStorage.getItem('bookMarks')) || {}; } catch {}
function keepMark(id, at, all) {
  if (at > 0 && at < all - 1) marks[id] = at / (all - 1); else delete marks[id]; // 끝까지 읽으면 다음에는 처음부터
  try { localStorage.setItem('bookMarks', JSON.stringify(marks)); } catch {}
}

// 책 표지들
function fillCovers(box, list, open) {
  box.replaceChildren(...[...list].reverse().map((b) => { // 새 책이 앞
    const c = mk('button', 'cover');
    c.style.background = bookColor(b.id);
    c.title = b.by ? `${b.by}, ${b.year}년` : bookDay(b.at);
    c.append(mk('small', '', b.by || BOOK_KINDS[b.kind] || ''), mk('b', '', b.title));
    if (marks[b.id]) c.append(mk('i', '', '읽는 중'));
    c.addEventListener('click', () => open(b.id));
    return c;
  }));
}

// 펼친 책: 글을 쪽 너비로 나눠 담고 한 쪽씩 넘긴다
function openPages(box, b) {
  const paper = mk('div', `paper ${b.kind}`), flow = mk('div', 'flow'), nav = mk('div', 'turn');
  const head = mk('div', 'head');
  head.append(mk('b', '', b.title), mk('small', '', b.by ? `${b.by}, ${b.year}년` : bookDay(b.at)));
  flow.append(head);
  if (b.pic) { const c = mk('canvas', 'pic'); c.width = PIC_W * 5; c.height = PIC_H * 5; drawPic(c, b.pic); flow.append(c); }
  flow.append(mk('p', '', b.text));
  paper.append(flow);
  const prev = mk('button', 'mini', '이전'), no = mk('span', 'count'), next = mk('button', 'mini', '다음');
  nav.append(prev, no, next);
  box.replaceChildren(paper, nav);
  const count = () => Math.max(1, Math.round((flow.scrollWidth + 40) / (flow.clientWidth + 40)));
  let at = b.by && marks[b.id] ? Math.round(marks[b.id] * (count() - 1)) : 0;
  const turn = (d) => {
    const gap = 40, w = flow.clientWidth, all = count();
    at = Math.max(0, Math.min(all - 1, at + d));
    if (b.by) keepMark(b.id, at, all);
    flow.style.transform = `translateX(${-at * (w + gap)}px)`;
    no.textContent = `${at + 1} / ${all}`;
    prev.disabled = at === 0; next.disabled = at === all - 1;
    nav.hidden = all === 1;
  };
  prev.addEventListener('click', () => turn(-1)); next.addEventListener('click', () => turn(1));
  turn(0);
  return turn;
}
