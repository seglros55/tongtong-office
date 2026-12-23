// 항상 위에 떠 있는 작은 창. 훅 로그를 따라 읽어 화면에 넘긴다.
const { app, BrowserWindow, ipcMain, screen, nativeImage, clipboard, globalShortcut, shell } = require('electron');
const fs = require('fs');
const net = require('net');
const { execFile } = require('child_process');
const path = require('path');
const { config, logFile } = require('../shared.cjs');
const { titleOf, usageOf } = require('./titles.cjs');
const dex = require('./dex.cjs');
const share = require('./share.cjs');
const branch = require('./branch.cjs');
const books = require('./books.cjs');

const W = 320 * config.scale;
const H = 200 * config.scale;
const boundsFile = path.join(app.getPath('userData'), 'bounds.json');
let big = null; // 크게 보기 중이면 { k, back: 원래 자리 }
const demo = process.argv.includes('--demo');
const auto = process.argv.includes('--auto') && !demo; // 훅이 자동으로 띄웠다(포커스를 가져가지 않는다)
let autoNote = auto && !process.argv.includes('--updated'); // 「출근!」은 처음 한 번만
let updated = process.argv.includes('--stale') ? 'stale' : process.argv.includes('--updated') ? 'restart' : null; // 방금 새 버전으로 바뀌었는지

let win;
let roomW = W; // 방 창의 너비(가장자리를 끌어 바꾼다). 높이는 늘 너비의 5/8
let offset = 0;
let rest = '';

function readNew() {
  let size;
  try { size = fs.statSync(logFile).size; } catch { return []; }
  if (size < offset) { offset = 0; rest = ''; } // 로그를 새로 시작했을 때
  if (size === offset) return [];
  const fd = fs.openSync(logFile, 'r');
  const buf = Buffer.alloc(size - offset);
  fs.readSync(fd, buf, 0, buf.length, offset);
  fs.closeSync(fd);
  offset = size;
  const text = rest + buf.toString('utf8');
  const lines = text.split('\n');
  rest = lines.pop();
  const out = [];
  for (const l of lines) { try { out.push(JSON.parse(l)); } catch {} }
  return out;
}

function create() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(boundsFile, 'utf8')); } catch {}
  stripSet = { display: saved.stripDisplay, top: saved.stripTop ?? config.strip.top };
  if (Number.isFinite(saved.w)) roomW = fitWidth(saved.w, Number.isFinite(saved.x) ? screen.getDisplayMatching({ x: saved.x, y: saved.y, width: W, height: H }) : screen.getPrimaryDisplay());
  let startStrip = Boolean(saved.strip); // 띠 모드로 닫았으면 띠로 연다
  win = new BrowserWindow({
    width: roomW, height: roomW * 5 / 8, x: saved.x, y: saved.y,
    useContentSize: true, frame: false, resizable: false, maximizable: false, // 크기 조절과 크게 보기는 직접 한다(방 비율을 지키려고)
    alwaysOnTop: true, title: '통통사무실', transparent: true, backgroundColor: '#00000000', show: !auto && !startStrip, // 투명은 띠 모드 때문(방에서는 화면이 다 덮는다)
    webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
  });
  win.setAlwaysOnTop(true, 'floating');
  if (auto && !startStrip) win.once('ready-to-show', () => win.showInactive());
  win.loadFile(path.join(__dirname, 'index.html'));
  // --shot=파일.png: 몇 초 뒤 화면을 찍고 끝낸다(README 그림용)
  const shot = process.argv.find((a) => a.startsWith('--shot='));
  if (shot) {
    const [file, count = '1'] = shot.slice(7).split(',');
    let i = 0;
    const take = async () => {
      const img = await win.webContents.capturePage();
      const out = +count > 1 ? file.replace(/\.png$/, `-${String(i).padStart(2, '0')}.png`) : file;
      fs.writeFileSync(out, img.toPNG());
      if (++i < +count) setTimeout(take, 250); else app.quit();
    };
    setTimeout(take, +(process.env.SHOT_DELAY || 6000));
  }
  win.on('close', saveBounds);
  win.on('moved', () => { if (!strip && !sizing) applyZoom(); }); // 배율이 다른 모니터로 옮기면 그림을 다시 맞춘다
  win.on('restore', () => setTimeout(backToView, 100));
  win.on('focus', () => { chatFlash = false; win.flashFrame(false); });
  // 위쪽 띠(끌기 영역)를 두 번 누르면 크게 보기와 원래 크기를 오간다
  if (process.platform === 'win32') win.hookWindowMessage(0x00a3, () => setImmediate(toggleBig)); // WM_NCLBUTTONDBLCLK
  win.webContents.on('did-finish-load', () => {
    if (strip) return placeStrip(); // 화면만 새로 고쳤다
    backToView(); // 닫을 때 있던 모니터가 지금은 없을 수 있다
    if (startStrip) { startStrip = false; saved.max = false; return enterStrip(); }
    const reopenBig = saved.max && !auto && !big; // 크게 보던 채로 닫았으면 크게 연다(자동으로 뜰 때는 작게)
    saved.max = false; // 처음 한 번만(화면만 새로 고칠 때는 지금 상태 그대로)
    if (reopenBig) toggleBig(); else applyZoom();
  });
}

// ───────── 작게 내리기, 크게 보기 ─────────
// 크게 보기: 창이 있는 모니터 작업 영역에 맞는 가장 큰 정수 배율(window.maxScale까지)로 가운데에 놓는다.
// 화면 전체를 그 배율로 키우고(글자, 카드 포함) 그림은 그 배율로 새로 그려 흐리지 않다.
function bigScale() {
  const wa = screen.getDisplayMatching(win.getBounds()).workArea;
  return Math.max(config.scale, Math.min(config.window.maxScale, Math.floor(wa.width / 320), Math.floor(wa.height / 200)));
}
// k: 방 그림 배율, z: 글자와 단추 배율. 기본 크기보다 작게 줄이면 방만 작아지고 글자는 그대로 둔다
function zoomNow() {
  const k = big ? big.k : roomW / 320;
  return { k, z: Math.max(1, k / config.scale), dpr: screen.getDisplayMatching(win.getBounds()).scaleFactor, big: Boolean(big) };
}
function applyZoom() {
  const m = zoomNow();
  win.webContents.setZoomFactor(m.z);
  win.webContents.send('zoom', m);
}
// ───────── 가장자리를 끌어 크기 조절 ─────────
const MIN_W = Math.min(480, W);
function fitWidth(w, d) { // 모니터 안에 들어가는 8의 배수(그래야 높이도 딱 떨어진다)
  const { width, height } = d.workArea;
  return Math.max(MIN_W, Math.floor(Math.min(w, width, height * 1.6) / 8) * 8);
}
let sizing = null; // 끄는 중이면 { edge, at: 누른 자리, from: 그때 창 }
ipcMain.on('winSize', (ev, what, edge) => {
  if (!fromWin(ev) || strip) return;
  if (what === 'start' && /^(n|s)?(e|w)?$/.test(edge) && edge) sizing = { edge, at: screen.getCursorScreenPoint(), from: win.getContentBounds() };
  else if (what === 'move' && sizing) sizeTo(screen.getCursorScreenPoint());
  else if (what === 'end' && sizing) { sizing = null; saveBounds(); }
  else if (what === 'reset') { sizing = { edge: 'se', at: { x: 0, y: 0 }, from: win.getContentBounds() }; sizeTo({ x: W - sizing.from.width, y: H - sizing.from.height }); sizing = null; saveBounds(); }
});
function sizeTo(p) {
  const { edge, at, from } = sizing, dx = p.x - at.x, dy = p.y - at.y;
  const byX = edge.includes('e') ? from.width + dx : edge.includes('w') ? from.width - dx : 0;
  const byY = edge.includes('s') ? (from.height + dy) * 1.6 : edge.includes('n') ? (from.height - dy) * 1.6 : 0;
  let w = byX && byY ? (Math.abs(byX - from.width) > Math.abs(byY - from.width) ? byX : byY) : byX || byY;
  const k = Math.round(w / 320);
  if (k && Math.abs(w / 320 - k) < 0.04) w = k * 320; // 딱 떨어지는 배율 가까이에서는 붙는다(그림이 가장 또렷하다)
  w = fitWidth(w, screen.getDisplayMatching(from));
  if (w === roomW && !big) return;
  if (big) { big = null; win.setAlwaysOnTop(true, 'floating'); }
  roomW = w;
  const h = w * 5 / 8;
  win.setContentBounds({ x: edge.includes('w') ? from.x + from.width - w : from.x, y: edge.includes('n') ? from.y + from.height - h : from.y, width: w, height: h });
  applyZoom();
}
// ───────── 보이는 모니터로 데려오기 ─────────
// 모니터가 빠지거나 원격으로 접속하면 창이 없는 모니터 자리에 남는다. 위쪽 띠를 잡을 수 없는 자리면 가장 가까운 모니터 안으로 옮긴다.
const GRAB = { w: 120, h: 24 }; // 위쪽 띠가 이만큼은 보여야 끌어올 수 있다(일부러 조금 걸쳐 둔 창은 그대로 둔다)
function inView(b) {
  const seen = screen.getAllDisplays().some(({ workArea: a }) => Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x) >= GRAB.w && b.y >= a.y - 8 && b.y + GRAB.h <= a.y + a.height);
  if (seen) return b;
  const d = screen.getDisplayMatching(b), a = d.workArea, width = fitWidth(b.width, d), height = width * 5 / 8;
  const into = (v, from, room) => Math.round(Math.max(from, Math.min(v, from + room)));
  return { x: into(b.x, a.x, a.width - width), y: into(b.y, a.y, a.height - height), width, height };
}
function backToView() {
  if (!win || win.isDestroyed() || sizing) return;
  if (strip) { strip.back = inView(strip.back); roomW = strip.back.width; return placeStrip(); }
  if (win.isMinimized()) return; // 다시 올릴 때 본다
  const now = win.getContentBounds();
  if (big) {
    big.back = inView(big.back); roomW = big.back.width;
    if (inView(now) !== now) { toggleBig(); toggleBig(); } // 새 모니터 크기에 맞춰 다시 크게
    return;
  }
  const to = inView(now);
  if (to === now) return;
  roomW = to.width;
  win.setContentBounds(to);
  applyZoom();
  saveBounds();
}
let viewTimer = null; // 모니터가 바뀔 때 신호가 여러 번 온다. 잠잠해지면 한 번만
function displaysChanged() { placeStrip(); clearTimeout(viewTimer); viewTimer = setTimeout(backToView, 800); }
function toggleBig() {
  if (!win || win.isDestroyed() || strip) return;
  if (win.isMinimized()) win.restore();
  if (big) {
    const back = big.back;
    big = null;
    win.setAlwaysOnTop(true, 'floating');
    win.setContentBounds(back);
  } else {
    const k = bigScale();
    if (k * 320 <= roomW) return; // 더 키울 자리가 없다
    const back = win.getContentBounds();
    const wa = screen.getDisplayMatching(win.getBounds()).workArea;
    big = { k, back };
    win.setAlwaysOnTop(false); // 크게 볼 때는 다른 창 위에 계속 있지 않다(결재가 오면 앞으로 나온다)
    win.setContentBounds({ x: wa.x + Math.round((wa.width - 320 * k) / 2), y: wa.y + Math.round((wa.height - 200 * k) / 2), width: 320 * k, height: 200 * k });
  }
  applyZoom();
}
ipcMain.on('winBig', (ev) => { if (fromWin(ev)) toggleBig(); });
ipcMain.on('winMin', (ev) => { if (fromWin(ev)) win.minimize(); });

// ───────── 띠 모드 ─────────
// 같은 창을 작업 표시줄 바로 위 투명한 띠로 바꾼다(그리기는 strip.js). 창이 그대로라 직원 상태와 결재가 끊기지 않는다.
// 클릭은 아래 창으로 지나가게 두고, 화면이 캐릭터나 카드 위라고 알릴 때(stripHot)만 받는다.
let strip = null; // 띠 모드면 { back: 방일 때 자리 }
let stripSet = { display: null, top: true };
function stripDisplay() {
  return screen.getAllDisplays().find((d) => d.id === stripSet.display) || screen.getDisplayMatching(strip.back);
}
function placeStrip() {
  if (!strip || !win || win.isDestroyed()) return;
  const d = stripDisplay(), wa = d.workArea, h = Math.min(config.strip.height, wa.height);
  win.setContentBounds({ x: wa.x, y: wa.y + wa.height - h, width: wa.width, height: h });
  win.setAlwaysOnTop(stripSet.top, 'floating');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.setZoomFactor(1);
  win.webContents.send('strip', { on: true, w: wa.width, h, dpr: d.scaleFactor, displays: screen.getAllDisplays().length, top: stripSet.top });
}
function enterStrip() {
  if (strip || !win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore(); // 내려 둔 창의 자리를 기억하지 않게
  if (big) toggleBig();
  strip = { back: win.getContentBounds() };
  if (!screen.getAllDisplays().some((d) => d.id === stripSet.display)) stripSet.display = screen.getDisplayMatching(strip.back).id;
  win.setFocusable(false); // 눌러도 쓰던 창의 포커스를 뺏지 않는다
  win.setSkipTaskbar(true);
  placeStrip();
  if (!hiddenByKey) win.showInactive();
  saveBounds();
}
function leaveStrip() {
  if (!strip || !win || win.isDestroyed()) return;
  const { back } = strip;
  strip = null;
  win.setIgnoreMouseEvents(false);
  win.setFocusable(true);
  win.setSkipTaskbar(false);
  win.setAlwaysOnTop(true, 'floating');
  win.setContentBounds(back);
  win.webContents.send('strip', { on: false });
  applyZoom();
  win.show();
  saveBounds();
}
const fromWin = (ev) => win && !win.isDestroyed() && ev.sender === win.webContents;
ipcMain.on('stripMode', (ev, on) => { if (fromWin(ev)) { if (on) enterStrip(); else leaveStrip(); } });
ipcMain.on('stripHot', (ev, on) => { if (fromWin(ev) && strip) win.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on('stripNext', (ev) => {
  if (!fromWin(ev) || !strip) return;
  const all = screen.getAllDisplays();
  stripSet.display = all[(all.findIndex((d) => d.id === stripDisplay().id) + 1) % all.length].id;
  placeStrip(); saveBounds();
});
ipcMain.on('stripPin', (ev) => { if (fromWin(ev) && strip) { stripSet.top = !stripSet.top; placeStrip(); saveBounds(); } });

// ---- 숨기기 단축키(window.hideKey): 아무 데서나 눌러 창을 완전히 숨기고, 다시 누르면 그대로 돌아온다 ----
// 숨긴 동안에는 결재가 와도 창을 꺼내지 않고 Claude 앱 원래 권한 창으로 넘긴다(pass). 껐다 켜면 풀린다.
let hiddenByKey = false, hideKeyFail = false;
function toggleHidden() {
  if (!win || win.isDestroyed()) return;
  hiddenByKey = !hiddenByKey;
  if (hiddenByKey) win.hide();
  else { win.show(); if (win.isMinimized()) win.restore(); win.focus(); } // 사람이 직접 눌렀으니 포커스를 가져와도 된다
  win.webContents.send('hiddenByKey', hiddenByKey);
}
function registerHideKey() {
  const key = config.window && config.window.hideKey;
  if (!key) return;
  try { hideKeyFail = !globalShortcut.register(key, toggleHidden); } catch { hideKeyFail = true; } // 다른 프로그램이 쓰거나 잘못 적은 키
}
// 손 든 사람 수를 작업 표시줄 아이콘에 작은 표시로(그림은 화면이 그려 보낸다)
ipcMain.on('waitBadge', (ev, n, url) => {
  if (!win || win.isDestroyed() || ev.sender !== win.webContents || process.platform !== 'win32') return;
  const ok = n > 0 && typeof url === 'string' && url.startsWith('data:image/png;base64,') && url.length < 20000;
  win.setOverlayIcon(ok ? nativeImage.createFromDataURL(url) : null, ok ? `기다림 ${Math.min(99, n | 0)}` : '');
});

function saveBounds() {
  if (!win || win.isDestroyed()) return;
  const { x, y } = strip ? strip.back : big ? big.back : win.getNormalBounds(); // 크게 보는 중이면 원래 자리, 내려 둔 중이면 내리기 전 자리
  fs.writeFileSync(boundsFile, JSON.stringify({ x, y, w: roomW, max: Boolean(big), strip: Boolean(strip), stripDisplay: stripSet.display, stripTop: stripSet.top }));
}

// ───────── 새 버전 바로 반영 ─────────
// 화면 파일이 바뀌면 화면만 새로 고치고, 메인 쪽 파일이나 설정이 바뀌면 앱을 껐다 켠다.
// 화면은 켤 때 최근 기록을 다시 틀어 만들기 때문에 직원 상태가 그대로 돌아온다.
// 공유 중에는 손님이 끊기지 않게 아무것도 하지 않고 ↻만 노랗게 바꾼다. 사람이 ↻를 누르면 한꺼번에 반영한다.
const ROOT = path.join(__dirname, '..');
const MAIN_FILES = new Set(['main.cjs', 'preload.cjs', 'titles.cjs', 'dex.cjs', 'share.cjs', 'web.cjs', 'relay.cjs', 'play.cjs', 'versus.cjs', 'branch.cjs', 'books.cjs', 'config.json', 'shared.cjs']);
const WATCHED = /\.(js|cjs|html|css|json)$/;
let changed = new Set();
let changeTimer = null;
let fresh = false; // 공유 중이라 미뤄 둔 새 버전이 있는지

function onChange(file) {
  if (!file || !WATCHED.test(file)) return;
  changed.add(path.basename(file));
  clearTimeout(changeTimer);
  changeTimer = setTimeout(applyChanges, 500);
}

// 껐다 켠다. 공유가 켜져 있었으면 문도 다시 연다(--door)
function restart(stale) {
  saveBounds();
  const args = process.argv.slice(1).filter((a) => !['--updated', '--stale', '--door'].includes(a));
  app.relaunch({ args: [...args, '--updated', ...(stale ? ['--stale'] : []), ...(share.status().on ? ['--door'] : [])] });
  app.exit(0); // 기다리던 결재 훅은 결정 없이 끝나고 앱 확인 창이 뜬다
}
// 위쪽 띠 ↻: 깃허브에서 새 버전을 받고 다시 켠다. 못 받아도 다시 켜기는 한다.
let renewing = false;
ipcMain.on('renew', (ev) => {
  if (!fromWin(ev) || renewing) return;
  renewing = true;
  if (demo) return restart();
  execFile('git', ['pull', '--ff-only'], { cwd: ROOT, timeout: 20000, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err) => restart(Boolean(err)));
});

function applyChanges() {
  if (renewing) return; // ↻가 받는 중이면 다 받은 뒤 한 번만 켠다
  if (share.status().on) {
    if (!fresh && win && !win.isDestroyed()) win.webContents.send('fresh');
    fresh = true;
    return; // changed는 그대로 모아 둔다
  }
  const files = [...changed];
  changed = new Set();
  console.log('changed:', files.join(', '));
  if (files.some((f) => MAIN_FILES.has(f))) {
    restart();
  } else if (win && !win.isDestroyed()) {
    updated = 'reload';
    fresh = false;
    win.webContents.reloadIgnoringCache();
  }
}

function watchFiles() {
  try { fs.watch(__dirname, (_ev, f) => onChange(f)); } catch {}
  try { fs.watch(ROOT, (_ev, f) => { if (f === 'config.json' || f === 'shared.cjs') onChange(f); }); } catch {}
}

ipcMain.handle('init', () => {
  const since = Date.now() - config.recentMinutes * 60000;
  offset = 0; rest = ''; // 새로 고쳐도 최근 기록을 처음부터 다시 준다
  const events = demo ? [] : dex.record(readNew(), whoOf).filter((e) => e.t >= since); // 창이 닫혀 있던 동안 쓴 도구도 센다
  const approvals = [...pending.values()].map((p) => p.req); // 기다리던 결재 카드도 다시
  const note = updated;
  updated = null;
  const wasAuto = autoNote;
  autoNote = false;
  const keyFail = hideKeyFail;
  hideKeyFail = false; // 알림은 처음 한 번만
  return { config, events, demo, approvals, updated: note, fresh, auto: wasAuto, hideKeyFail: keyFail, hidden: hiddenByKey, zoom: zoomNow() };
});
ipcMain.handle('poll', () => (demo ? [] : dex.record(readNew(), whoOf)));
// 도감: 데모에서는 읽지도 쓰지도 않는다(가짜 기록이 섞이지 않게).
ipcMain.handle('dex', () => (demo ? { entries: {} } : dex.load(whoOf)));
// 사용자가 붙인 이름(세션 id → 이름). 로그와 같은 폴더에 둔다.
const namesFile = path.join(path.dirname(logFile), 'names.json');
function readNames() { try { return JSON.parse(fs.readFileSync(namesFile, 'utf8')); } catch { return {}; } }
ipcMain.handle('names', () => readNames());
// 오늘(컴퓨터 시각 자정부터) 기록만 골라 준다. 세는 일은 화면 쪽(자리 기준이 거기 있다).
// 오늘의 직원: 날짜별 수상자. 로그는 넘어가 사라지므로 따로 남긴다. 데모는 쓰지 않는다.
const awardsFile = config.awardsFile.replace(/^~/, require('os').homedir());
function readAwards() { try { return JSON.parse(fs.readFileSync(awardsFile, 'utf8')); } catch { return {}; } }
ipcMain.handle('awards', () => (demo ? {} : readAwards()));
ipcMain.handle('award', (_e, day, entry) => {
  if (demo || typeof day !== 'string' || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(day)) return;
  const all = readAwards();
  all[day] = entry;
  const keep = Object.keys(all).sort((a, b) => new Date(b) - new Date(a)).slice(0, 60); // 두 달치만
  fs.mkdirSync(path.dirname(awardsFile), { recursive: true });
  fs.writeFileSync(awardsFile, JSON.stringify(Object.fromEntries(keep.map((k) => [k, all[k]])), null, 2));
});
// 원기획 좋아요 액자의 링크(like.js와 같은 이름). 정해진 주소만 원래 쓰던 브라우저로 연다
const MAKER_LINKS = { story: 'https://won-plan.com/posts/playing-arcade-while-ai-works', star: 'https://github.com/seglros55/tongtong-office' };
ipcMain.on('makerLink', (ev, id) => { if (fromWin(ev) && Object.hasOwn(MAKER_LINKS, id)) shell.openExternal(MAKER_LINKS[id]); });
// 게임기 TV에서 고른 통통 오락실 게임: 휴대폰만 한 창 하나. 사무실을 숨기면 같이 숨는다
const ARCADE = 'https://move-just-one.pages.dev';
let gameWin = null;
const tellGame = () => { if (win && !win.isDestroyed()) win.webContents.send('gameOpen', Boolean(gameWin)); }; // 열려 있는 동안 내 캐릭터가 소파에서 게임한다
ipcMain.handle('gameOpen', () => Boolean(gameWin)); // 화면만 새로 고쳤을 때
ipcMain.on('playGame', (_e, id) => {
  if (typeof id !== 'string' || !/^[a-z-]{3,20}$/.test(id) || !win) return;
  if (!gameWin) {
    gameWin = new BrowserWindow({ width: 400, height: 780, useContentSize: true, parent: win, autoHideMenuBar: true, title: '통통 오락실', backgroundColor: '#ffd23f', webPreferences: { partition: 'persist:arcade' } });
    const hide = () => gameWin && gameWin.hide(), show = () => gameWin && gameWin.showInactive();
    win.on('hide', hide); win.on('show', show);
    gameWin.on('closed', () => { gameWin = null; tellGame(); if (win && !win.isDestroyed()) { win.off('hide', hide); win.off('show', show); } });
    const outside = (url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); }; // 오락실 밖 주소는 원래 쓰던 브라우저로
    gameWin.webContents.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
    gameWin.webContents.on('will-navigate', (ev, url) => { if (new URL(url).origin !== ARCADE) { ev.preventDefault(); outside(url); } });
  }
  gameWin.loadURL(`${ARCADE}/${id}/`);
  gameWin.show(); gameWin.focus();
  tellGame();
});
ipcMain.handle('today', () => {
  if (demo) return null;
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const lines = (file) => { try { return fs.readFileSync(file, 'utf8').split('\n'); } catch { return []; } };
  const events = [];
  for (const l of [...lines(logFile + '.old'), ...lines(logFile)]) {
    let e; try { e = JSON.parse(l); } catch { continue; }
    if (e.t >= from.getTime()) events.push({ t: e.t, sid: e.sid, proj: e.proj, ev: e.ev, tool: e.tool, agent: e.agent });
  }
  const names = readNames();
  const who = {};
  for (const e of events) if (!(e.sid in who)) who[e.sid] = names[e.sid] || titleOf(e.sid) || e.proj || '세션';
  return { events, names: who };
});
// 도감에 남길 「처음 쓴 직원」 이름: 직접 붙인 이름, 앱 세션 이름, 폴더 이름 순
function whoOf(e) {
  const name = readNames()[e.sid] || titleOf(e.sid) || e.proj || '세션';
  return e.agent ? `${name}의 새 직원` : name;
}
ipcMain.handle('rename', (_e, id, name) => {
  if (typeof id !== 'string') return readNames();
  const names = readNames();
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  if (clean) names[id] = clean; else delete names[id];
  fs.mkdirSync(path.dirname(namesFile), { recursive: true });
  fs.writeFileSync(namesFile, JSON.stringify(names, null, 2));
  return names;
});
ipcMain.handle('titles', (_e, ids) => Object.fromEntries((ids || []).map((id) => [id, demo ? null : titleOf(id)])));
ipcMain.handle('usage', (_e, ids) => Object.fromEntries((ids || []).map((id) => [id, demo ? null : usageOf(id)])));
// 자동 띄우기 상태: ×로 닫은 때와 끄기는 저장소 밖 launch.json에(config에는 기본값만)
const launchFile = config.launchFile.replace(/^~/, require('os').homedir());
function readLaunch() { try { return JSON.parse(fs.readFileSync(launchFile, 'utf8')); } catch { return {}; } }
function writeLaunch(s) { try { fs.mkdirSync(path.dirname(launchFile), { recursive: true }); fs.writeFileSync(launchFile, JSON.stringify(s, null, 2)); } catch {} }
ipcMain.handle('launchState', () => ({ off: Boolean(readLaunch().off) }));
ipcMain.on('launchOff', (ev, off) => { if (fromWin(ev)) writeLaunch({ ...readLaunch(), off: Boolean(off) }); });
ipcMain.on('close', (ev) => {
  if (!fromWin(ev)) return;
  if (!demo) writeLaunch({ ...readLaunch(), closedAt: Date.now() }); // 일부러 닫았으면 한동안 다시 띄우지 않는다
  win.close();
});
// 누가 기다리면 작업 표시줄 아이콘을 깜빡인다. 창을 보고 있으면(포커스) 깜빡이지 않는다.
// 창을 내렸거나 다른 앱을 보는 동안 새 채팅이 와도 깜빡인다. 창을 올리지는 않고, 창을 보면 멈춘다.
let chatFlash = false;
ipcMain.on('flashChat', (ev) => {
  if (!fromWin(ev) || win.isFocused() || hiddenByKey) return;
  chatFlash = true;
  win.flashFrame(true);
});
ipcMain.on('flash', (ev, on) => {
  if (!win || win.isDestroyed() || ev.sender !== win.webContents) return;
  if (!on && chatFlash) return; // 결재가 없어도 안 본 채팅의 깜빡임은 남긴다
  win.flashFrame(Boolean(on) && !win.isFocused() && !hiddenByKey);
});

// ───────── 결재판 ─────────
// 훅이 파이프로 물어 오면 창에 띄우고, 창에서 사람이 누른 답만 돌려준다.
// 여기에는 스스로 답하는 코드가 없다. 시간이 지나면 훅이 알아서 결정 없이 끝난다.
const pending = new Map(); // id → socket

function startApprovalServer() {
  const server = net.createServer((sock) => {
    let buf = '';
    let id = null;
    sock.setEncoding('utf8');
    sock.on('data', (chunk) => {
      if (id) return;
      buf += chunk;
      const i = buf.indexOf('\n');
      if (i < 0) return;
      let req;
      try { req = JSON.parse(buf.slice(0, i)); } catch { return sock.destroy(); }
      if (!req || typeof req.id !== 'string') return sock.destroy();
      id = req.id;
      req.at = Date.now();
      pending.set(id, { sock, req });
      if (hiddenByKey) { // 숨긴 동안: 창을 꺼내지 않고 바로 「앱에서 직접」과 같은 답(허락이 아니라 원래 권한 창으로 넘기기)
        pending.delete(id);
        return sock.end(JSON.stringify({ id, decision: 'pass' }) + '\n');
      }
      if (win && !win.isDestroyed()) {
        win.webContents.send('approval', req);
        // 내려 두었거나 크게 보던 창이 뒤에 있으면 포커스는 뺏지 않고 앞으로만 꺼낸다
        if (win.isMinimized()) win.hide(); // 내려 둔 창은 숨겼다 다시 보여야 포커스 없이 돌아온다
        if (!win.isFocused()) { win.showInactive(); win.moveTop(); win.flashFrame(true); }
      }
    });
    sock.on('close', () => {
      if (!id) return;
      pending.delete(id);
      if (win && !win.isDestroyed()) win.webContents.send('approval-gone', id);
    });
    sock.on('error', () => {});
  });
  server.on('error', () => {}); // 파이프를 못 열면 결재판 없이 보기만 한다
  server.listen(config.approvalPipe);
}

ipcMain.on('decide', (ev, { id, decision } = {}) => {
  if (!fromWin(ev)) return;
  if (!['allow', 'deny', 'pass'].includes(decision)) return;
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  p.sock.end(JSON.stringify({ id, decision }) + '\n');
});

// ---- 동료 공유: 기본은 꺼짐, 켤 때마다 사람이 누른다 ----
share.init({
  config: config.share,
  file: config.share.file.replace(/^~/, require('os').homedir()),
  demo,
  send: (ch, msg) => { if (win && !win.isDestroyed()) win.webContents.send(ch, msg); },
});
// 브라우저로 초대: 중계 서버 주소(share.relayUrl)가 있으면 인터넷으로(relay.cjs), 없으면 같은 와이파이로(web.cjs)
require(config.share.relayUrl && !demo ? './relay.cjs' : './web.cjs').init({ // 시연은 실제 초대 주소를 건드리지 않는다
  autoOpen: !demo,
  config: config.share,
  setup: { skyHours: config.skyHours || {}, theme: config.theme, talkMaxChars: config.share.talkMaxChars, talkShowChars: config.share.talkShowChars, talkGapSeconds: config.share.talkGapSeconds, viewerFacesMax: config.share.viewerFacesMax, cheerGapSeconds: config.share.cheerGapSeconds, guestbookMaxChars: config.share.guestbookMaxChars, noteMaxChars: config.share.noteMaxChars, mottoMaxChars: config.share.mottoMaxChars, mottoShowChars: config.share.mottoShowChars, prankMaxChars: config.share.prankMaxChars, prankGapSeconds: config.share.prankGapSeconds, stickySeconds: config.share.stickySeconds, coffeeBoostSeconds: config.share.coffeeBoostSeconds, talkSeconds: config.share.talkSeconds },
});
if (process.argv.includes('--door')) setTimeout(() => { if (!share.status().on) share.start(); }, 1500); // 다시 켜기 전에 문이 열려 있었다
// 컴퓨터 두 대 함께 쓰기: 본점은 연결 열쇠를 주고(relay.cjs), 다른 컴퓨터는 그 열쇠로 붙는다(branch.cjs)
if (!demo) { share.setBranch(branch); setTimeout(branch.start, 1500); }
ipcMain.handle('crewCode', (ev) => { // 열쇠 값은 화면에 주지 않고 클립보드에만 넣는다
  const code = fromWin(ev) && !demo ? require('./relay.cjs').crewCode() : '';
  if (code) clipboard.writeText(code);
  return Boolean(code);
});
ipcMain.on('crewCut', (ev) => { if (fromWin(ev) && !demo) require('./relay.cjs').crewCut(); });
ipcMain.handle('mainJoin', (ev, code, name) => (fromWin(ev) && !demo ? branch.join(code, name) : '시연에서는 연결할 수 없어요'));
ipcMain.on('mainLeave', (ev) => { if (fromWin(ev)) branch.leave(); });
ipcMain.handle('shareStatus', () => share.status());
ipcMain.on('shareSave', (ev, s) => { if (fromWin(ev) && s && typeof s === 'object') share.save(s); });
// 방명록(방장만 봄)과 보는 사람 내보내기
ipcMain.handle('chat', (ev) => (!fromWin(ev) ? [] : branch.on() ? branch.lines() : share.readChat()));
ipcMain.on('chatDel', (ev, at) => { if (fromWin(ev) && !branch.on()) share.deleteChat(Number(at) || 0); });
// 내가 쓴 책(책장)
books.init({ config, demo, onChange: share.booksChanged });
ipcMain.handle('books', (ev) => (fromWin(ev) ? books.all() : []));
ipcMain.handle('bookSave', (ev, b) => (fromWin(ev) ? books.save(b) : null));
ipcMain.handle('bookShow', (ev, id, on) => fromWin(ev) && books.show(String(id), on));
ipcMain.handle('bookDel', (ev, id) => fromWin(ev) && books.remove(String(id)));
ipcMain.handle('guestbook', (ev) => (fromWin(ev) ? share.readGuestbook() : []));
ipcMain.on('guestbookDel', (ev, at, from) => { if (fromWin(ev)) share.deleteGuestbook(Number(at), String(from || '')); });
ipcMain.on('shareKick', (ev, who) => { if (fromWin(ev)) share.kick(String(who || '')); });
ipcMain.on('shareUnban', (ev) => { if (fromWin(ev)) share.unbanAll(); });
ipcMain.on('shareNewLink', (ev) => { if (fromWin(ev)) share.newLink(); });
ipcMain.handle('shareInvite', (ev) => {
  if (!fromWin(ev)) return '';
  const url = share.invite();
  if (url) clipboard.writeText(url);
  return url;
});
ipcMain.on('shareOn', (ev, want) => { if (!fromWin(ev)) return; if (want) share.start(); else share.stop(); });
ipcMain.on('shareSay', (ev, m) => { if (fromWin(ev)) share.say(m); });
ipcMain.on('shareDesk', (ev, m) => { if (fromWin(ev)) share.desk(m); });
ipcMain.on('shareCat', (ev, m) => { if (fromWin(ev)) share.cat(m); });
ipcMain.on('shareMine', (ev, m) => { if (fromWin(ev) && m && typeof m === 'object') share.mine(m); });

if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => { create(); for (const e of ['display-metrics-changed', 'display-added', 'display-removed']) screen.on(e, displaysChanged); registerHideKey(); if (!demo) startApprovalServer(); watchFiles(); });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
