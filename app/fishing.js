// 어항 낚시: 어항을 가까이 본 화면(petcare.js)에서 한다. 방장 창과 손님 화면이 같이 쓰고, 잡은 물고기는 저마다 자기 화면에만 남는다.
'use strict';

// when: 만날 수 있는 때(하늘 시각은 config.skyHours). floor: 바닥에 사는 친구. rare: 가끔만. deep: 다니는 깊이(0이 물 위, 1이 바닥)
const CATCHES = [
  { id: 'crucian', name: '붕어', text: '누구보다 먼저 인사하러 와요', shape: 'fish', deep: 0.5, body: 'metal', fin: 'metalDark', size: 0.9, speed: 18 },
  { id: 'minnow', name: '송사리', text: '작아도 제일 빨라요', shape: 'fish', deep: 0.15, body: 'cupStack', fin: 'cloud', size: 0.5, speed: 44 },
  { id: 'crab', name: '꽃게', text: '옆으로만 인사해요', shape: 'crab', size: 1, speed: 14, floor: true },
  { id: 'trout', name: '무지개송어', text: '햇빛을 받으면 일곱 빛깔이에요', shape: 'trout', deep: 0.3, size: 1, speed: 32, when: 'day' },
  { id: 'butterfly', name: '나비고기', text: '물속에서 나비처럼 날아요', shape: 'butterfly', deep: 0.42, size: 0.9, speed: 20, when: 'day' },
  { id: 'sunset', name: '노을잉어', text: '노을을 먹고 붉어졌대요', shape: 'koi', deep: 0.6, body: 'skyDusk', mark: 'skyDawn', size: 1.1, speed: 18, when: 'dusk' },
  { id: 'catfish', name: '달빛메기', text: '수염으로 달빛을 느껴요', shape: 'catfish', deep: 0.85, size: 1.1, speed: 12, when: 'night' },
  { id: 'squid', name: '꼬마 오징어', text: '밤이 되면 반짝반짝 빛나요', shape: 'squid', deep: 0.7, size: 0.9, speed: 22, when: 'night' },
  { id: 'star', name: '별가사리', text: '하늘에서 떨어진 별인 줄 알아요', shape: 'star', size: 1, speed: 2, floor: true, when: 'night' },
  { id: 'smelt', name: '빙어', text: '얼음처럼 속이 비쳐요', shape: 'fish', deep: 0.2, body: 'cloud', fin: 'rain', size: 0.6, speed: 34, when: 'winter' },
  { id: 'shrimp', name: '산타새우', text: '빨간 모자를 벗는 법이 없어요', shape: 'shrimp', deep: 0.8, size: 0.9, speed: 16, when: 'winter' },
  { id: 'gold', name: '황금잉어', text: '보는 사람에게 좋은 일이 생긴대요', shape: 'koi', deep: 0.75, body: 'hand', mark: 'warn', size: 1.2, speed: 16, rare: true },
  { id: 'boot', name: '장화 한 짝', text: '나머지 한 짝은 어디 있을까요', shape: 'boot', size: 1, speed: 0, floor: true },
];
const FISH_WHEN = { day: '아침이나 낮에 만나요', dusk: '노을 질 때 만나요', night: '밤에 만나요', winter: '겨울에 만나요' };
function fishHere(f) { // 지금 만날 수 있나
  if (!f.when) return true;
  if (f.when === 'winter') return Boolean(decor.snow) || [11, 0, 1].includes(new Date().getMonth());
  const sky = skyPhase();
  return sky === f.when || (f.when === 'day' && sky === 'dawn');
}

// ───────── 잡은 물고기 ─────────
let fishBook = {}; // id → { n: 잡은 수, at: 마지막으로 잡은 때 }
try {
  const k = JSON.parse(localStorage.getItem('fishBook')) || {};
  for (const f of CATCHES) if (k[f.id] && Number.isInteger(k[f.id].n) && k[f.id].n > 0) fishBook[f.id] = { n: k[f.id].n, at: Number(k[f.id].at) || 0 };
} catch {}
const FISH_PETS = swimmers.length; // 처음부터 살던 물고기 수
function swimIn(f) { // 잡은 물고기가 어항에 산다. 붐비지 않게 최근에 잡은 여섯까지
  const { x, y, w, h } = VIEW;
  const s = { f, x: x + 30 + Math.random() * (w - 60), y: f.floor ? y + h - 14 : y + 50 + Math.random() * (h - 90), tx: 160, ty: 90, until: 0, dir: Math.random() < 0.5 ? 1 : -1, puffUntil: 0, happyUntil: 0 };
  const same = swimmers.findIndex((k) => k.f === f);
  if (same >= 0) swimmers.splice(same, 1);
  swimmers.push(s);
  if (swimmers.length > FISH_PETS + 6) swimmers.splice(FISH_PETS, 1);
}
CATCHES.filter((f) => fishBook[f.id]).sort((a, b) => fishBook[a.id].at - fishBook[b.id].at).forEach(swimIn);

// ───────── 그림 ─────────
// 입이 오른쪽. dark면 아직 못 잡은 그림자
function drawCatch(f, wag, dark) {
  const p = (x, y, w, h, c) => rect(x, y, w, h, dark ? C.metalDark : C[c] || c);
  const eye = (x, y) => { p(x, y, 3, 3, 'paper'); p(x + 1, y + 1, 1, 2, 'bubbleText'); };
  if (f.shape === 'crab') {
    for (const k of [-7, -4, 4, 7]) p(k, 3 + (wag ? Math.sign(k) : 0), 1, 4, 'bad');
    p(-6, -3, 13, 7, 'bad'); p(-4, -4, 9, 1, 'bad'); p(-4, 1, 9, 2, 'ramen');
    p(-10, -6 - wag, 4, 4, 'bad'); p(7, -7 + wag, 4, 4, 'bad'); p(-8, -2, 2, 2, 'bad'); p(7, -3, 2, 2, 'bad');
    p(-3, -7, 1, 3, 'bad'); p(3, -7, 1, 3, 'bad'); p(-4, -8, 3, 2, 'paper'); p(2, -8, 3, 2, 'paper'); p(-3, -8, 1, 2, 'bubbleText'); p(3, -8, 1, 2, 'bubbleText');
  } else if (f.shape === 'star') {
    p(-1, -8, 3, 4, 'hand'); p(-8, -4, 17, 3, 'hand'); p(-5, -1, 11, 3, 'hand'); p(-6, 2, 4, 4, 'hand'); p(3, 2, 4, 4, 'hand'); p(-3, -5, 7, 8, 'hand');
    p(-2, -2, 1, 2, 'bubbleText'); p(2, -2, 1, 2, 'bubbleText'); p(0, 1, 1, 1, 'bad'); p(-6, -3, 1, 1, 'star'); p(0, -6, 1, 1, 'star'); p(6, -3, 1, 1, 'star');
  } else if (f.shape === 'squid') {
    for (let i = 0; i < 4; i++) p(-11 + (i % 2 ? wag : 0), -4 + i * 2, 6, 1, 'pinOther');
    p(-5, -4, 10, 8, 'pinOther'); p(5, -3, 3, 6, 'pinOther'); p(8, -1, 2, 2, 'pinOther'); p(4, -7, 3, 3, 'ribbon'); p(4, 4, 3, 3, 'ribbon');
    eye(-4, -2); p(1, -2, 1, 1, 'glow'); p(3, 1, 1, 1, 'glow'); p(0, 2, 1, 1, 'glow'); p(6, 0, 1, 1, 'glow');
  } else if (f.shape === 'shrimp') {
    p(-9, 2 + wag, 3, 3, 'skyDusk'); p(-7, -1, 4, 5, 'skyDusk'); p(-4, -4, 9, 6, 'skyDusk'); p(3, -3, 4, 5, 'skyDusk'); p(-3, -4, 1, 6, 'skyDawn'); p(0, -4, 1, 6, 'skyDawn');
    for (const k of [-2, 1, 4]) p(k, 2, 1, 2 + (wag ? k % 2 : 0), 'skyDawn');
    p(7, -2, 5, 1, 'skyDawn'); p(6, 1, 5, 1, 'skyDawn'); p(4, -2, 1, 2, 'bubbleText');
    p(1, -6, 6, 2, 'paper'); p(2, -9, 4, 3, 'ramen'); p(0, -9, 2, 2, 'paper');
  } else if (f.shape === 'boot') {
    p(-5, -9, 8, 3, 'paper'); p(-5, -6, 8, 9, 'pinDesk'); p(-5, 2, 13, 4, 'pinDesk'); p(-5, 6, 13, 1, 'bowlDark'); p(-3, -5, 1, 6, 'cloud'); p(5, 3, 2, 1, 'cloud'); p(-5, -1, 3, 1, 'plantDark'); p(0, 4, 4, 1, 'plant');
  } else if (f.shape === 'catfish') {
    p(-12, -4 + wag, 3, 8, 'bowlDark'); p(-10, -2, 4, 4, 'metal'); p(-7, -3, 15, 7, 'metal'); p(-3, -5, 10, 2, 'metal'); p(-1, -7, 3, 2, 'bowlDark'); p(-4, 2, 11, 2, 'dim');
    p(4, -4, 2, 2, 'star'); p(5, -3, 1, 1, 'bubbleText'); p(8, 1, 5, 1, 'star'); p(8, 3 + wag, 4, 1, 'star'); p(8, 0, 1, 2, 'bubbleText'); p(-4, -1, 1, 1, 'star'); p(0, 0, 1, 1, 'star');
  } else if (f.shape === 'butterfly') {
    p(-8, -2 + wag, 3, 5, 'paper'); p(-5, -8, 8, 16, 'hand'); p(3, -5, 3, 10, 'hand'); p(6, -1, 3, 2, 'paper'); p(-4, -10, 5, 3, 'warn'); p(-4, 7, 5, 3, 'warn');
    p(-3, -8, 2, 16, 'paper'); p(1, -7, 1, 14, 'bubbleText'); p(3, -2, 2, 2, 'bubbleText');
  } else {
    const body = f.shape === 'trout' ? 'sky' : f.body, fin = f.shape === 'trout' ? 'pinMcp' : f.shape === 'koi' ? f.mark : f.fin;
    p(-13, -6 + wag, 5, 4, fin); p(-13, 2 - wag, 5, 4, fin); p(-10, -2, 4, 4, fin);
    p(-7, -3, 14, 7, body); p(-4, -5, 9, 10, body); p(-2, -7, 5, 2, fin); p(-1, 5, 3, 2, fin);
    if (f.shape === 'trout') ['bad', 'warn', 'hand', 'glow'].forEach((c, i) => p(-6, -2 + i, 10, 1, c));
    if (f.shape === 'koi') { p(-5, -4, 4, 4, f.mark); p(1, -5, 3, 3, f.mark); p(-1, 2, 3, 2, f.mark); p(7, 2, 3, 1, f.mark); }
    eye(4, -2);
  }
}

// ───────── 낚시 ─────────
// 그림자들이 저마다 다른 깊이로 지나간다. 낚싯대를 좌우로, 바늘을 위아래로 움직여 그 앞에 대면 문다.
// rest: 줄을 던지는 동안 → wait: 바늘을 움직인다 → nib: 톡톡 건드린다 → bite: 찌가 쏙(이때 누르면 낚는다) → card: 잡은 물고기
const fishing = { on: false, phase: 'rest', at: 0, until: 0, prev: 0, got: null, first: false, thief: '', say: '', sayUntil: 0 };
const FISH_TOP = 26; // 낚시할 때 물 높이(어항 위쪽에서)
const HOOK_MIN = { x: VIEW.x + 16, y: VIEW.y + FISH_TOP + 14 }, HOOK_MAX = { x: VIEW.x + VIEW.w - 20, y: VIEW.y + VIEW.h - 14 };
const hook = { x: 150, y: 96 }, aim = { x: 150, y: 96 }, held = new Set(); // 지금 바늘, 가려는 곳, 누르고 있는 방향키
const wild = []; // 지나가는 그림자 { f, x, y, dir, shy, born }
const FISH_BTN = { x: 275, y: 23, w: 42, h: 14 };
const BITE_MS = 1000, RARE_BITE_MS = 700;
function waterTop() { return fishing.on ? FISH_TOP : 9; }
function fishSay(text, ms = 2200) { fishing.say = text; fishing.sayUntil = Date.now() + ms; }
function fishTune(id) { if (typeof touchTune === 'function') touchTune(id); } // 소리는 방장 창만
function phase(name, t, ms) { fishing.phase = name; fishing.at = t; fishing.until = t + ms; }
function pickCatch() {
  const here = CATCHES.filter((f) => fishHere(f) && !wild.some((w) => w.f === f));
  const bag = here.map((f) => [f, (f.rare ? 0.4 : f.shape === 'boot' ? 0.8 : f.when ? 2.5 : 2) * (fishBook[f.id] ? 1 : 1.6)]);
  let r = Math.random() * bag.reduce((s, b) => s + b[1], 0);
  for (const [f, w] of bag) { r -= w; if (r <= 0) return f; }
  return bag[0][0];
}
function addWild(t, inside) {
  const { x, y, w, h } = VIEW, f = pickCatch(), dir = Math.random() < 0.5 ? 1 : -1, still = f.speed < 5; // 별가사리와 장화는 바닥에 가만히 있다
  const top = HOOK_MIN.y, d = f.floor ? 1 : Math.max(0, Math.min(0.9, f.deep + (Math.random() - 0.5) * 0.2));
  wild.push({ f, dir, shy: false, born: t, x: still || inside ? x + 24 + Math.random() * (w - 48) : dir > 0 ? x - 14 : x + w + 14, y: top + (HOOK_MAX.y - top) * d });
}
function startFishing() {
  const t = Date.now();
  fishing.on = true; fishing.prev = t; fishing.say = ''; pellets.length = 0; wild.length = 0; held.clear(); fishPick = null;
  for (let i = 0; i < 3; i++) addWild(t, i < 2);
  document.getElementById('c').style.touchAction = 'none'; // 손가락으로 끌 때 화면이 밀리지 않게
  phase('rest', t, 500);
  fishSay(matchMedia('(pointer: coarse)').matches ? '끌어서 그림자 앞에 대고, 찌가 쏙 들어가면 톡!' : '마우스로 그림자 앞에 대고, 찌가 쏙 들어가면 누르세요', 7000);
}
function stopFishing() { fishing.on = false; fishing.got = null; fishing.say = ''; held.clear(); document.getElementById('c').style.touchAction = ''; }
function aimHook(x, y) { aim.x = Math.max(HOOK_MIN.x, Math.min(HOOK_MAX.x, x)); aim.y = Math.max(HOOK_MIN.y, Math.min(HOOK_MAX.y, y)); }
function scare() { if (fishing.got) { fishing.got.shy = true; fishing.got.dir = fishing.got.x < hook.x ? -1 : 1; } fishing.got = null; }
function fishStep(t) {
  const dt = Math.min(0.1, (t - fishing.prev) / 1000), f = fishing;
  f.prev = t;
  if (f.phase === 'rest' && t >= f.until) phase('wait', t, 0);
  else if (f.phase === 'nib' && t >= f.until) { phase('bite', t, f.got.f.rare ? RARE_BITE_MS : BITE_MS); fishTune('fishBite'); }
  else if (f.phase === 'bite' && t >= f.until) { scare(); fishSay('앗, 놓쳤어요'); phase('wait', t, 0); }
  if (held.size) aimHook(aim.x + ((held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0)) * 110 * dt, aim.y + ((held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0)) * 90 * dt);
  if (f.phase === 'wait' || f.phase === 'rest') { // 입질하는 동안은 바늘이 멈춘다
    const go = (a, b, v) => a + Math.max(-v * dt, Math.min(v * dt, b - a));
    hook.x = go(hook.x, aim.x, 170); hook.y = go(hook.y, aim.y, 110);
  }
  for (const w of [...wild]) {
    if (w === f.got) { w.x += (hook.x - w.dir * 8 - w.x) * Math.min(1, dt * 8); w.y += (hook.y + 3 - w.y) * Math.min(1, dt * 8); continue; }
    const still = w.f.speed < 5, dx = hook.x - w.dir * 8 - w.x, dy = hook.y + 3 - w.y, d = Math.hypot(dx, dy);
    if (f.phase === 'wait' && !w.shy && d < (still ? 11 : 8)) { f.got = w; phase('nib', t, 400 + Math.random() * 1100); continue; }
    const v = Math.max(12, Math.min(30, w.f.speed)) * (w.shy ? 4 : 1);
    if (still) { if (w.shy || t - w.born > 16000) wild.splice(wild.indexOf(w), 1); continue; }
    if (f.phase === 'wait' && !w.shy && d < 34 && dx * w.dir > -6) { w.x += (dx / d) * v * dt; w.y += (dy / d) * v * dt; } // 바늘이 가까우면 다가온다
    else w.x += w.dir * v * dt;
    if (w.x < VIEW.x - 18 || w.x > VIEW.x + VIEW.w + 18) wild.splice(wild.indexOf(w), 1);
  }
  while (wild.length < 3) addWild(t);
}
function landFish(t) {
  const f = fishing.got.f, had = fishBook[f.id];
  wild.splice(wild.indexOf(fishing.got), 1);
  fishing.first = !had;
  // 이미 잡아 본 물고기는 가끔 고양이가 슬쩍한다
  const pets = typeof cats !== 'undefined' ? cats : gcats, named = pets.filter((c) => c.name), thief = named[Math.floor(Math.random() * named.length)] || pets[0];
  fishing.thief = had && f.shape !== 'boot' && Math.random() < 0.15 ? thief.name || CAT_FUR[thief.coat].name : '';
  fishing.thiefFur = CAT_FUR[thief.coat];
  if (!fishing.thief) {
    fishBook[f.id] = { n: (had ? had.n : 0) + 1, at: t };
    try { localStorage.setItem('fishBook', JSON.stringify(fishBook)); } catch {}
    swimIn(f);
  }
  fishing.say = '';
  phase('card', t, 700);
  fishTune(fishing.first ? 'fishNew' : 'fishGet');
}
let fishPick = null; // 수첩에서 누른 칸 { f, until }
const FISH_PAD = { x: 4, y: 26, w: 20, h: 20 };
function padAt(i) { return { x: FISH_PAD.x + (i % 2) * (FISH_PAD.w + 1), y: FISH_PAD.y + Math.floor(i / 2) * (FISH_PAD.h + 1) }; }
// 낚시가 받은 누르기면 true(petcare.js의 tankClick)
function fishClick(x, y, t) {
  const b = FISH_BTN;
  if (x >= b.x && x <= b.x + b.w && y >= b.y - 2 && y <= b.y + b.h + 1) { if (fishing.on) stopFishing(); else startFishing(); return true; }
  if (!fishing.on) return false;
  const i = CATCHES.findIndex((_, k) => { const p = padAt(k); return x >= p.x && x < p.x + FISH_PAD.w && y >= p.y && y < p.y + FISH_PAD.h; });
  if (i >= 0) { fishPick = { f: CATCHES[i], until: t + 4000 }; return true; }
  const v = VIEW;
  if (x < v.x || x > v.x + v.w || y < v.y || y > v.y + v.h || (x > v.x + v.w - 12 && y < v.y + 12)) return false; // 바깥과 ×는 닫기
  aimHook(x, y);
  if (fishing.phase === 'bite') landFish(t);
  else if (fishing.phase === 'nib') { scare(); fishSay('너무 빨랐어요'); phase('wait', t, 0); }
  else if (fishing.phase === 'card' && t >= fishing.until) { fishing.got = null; phase('rest', t, 500); }
  return true;
}

function drawFishBtn() {
  const b = FISH_BTN;
  rect(b.x, b.y, b.w, b.h, C.trim); rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, C.hand);
  fishText(fishing.on ? '그만하기' : '낚시하기', b.x + b.w / 2, b.y + 9.5, 7, C.bubbleText);
}
function fishText(text, x, y, size, color) { ctx.save(); ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore(); }
function drawLine(t) { // 그림자, 낚싯대, 줄, 찌, 바늘
  const { x, y } = VIEW, top = y + FISH_TOP, f = fishing, bite = f.phase === 'bite', nib = f.phase === 'nib', out = f.phase === 'rest' || f.phase === 'card';
  for (const w of wild) {
    const age = t - w.born, still = w.f.speed < 5;
    ctx.save(); ctx.globalAlpha = 0.6 * (still ? Math.max(0, Math.min(1, age / 800, (16000 - age) / 800)) : 1);
    ctx.translate(Math.round(w.x), Math.round(w.y + (w.f.floor ? 0 : Math.sin(t / 400 + w.born) * 1.5))); ctx.scale(w.dir * w.f.size, w.f.size);
    drawCatch(w.f, Math.floor(t / (w.shy ? 70 : 180)) % 2, true); ctx.restore();
  }
  const tip = { x: hook.x, y: y + 6 + (bite ? 4 : 0) }, n = Math.ceil(hook.x - x);
  for (let i = 0; i <= n; i++) { const k = i / n, bend = Math.sin(k * Math.PI) * 5; rect(x + (tip.x - x) * k, y + 22 + (tip.y - y - 22) * k - bend, 2, k < 0.25 ? 3 : k < 0.7 ? 2 : 1, k < 0.2 ? C.woodDark : k < 0.25 ? C.hand : C.woodLight); }
  if (out) { const k = f.phase === 'rest' ? Math.max(0, 1 - (f.until - t) / 500) : 0, fy = tip.y + 6 + (top - tip.y - 6) * k; rect(tip.x, tip.y, 1, fy - tip.y, C.paper); drawFloat(tip.x, fy); return; }
  const fy = top + (bite ? 9 + Math.floor(t / 70) % 2 * 2 : nib ? Math.floor(t / 110) % 2 * 2 : Math.round(Math.sin(t / 400))), hx = hook.x, hy = hook.y;
  rect(hx, tip.y, 1, fy - tip.y, C.paper);
  ctx.globalAlpha = 0.6; rect(hx, fy + 3, 1, hy - fy - 3, C.paper); ctx.globalAlpha = 1;
  rect(hx, hy, 1, 4, C.paper); rect(hx - 3, hy + 4, 4, 1, C.paper); rect(hx - 3, hy + 2, 1, 2, C.paper); rect(hx - 1, hy + 2, 2, 2, C.catPink);
  drawFloat(hx, fy);
  ctx.globalAlpha = 0.7; const ring = bite ? 8 + ((t - f.at) / 40) % 12 : 6; rect(hx - ring, top + 1, 4, 1, C.paper); rect(hx + ring - 3, top + 1, 4, 1, C.paper); ctx.globalAlpha = 1;
  if (bite) { rect(hx - 6, top - 20, 13, 14, C.hand); rect(hx - 1, top - 6, 3, 2, C.hand); rect(hx - 1, top - 18, 3, 6, C.bubbleText); rect(hx - 1, top - 10, 3, 2, C.bubbleText); }
}
function drawFloat(x, y) { rect(x, y - 5, 1, 2, C.bubbleText); rect(x - 2, y - 3, 5, 3, C.bad); rect(x - 2, y, 5, 2, C.paper); rect(x - 1, y + 2, 3, 1, C.paper); }
function drawFishCard(t) {
  const f = fishing.got.f, age = t - fishing.at, pop = Math.min(1, 0.4 + age / 250), w = 124, h = 74, cx = VIEW.x + VIEW.w / 2, cy = VIEW.y + 82;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop);
  rect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, C.trim); rect(-w / 2, -h / 2, w, h, C.bubble); rect(-w / 2 + 4, -h / 2 + 4, w - 8, 38, C.sky);
  const gone = fishing.thief ? Math.max(0, Math.min(1, (age - 700) / 600)) : 0; // 고양이 앞발이 채 간다
  ctx.save(); ctx.beginPath(); ctx.rect(-w / 2 + 4, -h / 2 + 4, w - 8, 38); ctx.clip();
  ctx.save(); ctx.translate(Math.round(gone * 90), -14); ctx.scale(2, 2); drawCatch(f, Math.floor(t / 180) % 2); ctx.restore();
  if (fishing.thief) { const px = age < 700 ? Math.max(14, 70 - age / 9) : 14 + gone * 90; const fur = fishing.thiefFur; rect(px, -18, 80, 10, C[fur.o]); rect(px - 4, -20, 12, 14, C[fur.f || fur.w]); rect(px + 14, -18, 3, 10, C[fur.d]); rect(px + 24, -18, 3, 10, C[fur.d]); for (const k of [-17, -13, -9]) rect(px - 4, k, 3, 1, C[fur.p]); }
  ctx.restore();
  if (fishing.first) {
    rect(-27, -h / 2 - 7, 54, 11, C.bad); fishText('처음 낚았어요!', 0, -h / 2 + 1, 6, C.bubbleText);
    for (let i = 0; i < 12; i++) { const k = (age / 900 + i * 0.13) % 1; rect(-w / 2 + ((i * 31) % w), -h / 2 - 12 + k * (h + 10), 2, 2, C[['hand', 'bad', 'pinTerm', 'pinMcp'][i % 4]]); }
  }
  fishText(f.name, 0, 17, 9, C.bubbleText);
  const line = fishing.thief ? (age > 700 ? `${josa(fishing.thief, '이', '가')} 슬쩍 물고 갔어요!` : '어라?') : f.text;
  fishText(line, 0, 28, 6, C.woodDark);
  ctx.restore();
  if (age > 1200) fishText('누르면 다시 던져요', cx, cy + h / 2 + 10, 6, C.paper);
}
function drawFishPad(t) { // 왼쪽 수첩: 잡은 물고기는 그림, 아직이면 그림자
  CATCHES.forEach((f, i) => {
    const p = padAt(i), has = fishBook[f.id], fresh = fishing.phase === 'card' && fishing.got.f === f && !fishing.thief && Math.floor(t / 250) % 2;
    rect(p.x, p.y, FISH_PAD.w, FISH_PAD.h, fresh ? C.hand : C.trim); rect(p.x + 1, p.y + 1, FISH_PAD.w - 2, FISH_PAD.h - 2, has ? C.sky : C.bg);
    ctx.save(); ctx.translate(p.x + 10.5, p.y + 10.5); ctx.scale(0.7, 0.7); drawCatch(f, 0, !has); ctx.restore();
  });
}
// 물속 그림(잘린 안쪽)과 바깥 그림을 나눠 부른다
function drawFishingIn(t) { if (!fishing.on) return; fishStep(t); drawLine(t); }
function drawFishingOver(t) {
  drawFishBtn();
  if (!fishing.on) return '';
  drawFishPad(t);
  if (fishing.phase === 'card') drawFishCard(t);
  if (fishPick && t < fishPick.until) {
    const { f } = fishPick, has = fishBook[f.id];
    return has ? `${f.name}: ${f.text} (${has.n}번)` : `아직 못 만났어요. ${f.rare ? '아주 가끔 나와요' : FISH_WHEN[f.when] || '언제든 만나요'}`;
  }
  return t < fishing.sayUntil ? fishing.say : '';
}
{ // 움직이기: 마우스는 따라오고, 손가락은 끌고, 방향키도 된다(스페이스는 누르기). 손가락으로 끈 것은 누르기로 치지 않는다
  const board = document.getElementById('c');
  const busy = () => fishing.on && tankOpen && !(typeof stripOn === 'function' && stripOn());
  let from = null, dragged = false;
  board.addEventListener('pointerdown', (ev) => { from = ev.pointerType === 'mouse' ? null : [ev.clientX, ev.clientY]; dragged = false; }, true);
  board.addEventListener('pointermove', (ev) => {
    if (!busy()) return;
    const k = LW / board.clientWidth, x = ev.offsetX * k, y = ev.offsetY * k, v = VIEW;
    if (from && Math.hypot(ev.clientX - from[0], ev.clientY - from[1]) > 8) dragged = true;
    if (x > v.x && x < v.x + v.w && y > v.y && y < v.y + v.h) aimHook(x, y);
  }, true);
  window.addEventListener('click', (ev) => { if (dragged && ev.target === board && busy()) ev.stopImmediatePropagation(); dragged = false; }, true);
  window.addEventListener('keydown', (ev) => {
    if (!busy() || ev.target.closest?.('input, textarea, button, select')) return;
    if (ev.key.startsWith('Arrow')) held.add(ev.key);
    else if (ev.key === ' ') { if (!ev.repeat) fishClick(hook.x, hook.y, Date.now()); }
    else return;
    ev.preventDefault(); ev.stopImmediatePropagation();
  }, true);
  window.addEventListener('keyup', (ev) => held.delete(ev.key), true);
  window.addEventListener('blur', () => held.clear());
}
