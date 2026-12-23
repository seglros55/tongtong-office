// 원기획 좋아요: 화이트보드 위 액자를 누르면 하트를 하루에 하나 보내고, 원기획이 만든 게임과 이야기로 이어진다.
// 모인 하트는 방장 창이 세어 손님에게 알려 준다(이 사무실에서 누른 것만). 방장 창과 손님 화면이 같이 쓴다.
'use strict';

const MAKER = '원기획';
const MAKER_LINKS = { // 열 수 있는 주소는 이 둘뿐(main.cjs도 같은 이름으로 연다)
  story: ['📖 만든 이야기 읽기', 'https://won-plan.com/posts/playing-arcade-while-ai-works'],
  star: ['⭐ 깃허브에서 별 눌러 주기', 'https://github.com/seglros55/tongtong-office'],
};
const LIKE_FRAME = { x: 243, y: 17 };
const likes = { n: 0, today: [] }; // 모두 몇 개, 오늘 누른 이름들
let likePanel = null; // 열려 있는 판을 다시 그리는 함수

function likeHeart(x, y, k, color) { // k: 점 하나 크기
  const p = (dx, dy, w, h) => rect(x + dx * k, y + dy * k, w * k, h * k, color);
  p(1, 0, 2, 1); p(4, 0, 2, 1); p(0, 1, 7, 2); p(1, 3, 5, 1); p(2, 4, 3, 1); p(3, 5, 1, 1);
}
TOUCH.like = { at: [241, 15, 259, 30], ms: 2600, f: (a) => {
  for (let i = 0; i < 9; i++) {
    const k = a / 2600 * 1.6 - i * 0.07;
    if (k > 0 && k < 1) likeHeart(LIKE_FRAME.x + 3 + Math.sin(i * 2.4) * 16 * k + Math.sin(a / 200 + i) * 2, LIKE_FRAME.y + 10 + k * 34, 1, [C.ramen, C.catPink, C.hand][i % 3]);
  }
} };
function drawLikeFrame(t) {
  const { x, y } = LIKE_FRAME, beat = Math.floor(t / 450) % 4 === 0 ? 1 : 0;
  rect(x, y, 14, 12, C.woodDark); rect(x + 1, y + 1, 12, 10, C.paper);
  likeHeart(x + 3.5, y + 3 - beat, 1, C.ramen);
}

function setLikes(n, today) { likes.n = n; likes.today = today; if (likePanel) likePanel(); }
function likesClean(m) { return [Math.max(0, Math.floor(Number(m.n) || 0)), (Array.isArray(m.today) ? m.today : []).filter((s) => typeof s === 'string').slice(0, 30)]; }
// how: { name(), press(), arcade(), open(id) 또는 없음(손님은 그냥 링크) }
function fillLike(box, how) {
  const heart = mk('button', 'likebtn'), count = mk('b', 'likecount'), who = mk('p', 'note'), links = mk('div', 'likelinks');
  heart.type = 'button';
  heart.addEventListener('click', () => { heart.disabled = true; how.press(); setTimeout(() => likePanel && likePanel(), 1500); }); // 답이 안 오면 다시 누를 수 있게
  const play = mk('button', 'fortunebtn', '🕹️ 원기획이 만든 게임 해 보기');
  play.type = 'button'; play.addEventListener('click', how.arcade);
  links.append(play, ...Object.entries(MAKER_LINKS).map(([id, [name, url]]) => {
    const a = mk('a', 'weartext', name); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    if (how.open) a.addEventListener('click', (ev) => { ev.preventDefault(); how.open(id); });
    return a;
  }));
  likePanel = () => {
    const mine = likes.today.includes(how.name());
    heart.disabled = mine; heart.textContent = mine ? '💛 오늘도 고마워요!' : `🤍 ${MAKER} 좋아요`;
    count.textContent = `지금까지 좋아요 ${likes.n}개`;
    who.textContent = likes.today.length ? `오늘 누른 사람: ${likes.today.slice(0, 5).join(', ')}${likes.today.length > 5 ? ` 말고도 ${likes.today.length - 5}명` : ''}` : '오늘은 아직 아무도 안 눌렀어요';
  };
  box.replaceChildren(mk('p', 'likehello', `이 사무실을 만든 사람은 ${MAKER}이에요. 고양이도 낚시도 퍼즐도 하나씩 만들고 있어요.`), heart, count, who, links);
  likePanel();
}
