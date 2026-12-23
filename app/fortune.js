// 운세 자판기: 하루에 한 장씩 뽑는 가벼운 사무실 운세. 방장 창과 손님 화면이 같이 쓰고, 뽑은 것은 저마다 자기 화면에만 남는다.
// 생일이나 이름은 묻지 않는다. 채팅에 자랑하기를 눌러야만 남에게 보인다(sayChat은 talk.js와 guest.js에 있다).
'use strict';

const FORTUNES = [ // 웃긴 말과 좋은 말만. 건강, 돈, 겁주는 말은 넣지 않는다
  '저장을 자주 하면 복이 와요', '미뤄 둔 일이 생각보다 금방 끝나요', '오늘 고른 점심이 정답이에요', '무심코 던진 말이 좋은 아이디어가 돼요',
  '찾던 물건이 늘 두던 곳에서 나와요', '답장이 생각보다 빨리 와요', '고양이가 먼저 다가오는 날이에요', '첫 번째로 떠오른 생각이 맞아요',
  '엘리베이터가 딱 맞춰 와요', '회의가 예정보다 일찍 끝나요', '커피가 유난히 맛있게 내려져요', '실수한 줄 알았는데 더 좋아졌어요',
  '오늘의 농담은 꼭 통해요', '배터리가 끝까지 버텨 줘요', '신호등이 줄줄이 초록불이에요', '좋아하는 노래가 우연히 나와요',
  '모르던 단축키를 하나 알게 돼요', '아무도 못 본 걸 혼자 발견해요', '칭찬 한마디가 두 배로 돌아와요', '딴짓하다가 답을 찾아요',
  '오늘은 천천히 해도 제시간에 끝나요', '창밖을 보면 구름이 뭔가를 닮았어요', '간식이 하나 더 들어 있어요', '잊고 있던 메모가 도움이 돼요',
  '한 번에 통과하는 날이에요', '먼저 인사하면 재미있는 일이 생겨요', '오늘은 의자가 유난히 편해요', '고민하던 두 가지가 다 정답이에요',
  '새로 고침 한 번이면 풀려요', '책상을 치우면 영감이 나와요', '오늘의 직감은 별 다섯 개예요', '누군가 당신 이야기를 좋게 하고 있어요',
  '낮잠 같은 여유가 찾아와요', '이름을 적어 두면 잃어버리지 않아요', '질문 하나가 한 시간을 아껴 줘요', '오늘 만든 건 오래 쓰게 돼요',
  '물고기도 당신을 기다렸어요', '걱정하던 일은 이미 해결됐어요', '아무 버튼이나 눌러도 괜찮은 날이에요', '평소보다 글이 술술 써져요',
  '오래된 친구에게 연락이 와요', '비밀번호를 한 번에 맞혀요', '작은 친절이 크게 돌아와요', '오늘은 줄이 짧은 쪽에 서게 돼요',
  '어려운 부탁도 웃으면서 풀려요', '잠깐 쉬었더니 답이 보여요', '오늘 고른 색이 잘 어울려요', '마지막 조각이 딱 맞아요',
  '새로운 취미가 말을 걸어요', '오늘은 틀려도 귀여워요', '주머니에서 반가운 게 나와요', '다들 당신 의견을 궁금해해요',
  '오늘 할 일이 어제보다 적어요', '재미있는 이야기를 하나 듣게 돼요', '칼퇴의 기운이 감돌아요', '무엇이든 두 번째 시도에 성공해요',
  '박수 받을 일이 하나 생겨요', '오늘 웃은 만큼 내일도 웃어요', '평범해 보여도 기억에 남을 날이에요', '지금 여기 온 게 첫 번째 행운이에요',
];
const LUCKY = [ // 행운의 물건은 모두 이 방에 있는 것
  ['어항', '물고기에게 먹이를 주고 시작해요'], ['커피 머신', '한 잔 내리면 기운이 차요'], ['캣타워', '방울을 흔들면 친구들이 모여요'],
  ['소파', '잠깐 앉았다 가요'], ['LP판', '노래를 한 번 바꿔 봐요'], ['게임기 TV', '딱 한 판만 해요'], ['책장', '한 쪽만 읽어도 좋아요'],
  ['화분', '누르면 꽃이 피어요'], ['뻐꾸기시계', '뻐꾹 소리를 들으면 좋아요'], ['전화기', '반가운 벨 소리가 울려요'],
  ['파쇄기', '걱정은 드르륵 갈아 버려요'], ['코르크 보드', '쪽지 한 장을 읽어 봐요'], ['화이트보드', '오늘의 그림을 구경해요'], ['창문', '하늘을 한 번 올려다봐요'],
];
const FORTUNE_KEEP = 40; // 최근에 나온 말은 이만큼 지나야 다시 나온다

let fortune = { day: '', line: 0, item: 0, star: 5, pet: 0, told: false, past: [] };
try {
  const k = JSON.parse(localStorage.getItem('fortune')) || {}, int = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
  fortune = { day: String(k.day || ''), line: int(k.line, FORTUNES.length), item: int(k.item, LUCKY.length), star: Math.max(3, int(k.star, 6)), pet: int(k.pet, 3), told: k.told === true,
    past: (Array.isArray(k.past) ? k.past : []).filter((i) => Number.isInteger(i)).slice(-FORTUNE_KEEP) };
} catch {}
function saveFortune() { try { localStorage.setItem('fortune', JSON.stringify(fortune)); } catch {} }
function fortuneDrawn() { return fortune.day === new Date().toDateString(); } // 자정이 지나면 새로 뽑는다
function drawFortune() {
  if (fortuneDrawn()) return;
  const any = (n) => Math.floor(Math.random() * n), fresh = FORTUNES.map((_, i) => i).filter((i) => !fortune.past.includes(i));
  const line = fresh[any(fresh.length)];
  fortune = { day: new Date().toDateString(), line, item: any(LUCKY.length), star: 3 + any(3), pet: any(3), told: false, past: [...fortune.past, line].slice(-FORTUNE_KEEP) };
  saveFortune();
}
function fortuneBrag() { return `🔮 오늘의 운세 ${'★'.repeat(fortune.star)} ${FORTUNES[fortune.line]}. 행운의 물건은 ${LUCKY[fortune.item][0]}!`; }

// ---- 판: petName(n)은 n번째 동물 친구 이름, canTell()은 지금 채팅에 쓸 수 있는지 ----
let fortuneShake = null;
function fillFortune(box, petName, canTell) {
  clearTimeout(fortuneShake);
  const button = (text, press) => { const b = mk('button', 'fortunebtn', text); b.type = 'button'; b.addEventListener('click', press); return b; };
  if (!fortuneDrawn()) {
    const ball = mk('div', 'fortuneball'), pull = button('운세 뽑기', () => {
      pull.disabled = true; ball.classList.add('shake');
      fortuneShake = setTimeout(() => { drawFortune(); fillFortune(box, petName, canTell); }, 700);
    });
    box.replaceChildren(ball, mk('p', 'fortunenote', '하루에 한 장, 오늘의 사무실 운세예요'), pull);
    return;
  }
  const [item, tip] = LUCKY[fortune.item], pet = petName(fortune.pet), star = mk('div', 'fortunestar', '★'.repeat(fortune.star) + '☆'.repeat(5 - fortune.star));
  star.setAttribute('role', 'img'); star.setAttribute('aria-label', `별 다섯 개 가운데 ${fortune.star}개`);
  const card = mk('div', 'fortunecard'), row = (a, b) => { const p = mk('p', '', ''); p.append(mk('b', '', a), mk('span', '', b)); return p; };
  card.append(star, mk('h3', '', FORTUNES[fortune.line]), row('행운의 물건', `${item}, ${tip}`));
  if (pet) card.append(row('오늘의 단짝', pet));
  const said = mk('p', 'fortunenote', '내일 또 한 장 뽑을 수 있어요');
  const tell = button(fortune.told ? '채팅에 자랑했어요' : '채팅에 자랑하기', () => {
    if (!sayChat(fortuneBrag())) { said.textContent = '조금 뒤에 다시 눌러 주세요'; return; }
    fortune.told = true; saveFortune();
    tell.disabled = true; tell.textContent = '채팅에 자랑했어요';
  });
  tell.disabled = fortune.told;
  box.replaceChildren(card, ...(canTell() ? [tell] : []), said);
}

// ---- 자판기: 왼쪽 벽, LP 아래. 오늘 아직 안 뽑았으면 위쪽 별이 깜빡인다 ----
const FORTUNE_BOX = { x: 1, y: 130 };
TOUCH.fortune = { at: [0, 102, 14, 131], ms: 1100, text: '덜컹' };
function drawFortuneBox(t) {
  const a = touchAge('fortune', t), x = FORTUNE_BOX.x + (a >= 0 && a < 600 ? Math.floor(a / 80) % 2 : 0), y = FORTUNE_BOX.y;
  const lit = fortuneDrawn() || Math.floor(t / 600) % 2;
  rect(x + 5, y - 28, 2, 1, lit ? C.hand : C.warn); rect(x + 3, y - 27, 6, 1, lit ? C.hand : C.warn); rect(x + 4, y - 26, 4, 1, lit ? C.hand : C.warn); // 별
  rect(x, y - 25, 12, 24, C.trim); rect(x + 1, y - 24, 10, 22, C.ribbon); rect(x + 1, y - 2, 2, 2, C.trim); rect(x + 9, y - 2, 2, 2, C.trim);
  rect(x + 2, y - 23, 8, 10, C.jar); // 유리 안의 캡슐
  const balls = [C.bad, C.hand, C.pinTerm, C.pinDesk, C.catPink, C.hand, C.bad, C.pinDesk];
  balls.forEach((c, i) => { const bx = x + 2 + (i % 4) * 2, by = y - 15 - Math.floor(i / 4) * 3 - (i % 2); rect(bx, by, 2, 2, c); rect(bx, by, 1, 1, C.paper); });
  rect(x + 2, y - 23, 1, 5, C.paper);
  rect(x + 8, y - 11, 2, 2, C.hand); rect(x + 2, y - 11, 4, 1, C.paper); // 손잡이와 글자
  rect(x + 3, y - 8, 6, 5, C.bg);
  if (a >= 600) { rect(x + 5, y - 5, 2, 2, C.hand); rect(x + 5, y - 5, 1, 1, C.paper); } // 캡슐이 떨어졌다
}
