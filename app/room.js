// 사무실 방 그리기: 벽, 바닥, 가구, 책상, 사람, 말풍선. 앱(office.js)과 휴대폰 손님 화면(guest.js)이 같이 쓴다.
// 이 파일은 그리기만 한다. 누가 어디 있는지는 부르는 쪽이 정해서 넘긴다(전역 ctx, cfg를 쓴다).
'use strict';

const LW = 320, LH = 200;
const FONT = "Pretendard, 'Malgun Gothic', sans-serif";

const BUBBLE_MS = 7000;

// 색. 방에 그리는 색은 모두 여기 한 곳에서만(다른 파일은 C.이름으로 쓴다).
// PALETTE가 기본 테마이고, THEMES의 다른 테마는 바꿀 색(colors)과 장식(decor)만 적는다.
// 어느 테마를 쓸지는 config.theme(손님 화면은 방장이 보내 준 값). 새 테마는 THEMES에 한 덩어리 더하면 된다.
const PALETTE = {
  bg: '#1d1b26', wall: '#3b3552', wallLine: '#453e60', trim: '#2a2639',
  floor: '#6b5a4a', floorLine: '#5e4f41',
  wood: '#8a5a3b', woodDark: '#5f3c27', woodLight: '#a8714c',
  metal: '#59607a', metalDark: '#3c4157', screen: '#10141f', glow: '#7ef0a8',
  cork: '#c49a66', pinShelf: '#e0b85a', pinTerm: '#7ef0a8', pinDesk: '#5aa0e0', pinOther: '#b57ae0', pinMcp: '#e07ab0',
  sky: '#8fd0ff', cloud: '#e9f6ff', rain: '#7fb6e8', rainCloud: '#8a8f9e', rainCloudDark: '#6a6f7e', bad: '#ff8a80', paper: '#f4f1e8', board: '#eef2f4', boardInk: '#3c4157', boardLine: '#b8c0cc', check: '#3fa060', ribbon: '#8a5ac4', warn: '#f0a050', ramen: '#e0605a', tired: '#9a7a6a',
  skyDawn: '#f2b8c6', cloudDawn: '#fdeef2', skyDusk: '#f0965a', cloudDusk: '#f9d2a8', skyNight: '#1e2548', cloudNight: '#343c6a', star: '#fff6c8', plant: '#4ea36a', plantDark: '#2f7048', pot: '#c06b4a',
  skin: '#f2c59f', skinShade: '#d9a37e', hair: '#3a2a22', pants: '#2e3448',
  common: '#8a84a0', text: '#f4ecd8', dim: '#b8aed0', bubble: '#fffaf0', bubbleText: '#2a2639', hand: '#ffd23f',
  shelfBack: '#2a1d14', cupStack: '#c9c2b2', seatBack: '#2e2a3d', planePink: '#f6b8c8', cat: '#f0a850', catDark: '#c4752e', catLight: '#fff3e0', catPink: '#f79a9a', blueCat: '#8593a8', blueCatDark: '#7988a0', blueCatLight: '#9dabbe', blueCatPink: '#a58f9c', blueCatEye: '#8fe36a', whiteCat: '#f4f2f3', whiteCatDark: '#ebe8ec', whiteCatPink: '#f5a3b0', whiteCatEye: '#b4c56e', bowlDark: '#3a78b0',
  furWhite: '#ffffff', tabby: '#a59c90', tabbyDark: '#6b6259', tabbyLight: '#f1e9dc', tabbyEye: '#c9d65a', calico: '#94867a', calicoDark: '#574a42', calicoRed: '#e3954c', tux: '#3d3a4a', tuxEye: '#ffd95a', siam: '#eadbc3', siamDark: '#6e5244', siamPink: '#b98a86', siamEye: '#6ab8ff', // 고양이 털색(catart.js)
  shiba: '#d98a45', shibaDark: '#b96f31', dogLight: '#fff1dc', corgi: '#e6a050', corgiDark: '#c47f35', poodle: '#a8714a', poodleDark: '#8a5836', poodleLight: '#c08a60', maltese: '#f7f3ee', malteseDark: '#e2dad2', golden: '#e8bd72', goldenDark: '#cf9a4c', goldenLight: '#f8dfac', beagle: '#c98a52', beagleDark: '#4b3a36', beagleEar: '#a5663a', dachs: '#7a4a32', dachsDark: '#5e3524', dachsLight: '#d09a5e', husky: '#6f7789', huskyDark: '#535a6c', huskyEye: '#7fd0ff', dogPink: '#f2a3a0', // 강아지 털색
  jar: '#a9d4e0', snowEdge: '#9db4c8', // cat, snowEdge: 띠 모드(strip.js), planePink: 사람 쪽지 비행기(pranks.js)
};
const THEMES = {
  basic: {},
  // 겨울: 조금 따뜻한 벽과 바닥, 창밖 눈, 책장 옆 작은 트리, 벽 위 꼬마전구
  winter: {
    colors: {
      wall: '#41344a', wallLine: '#4c3d56', floor: '#735a45', floorLine: '#654f3d',
      sky: '#b8cfe0', cloud: '#f4f8fc',
      snow: '#ffffff', tree: '#3f8a5a', treeDark: '#2a6642', bulbs: ['#ffd23f', '#e0605a', '#7ef0a8', '#8fd0ff'],
    },
    decor: { snow: true, tree: true, lights: true },
  },
};
const C = { ...PALETTE };
let decor = {};
function useTheme(name) {
  const th = THEMES[name] || THEMES.basic;
  Object.assign(C, PALETTE, th.colors);
  decor = th.decor || {};
}
const SHIRTS = ['#e0605a', '#5aa0e0', '#e0b85a', '#7ac46a', '#b57ae0', '#e08a5a', '#5ad0c4', '#e07ab0'];
const HAIRS = ['#3a2a22', '#6b4226', '#1f1f2a', '#a86b3c', '#d8c07a', '#5a3a5a'];
let shelfBooks = []; // 책장 맨 아래 칸에 꽂힌, 직접 쓴 책들의 색(앱은 bookshelf.js, 손님 화면은 guestplay.js가 채운다)
const BOOKS = ['#e0605a', '#5aa0e0', '#e0b85a', '#7ac46a', '#b57ae0', '#f4ecd8'];

// 고정 위치(논리 좌표, 발 기준)
const PLACES = {
  shelf: { x: 34, y: 74 },
  coffee: { x: 146, y: 74 }, // 게임기 TV(163부터)에 가리지 않는 커피 머신 왼쪽 앞
  term: { x: 280, y: 74 },
  door: { x: 110, y: 66 },
  shredder: { x: 89, y: 73 },
  phone: { x: 186, y: 74 },
  lectern: { x: 63, y: 75 },
  board: { x: 249, y: 74 },
};
const DESK_COLS = 3; // 오른쪽 끝은 어항과 캣타워 자리라 세 줄까지만
const DESK_ORDER = [3, 4, 5, 0, 1, 2]; // 앉는 순서: 왼쪽 아래부터
const DESKS = [];
for (let row = 0; row < 2; row++)
  for (let col = 0; col < DESK_COLS; col++) DESKS.push({ x: 14 + col * 78, y: 108 + row * 42, col });

function hash(s) { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }

function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }

// staff: 직원(세션), extra: 새 직원. 기계가 돌아가는지(파쇄기, 커피, 전화, 터미널, 문)만 본다.
function drawRoom(t, staff = [], extra = []) {
  rect(0, 0, LW, LH, C.bg);
  // 벽
  rect(0, 14, LW, 50, C.wall);
  for (let x = 0; x < LW; x += 16) rect(x, 14, 1, 50, C.wallLine);
  rect(0, 62, LW, 3, C.trim);
  // 바닥
  rect(0, 65, LW, 113, C.floor);
  for (let y = 72; y < 178; y += 10) rect(0, y, LW, 1, C.floorLine);

  // 창문: 하늘은 컴퓨터 시각을 따른다(아침, 낮, 저녁, 밤)
  const sky = SKY[skyPhase()];
  rect(196, 20, 40, 28, C.trim);
  ctx.save();
  ctx.beginPath(); ctx.rect(198, 22, 36, 24); ctx.clip(); // 구름이 창틀 밖으로 나가지 않게
  rect(198, 22, 36, 24, C[sky.sky]);
  if (sky.stars) STARS.forEach(([sx, sy], i) => { if ((Math.floor(t / 700) + i) % 5) rect(sx, sy, 1, 1, C.star); });
  const cx = 198 + ((t / 400) % 46) - 10;
  rect(cx, 28, 10, 3, C[sky.cloud]); rect(cx + 3, 26, 5, 2, C[sky.cloud]);
  if (decor.snow) { drawSnowman(); drawSnow(t); }
  if (typeof viewersNow === 'function') drawViewerFaces(t, viewersNow()); // 창밖 관람객(창틀 뒤에 보이게 창살보다 먼저)
  ctx.restore();
  rect(215, 22, 2, 24, C.trim); rect(198, 33, 36, 2, C.trim);
  if (decor.lights) drawLights(t);
  if (decor.tree) drawTree(t);

  // 파쇄기(화분과 문 사이)
  rect(83, 51, 12, 14, C.metal);
  rect(83, 51, 12, 3, C.metalDark);
  rect(85, 52, 8, 1, C.bg);
  rect(85, 57, 8, 1, C.metalDark);
  const shredding = staff.some((p) => p.spot === 'shredder' && !p.moving);
  if (shredding) for (let i = 0; i < 4; i++) rect(85 + ((i * 3 + Math.floor(t / 120)) % 8), 58 + ((t / 60 + i * 5) % 6), 1, 2, C.paper);

  // 책장
  rect(14, 18, 44, 48, C.woodDark);
  for (let s = 0; s < 3; s++) {
    const sy = 22 + s * 14;
    rect(16, sy, 40, 11, C.shelfBack);
    if (s < 2) for (let b = 0; b < 9; b++) rect(17 + b * 4 + (b > 4 ? 1 : 0), sy + 2 + (b % 3 === 0 ? 1 : 0), 3, 9 - (b % 3 === 0 ? 1 : 0), BOOKS[(b + s * 2) % BOOKS.length]);
    rect(16, sy + 11, 40, 2, C.wood);
  }
  const mine = shelfBooks.slice(-9); // 맨 아래 칸은 직접 쓴 책 자리
  mine.forEach((c, b) => { const x = 17 + b * 4 + (b > 4 ? 1 : 0); rect(x, 52, 3, 9, c); rect(x, 54, 3, 1, C.hand); });
  if (mine.length < 8) { rect(50, 57, 5, 4, C.pot); rect(52, 53, 1, 4, C.plantDark); rect(50, 53, 2, 2, C.plant); rect(53, 52, 2, 2, C.plant); } // 빈자리에는 작은 화분

  // 문(새 직원이 들어오는 곳)
  rect(100, 26, 22, 39, C.trim);
  const atDoor = [...staff, ...extra].some((w) => Math.abs(w.x - PLACES.door.x) < 10 && w.y < PLACES.door.y + 6);
  if (atDoor || touchAge('door', t) >= 0 || parcelDoor(t)) { rect(102, 28, 18, 37, C.bg); rect(102, 28, 4, 37, C.woodLight); } // 열린 문
  else { rect(102, 28, 18, 37, C.woodLight); rect(116, 46, 2, 2, C.hand); }

  // 벽걸이 전화기(커피 머신과 창 사이). 누가 통화 중이면 수화기가 없다.
  rect(181, 34, 10, 14, C.metalDark);
  rect(183, 41, 6, 5, C.metal);
  for (let i = 0; i < 3; i++) { rect(184 + i * 2, 42, 1, 1, C.dim); rect(184 + i * 2, 44, 1, 1, C.dim); }
  const calling = [...staff, ...extra].some((w) => w.spot === 'phone' && !w.moving);
  if (!calling) { rect(180, 35, 12, 3, C.trim); rect(180, 34, 2, 5, C.trim); rect(190, 34, 2, 5, C.trim); }

  drawWallClock();
  drawLikeFrame(t); // 원기획 좋아요 액자(like.js)

  // 커피 머신
  rect(146, 50, 30, 15, C.woodDark);
  rect(150, 34, 14, 17, C.metal);
  rect(152, 37, 10, 5, C.metalDark);
  rect(155, 45, 4, 4, C.bubble);
  rect(166, 44, 6, 6, C.cupStack);
  const brewing = staff.some((p) => p.spot === 'coffee' && !p.moving);
  if (brewing) for (let i = 0; i < 3; i++) rect(156 + Math.sin(t / 200 + i) * 1.5, 30 - i * 3 - ((t / 150) % 3), 1, 2, C.cloud);

  // 터미널(큰 모니터와 서버)
  rect(262, 24, 46, 32, C.metalDark);
  rect(265, 27, 40, 24, C.screen);
  const busy = [...staff, ...extra].some((w) => w.spot === 'term' && !w.moving);
  const lines = busy ? 5 : 2;
  for (let i = 0; i < lines; i++) {
    const len = busy ? 6 + ((hash(i + Math.floor(t / 300)) % 26)) : 10;
    rect(268, 30 + i * 4, len, 2, C.glow);
  }
  if (Math.floor(t / 500) % 2) rect(268 + (busy ? 0 : 12), 30 + lines * 4 - (busy ? 0 : 4), 3, 2, C.glow);
  rect(282, 56, 6, 4, C.metal);
  rect(296, 40, 12, 25, C.metal);
  for (let i = 0; i < 4; i++) rect(298, 43 + i * 5, 8, 2, i === Math.floor(t / 250) % 4 && busy ? C.glow : C.metalDark);

  // 화분
  rect(70, 54, 10, 10, C.pot);
  rect(68, 44, 6, 10, C.plant); rect(74, 40, 6, 14, C.plantDark); rect(78, 46, 5, 8, C.plant);
  // 오른쪽 화분 자리는 화이트보드(drawBoard)
}

// ───────── 테마 장식(THEMES의 decor로 켠다) ─────────
// 창밖 눈: 창 안에서만 내리고 창 아래에 조금 쌓인다
function drawSnow(t) {
  for (let i = 0; i < 12; i++) rect(198 + ((i * 7 + Math.sin(t / 600 + i) * 2 + 36) % 36), 22 + ((t / 90 + i * 9) % 24), 1, 1, C.snow);
  rect(198, 44, 36, 2, C.snow);
}
// 창밖 눈사람(오른쪽 창 칸). 낮에도 보이게 테두리를 두른다.
function drawSnowman() {
  rect(220, 39, 11, 6, C.snowEdge); rect(221, 39, 9, 6, C.snow);
  rect(222, 35, 7, 4, C.snowEdge); rect(223, 35, 5, 4, C.snow);
  rect(222, 35, 7, 1, C.hair); // 모자 챙(모자는 창살에 가린다)
  rect(224, 36, 1, 1, C.hair); rect(226, 36, 1, 1, C.hair); rect(225, 37, 2, 1, C.warn);
  rect(222, 39, 7, 1, C.ramen); rect(227, 40, 1, 2, C.ramen); // 목도리
  rect(218, 40, 2, 1, C.woodDark); rect(231, 40, 2, 1, C.woodDark);
}
// 벽 위 꼬마전구: 색이 한 칸씩 돌아간다
function drawLights(t) {
  for (let i = 0; i * 12 + 4 < LW; i++) rect(i * 12 + 4, 15 + (i % 2), 2, 2, C.bulbs[(i + Math.floor(t / 600)) % C.bulbs.length]);
}
// 책장 왼쪽 구석 작은 트리(위에 별, 반짝이는 장식)
function drawTree(t) {
  [[7, 37, 1, 2], [4, 39, 7, 1], [5, 40, 5, 1], [6, 41, 3, 1], [5, 42, 2, 1], [8, 42, 2, 1], [5, 43, 1, 1], [9, 43, 1, 1]].forEach(([x, y, w, h]) => rect(x, y, w, h, C.hand)); // 꼭대기 별
  if (Math.floor(t / 700) % 3 === 0) rect(6, 39, 1, 1, C.paper);
  [[6, 44, 3, 3], [5, 47, 5, 3], [4, 50, 7, 4], [3, 54, 9, 4], [2, 58, 11, 4]].forEach(([x, y, w, h]) => { rect(x, y, w, h, C.tree); rect(x + w - 1, y, 1, h, C.treeDark); });
  [[5, 49], [9, 52], [4, 56], [8, 57], [11, 60], [6, 60]].forEach(([x, y], i) => rect(x, y, 1, 1, C.bulbs[(i + Math.floor(t / 500)) % C.bulbs.length]));
  rect(4, 62, 7, 3, C.pot);
}

// ───────── LP 플레이어 ─────────
// 트리 앞 낮은 장 위에서 판이 돈다. 방장은 누르면 다음 판으로 바뀐다(bgm.js의 lpNow). 손님 화면은 모양만.
const LP = { x: 2, y: 88 };
function drawLp(t) {
  const { x, y } = LP, now = typeof lpNow === 'function' ? lpNow() : { color: 'bad', on: true };
  rect(x, y - 10, 18, 9, C.wood); rect(x, y - 10, 18, 1, C.woodLight);
  rect(x + 1, y - 1, 2, 2, C.woodDark); rect(x + 15, y - 1, 2, 2, C.woodDark);
  rect(x + 2, y - 8, 14, 6, C.woodDark); // 꽂아 둔 판들
  ['bad', 'pinDesk', 'hand', 'plant', 'ribbon', 'paper', 'catPink', 'bad', 'pinTerm', 'hand', 'pinDesk'].forEach((c, i) => rect(x + 3 + i, y - 7 + (i % 3 === 1 ? 1 : 0), 1, i % 3 === 1 ? 4 : 5, C[c]));
  rect(x + 1, y - 13, 16, 3, C.metalDark); rect(x + 1, y - 18, 16, 5, C.metal); // 몸통
  rect(x + 4, y - 18, 7, 1, C.trim); rect(x + 2, y - 17, 11, 3, C.trim); rect(x + 4, y - 14, 7, 1, C.trim); // 판
  rect(x + 6, y - 17, 3, 3, C[now.color]); rect(x + 7, y - 16, 1, 1, C.paper); // 가운데 종이 색이 지금 판
  const turn = now.on ? Math.floor(t / 160) % 4 : 0; // 도는 빛
  rect(x + [3, 9, 11, 5][turn], y - [16, 17, 15, 14][turn], 1, 1, C.dim);
  rect(x + 15, y - 17, 1, 3, C.paper); // 바늘 팔
  if (now.on) { rect(x + 12, y - 14, 3, 1, C.paper); rect(x + 2, y - 12, 1, 1, C.glow); } else rect(x + 15, y - 14, 1, 1, C.paper);
  if (!now.on) return;
  const a = (t % 2600) / 2600, nx = x + 14 + Math.sin(t / 300) * 2, ny = y - 20 - a * 12; // 떠오르는 음표
  ctx.save(); ctx.globalAlpha = 1 - a; rect(nx + 2, ny - 4, 1, 4, C.hand); rect(nx + 3, ny - 4, 1, 1, C.hand); rect(nx, ny - 1, 3, 2, C.hand); ctx.restore();
}

// ───────── 창밖 시각 ─────────
// 색 이름만 적는다(실제 색은 테마에 따라 C에서)
const SKY = {
  dawn: { sky: 'skyDawn', cloud: 'cloudDawn' },
  day: { sky: 'sky', cloud: 'cloud' },
  dusk: { sky: 'skyDusk', cloud: 'cloudDusk' },
  night: { sky: 'skyNight', cloud: 'cloudNight', stars: true },
};
const STARS = [[201, 24], [207, 29], [212, 25], [221, 24], [229, 28], [203, 38], [211, 43], [224, 40], [231, 37]];

// 몇 시부터 무슨 하늘인지는 config.skyHours에서 바꾼다.
function skyPhase(hour) {
  const d = new Date();
  const h = hour ?? d.getHours() + d.getMinutes() / 60;
  const s = { dawn: 6, day: 9, dusk: 17, night: 20, ...((cfg && cfg.skyHours) || {}) };
  if (h >= s.night || h < s.dawn) return 'night';
  if (h < s.day) return 'dawn';
  if (h < s.dusk) return 'day';
  return 'dusk';
}

// 벽시계(전화기 위): 컴퓨터 시각. 짧고 굵은 바늘이 시, 긴 바늘이 분
const CLOCK = { x: 186.5, y: 25.5, r: 6 };
function drawWallClock() {
  const { x, y, r } = CLOCK, d = new Date(), min = d.getMinutes(), hour = (d.getHours() % 12) + min / 60;
  ctx.save();
  const disc = (k, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, k, 0, Math.PI * 2); ctx.fill(); };
  disc(r, C.woodDark); disc(r - 1, C.paper);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; ctx.fillStyle = C.dim; ctx.fillRect(x + Math.cos(a) * 4.3 - 0.35, y + Math.sin(a) * 4.3 - 0.35, 0.7, 0.7); }
  const handTo = (a, len, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len); ctx.stroke(); };
  handTo((hour / 12) * Math.PI * 2, 2.5, 1.1, C.bubbleText);
  handTo((min / 60) * Math.PI * 2, 4, 0.7, C.bad);
  ctx.restore();
}

function drawSeatBack(i) {
  const d = DESKS[i];
  rect(d.x + 21, d.y - 16, 12, 8, C.seatBack);
}

// 사람: 발 기준 (x, y). small이면 새 직원(조금 작게)
function drawWalker(w, t, seated) {
  const sc = w.small ? 0.8 : 1;
  const x = Math.round(w.x + (typeof shake === 'function' ? shake(w, t) : 0)); // 종이공 맞으면 두리번(pranks.js)
  const y = Math.round(w.y + (typeof hop === 'function' ? hop(w, t) : 0)); // 웃으면 통통 튄다
  const P = (dx, dy, ww, hh, c) => rect(x + dx * sc, y + dy * sc, Math.max(1, ww * sc), Math.max(1, hh * sc), c);
  const walkA = w.moving && Math.floor(t / 140) % 2 === 0;
  // 다리
  if (!seated) {
    P(-3, -5, 2, walkA ? 4 : 5, C.pants);
    P(1, -5, 2, walkA ? 5 : 4, C.pants);
  }
  // 몸
  P(-4, -11, 8, 6, w.shirt);
  // 팔
  const hand = w.hand || (w.waveUntil > t && Math.floor(t / 250) % 2 === 0); // 퇴근 인사는 손을 흔든다
  const typing = seated && !w.idle;
  if (hand) { P(3, -18, 2, 8, w.shirt); P(3, -20, 2, 2, C.skin); }
  else P(3, -10, 2, typing && Math.floor(t / 150) % 2 ? 3 : 4, w.shirt);
  P(-6, -10, 2, typing && Math.floor(t / 150 + 1) % 2 ? 3 : 4, w.shirt);
  // 머리
  P(-3, -17, 6, 6, C.skin);
  P(-3, -18, 6, 2, w.hair); P(-3, -17, 1, 3, w.hair); P(2, -17, 1, 2, w.hair);
  const look = w.look || (typeof shareState !== 'undefined' ? shareState.look : ''); // 내 직원은 공유 판의 「내 캐릭터」를 따른다
  if (look === 'f') { P(-4, -17, 2, 8, w.hair); P(2, -17, 2, 8, w.hair); } // 여자 캐릭터: 어깨까지 긴 머리
  if (!w.moving || Math.floor(t / 900) % 6) { P(-1, -14, 1, 1, C.bubbleText); P(1, -14, 1, 1, C.bubbleText); }
  P(-1, -12, 2, 1, C.skinShade);
  drawWear(w, P); // 코디(wear.js)
  if (w.tired) { P(-2, -13, 1, 1, C.tired); P(1, -13, 1, 1, C.tired); } // 피곤한 눈 밑
  if (w.small) { // 새 직원 직무 모자(종류별 색)
    const hat = (cfg.agentHats || {})[w.agentType] || cfg.agentHatOther || C.text;
    P(-3, -20, 6, 2, hat); P(-4, -18, 8, 1, hat);
  }
  // 들고 있는 것
  if (w.spot === 'board' && !w.moving && !w.hand) { P(3, -17, 2, 7, w.shirt); P(4, -19, 1, 3, C.boardInk); } // 펜 든 팔
  if (w.spot === 'phone' && !w.moving) { P(3, -18, 2, 6, C.trim); P(2, -18, 1, 2, C.trim); P(2, -13, 1, 2, C.trim); } // 수화기
  if (seated && w.noteAt && t - w.noteAt < 1800) P(-3, -11, 6, 3, C.paper); // 쪽지를 집어 든다
  if (!w.moving && w.spot === 'shelf') P(-7, -10, 4, 5, BOOKS[hash(w.shirt) % BOOKS.length]);
  const held = drinkOf(w); // 내렸거나 선물 받은 한 잔(drink.js)
  if (held) drawHeld(P, held, t);
  else if (w.spot === 'coffee' && w.coffeeUntil) P(5, -9, 3, 3, C.bubble);
  if (w.spot === 'shredder' && w.moving) { P(-5, -11, 10, 4, C.paper); P(-5, -9, 10, 1, C.dim); }
  if (w.sparkleUntil > t && typeof drawSparkle === 'function') drawSparkle(x, y, t); // 처음 쓴 도구
  if (w.thumbUntil > t) { P(5, -16, 2, 4, C.skin); P(4, -13, 4, 2, C.skin); } // 승인: 엄지 척
  if (w.bowUntil > t) { P(6, -21, 1, 1, C.rain); P(5, -20, 3, 2, C.rain); } // 반려: 식은땀
  if (w.rainLevel) drawRain(x, y - Math.round(23 * sc), w.rainLevel, t);
  if (seated && w.idle && !w.hand && Math.floor(t / 700) % 3) {
    ctx.save(); ctx.font = `600 5px ${FONT}`; ctx.fillStyle = C.dim; ctx.fillText('z', x + 5, y - 19 - (t / 400) % 4); ctx.restore();
  }
}

// 머리 위 먹구름. 단계가 오를수록 넓고 빗방울이 많다.
function drawRain(cx, top, level, t) {
  const w = 6 + level * 4;
  const x0 = cx - w / 2;
  rect(x0 + 2, top - 4, w - 4, 2, C.rainCloud);
  rect(x0, top - 2, w, 3, C.rainCloud);
  rect(x0 + 1, top, w - 2, 1, C.rainCloudDark);
  for (let i = 0; i < level + 1; i++) {
    const dx = x0 + 2 + ((i * 5) % (w - 3));
    const dy = top + 2 + ((t / 90 + i * 3) % 5);
    rect(dx, dy, 1, 2, C.rain);
  }
}

function drawBubble(w, t) {
  if (!w.bubble) return;
  const age = t - w.bubbleAt;
  const life = w.bubbleMs || BUBBLE_MS; // 탕비실 한마디는 더 오래(talk.js)
  if (age > life && !w.hand) return;
  ctx.save();
  ctx.font = `500 5.5px ${FONT}`;
  const max = w.bubbleMax || 34;
  const text = w.bubble.length > max ? w.bubble.slice(0, max - 1) + '…' : w.bubble;
  const tw = ctx.measureText(text).width;
  const bw = Math.ceil(tw) + 6, bh = 9;
  const sc = w.small ? 0.8 : 1;
  let bx = Math.round(w.x - bw / 2), by = Math.round(w.y - 22 * sc - bh - 3 - (w.rainLevel ? 6 : 0));
  bx = Math.max(2, Math.min(LW - bw - 2, bx));
  by = Math.max(15, by);
  ctx.globalAlpha = age > life - 800 && !w.hand ? Math.max(0, (life - age) / 800) : 1;
  const ribbon = w.ribbon && !w.hand;
  const bg = w.hand ? C.hand : w.bubbleWarn ? C.warn : ribbon ? C.ribbon : C.bubble; // 주황: 열쇠 없음(keys.js)
  if (w.hand) w.askBox = { x: bx, y: by, w: bw, h: bh + 2 }; // 누르면 결재(approval.js)
  rect(bx, by, bw, bh, bg);
  if (ribbon) { // 리본 꼬리(양 끝이 갈라진 띠)
    rect(bx - 3, by + 1, 3, 3, bg); rect(bx - 3, by + 5, 3, 3, bg);
    rect(bx + bw, by + 1, 3, 3, bg); rect(bx + bw, by + 5, 3, 3, bg);
  } else {
    rect(Math.round(w.x) - 1, by + bh, 3, 2, bg);
    rect(Math.round(w.x), by + bh + 2, 1, 1, bg);
  }
  ctx.fillStyle = ribbon ? C.text : C.bubbleText;
  ctx.fillText(text, bx + 3, by + 6.6);
  ctx.restore();
}

// 책상(상판, 다리, 모니터, 머그). typing이면 화면이 켜지고 키보드가 깜빡인다.
function drawDeskBase(i, typing, mug, t) {
  const d = DESKS[i];
  rect(d.x + 4, d.y, 48, 4, C.woodLight);
  rect(d.x + 4, d.y + 4, 48, 10, C.wood);
  rect(d.x + 6, d.y + 14, 3, 6, C.woodDark); rect(d.x + 47, d.y + 14, 3, 6, C.woodDark);
  // 모니터(책상 위, 사람 쪽을 향함 = 뒷면이 보임)
  rect(d.x + 20, d.y - 9, 16, 9, C.metalDark);
  rect(d.x + 26, d.y - 1, 4, 2, C.metal);
  if (typing) {
    rect(d.x + 21, d.y - 8, 14, 1, C.glow);
    if (Math.floor(t / 180) % 2) rect(d.x + 10, d.y + 1, 6, 1, C.bubble); // 키보드 깜빡
  }
  // 머그
  rect(d.x + 42, d.y - 3, 4, 4, mug || C.metal);
}

// 명찰: border는 부서 색 테두리(없으면 생략), hand면 노랑
function drawNameTag(i, name, border, hand) {
  const d = DESKS[i];
  ctx.save();
  ctx.font = `600 ${5.2}px ${FONT}`;
  ctx.textAlign = 'center';
  while (name.length > 1 && ctx.measureText(name).width > 64) name = name.slice(0, -2) + '…';
  const w = ctx.measureText(name).width + 6;
  if (border) rect(d.x + 27 - w / 2, d.y + 5, w + 2, 9, border); // 부서 색 테두리
  rect(d.x + 28 - w / 2, d.y + 6, w, 7, hand ? C.hand : C.trim);
  ctx.fillStyle = hand ? C.bubbleText : C.text;
  ctx.fillText(name, d.x + 28, d.y + 11.6);
  ctx.restore();
  return { x: d.x + 28 - w / 2, y: d.y + 6, w, h: 7 };
}

// 채팅 시각: 오늘은 시각만, 지난 날은 날짜까지
function chatTime(at) {
  const d = new Date(at), p = (n) => String(n).padStart(2, '0'), time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return d.toDateString() === new Date().toDateString() ? time : `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`;
}

// 긴 글은 앞부분만 보이고 끝에 「…」(오늘의 한마디 명찰 아래 줄 등). 전체는 카드에서.
function shortText(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }

// ---- 창밖 관람객: 내 사무실을 보고 있는 사람 수만큼 창 아래에서 얼굴이 빼꼼 ----
// viewersNow()가 { list: [{ who, shirt, hair }], max, me }를 준다(앱은 guests.js, 손님 화면은 guest.js).
const FACE_MS = 400;
const viewerFaces = new Map(); // 이름 → { at, gone, shirt, hair }
function drawViewerFaces(t, { list, max, me }) {
  const live = new Set(list.map((v) => v.who));
  for (const v of list) { const f = viewerFaces.get(v.who); if (!f || f.gone) viewerFaces.set(v.who, { at: t, gone: 0, shirt: v.shirt, hair: v.hair }); }
  for (const v of list) viewerFaces.get(v.who).hair = v.hair; // 코디를 바꾸면 바로
  for (const [who, f] of viewerFaces) {
    if (!live.has(who) && !f.gone) f.gone = t; // 나가면 쏙 내려간다
    if (f.gone && t - f.gone > FACE_MS) viewerFaces.delete(who);
  }
  const shown = [...viewerFaces.entries()];
  const extra = Math.max(0, shown.length - max);
  shown.slice(0, extra ? max - 1 : max).forEach(([who, f], i) => {
    const rise = f.gone ? Math.max(0, 1 - (t - f.gone) / FACE_MS) : Math.min(1, (t - f.at) / FACE_MS);
    drawFace(199 + i * 7, rise, f.hair, who === me);
  });
  if (extra) { // 넘치면 마지막 자리에 +N
    const x = 199 + (max - 1) * 7;
    rect(x - 1, 39, 9, 7, C.paper);
    ctx.save(); ctx.font = `700 4px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = C.bubbleText;
    ctx.fillText(`+${extra + 1}`, x + 3.5, 44.5); ctx.restore();
  }
}
function drawFace(x, rise, hair, mine) {
  const y = 46 - Math.round(7 * rise);
  if (mine) rect(x - 1, y - 1, 7, 8, C.hand); // 손님 화면의 내 얼굴은 테두리 하나 더
  rect(x, y, 5, 6, C.skin);
  rect(x, y, 5, 2, hair);
  rect(x + 1, y + 3, 1, 1, C.bubbleText); rect(x + 3, y + 3, 1, 1, C.bubbleText);
}

// 방명록 공책: 소파 왼쪽 작은 탁자 위(새 글이 있으면 별)
const BOOK = { x: 185, y: 72 };
function drawBook(t, fresh) {
  const { x, y } = BOOK;
  rect(x, y, 10, 2, C.wood); rect(x + 1, y + 2, 1, 6, C.woodDark); rect(x + 8, y + 2, 1, 6, C.woodDark); // 탁자
  rect(x + 2, y - 2, 6, 2, C.paper); rect(x + 5, y - 2, 1, 2, C.ribbon); // 공책과 책갈피
  if (fresh && Math.floor(t / 300) % 2) { rect(x + 4, y - 7, 1, 3, C.hand); rect(x + 3, y - 6, 3, 1, C.hand); }
}

// 탕비실 소파(창 아래 바닥): 세션이 0개인 손님이 찻잔을 들고 앉는 곳
const SOFA = { x: 198, y: 69, w: 32 };
function drawSofa() {
  const { x, y, w } = SOFA;
  rect(x, y, w, 5, C.ribbon); rect(x, y + 5, w, 4, C.woodDark); // 등받이와 앉는 곳
  rect(x - 2, y + 2, 3, 8, C.ribbon); rect(x + w - 1, y + 2, 3, 8, C.ribbon); // 팔걸이
  rect(x, y + 9, 2, 2, C.trim); rect(x + w - 2, y + 9, 2, 2, C.trim);
}
function drawCup(x, y) {
  rect(x, y, 3, 3, C.paper); rect(x + 3, y + 1, 1, 1, C.paper); rect(x, y, 3, 1, C.woodDark);
}

// ───────── 앱과 손님 화면이 같이 쓰는 가구 틀(속에 담는 내용은 부르는 쪽이 넘긴다) ─────────
const BOARD = { x: 124, y: 18, w: 20, h: 40 }; // 도감 코르크 보드
const AWARD_FRAMES = [{ key: 'long', x: 69, color: () => C.hand }, { key: 'varied', x: 83, color: () => C.pinOther }];
const AWARD_Y = 21;
const KEY_RACK = { x: 100, y: 17, w: 22 }; // 문 위 열쇠 걸이
const KEY_SLOTS = 5;
const LOG_ICON = { x: 305, y: 181, w: 10, h: 13 }; // 아래 띠 오른쪽 끝 일지

function drawBoardStand() { // 바퀴 달린 화이트보드(창 오른쪽)
  rect(239, 30, 22, 22, C.metal);
  rect(240, 31, 20, 19, C.board);
  rect(241, 52, 2, 13, C.metalDark); rect(257, 52, 2, 13, C.metalDark);
  rect(239, 51, 22, 2, C.metalDark);
  rect(239, 64, 5, 1, C.trim); rect(256, 64, 5, 1, C.trim);
  rect(244, 50, 4, 1, C.bad); rect(249, 50, 4, 1, C.pinDesk); // 펜 받침
}
function drawLecternStand(t, reading) { // 교재 독서대
  rect(62, 70, 3, 14, C.woodDark);
  rect(59, 83, 9, 2, C.woodDark);
  rect(57, 67, 13, 4, C.wood);
  rect(57, 66, 13, 1, C.woodLight);
  if (reading) { // 두꺼운 책을 펼친다
    rect(57, 63, 6, 4, C.paper); rect(64, 63, 6, 4, C.paper);
    rect(63, 63, 1, 4, C.ribbon);
    rect(58, 64 + (Math.floor(t / 600) % 2), 4, 1, C.dim); rect(65, 65, 4, 1, C.dim);
  } else rect(59, 64, 9, 3, C.ribbon); // 덮인 책
}
function drawCork(pins) { // pins: 쪽지 색 목록
  const { x, y, w, h } = BOARD, a = touchAge('cork', Date.now());
  rect(x, y, w, h, C.woodDark);
  rect(x + 1, y + 1, w - 2, h - 2, C.cork);
  pins.forEach((color, i) => {
    const flap = a >= 0 && a < 900 && Math.floor(a / 90 + i) % 3 === 0 ? 1 : 0; // 누르면 팔랑인다
    const px = x + 2 + (i % 3) * 6, py = y + 3 + Math.floor(i / 3) * 7 - flap;
    rect(px, py, 5, 5, color);
    rect(px + 1, py + 1, 1, 1, C.bubble);
  });
}
function drawFrame(f, look) { // look: { hair, shirt }, 없으면 빈 액자
  rect(f.x, AWARD_Y, 12, 13, C.woodDark);
  rect(f.x + 1, AWARD_Y + 1, 10, 11, look ? C.paper : C.wall);
  if (look) {
    rect(f.x + 3, AWARD_Y + 2, 6, 2, look.hair);
    rect(f.x + 3, AWARD_Y + 4, 6, 4, C.skin);
    rect(f.x + 4, AWARD_Y + 5, 1, 1, C.pants); rect(f.x + 7, AWARD_Y + 5, 1, 1, C.pants);
    rect(f.x + 2, AWARD_Y + 8, 8, 4, look.shirt);
  }
  rect(f.x + 5, AWARD_Y + 13, 2, 2, f.color()); // 액자 아래 리본: 노랑은 오래, 보라는 다양하게
}
function drawKeyRack() {
  rect(KEY_RACK.x, KEY_RACK.y, KEY_RACK.w, 2, C.woodDark); // 걸이
  for (let i = 0; i < KEY_SLOTS; i++) rect(KEY_RACK.x + 3 + i * 4, KEY_RACK.y + 2, 1, 1, C.metal);
}
function drawDeskGlow(d) { // 밤에 켜진 모니터 빛
  ctx.globalAlpha = 0.12; rect(d.x + 10, d.y - 18, 36, 18, C.glow);
  ctx.globalAlpha = 0.12; rect(d.x + 16, d.y - 14, 24, 12, C.glow);
}
function drawMat(x0, y0, x1, y1, color, name) { // 책상 구역 깔개와 앞쪽 팻말
  ctx.save();
  ctx.globalAlpha = 0.28;
  rect(x0, y0, x1 - x0, y1 - y0, color);
  ctx.restore();
  ctx.save();
  ctx.font = `700 5.4px ${FONT}`;
  ctx.textAlign = 'center';
  const tw = Math.ceil(ctx.measureText(name).width) + 10;
  const cx = Math.round((x0 + x1) / 2);
  rect(cx - tw / 2 - 1, y1, tw + 2, 8, C.trim);
  rect(cx - tw / 2, y1 + 1, tw, 6, color);
  ctx.fillStyle = C.bubbleText;
  ctx.fillText(name, cx, y1 + 5.8);
  ctx.restore();
}
function drawNews(list, empty) { // 아래 띠의 최근 소식 [{ who, text, color, bad }]
  rect(0, 178, LW, 22, C.trim);
  ctx.save();
  ctx.font = `500 5.5px ${FONT}`;
  if (!list.length) {
    ctx.fillStyle = C.dim;
    ctx.fillText(empty, 6, 190);
  }
  list.forEach((r, i) => {
    const y = 185 + i * 6.5;
    ctx.globalAlpha = 1 - i * 0.28;
    rect(6, y - 4, 3, 3, r.color);
    ctx.fillStyle = C.text; ctx.fillText(r.who, 12, y);
    const ww = ctx.measureText(r.who).width;
    ctx.fillStyle = r.bad === 'gold' ? C.hand : r.bad === 'warn' ? C.warn : r.bad ? C.bad : C.dim; ctx.fillText(r.text.length > 48 ? r.text.slice(0, 47) + '…' : r.text, 16 + ww, y);
  });
  ctx.restore();
}
function drawLogBook(open, glow) {
  const { x, y, w, h } = LOG_ICON;
  rect(x - 1, y - 1, w + 2, h + 2, glow ? C.hand : C.trim);
  rect(x, y, w, h, open ? C.hand : C.cork);
  rect(x, y, 2, h, C.woodDark); // 책등
  for (let i = 0; i < 3; i++) rect(x + 4, y + 3 + i * 3, 4, 1, C.woodDark); // 줄
}

// ───────── 누르면 반응하는 물건(앱과 손님 화면이 같이 쓴다) ─────────
// at: 누르는 네모 [x1, y1, x2, y2], ms: 움직이는 시간, text: 잠깐 뜨는 소리 글자, f(a, k, n): a는 지난 시간, k는 0~1, n은 누른 횟수
const TOUCH = {
  tree: { at: [1, 36, 13, 65], ms: 3000, when: () => decor.tree, f: (a, k) => {
    for (let i = 0; i < 12; i++) rect(1 + ((i * 5 + Math.sin(a / 300 + i) * 2 + 13) % 13), 40 + ((a / 70 + i * 7) % 25), 1, 1, i % 3 ? C.snow : C.hand);
    const s = 2 + (Math.floor(a / 150) % 2); rect(7, 39 - s, 1, 2, C.paper); rect(2 - s, 40, 2, 1, C.paper); rect(11 + s, 40, 2, 1, C.paper); // 별이 반짝
  } },
  shelf: { at: [14, 18, 58, 66], ms: 2200, f: (a, k, n) => { // 책 한 권이 빠져나왔다 들어간다
    const b = (n * 5) % 9, s = n % 2, up = Math.sin(Math.min(1, k) * Math.PI) * 10, x = 17 + b * 4 + (b > 4 ? 1 : 0), y = 25 + s * 14 - up;
    rect(x, 24 + s * 14, 3, 9, C.shelfBack);
    rect(x - 1, y, 5, 8, BOOKS[(b + s * 2) % BOOKS.length]); rect(x, y + 2, 3, 1, C.paper);
    if (k > 0.25 && k < 0.75) for (let i = 0; i < 3; i++) rect(x - 3 + i * 5, y - 3 - ((a / 120 + i) % 3), 1, 1, C.hand);
  } },
  plant: { at: [67, 40, 82, 65], ms: 4000, f: (a, k, n) => { // 꽃이 피었다 진다
    const r = k < 0.2 ? k * 5 : k > 0.85 ? (1 - k) / 0.15 : 1, h = Math.round(8 * r), sway = Math.round(Math.sin(a / 260));
    [[71, 44, 0], [77, 40, 1], [81, 46, 2]].forEach(([x, y, i]) => {
      const py = y - h + i; rect(x, py, 1, h, C.plantDark);
      if (r > 0.6) { const c = [C.catPink, C.hand, C.ribbon, C.bad][(n + i) % 4]; rect(x - 1 + sway, py - 2, 3, 3, c); rect(x + sway, py - 1, 1, 1, C.paper); }
    });
  } },
  shredder: { at: [83, 51, 95, 65], ms: 1800, text: '드르륵', f: (a, k) => { // 색종이가 튄다
    for (let i = 0; i < 14; i++) rect(89 + (i - 6.5) * 2.4 * k, 51 - Math.sin(Math.min(1, k * 1.15) * Math.PI) * (8 + (i * 5) % 9) + k * 10, 1, 2, C.bulbs ? C.bulbs[i % C.bulbs.length] : BOOKS[i % BOOKS.length]);
  } },
  arcade: { at: [163, 59, 184, 83], ms: 1 }, // 누르면 게임 목록(arcade.js)
  lp: { at: [2, 69, 20, 88], ms: 900, f: () => {} }, // 판 바꾸기는 touch.js에서 bgm.js로
  door: { at: [100, 26, 122, 65], ms: 1500, text: '똑똑' }, // 문은 drawRoom이 연다
  cork: { at: [124, 18, 144, 58], ms: 5000, top: (a, k, n) => drawCorkNote(a, k, (typeof dexNote === 'function' && dexNote(n)) || CORK_MEMOS[n % CORK_MEMOS.length]) },
  coffee: { at: [146, 34, 176, 61], ms: 2600, text: '쪼르륵', f: (a, k) => {
    rect(156, 42, 1, 4, C.woodDark);
    rect(155, 49 - Math.round(Math.min(1, k * 1.6) * 3), 4, Math.round(Math.min(1, k * 1.6) * 3), C.woodDark);
    for (let i = 0; i < 4; i++) rect(154 + i * 2 + Math.sin(a / 200 + i) * 1.5, 32 - ((a / 90 + i * 4) % 12), 1, 2, C.cloud);
  } },
  clock: { at: [179, 18, 194, 32], ms: 2000, text: '뻐꾹', f: (a) => { // 시계 옆에서 새가 나온다
    const out = Math.floor(a / 330) % 2 ? 0 : 2, x = 174 - out;
    rect(x + 4, 25, 6, 1, C.woodDark); rect(x, 22, 5, 4, C.hand); rect(x + 1, 21, 3, 1, C.hand); rect(x - 1, 23, 1, 1, C.warn); rect(x + 1, 23, 1, 1, C.bubbleText); rect(x + 4, 23, 2, 2, C.warn);
  } },
  phone: { at: [179, 33, 193, 49], ms: 2000, text: '따르릉', f: (a) => {
    const d = Math.floor(a / 70) % 2 ? 1 : -1, on = Math.floor(a / 500) % 2 === 0;
    rect(180, 34, 12, 5, C.metalDark); rect(180 + (on ? d : 0), 33, 12, 3, C.trim); rect(180 + (on ? d : 0), 32, 2, 5, C.trim); rect(190 + (on ? d : 0), 32, 2, 5, C.trim);
    if (on) { rect(177, 33, 1, 3, C.hand); rect(194, 33, 1, 3, C.hand); rect(175, 31, 1, 2, C.hand); rect(196, 31, 1, 2, C.hand); }
  } },
  window: { at: [196, 20, 236, 48], ms: 2200, f: (a, k) => { // 밤에는 별똥별, 낮에는 새
    ctx.save(); ctx.beginPath(); ctx.rect(198, 22, 36, 24); ctx.clip();
    if (skyPhase() === 'night') for (let i = 0; i < 9; i++) { ctx.globalAlpha = 1 - i / 9; rect(234 - k * 56 + i * 1.6, 22 + k * 24 - i * 0.8, i ? 1 : 2, i ? 1 : 2, C.star); }
    else { const x = 194 + k * 46, y = 29 + Math.sin(a / 180) * 2, up = Math.floor(a / 160) % 2; rect(x, y, 3, 1, C.bubbleText); rect(x - 2, y - (up ? 1 : -1), 2, 1, C.bubbleText); rect(x + 3, y - (up ? 1 : -1), 2, 1, C.bubbleText); }
    ctx.globalAlpha = 1; rect(215, 22, 2, 24, C.trim); rect(198, 33, 36, 2, C.trim);
    ctx.restore();
  } },
  board: { at: [239, 30, 261, 52], ms: 9000, f: (a, k, n) => { // 누를 때마다 고양이, 물고기, 집, 꽃이 차례로 그려진다
    rect(240, 31, 20, 19, C.board);
    const art = DOODLES[n % DOODLES.length], w = Math.max(...art.map((r) => r.length)), x0 = 240 + Math.floor((20 - w) / 2), y0 = 31 + Math.floor((19 - art.length) / 2);
    const all = art.join('').replace(/\./g, '').length, draw = Math.ceil(all * Math.min(1, a / 2200)), wipe = a > 8300 ? ((a - 8300) / 700) * 20 : -1;
    let i = 0, pen = null;
    art.forEach((row, dy) => [...row].forEach((ch, dx) => { if (ch === '.' || i++ >= draw) return; pen = [x0 + dx, y0 + dy]; if (x0 + dx - 240 > wipe) rect(x0 + dx, y0 + dy, 1, 1, C[DOODLE_INK[ch]]); }));
    if (draw < all && pen) { rect(pen[0] + 1, pen[1] - 3, 1, 3, C.bad); rect(pen[0] + 2, pen[1] - 5, 1, 3, C.bad); }
    if (wipe >= 0) rect(240 + wipe, 36, 2, 9, C.wood); // 지우개
  } },
  term: { at: [262, 24, 308, 65], ms: 2600, f: (a, k) => { // 글자 비가 내린다
    rect(265, 27, 40, 24, C.screen);
    ctx.save(); ctx.beginPath(); ctx.rect(265, 27, 40, 24); ctx.clip();
    for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) { ctx.globalAlpha = 1 - j * 0.2; rect(267 + i * 4, 27 + ((a / (45 + (i * 7) % 30) + i * 9) % 34) - j * 3, 2, 2, C.glow); }
    ctx.restore(); rect(296, 40, 12, 25, C.metal); for (let i = 0; i < 4; i++) rect(298, 43 + i * 5, 8, 2, (Math.floor(a / 120) + i) % 2 ? C.glow : C.metalDark);
  } },
  tower: { at: [297, 134, 321, 175], ms: 2400 }, // 방울은 drawTower가 흔든다
  tank: { at: [301, 103, 319, 127], ms: 1 }, // 누르면 가까이서 본다(petcare.js)
  lights: { at: [0, 14, 320, 18], ms: 3000, when: () => decor.lights, f: (a) => { // 전구가 크게 번쩍인다
    for (let i = 0; i * 12 + 4 < LW; i++) if ((i + Math.floor(a / 160)) % 2) rect(i * 12 + 3, 14 + (i % 2), 4, 4, C.bulbs[(i + Math.floor(a / 160)) % C.bulbs.length]);
  } },
};
// 보드에서 떼어 크게 보는 쪽지. 방장 창은 직원들이 해 본 일(dex.js의 dexNote), 손님 화면은 이 메모가 차례로 나온다(기록은 손님에게 가지 않는다)
const CORK_MEMOS = [
  { color: 'pinMcp', title: '오늘의 할 일', lines: ['고양이 쓰다듬기', '또 쓰다듬기'] },
  { color: 'pinShelf', title: '커피는 셀프', lines: ['마신 컵은', '제자리에'] },
  { color: 'pinDesk', title: '어항 당번', lines: ['밥은 조금만', '인사는 많이'] },
  { color: 'pinOther', title: '찾습니다', lines: ['어제 놓고 간', '내 집중력'] },
  { color: 'pinTerm', title: '캣타워 안내', lines: ['꼭대기는', '고양이 자리예요'] },
];
function drawCorkNote(a, k, note) {
  const grow = Math.min(1, a / 220) * Math.min(1, (1 - k) / 0.04), tilt = Math.sin(a / 400) * 0.02;
  ctx.save();
  ctx.font = `700 6px ${FONT}`; let w = ctx.measureText(note.title).width;
  ctx.font = `600 5px ${FONT}`; for (const l of note.lines) w = Math.max(w, ctx.measureText(l).width);
  w = Math.ceil(w) + 12; const h = 16 + note.lines.length * 8;
  ctx.translate(BOARD.x + BOARD.w - 3, BOARD.y + 3); ctx.scale(grow, grow); ctx.rotate(tilt);
  rect(1, 2, w, h, C.trim); rect(0, 0, w, h, C[note.color]); rect(0, 0, w, 1, C.paper);
  rect(w / 2 - 1, -1, 3, 3, C.bad); rect(w / 2 - 1, -1, 1, 1, C.paper); // 압정
  ctx.fillStyle = C.bubbleText; ctx.textAlign = 'center';
  ctx.font = `700 6px ${FONT}`; ctx.fillText(note.title, w / 2, 10);
  ctx.font = `600 5px ${FONT}`; note.lines.forEach((l, i) => ctx.fillText(l, w / 2, 19 + i * 8));
  ctx.restore();
}
// 한 글자가 1픽셀: o 먹, r 빨강, b 파랑, y 노랑, g 초록, p 분홍
const DOODLE_INK = { o: 'boardInk', r: 'bad', b: 'pinDesk', y: 'hand', g: 'plant', p: 'catPink' };
const DOODLES = [
  ['oo..........oo', 'opo........opo', 'oppooooooooopp', 'oyyyyyyyyyyyyo', 'oyyyyyyyyyyyyo', 'oyooyyyyyyooyo', 'oyooyyyyyyooyo', 'oyyyyyyyyyyyyo', 'oyyyyyppyyyyyo', 'oyyyoyooyoyyyo', 'oyyyyoooyyyyyo', '.oyyyyyyyyyyo.', '..oooooooooo..'],
  ['......bbbb......', '....bbbbbbbb...b', '..bbbbbbbbbbb.bb', '.bbobbyybbyybbbb', 'bbbobbyybbyybbb.', 'bbbbbbyybbyybbb.', '.brrbbyybbyybbbb', '..bbbbbbbbbbb.bb', '....bbbbbbbb...b', '......bbbb......'],
  ['yyy....rr.......', 'yyy...rrrr......', 'yy...rrrrrr.....', '....rrrrrrrr....', '...rrrrrrrrrr...', '....o......o....', '....obb..bbo....', '....obb..bbo....', '....o......o....', '....o..oo..o....', '....o..oo..o....', 'gggggggggggggggg', 'gggggggggggggggg'],
  ['....ppp....', '...ppppp...', '.pppppppp..', 'ppppyyypppp', 'ppppyyypppp', 'ppppyyypppp', '.pppppppp..', '...ppppp...', '....ppp....', '.....g.....', '.gg..g..gg.', '..gg.g.gg..', '...ggggg...', '.....g.....', '.....g.....'],
];
const touched = new Map(); // 물건 → { at: 누른 때, n: 누른 횟수 }
function touchAge(id, t) { const k = touched.get(id); return k && t - k.at < TOUCH[id].ms ? t - k.at : -1; }
function touchAt(x, y) {
  return Object.keys(TOUCH).find((id) => { const o = TOUCH[id], [x1, y1, x2, y2] = o.at; return x >= x1 && x <= x2 && y >= y1 && y <= y2 && (!o.when || o.when()); }) || '';
}
function touchThing(id) { const k = touched.get(id); touched.set(id, { at: Date.now(), n: k ? k.n + 1 : 0 }); if (id === 'tank') openTank(); }
function drawTouches(t) {
  for (const [id, k] of touched) {
    const o = TOUCH[id], a = touchAge(id, t);
    if (a < 0) continue;
    if (o.f) o.f(a, a / o.ms, k.n);
  }
}
function drawTouchWords(t) { // 글자는 걸이나 직원에 가리지 않게 맨 나중에
  for (const id of touched.keys()) {
    const o = TOUCH[id], a = touchAge(id, t);
    if (a >= 0 && o.top) o.top(a, a / o.ms, touched.get(id).n);
    if (a >= 0 && o.text) touchWord((o.at[0] + o.at[2]) / 2, Math.max(22, o.at[1] - 3) - Math.min(3, a / 120), o.text);
  }
}
function touchWord(x, y, text) {
  ctx.save(); ctx.font = `700 5px ${FONT}`; ctx.textAlign = 'center';
  const w = Math.ceil(ctx.measureText(text).width) + 6;
  rect(x - w / 2, y - 6, w, 8, C.bubble); ctx.fillStyle = C.bubbleText; ctx.fillText(text, Math.round(x), Math.round(y)); ctx.restore();
}
