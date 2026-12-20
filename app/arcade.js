// 게임기 TV: 누르면 통통 오락실의 수학 게임 목록이 뜬다. 방장 창과 손님 화면이 같이 쓴다.
// 고른 게임을 어디에 띄울지는 부르는 쪽이 정한다(방장은 작은 창, 손님은 방 위에 겹쳐서).
'use strict';

const ARCADE_URL = 'https://move-just-one.pages.dev';
const ARCADE_GAMES = [ // 이름과 순서는 통통 오락실과 같게. id가 곧 주소
  ['move-just-one', '🔥', '딱 하나만 옮겨봐', '성냥개비 퍼즐'],
  ['rect-sum', '🟩', '딱 맞게 묶어봐', '숫자 퍼즐'],
  ['sudoku', '🔢', '딱 한 번씩 스도쿠', '스도쿠'],
  ['draw-once', '✏️', '딱 한 번에 그려봐', '한붓그리기'],
  ['find-rule', '🔍', '딱 규칙을 찾아봐', '규칙 찾기'],
  ['number-link', '🔗', '딱 숫자만큼 이어봐', '숫자 잇기'],
  ['find-liar', '🕵️', '딱 거짓말을 찾아봐', '추리 퍼즐'],
];
function fillArcade(box, play) {
  box.replaceChildren(...ARCADE_GAMES.map(([id, icon, name, genre]) => {
    const b = document.createElement('button'), small = document.createElement('small');
    b.className = 'cartridge'; b.type = 'button';
    small.textContent = genre;
    b.append(`${icon} ${name}`, small);
    b.addEventListener('click', () => play(id, name));
    return b;
  }));
}

// 소파 왼쪽, 방명록 탁자 바로 옆. playing이면 화면에서 게임이 돌아간다
const TV = { x: 164, y: 82 };
function drawTv(t, playing) {
  const { x, y } = TV, sx = x + 3, sy = y - 20;
  rect(x + 6, y - 26, 1, 3, C.metal); rect(x + 13, y - 26, 1, 3, C.metal); rect(x + 7, y - 24, 1, 2, C.metal); rect(x + 12, y - 24, 1, 2, C.metal); // 더듬이
  rect(x, y - 8, 20, 6, C.wood); rect(x, y - 8, 20, 1, C.woodLight); rect(x + 1, y - 2, 2, 2, C.woodDark); rect(x + 17, y - 2, 2, 2, C.woodDark); // 받침
  rect(x + 3, y - 6, 9, 3, C.paper); rect(x + 4, y - 5, 2, 1, C.metal); rect(x + 8, y - 5, 1, 1, C.bad); rect(x + 10, y - 5, 1, 1, C.pinDesk); // 게임기
  rect(x + 14, y - 5, 4, 2, C.metalDark); rect(x + 15, y - 7, 1, 2, C.metal); rect(x + 14, y - 8, 3, 2, C.bad); // 빨강 조이스틱
  rect(x + 1, y - 22, 18, 14, C.trim); rect(x + 17, y - 19, 1, 1, C.hand); rect(x + 17, y - 17, 1, 1, C.metal);
  rect(sx, sy, 13, 10, playing ? C.screen : C.hand);
  if (playing) { // 블록이 하나씩 채워진다
    const n = Math.floor(t / 260) % 16;
    for (let i = 0; i < 12 && i <= n; i++) rect(sx + 1 + (i % 4) * 3, sy + 1 + Math.floor(i / 4) * 3, 2, 2, C[['bad', 'hand', 'pinTerm', 'pinDesk'][(i * 3 + Math.floor(i / 4)) % 4]]);
    return;
  }
  const tilt = [0, -1, 0, 1][Math.floor(t / 500) % 4]; // 쉬는 동안엔 오락실 간판: 빨강 조이스틱이 까딱까딱
  rect(sx + 3, sy + 7, 7, 2, C.trim); rect(sx + 6, sy + 4, 1, 3, C.trim); rect(sx + 5 + tilt, sy + 1, 3, 3, C.bad);
}
