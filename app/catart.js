// 고양이 그림: 자세별 고양이, 밥그릇, 츄르통, 간식, 하트, 야옹. 그리기만 하고 움직임은 cat.js가 맡는다.
// 글자 한 칸이 1픽셀이다. 글자가 가리키는 색은 CAT_FUR에 있고, 실제 색은 room.js의 PALETTE에 있다.
'use strict';

const PET_MS = 1800;
const MEALS = { churu: { ms: 4500, speed: 95 }, bowl: { ms: 6000, speed: 55 }, snack: { ms: 2500, speed: 65 } };
const BOWL = { x: 303, y: 90 }, CHURU = { x: 314, y: 84 }; // 방의 밥그릇과 츄르통(발 기준)
const TOWER = { x: 309, y: 174, top: 134 }; // 캣타워(발 기준)와 고양이가 눕는 꼭대기 높이

// 털색: orange는 치즈 고양이, blue는 러시안 블루 「황제」(줄무늬가 거의 안 보이고 초록 눈), white는 하얀 고양이(분홍 귀와 코, 올리브색 눈)
const CAT_FUR = {
  orange: { o: 'cat', d: 'catDark', w: 'catLight', p: 'catPink', collar: 'bad' },
  blue: { o: 'blueCat', d: 'blueCatDark', w: 'blueCatLight', p: 'blueCatPink', collar: 'ribbon', eye: 'blueCatEye' },
  white: { o: 'whiteCat', d: 'whiteCatDark', w: 'snow', p: 'whiteCatPink', collar: 'pinDesk', eye: 'whiteCatEye' },
  whiteEdge: { o: 'snowEdge', d: 'snowEdge', w: 'snowEdge', p: 'snowEdge', collar: 'snowEdge', edge: true }, // 띠 모드에서 하얀 고양이 뒤에 깔 테두리
};
let CAT_INK = CAT_FUR.orange; // 지금 그리는 고양이(drawCatAt이 바꾼다)
// 얼굴은 늘 앞을 본다
const CAT_HEAD = [
  'oo.....oo',
  'opo...opo',
  'ooododooo',
  'ooododooo',
  'ooooooooo',
  'ooooooooo',
  'oowwpwwoo',
  '.owwwwwo.',
];
const CAT_SIT = [
  '..oooooo.',
  '.doowwwo.',
  '.ooowwwoo',
  'ddoowwwoo',
  'oooowwwoo',
  'ddooowooo',
  'ooowwoww.',
];
const CAT_SIDE = [
  '.odoodoodooo',
  'oodoodoodooo',
  'oodoodoodooo',
  'oooooooooooo',
  '.owwwwwwwwo.',
];
const CAT_CURL = [
  '.....ooooo......',
  '...odoodoooo....',
  '..oodoodoooooo..',
  '.oodoodooooooooo',
  '.oodooooooooooo.',
  'oooooooooooooo..',
  'oddooddooddww...',
];
function catGrid(rows, x, y) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) { // 같은 색이 이어지면 한 번에 칠한다
      const c = row[i];
      if (c === '.') continue;
      let n = 1;
      while (row[i + n] === c) n++;
      rect(x + i, y + j, n, 1, C[CAT_INK[c]]);
      i += n - 1;
    }
  });
}
// 얼굴과 표정. eyes: open, shut(졸림), happy(눈웃음)
function catFace(x, y, eyes, t, tongue) {
  catGrid(CAT_HEAD, x, y);
  if (eyes === 'open' && t % 3700 < 130) eyes = 'shut'; // 가끔 깜빡
  if (eyes === 'open' && CAT_INK.eye) { rect(x + 1, y + 4, 2, 2, C[CAT_INK.eye]); rect(x + 6, y + 4, 2, 2, C[CAT_INK.eye]); rect(x + 2, y + 4, 1, 2, C.bubbleText); rect(x + 6, y + 4, 1, 2, C.bubbleText); }
  else if (eyes === 'open') { rect(x + 2, y + 4, 1, 2, C.bubbleText); rect(x + 6, y + 4, 1, 2, C.bubbleText); }
  else if (eyes === 'shut') { rect(x + 1, y + 5, 2, 1, C.bubbleText); rect(x + 6, y + 5, 2, 1, C.bubbleText); }
  else { // ^ ^
    for (const ex of [x + 1, x + 5]) { rect(ex + 1, y + 4, 1, 1, C.bubbleText); rect(ex, y + 5, 1, 1, C.bubbleText); rect(ex + 2, y + 5, 1, 1, C.bubbleText); }
    rect(x, y + 6, 2, 1, C[CAT_INK.p]); rect(x + 7, y + 6, 2, 1, C[CAT_INK.p]);
  }
  if (tongue) rect(x + 4, y + 7, 2, 2, C.ramen);
  if (decor.tree && !CAT_INK.edge) { // 겨울 테마면 산타 모자
    rect(x + 2, y, 5, 2, C.snow); rect(x + 3, y - 2, 4, 2, C.ramen); rect(x + 4, y - 3, 3, 1, C.ramen); rect(x + 6, y - 4, 2, 2, C.snow);
  }
}
function catCollar(x, y) { rect(x + 2, y + 8, 5, 1, C[CAT_INK.collar]); rect(x + 4, y + 8, 1, 2, C.hand); } // 얼굴 바로 아래 방울 목줄

// 캣타워: 받침, 삼줄 감은 기둥, 숨숨집, 꼭대기 방석, 달랑거리는 방울
function drawTower(t) {
  const { x, y, top } = TOWER;
  rect(x - 10, y - 3, 20, 3, C.wood); rect(x - 10, y - 4, 20, 1, C.woodLight);
  rect(x + 3, top + 4, 4, y - top - 8, C.cork); // 기둥
  for (let k = top + 5; k < y - 4; k += 2) rect(x + 3, k, 4, 1, C.woodLight);
  rect(x - 8, y - 18, 13, 14, C.ribbon); rect(x - 9, y - 19, 15, 2, C.catLight); // 숨숨집
  rect(x - 5, y - 13, 7, 9, C.bubbleText); rect(x - 4, y - 14, 5, 1, C.bubbleText);
  rect(x - 10, top + 1, 20, 3, C.ribbon); rect(x - 10, top, 20, 1, C.catLight); // 꼭대기 방석
  const hit = touchAge('tower', t); // 누르면 방울이 크게 흔들린다(room.js)
  const sway = hit >= 0 ? Math.round(Math.sin(hit / 90) * 5 * (1 - hit / TOUCH.tower.ms)) : Math.round(Math.sin(t / 700));
  rect(x - 7, top + 4, 1, 6, C.dim); rect(x - 8 + sway, top + 10, 3, 3, C.hand);
}
function onTower(x, y) { return Math.abs(x - TOWER.x) < 2 && Math.abs(y - TOWER.top) < 2; }
// 그리는 순서: 꼭대기에 있으면 캣타워보다 나중에
function towerY(x, y) { return onTower(x, y) ? TOWER.y + 0.5 : y; }

// 고양이 한 마리. 발 기준 (x, y). pose: walk, sleep, pet, sit, poke, eat, lick
function drawCatAt(x, y, dir, pose, t, coat = 'orange') {
  CAT_INK = CAT_FUR[coat];
  const f = Math.floor(t / 140) % 2, slow = Math.floor(t / 600) % 2;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(dir < 0 ? -1 : 1, 1);
  const legs = (list) => { for (const [lx, up] of list) { rect(lx, -3, 2, 2 - up, C[CAT_INK.o]); rect(lx, -1 - up, 2, 1, C[CAT_INK.w]); } };
  const tailUp = () => { // 치켜든 꼬리, 끝이 살랑
    rect(-8, -11, 2, 5, C[CAT_INK.o]); rect(slow ? -9 : -8, -13, 2, 2, C[CAT_INK.o]); rect(slow ? -10 : -8, -15, 2, 2, C[CAT_INK.w]);
  };
  if (pose === 'walk') {
    tailUp();
    legs(f ? [[-6, 0], [-3, 1], [0, 1], [3, 0]] : [[-7, 1], [-4, 0], [1, 0], [3, 1]]);
    catGrid(CAT_SIDE, -8, -8);
    catCollar(0, -14 + f); catFace(0, -14 + f, 'open', t);
  } else if (pose === 'eat' || pose === 'lick') {
    tailUp();
    legs([[-7, 0], [-4, 0], [1, 0], [3, 0]]);
    catGrid(CAT_SIDE, -8, -8);
    if (pose === 'eat') catFace(1, -10 + f, 'shut', t);
    else { catCollar(1, -13); catFace(1, -13, 'happy', t, f); }
  } else if (pose === 'sleep' || pose === 'pet') {
    const breath = pose === 'sleep' && Math.floor(t / 1100) % 2;
    catGrid(CAT_CURL, -9, -7);
    if (breath) rect(-3, -8, 4, 1, C[CAT_INK.o]); // 숨 쉬면 등이 부푼다
    if (pose === 'pet') { catCollar(-1, -11 - f); catFace(-1, -11 - f, 'happy', t); } else catFace(-1, -8, 'shut', t);
  } else {
    rect(-7, -2, 4, 2, C[CAT_INK.o]); rect(-8, slow ? -4 : -3, 2, 2, C[CAT_INK.o]); rect(slow ? -9 : -10, slow ? -6 : -3, 2, 2, C[CAT_INK.w]); // 바닥에서 살랑이는 꼬리
    catGrid(CAT_SIT, -5, -7);
    if (pose === 'poke' && Math.floor(t / 1600) % 2) { rect(2, f ? -6 : -5, 4, 2, C[CAT_INK.o]); rect(6, f ? -6 : -5, 2, 2, C[CAT_INK.w]); }
    catCollar(-5, -14); catFace(-5, -14, 'open', t);
  }
  ctx.restore();
}

// 이름표: 마우스를 올리거나 쓰다듬을 때 발밑에
// 받침에 맞는 조사: josa('황제', '이', '가') → '황제가'
function josa(word, a, b) { const k = word.charCodeAt(word.length - 1) - 0xac00; return word + (k >= 0 && k < 11172 && k % 28 ? a : b); }
function drawCatName(x, y, name, edit) { // edit: 누르면 이름을 고칠 수 있다는 연필(방장 화면만)
  ctx.save(); ctx.font = `700 5px ${FONT}`; ctx.textAlign = 'center';
  const w = Math.ceil(ctx.measureText(name).width) + (edit ? 14 : 6);
  x = Math.round(Math.max(w / 2 + 1, Math.min(LW - w / 2 - 1, x))); y = Math.round(y) + 2;
  rect(x - w / 2, y, w, 7, C.ribbon);
  ctx.fillStyle = C.bubble; ctx.fillText(name, edit ? x - 4 : x, y + 5.3); ctx.restore();
  if (edit) { const e = Math.round(x + w / 2) - 7; for (let i = 0; i < 3; i++) rect(e + 1 + i, y + 4 - i, 1, 1, C.hand); rect(e, y + 5, 1, 1, C.bubble); rect(e + 4, y + 1, 1, 1, C.bad); }
  return { x: x - w / 2, y, w, h: 7 };
}

function drawHeart(x, y, left) {
  x = Math.round(x) - 3; y = Math.round(y) - 3 - Math.round((PET_MS - left) / 300);
  rect(x + 1, y, 2, 1, C.ramen); rect(x + 4, y, 2, 1, C.ramen);
  rect(x, y + 1, 7, 2, C.ramen); rect(x + 1, y + 3, 5, 1, C.ramen); rect(x + 2, y + 4, 3, 1, C.ramen); rect(x + 3, y + 5, 1, 1, C.ramen);
  rect(x + 1, y + 1, 1, 1, C.catLight);
}
function drawMeow(x, y) {
  ctx.save(); ctx.font = `700 5px ${FONT}`; ctx.textAlign = 'center';
  const w = Math.ceil(ctx.measureText('야옹').width / 2) * 2 + 6;
  x = Math.round(x); y = Math.round(y);
  const l = x - w / 2;
  rect(l + 1, y - 10, w - 2, 9, C.bubbleText); rect(l, y - 9, w, 7, C.bubbleText); rect(x - 1, y - 1, 3, 1, C.bubbleText); // 테두리
  rect(l + 1, y - 9, w - 2, 7, C.hand); rect(x, y - 2, 1, 1, C.hand);
  ctx.fillStyle = C.bubbleText; ctx.fillText('야옹', x, y - 3.7); ctx.restore();
}

// 밥그릇(사료는 먹는 만큼 줄어든다)
function drawBowl(x, y, meal) {
  const left = !meal ? 0 : meal.eatAt ? Math.max(0, 1 - (Date.now() - meal.eatAt) / MEALS.bowl.ms) : 1;
  const h = Math.ceil(left * 3);
  if (h) {
    for (let k = 0; k < h; k++) rect(x - 4 + k, y - 5 - k, 8 - k * 2, 1, C.wood);
    rect(x - 3, y - 5, 1, 1, C.woodLight); rect(x + 1, y - 5, 1, 1, C.woodDark);
    if (h > 1) { rect(x - 1, y - 6, 1, 1, C.woodDark); rect(x + 1, y - 6, 1, 1, C.woodLight); }
  }
  rect(x - 6, y - 4, 12, 1, C.cloud); // 테
  rect(x - 5, y - 3, 10, 2, C.pinDesk); rect(x - 6, y - 1, 12, 1, C.bowlDark);
  rect(x - 5, y - 3, 1, 2, C.cloud);
  rect(x - 1, y - 3, 1, 1, C.paper); rect(x + 1, y - 3, 1, 1, C.paper); rect(x - 1, y - 2, 3, 1, C.paper); rect(x, y - 1, 1, 1, C.paper); // 하트 무늬
  for (let k = 0; k < PACK; k++) rect(x - 5 + k * 2.25, y + 1, 1, 1, k < larder.bowl ? C.hand : C.metalDark); // 남은 사료
}
// 츄르통: 유리병에 츄르가 꽂혀 있다. 남은 양이 줄면 막대도 준다(petcare.js)
function drawChuruCan(x, y) {
  const stick = (sx, sy, c) => { rect(sx, sy, 2, 7, c); rect(sx, sy, 2, 1, C.paper); rect(sx, sy + 2, 2, 1, C.paper); };
  if (larder.churu > 1) stick(x - 4, y - 14, C.bad);
  if (larder.churu > 2) stick(x + 2, y - 15, C.pinMcp);
  if (larder.churu > 0) stick(x - 1, y - 17, C.warn);
  rect(x - 5, y - 10, 10, 10, C.jar); rect(x - 5, y - 10, 10, 1, C.cloud); rect(x - 5, y - 1, 10, 1, C.bowlDark);
  rect(x - 4, y - 8, 1, 5, C.cloud); // 유리 반짝임
  rect(x - 2, y - 6, 2, 1, C.paper); rect(x + 2, y - 6, 2, 1, C.paper); rect(x - 2, y - 5, 6, 4, C.paper); // 고양이 얼굴 상표
  rect(x - 1, y - 4, 1, 1, C.bubbleText); rect(x + 2, y - 4, 1, 1, C.bubbleText); rect(x, y - 3, 2, 1, C.catPink);
}
function drawMeal(m) {
  if (m.kind === 'bowl') return; // 그릇에 담겨 있다
  const x = Math.round(m.x), y = Math.round(m.y);
  if (m.kind === 'churu') { // 통 쪽에서 내미는 츄르. 먹는 만큼 짧아진다
    const n = m.eatAt ? Math.max(3, Math.round(9 * (1 - (Date.now() - m.eatAt) / MEALS.churu.ms))) : 9;
    rect(x - 2, y - 6, 2, 1, C.catLight); rect(x, y - 7, n, 3, C.warn); rect(x, y - 7, 1, 3, C.paper); rect(x + n - 2, y - 7, 1, 3, C.paper);
    return;
  }
  const b = y - Math.round(22 * Math.max(0, 1 - (Date.now() - m.at) / 350) ** 2); // 위에서 톡
  rect(x - 4, b - 3, 6, 2, C.rain); rect(x - 3, b - 4, 4, 1, C.rain); rect(x - 3, b - 1, 4, 1, C.snowEdge);
  rect(x + 2, b - 3, 2, 2, C.rain); rect(x + 4, b - 4, 1, 4, C.rain);
  rect(x - 3, b - 3, 1, 1, C.bubbleText); rect(x - 1, b - 4, 2, 1, C.cloud);
}
