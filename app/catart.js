// 고양이와 강아지 그림: 자세별 모습, 밥그릇, 츄르통, 간식, 하트, 야옹과 멍멍. 그리기만 하고 움직임은 cat.js가 맡는다.
// 글자 한 칸이 1픽셀이다. 글자가 가리키는 색은 CAT_FUR에 있고, 실제 색은 room.js의 PALETTE에 있다.
'use strict';

const PET_MS = 1800;
const MEALS = { churu: { ms: 4500, speed: 95 }, bowl: { ms: 6000, speed: 55 }, snack: { ms: 2500, speed: 65 } };
const BOWL = { x: 303, y: 90 }, CHURU = { x: 314, y: 84 }; // 방의 밥그릇과 츄르통(발 기준)
const TOWER = { x: 309, y: 174, top: 134 }; // 캣타워(발 기준)와 고양이가 눕는 꼭대기 높이

// 고를 수 있는 친구들(환경설정 창은 settings.js). 한 줄 더하면 손님 화면에도 나온다. 열쇠는 영어 소문자만.
// o 바탕, d 무늬, w 배와 주둥이, p 귀와 볼. 나머지는 안 적으면 FUR_ELSE를 따른다. pale: 띠 모드에서 어떤 배경에서도 보이게 테두리를 깐다
const CAT_FUR = {
  orange: { name: '치즈 고양이', o: 'cat', d: 'catDark', w: 'catLight', p: 'catPink', collar: 'bad' },
  blue: { name: '러시안 블루', o: 'blueCat', d: 'blueCatDark', w: 'blueCatLight', p: 'blueCatPink', collar: 'ribbon', eye: 'blueCatEye' },
  white: { name: '하얀 고양이', o: 'whiteCat', d: 'whiteCatDark', w: 'furWhite', p: 'whiteCatPink', collar: 'pinDesk', eye: 'whiteCatEye', pale: true },
  tabby: { name: '고등어 고양이', o: 'tabby', d: 'tabbyDark', w: 'tabbyLight', p: 'catPink', collar: 'plant', eye: 'tabbyEye' },
  calico: { name: '삼색 고양이', art: 'calico', o: 'calico', d: 'calicoDark', w: 'furWhite', p: 'catPink', collar: 'ramen', eye: 'tabbyEye', q: 'calicoRed', g: 'calicoRed', v: 'calicoDark' },
  tuxedo: { name: '턱시도 고양이', o: 'tux', d: 'tux', w: 'furWhite', p: 'catPink', collar: 'bad', eye: 'tuxEye', pale: true },
  siam: { name: '샴 고양이', o: 'siam', d: 'siam', w: 'catLight', p: 'siamPink', collar: 'pinDesk', eye: 'siamEye', l: 'siamDark', r: 'siamDark', m: 'siamDark', k: 'siamDark', t: 'siamDark', v: 'siamDark', f: 'siamDark' },
  shiba: { name: '시바견', dog: 'up', tail: 'roll', o: 'shiba', d: 'shibaDark', w: 'dogLight', p: 'dogPink', collar: 'ramen' },
  corgi: { name: '웰시코기', dog: 'up', tail: 'stub', low: 1, o: 'corgi', d: 'corgiDark', w: 'furWhite', p: 'dogPink', collar: 'pinDesk', b: 'furWhite' },
  poodle: { name: '푸들', dog: 'curl', tail: 'pom', o: 'poodle', d: 'poodleDark', w: 'poodleLight', p: 'dogPink', collar: 'pinMcp' },
  maltese: { name: '말티즈', dog: 'curl', tail: 'pom', o: 'maltese', d: 'malteseDark', w: 'furWhite', p: 'dogPink', collar: 'pinMcp', bow: 'ramen', pale: true },
  golden: { name: '골든 리트리버', dog: 'flop', tail: 'wag', o: 'golden', d: 'goldenDark', w: 'goldenLight', p: 'dogPink', collar: 'plant' },
  beagle: { name: '비글', dog: 'flop', tail: 'wag', o: 'beagle', d: 'beagleEar', w: 'furWhite', p: 'dogPink', collar: 'bad', b: 'furWhite', s: 'beagleDark' },
  dachshund: { name: '닥스훈트', dog: 'flop', tail: 'wag', low: 1, o: 'dachs', d: 'dachsDark', w: 'dachsLight', p: 'dogPink', collar: 'hand' },
  husky: { name: '허스키', dog: 'up', tail: 'roll', o: 'husky', d: 'huskyDark', w: 'furWhite', p: 'dogPink', collar: 'ramen', eye: 'huskyEye', b: 'huskyDark', s: 'huskyDark', c: 'furWhite' },
};
// l, r 양쪽 귀, m 얼굴 가운데, k 주둥이, b 이마 줄, c 강아지 볼, s 강아지 등, t 꼬리, v 꼬리 끝, f 발, g 앞다리, q 얼룩(CAT_ARTS). 코(n)는 눈과 같은 색
const FUR_ELSE = { l: 'o', r: 'o', m: 'o', k: 'w', b: 'o', c: 'o', s: 'o', t: 'o', v: 'w', f: 'w', g: 'o', q: 'o' };
let CAT_INK = CAT_FUR.orange, CAT_EDGE = false; // 지금 그리는 친구(drawCatAt이 바꾼다)
function furInk(k) { return CAT_EDGE ? C.snowEdge : C[CAT_INK[k] || CAT_INK[FUR_ELSE[k]] || 'bubbleText']; }
function isDog(c) { return Boolean(CAT_FUR[c.coat].dog); }
// 모두를 부르는 말. 셋 다 받침이 없어서 「가」, 「를」이 그대로 붙는다
function petWord(list) { return list.every(isDog) ? '강아지' : list.some(isDog) ? '동물 친구' : '고양이'; }
function careText(what, list) {
  const w = petWord(list);
  return { pet: `${w}를 쓰다듬었어요`, bowl: `${w} 밥을 담았어요`, churu: `${w}에게 츄르를 내밀었어요`, snack: `${w}에게 간식을 줬어요`, call: `${w}들을 불러 모았어요`, toy: `낚싯대로 ${w}들과 놀아요`, order: `${w} 밥을 주문했어요` }[what];
}
// 얼굴은 늘 앞을 본다
const CAT_HEAD = [
  'll.....rr',
  'lpl...rpr',
  'llododorr',
  'ooododooo',
  'ooommmooo',
  'oommmmmoo',
  'ookkpkkoo',
  '.okkkkko.',
];
// 강아지 얼굴: 쫑긋한 귀, 늘어진 귀, 곱슬 털. 뒤의 둘은 양옆으로 한 칸씩 넓다
const DOG_HEADS = {
  up: [
    '.o.....o.',
    'opo...opo',
    'ooobbbooo',
    'owooboowo',
    'coooboooc',
    'coooboooc',
    'wwwnnnwww',
    '.wwwnwww.',
  ],
  flop: [
    '...obbbo...',
    '.doobbbood.',
    'ddoobbboodd',
    'ddooobooodd',
    'ddooobooodd',
    'ddoowwwoodd',
    'ddwwnnnwwdd',
    '.d.wwnww.d.',
  ],
  curl: [
    '...oo.oo...',
    '..oodoooo..',
    '.oooooodoo.',
    'ddodooooodd',
    'dddoooooddd',
    'dddowwwoddd',
    'ddwwnnnwwdd',
    '.ddwwnwwdd.',
  ],
};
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
const DOG_SIT = [
  '..oooooo.',
  '.soowwwo.',
  '.ssowwwoo',
  'sssowwwoo',
  'sssowwwoo',
  'ssoowowoo',
  'ooowwoww.',
];
const DOG_SIDE = [
  '.sssssssoooo',
  'ssssssssoooo',
  'ossssssooooo',
  'oooooooooooo',
  '.owwwwwwwwo.',
];
const DOG_CURL = [
  '.....sssss......',
  '...sssssssoo....',
  '..sssssssooooo..',
  '.sssssssoooooooo',
  '.osssssoooooooo.',
  'oooooooooooooo..',
  'oooooooooooww...',
];
// 털 무늬가 좌우로 다른 고양이는 그림을 따로 둔다(CAT_FUR의 art). 크기는 위의 고양이 그림과 같다
const CAT_ARTS = {
  calico: { // 회갈색 줄무늬에 주황 얼룩, 가슴은 하얗다
    head: [
      'oo.....qq',
      'opo...qpq',
      'oododqdqq',
      'oododqqdo',
      'oqoqqqood',
      'oqqqqqqoo',
      'qqwwpwwqo',
      '.wwwwwww.',
    ],
    sit: [
      '..odoqqo.',
      '.doowwwo.',
      '.odqwwwqo',
      'ddoqwwwqq',
      'oodowwwqq',
      'ddooqwqqo',
      'oqqwwoww.',
    ],
    side: [
      '.odoodqqdooo',
      'oodoodqqdoqq',
      'oqdoodoodqqq',
      'qqqoooooooqq',
      '.owwwwwwwwo.',
    ],
    curl: [
      '.....odqqo......',
      '...odoodqqoo....',
      '..oodoodqqodoo..',
      '.oodoodoooodoooo',
      '.qqdoodooqqdooo.',
      'qqqoooooqqqooo..',
      'oddooddooddww...',
    ],
  },
};
function catGrid(rows, x, y) {
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) { // 같은 색이 이어지면 한 번에 칠한다
      const c = row[i];
      if (c === '.') continue;
      let n = 1;
      while (row[i + n] === c) n++;
      rect(x + i, y + j, n, 1, furInk(c));
      i += n - 1;
    }
  });
}
// 얼굴과 표정. eyes: open, shut(졸림), happy(눈웃음)
function catFace(x, y, eyes, t, tongue) {
  const dog = CAT_INK.dog;
  if (dog) catGrid(DOG_HEADS[dog], dog === 'up' ? x : x - 1, y); else catGrid(CAT_INK.art ? CAT_ARTS[CAT_INK.art].head : CAT_HEAD, x, y);
  if (CAT_INK.bow && !decor.tree) { rect(x + 1, y - 2, 3, 3, furInk('bow')); rect(x + 5, y - 2, 3, 3, furInk('bow')); rect(x + 4, y - 1, 1, 1, C.hand); } // 머리끈
  if (eyes === 'open' && t % 3700 < 130) eyes = 'shut'; // 가끔 깜빡
  const e = y + (dog ? 3 : 4); // 강아지는 코가 커서 눈이 한 칸 위
  if (eyes === 'open' && CAT_INK.eye) { rect(x + 1, e, 2, 2, C[CAT_INK.eye]); rect(x + 6, e, 2, 2, C[CAT_INK.eye]); rect(x + 2, e, 1, 2, C.bubbleText); rect(x + 6, e, 1, 2, C.bubbleText); }
  else if (eyes === 'open') { rect(x + 2, e, 1, 2, C.bubbleText); rect(x + 6, e, 1, 2, C.bubbleText); }
  else if (eyes === 'shut') { rect(x + 1, e + 1, 2, 1, C.bubbleText); rect(x + 6, e + 1, 2, 1, C.bubbleText); }
  else { // ^ ^
    for (const ex of [x + 1, x + 5]) { rect(ex + 1, e, 1, 1, C.bubbleText); rect(ex, e + 1, 1, 1, C.bubbleText); rect(ex + 2, e + 1, 1, 1, C.bubbleText); }
    rect(x, y + 6, 2, 1, furInk('p')); rect(x + 7, y + 6, 2, 1, furInk('p'));
  }
  if (tongue) rect(x + (dog ? 3 : 4), y + (dog ? 8 : 7), dog ? 3 : 2, 2, C.ramen);
  if (decor.tree && !CAT_EDGE) { // 겨울 테마면 산타 모자
    rect(x + 2, y, 5, 2, C.snow); rect(x + 3, y - 2, 4, 2, C.ramen); rect(x + 4, y - 3, 3, 1, C.ramen); rect(x + 6, y - 4, 2, 2, C.snow);
  }
}
function catCollar(x, y) { rect(x + 2, y + 8, 5, 1, furInk('collar')); rect(x + 4, y + 8, 1, 2, C.hand); } // 얼굴 바로 아래 방울 목줄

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

// 한 마리. 발 기준 (x, y). pose: walk, sleep, pet, sit, poke, eat, lick. edge: 모양 그대로 테두리 색으로만
function drawCatAt(x, y, dir, pose, t, coat = 'orange', edge = false) {
  if (pose === 'play') { y -= Math.round(Math.abs(Math.sin(t / 210 + x)) * 6); pose = 'poke'; } // 깃털을 잡으려고 폴짝(toy.js)
  CAT_INK = CAT_FUR[coat]; CAT_EDGE = edge;
  const dog = CAT_INK.dog, art = CAT_ARTS[CAT_INK.art], low = CAT_INK.low || 0; // low: 다리가 짧다
  const f = Math.floor(t / 140) % 2, slow = Math.floor(t / 600) % 2, wag = Math.floor(t / 170) % 2;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(dir < 0 ? -1 : 1, 1);
  const legs = (list) => { for (const [lx, up] of list) { rect(lx, -3, 2, 2 - up, furInk(lx > 2 ? 'g' : 'o')); rect(lx, -1 - up, 2, 1, furInk('f')); } };
  const tailUp = () => {
    if (dog) return dogTail(-8, -8 + low, wag);
    rect(-8, -11, 2, 5, furInk('t')); rect(slow ? -9 : -8, -13, 2, 2, furInk('t')); rect(slow ? -10 : -8, -15, 2, 2, furInk('v')); // 치켜든 꼬리, 끝이 살랑
  };
  const side = dog ? DOG_SIDE : art ? art.side : CAT_SIDE;
  if (pose === 'walk') {
    tailUp();
    legs(f ? [[-6, 0], [-3, 1], [0, 1], [3, 0]] : [[-7, 1], [-4, 0], [1, 0], [3, 1]]);
    catGrid(side, -8, -8 + low);
    catCollar(0, -14 + f + low); catFace(0, -14 + f + low, 'open', t);
  } else if (pose === 'eat' || pose === 'lick') {
    tailUp();
    legs([[-7, 0], [-4, 0], [1, 0], [3, 0]]);
    catGrid(side, -8, -8 + low);
    if (pose === 'eat') catFace(1, -10 + f, 'shut', t);
    else { catCollar(1, -13 + low); catFace(1, -13 + low, 'happy', t, f); }
  } else if (pose === 'sleep' || pose === 'pet') {
    const breath = pose === 'sleep' && Math.floor(t / 1100) % 2;
    if (dog && pose === 'pet') dogTail(-9, -5, wag);
    catGrid(dog ? DOG_CURL : art ? art.curl : CAT_CURL, -9, -7);
    if (breath) rect(-3, -8, 4, 1, furInk('s')); // 숨 쉬면 등이 부푼다
    if (pose === 'pet') { catCollar(-1, -11 - f); catFace(-1, -11 - f, 'happy', t, dog); } else catFace(-1, -8, 'shut', t);
  } else {
    if (dog) dogTail(-6, -4, slow);
    else { rect(-7, -2, 4, 2, furInk('t')); rect(-8, slow ? -4 : -3, 2, 2, furInk('t')); rect(slow ? -9 : -10, slow ? -6 : -3, 2, 2, furInk('v')); } // 바닥에서 살랑이는 꼬리
    catGrid(dog ? DOG_SIT : art ? art.sit : CAT_SIT, -5, -7);
    if (pose === 'poke' && Math.floor(t / 1600) % 2) { rect(2, f ? -6 : -5, 4, 2, furInk('g')); rect(6, f ? -6 : -5, 2, 2, furInk('f')); }
    catCollar(-5, -14); catFace(-5, -14, 'open', t);
  }
  ctx.restore();
}
// 강아지 꼬리. (x, y)는 엉덩이 위쪽. roll 말린 꼬리, wag 살랑살랑, pom 방울, stub 짧은 꼬리
function dogTail(x, y, wag) {
  const kind = CAT_INK.tail;
  if (kind === 'roll') { rect(x - 1, y - 3, 2, 5, furInk('t')); rect(x, y - 5, 4, 2, furInk('t')); rect(x + 3, y - 4 + wag, 2, 2, furInk('v')); rect(x + 1, y - 3, 2, 1, furInk('v')); }
  else if (kind === 'pom') { rect(x - 1, y - 2, 2, 3, furInk('t')); rect(x - 3 + wag, y - 5, 4, 4, furInk('t')); rect(x - 2 + wag, y - 6, 2, 1, furInk('t')); rect(x - 2 + wag, y - 4, 1, 1, furInk('v')); }
  else if (kind === 'stub') rect(x - 1, y - wag, 2, 2, furInk('v'));
  else { rect(x - 1, y - 1, 2, 3, furInk('t')); rect(x - 3 + wag, y - 3, 2, 3, furInk('t')); rect(x - 4 + wag * 2, y - 5, 2, 2, furInk('v')); }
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
function drawMeow(x, y, dog) {
  const say = dog ? '멍멍' : '야옹';
  ctx.save(); ctx.font = `700 5px ${FONT}`; ctx.textAlign = 'center';
  const w = Math.ceil(ctx.measureText(say).width / 2) * 2 + 6;
  x = Math.round(x); y = Math.round(y);
  const l = x - w / 2;
  rect(l + 1, y - 10, w - 2, 9, C.bubbleText); rect(l, y - 9, w, 7, C.bubbleText); rect(x - 1, y - 1, 3, 1, C.bubbleText); // 테두리
  rect(l + 1, y - 9, w - 2, 7, C.hand); rect(x, y - 2, 1, 1, C.hand);
  ctx.fillStyle = C.bubbleText; ctx.fillText(say, x, y - 3.7); ctx.restore();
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
