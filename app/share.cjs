// 동료 공유(같은 와이파이): 방장 창이 사설 망 안에서만 연결을 받고, 손님 창이 방장에 붙는다.
// 한 줄에 JSON 하나. 비밀번호는 보내지 않고 HMAC으로만 확인한다. 상태(자리, 손, 졸기)만 오간다.
'use strict';
const net = require('net');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const play = require('./play.cjs'); // 걷기, 고양이
const books = require('./books.cjs'); // 손님에게 보여주는 책

const SPOTS = new Set(['desk', 'shelf', 'term', 'coffee', 'shredder', 'phone', 'lectern', 'board']);
const MAX_LINE = 2048;
const NAME_MAX = 12;

let cfg, file, send;
let server = null; // 방장
let guestSock = null; // 손님
let retry = null;
let on = false;
let lastError = '';
const clients = new Map(); // 손님 이름 → socket
const crew = new Map(); // 본점에 연결한 다른 컴퓨터 이름 → 내보낼 곳(relay.cjs). 손님이 아니라서 clients와 따로 둔다
const lastState = new Map(); // 이름 → 마지막 상태(새로 온 손님에게 바로 보여 준다)
const fails = new Map(); // 주소 → { n, until }
const EMOTES = new Set(['wave', 'coffee', 'laugh', 'fire']);
const lastTalk = new Map(); // 이름 → 마지막 한마디 때(2초에 한 번)
let notes = []; // 방장이 잠깐 들고 있는 쪽지(메모리에만, 파일에 안 씀)
const PRANKS = new Set(['sticky', 'coffee', 'ball', 'unstick']);
const lastPrank = new Map(); // 보낸 사람|받는 사람 → 마지막 장난 때(prankGapSeconds에 한 번)
const stickies = new Map(); // 붙은 사람 → 포스트잇(메모리에만, stickySeconds 뒤 버림)
const lastCheer = new Map(); // 박수 친 사람 → 마지막 때(cheerGapSeconds에 한 번)
let demo = false; // 시연 모드는 방명록 파일에 쓰지 않는다
let memBook = []; // 시연 모드 방명록(메모리에만)
let chat = []; // 채팅 기록 { who, text, at }. at이 줄 번호를 겸한다
function today() { return new Date().toDateString(); }

// 글자만 남긴다: 제어 문자, 줄바꿈, 방향 바꾸는 문자를 빼고 길이를 자른다.
function clean(s, max) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function readSettings() { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } }
function writeSettings(s) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(s, null, 2)); }

function ipv4(addr) { return String(addr || '').replace(/^::ffff:/, ''); }
function privateIp(addr) {
  const a = ipv4(addr).split('.').map(Number);
  if (a.length !== 4 || a.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  if (a[0] === 127) return Boolean(cfg.allowLocal); // 한 컴퓨터에서 창 두 개로 시험할 때만
  return a[0] === 10 || (a[0] === 172 && a[1] >= 16 && a[1] <= 31) || (a[0] === 192 && a[1] === 168);
}
function myAddresses() {
  return Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal && privateIp(n.address)).map((n) => n.address);
}
// 초대 링크에 넣을 주소 하나: 가상 어댑터는 빼고, 무선을 먼저, 다음 유선
const VIRTUAL = /vEthernet|WSL|Hyper-V|VirtualBox|VMware|Docker|vbox|Loopback|Bluetooth|Tailscale|ZeroTier/i;
function inviteAddress() {
  const list = Object.entries(os.networkInterfaces()).flatMap(([name, ns]) => (ns || []).filter((n) => n.family === 'IPv4' && !n.internal && privateIp(n.address)).map((n) => ({ name, addr: n.address })));
  const real = list.filter((n) => !VIRTUAL.test(n.name));
  const pick = real.find((n) => /Wi-?Fi|무선|Wireless|WLAN/i.test(n.name)) || real[0] || list[0];
  return pick ? pick.addr : '';
}

function mac(password, nonce) { return crypto.createHmac('sha256', String(password)).update(nonce).digest('hex'); }
function sameMac(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function line(sock, msg) { if (sock && !sock.destroyed) sock.write(JSON.stringify(msg) + '\n'); }
// 한 줄씩 읽기. 너무 긴 줄이면 끊는다.
function reader(sock, onMsg) {
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('data', (chunk) => {
    buf += chunk;
    if (buf.length > MAX_LINE * 4) return sock.destroy();
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const raw = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (raw.length > MAX_LINE) return sock.destroy();
      let msg;
      try { msg = JSON.parse(raw); } catch { return sock.destroy(); }
      if (msg && typeof msg === 'object') onMsg(msg);
    }
  });
}

// 받은 상태를 정해진 칸만 다시 만든다(이름은 연결에서 확인한 이름으로).
// 운용 방식 칸(21단계): 무엇을 하는지가 아니라 어떻게 굴리는지만. 숫자는 정해진 범위로 자른다.
const DAY_SPOTS = ['shelf', 'term', 'desk', 'other'];
const int = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
function lookOf(v) { return v === 'f' ? 'f' : 'm'; }
function wearOf(v) { return typeof v === 'string' && /^[0-9a-z]{5}$/.test(v) ? v : ''; } // 코디(wear.js)
function stateOf(who, m) {
  const staff = (Array.isArray(m.staff) ? m.staff : []).slice(0, 8)
    .map((s) => ({ spot: s && SPOTS.has(s.spot) ? s.spot : 'desk', hires: int(s && s.hires, 9) }));
  const day = m.day && typeof m.day === 'object' ? m.day : {};
  return {
    type: 'state', who,
    sessions: staff.length,
    staff, plan: int(m.plan, 8), waits: int(m.waits, 9999),
    day: Object.fromEntries(DAY_SPOTS.map((k) => [k, int(day[k], 1e6)])),
    spot: SPOTS.has(m.spot) ? m.spot : 'desk',
    hand: m.hand === true, idle: m.idle === true, away: m.away === true,
    motto: clean(m.motto, cfg.mottoMaxChars),
    noPrank: m.noPrank === true, // 장난 받지 않기
    look: lookOf(m.look), wear: wearOf(m.wear), // 남녀 캐릭터와 코디
    honor: typeof m.honor === 'string' && /^[a-z]{1,10}$/.test(m.honor) ? m.honor : '', // 손님 칭호(fun.js의 HONORS)
    game: m.game === true, // 게임기 TV로 게임 중
  };
}

// 담소 메시지: 사람이 친 글만, 정해진 칸만 다시 만든다(이름은 연결에서 확인한 이름).
function said(who, m) {
  if (m.type === 'talk') { const text = clean(m.text, cfg.talkMaxChars); return text ? { type: 'talk', who, text } : null; }
  if (m.type === 'emote') return EMOTES.has(m.emote) ? { type: 'emote', who, emote: m.emote } : null;
  if (m.type === 'note') {
    const text = clean(m.text, cfg.noteMaxChars), to = clean(m.to, NAME_MAX);
    return text && to && to !== who ? { type: 'note', from: who, to, text, at: Date.now(), reply: m.reply === true } : null;
  }
  // 응원 박수: 받는 사람 이름만
  if (m.type === 'cheer') {
    const to = clean(m.to, NAME_MAX);
    return to && to !== who ? { type: 'cheer', from: who, to } : null;
  }
  // 방명록: 방장만 받는다(나눠 주지 않음)
  if (m.type === 'guestbook') {
    const text = clean(m.text, cfg.guestbookMaxChars);
    return text ? { type: 'guestbook', from: who, text } : null;
  }
  // 장난: 정해진 종류만. 포스트잇 글은 prankMaxChars로 자른다.
  if (m.type === 'prank') {
    const to = clean(m.to, NAME_MAX);
    if (!PRANKS.has(m.kind) || !to || to === who) return null;
    const out = { type: 'prank', from: who, to, kind: m.kind };
    if (m.kind === 'sticky') { out.text = clean(m.text, cfg.prankMaxChars); if (!out.text) return null; }
    return out;
  }
  return null;
}

function status() {
  const s = readSettings();
  return {
    on, role: s.role === 'guest' && cfg.appGuest ? 'guest' : 'host', appGuest: Boolean(cfg.appGuest), name: s.name || '', host: s.host || '', hasPassword: Boolean(s.password),
    away: Boolean(s.away), noPrank: Boolean(s.noPrank), look: lookOf(s.look), wear: wearOf(s.wear), motto: s.mottoDay === today() ? s.motto || '' : '', hidden: s.hidden || [], connected: on && (server ? true : Boolean(guestSock && guestSock.authed)),
    guests: clients.size, addresses: myAddresses(), port: cfg.port, error: lastError,
    webWanted: Boolean(s.web), ...web.status(), crew: [...crew.keys()], ...branch.status(),
  };
}
function report() { send('shareStatus', status()); }

// ---- 방장 ----
function broadcast(msg, exceptWho) { for (const [who, sock] of clients) if (who !== exceptWho) line(sock, msg); }
// 방장 창에도, 다른 손님에게도
function relay(msg, fromWho) { send('share', msg); broadcast(msg, fromWho); }
function hostName() { return readSettings().name || '방장'; }

// 방장이 받은 담소(손님 것이든 방장 자신의 것이든)
function hostSaid(who, m) {
  if (m && (m.type === 'toss' || m.type === 'play') && who === hostName()) { play.take(who, m); return; }
  if (m && m.type === 'drink') { play.take(who, m); return; } // 방장이 내린 커피(손님 것은 webSay에서 바로 간다)
  const msg = said(who, m);
  if (!msg) return;
  if (msg.type === 'talk') {
    if (Date.now() - (lastTalk.get(who) || 0) < cfg.talkGapSeconds * 1000) return;
    lastTalk.set(who, Date.now());
  }
  if (msg.type === 'note') return deliverNote(msg);
  if (msg.type === 'prank') return hostPrank(who, msg);
  if (msg.type === 'guestbook') { if (who !== hostName()) addGuestbook(msg); return; }
  if (msg.type === 'cheer') {
    if (Date.now() - (lastCheer.get(who) || 0) < cfg.cheerGapSeconds * 1000) return;
    lastCheer.set(who, Date.now());
  }
  if (who === hostName()) broadcast(msg); else relay(msg, who); // 보낸 화면은 이미 그렸다
  if (msg.type === 'talk') addChat(msg);
}

// ---- 채팅 기록: 탕비실 한마디를 방장 컴퓨터 chatFile에 최근 chatMax줄까지 둔다. chatKeepDays가 0이면 날짜로는 지우지 않는다. 지난 줄은 방장만 보고, 손님에게는 들어와 있는 동안의 새 줄만 간다 ----
function chatPath() { return cfg.chatFile.replace(/^~/, os.homedir()); }
function freshChat(list) {
  const from = cfg.chatKeepDays > 0 ? Date.now() - cfg.chatKeepDays * 86400000 : 0;
  return list.filter((c) => c.at >= from).slice(-cfg.chatMax);
}
function loadChat() {
  if (demo) return;
  let list; try { list = JSON.parse(fs.readFileSync(chatPath(), 'utf8')); } catch { return; }
  if (!Array.isArray(list)) return;
  chat = list.filter((c) => c && typeof c === 'object').map((c) => ({ who: clean(c.who, NAME_MAX), text: clean(c.text, cfg.talkMaxChars), at: Number(c.at) || 0 })).filter((c) => c.who && c.text);
  pruneChat();
}
function saveChat() {
  if (demo) return;
  try { fs.mkdirSync(path.dirname(chatPath()), { recursive: true }); fs.writeFileSync(chatPath(), JSON.stringify(chat)); } catch {}
}
// 날짜가 지난 줄은 새 글이 없어도 파일에서 지운다(켤 때와 10분마다)
function pruneChat() {
  const keep = freshChat(chat);
  if (keep.length === chat.length) return;
  chat = keep;
  saveChat();
}
function toWeb(msg) { for (const out of clients.values()) if (out.web) line(out, msg); }
function addChat(msg) {
  const c = { who: msg.who, text: msg.text, at: Math.max(Date.now(), (chat.length ? chat[chat.length - 1].at : 0) + 1) };
  chat = freshChat([...chat, c]);
  saveChat();
  toWeb({ type: 'chat', ...c }); toCrew({ type: 'chat', ...c }); // 보낸 손님에게도 준다(줄이 보이면 전해진 것)
  send('chat');
}
// 다른 컴퓨터에 남아 있던 지난 채팅을 시각 순서대로 끼운다. 이미 있는 줄은 건너뛴다
function mergeChat(list) {
  const have = new Set(chat.map((c) => `${c.at}|${c.who}|${c.text}`)), ats = new Set(chat.map((c) => c.at)), more = [];
  for (const v of (Array.isArray(list) ? list : []).slice(0, 20)) {
    const c = { who: clean(v && v.who, NAME_MAX), text: clean(v && v.text, cfg.talkMaxChars), at: Math.floor(Number(v && v.at)) || 0 };
    if (!c.who || !c.text || c.at <= 0 || c.at > Date.now() || have.has(`${c.at}|${c.who}|${c.text}`)) continue;
    while (ats.has(c.at)) c.at++; // at은 줄 번호라 겹치면 안 된다
    ats.add(c.at); more.push(c);
  }
  if (!more.length) return;
  chat = freshChat([...chat, ...more].sort((a, b) => a.at - b.at));
  saveChat();
  send('chat');
}
function readChat() { return freshChat(chat); }
// 방장만 지운다. at이 없으면 모두
function deleteChat(at) {
  chat = at ? chat.filter((c) => c.at !== at) : [];
  saveChat();
  toWeb({ type: 'chatdel', at: at || 0 }); toCrew({ type: 'chatdel', at: at || 0 });
  send('chat');
}

// ---- 방명록: 방장 컴퓨터 guestbookFile에 최근 guestbookMax개(이름, 날짜, 글만) ----
function bookFile() { return cfg.guestbookFile.replace(/^~/, os.homedir()); }
function readGuestbook() {
  let list = memBook;
  if (!demo) { try { list = JSON.parse(fs.readFileSync(bookFile(), 'utf8')); } catch { list = []; } }
  if (!Array.isArray(list)) return [];
  // 손으로 고친 파일도 다시 다듬는다
  return list.filter((g) => g && typeof g === 'object').map((g) => ({ from: clean(g.from, NAME_MAX), text: clean(g.text, cfg.guestbookMaxChars), at: Number(g.at) || 0 }))
    .filter((g) => g.from && g.text).slice(-cfg.guestbookMax);
}
function writeGuestbook(list) {
  list = list.slice(-cfg.guestbookMax);
  if (demo) { memBook = list; return; }
  try { fs.mkdirSync(path.dirname(bookFile()), { recursive: true }); fs.writeFileSync(bookFile(), JSON.stringify(list, null, 2)); } catch {}
}
function addGuestbook(msg) {
  writeGuestbook([...readGuestbook(), { from: msg.from, text: msg.text, at: Date.now() }]);
  send('guestbook', { from: msg.from });
}
function deleteGuestbook(at, from) { writeGuestbook(readGuestbook().filter((g) => !(g.at === at && g.from === from))); }

// 보는 사람 내보내기(브라우저 손님은 입장 표를 끊고, 앱 손님은 연결을 끊는다)
function kick(who) {
  const sock = clients.get(who);
  if (!sock || !server) return;
  if (sock.web) web.kick(who); else sock.destroy();
}
function unbanAll() { web.unbanAll(); }

// 장난: 방장이 한 번 더 막는다(같은 사람에게 prankGapSeconds에 한 번, 받지 않기, 없는 사람).
function hostPrank(who, msg) {
  if (msg.kind === 'unstick') {
    if (!stickies.has(who)) return;
    stickies.delete(who); // 뗄 수 있는 건 붙은 본인뿐
  } else {
    const key = `${who}|${msg.to}`;
    const target = lastState.get(msg.to);
    if (!target || target.noPrank || Date.now() - (lastPrank.get(key) || 0) < cfg.prankGapSeconds * 1000) return;
    lastPrank.set(key, Date.now());
    if (msg.kind === 'sticky') stickies.set(msg.to, { ...msg, until: Date.now() + cfg.stickySeconds * 1000 });
  }
  fanout(msg, who);
}
// 모두에게 보내되, 포스트잇 글은 붙은 사람에게만 빼고 보낸다(본인은 끝까지 모른다)
function forWho(msg, name) { return msg.kind === 'sticky' && msg.to === name ? { ...msg, text: '' } : msg; }
function fanout(msg, exceptWho) {
  if (exceptWho !== hostName()) send('share', forWho(msg, hostName()));
  for (const [name, sock] of clients) if (name !== exceptWho) line(sock, forWho(msg, name));
}
function liveStickies(who) {
  for (const [k, s] of stickies) if (s.until < Date.now()) stickies.delete(k);
  return [...stickies.values()].map((s) => forWho({ type: 'prank', from: s.from, to: s.to, kind: 'sticky', text: s.text, left: s.until - Date.now() }, who));
}

// 쪽지: 받는 사람이 붙어 있으면 바로, 아니면 다음에 붙을 때(noteKeepHours 지나면 버림)
function deliverNote(n) {
  if (crew.has(n.to)) return; // 다른 컴퓨터에는 채팅만 간다
  const out = { type: 'note', from: n.from, to: n.to, text: n.text, reply: n.reply };
  if (n.to === hostName() || clients.has(n.to)) { // 다른 사람 화면에는 비행기만 날아간다(글은 없음)
    const plane = { type: 'plane', from: n.from, to: n.to };
    if (n.from !== hostName() && n.to !== hostName()) send('share', plane);
    for (const [name, sock] of clients) if (name !== n.from && name !== n.to) line(sock, plane);
  }
  if (n.to === hostName()) return send('share', out);
  if (clients.has(n.to)) return line(clients.get(n.to), out);
  notes.push(n);
  notes = notes.slice(-50);
}
function heldNotes(who) {
  const keep = Date.now() - cfg.noteKeepHours * 3600000;
  notes = notes.filter((n) => n.at > keep);
  const mine = notes.filter((n) => n.to === who);
  notes = notes.filter((n) => n.to !== who);
  return mine;
}

// 같은 이름이 있으면 뒤에 숫자를 붙인다(방장 이름과도 안 겹치게)
function uniqueName(want) {
  const taken = (n) => clients.has(n) || crew.has(n) || n === hostName();
  let name = clean(want, NAME_MAX) || '손님';
  for (let k = 2; taken(name); k++) name = `${clean(want, NAME_MAX - 1) || '손님'}${k}`;
  return name;
}

// ---- 휴대폰 손님(web.cjs가 부른다) ----
// 브라우저 손님도 clients에 끼운다. out은 socket 대신 write(글)와 destroy()만 있는 물건이다.
// 브라우저 손님은 상태를 보내지 않는다: 늘 세션 0개 손님이고, 오늘의 한마디만 붙는다.
function webJoin(want, out) {
  if (!server || clients.size >= (out.relay ? cfg.relayGuestMax : cfg.maxPeers + cfg.guestMax)) return null;
  const who = uniqueName(want);
  clients.set(who, out);
  line(out, { type: 'welcome', who });
  line(out, { type: 'books', list: books.shown() });
  for (const st of lastState.values()) line(out, st);
  for (const n of heldNotes(who)) line(out, { type: 'note', from: n.from, to: n.to, text: n.text });
  for (const p of liveStickies(who)) line(out, p);
  play.welcome(who, [...clients.values()].filter((c) => c.web).length - 1);
  webBeat(who, '');
  play.back(who);
  report();
  return who;
}
function webBeat(who, motto) {
  const out = clients.get(who);
  if (!out || !out.web) return;
  const st = stateOf(who, { motto, look: out.look, wear: out.wear, honor: out.honor });
  lastState.set(who, st);
  relay(st, who);
  line(out, st); // 자기 모습도 같은 방에 그린다
}
// 손님이 캐릭터를 바꿈. 들어올 때 고른 것은 out.look에 실려 온다
function webLook(who, look, wear) { const out = clients.get(who), st = lastState.get(who); if (out && out.web) { out.look = lookOf(look); out.wear = wearOf(wear); webBeat(who, st ? st.motto : ''); } }
function webLeave(who, out) {
  if (clients.get(who) !== out) return;
  clients.delete(who);
  lastState.delete(who);
  play.left(who);
  relay({ type: 'gone', who }, who);
  report();
}

// ---- 본점에 연결한 다른 컴퓨터(relay.cjs가 부른다). 직원 하나로 보이고, 이쪽에서는 채팅만 보낸다 ----
function toCrew(msg) { for (const out of crew.values()) line(out, msg); }
function crewJoin(want, out) {
  if (!server || crew.size >= cfg.maxPeers) return null;
  const who = uniqueName(want);
  crew.set(who, out);
  report();
  return who;
}
function crewSay(who, m) {
  if (!crew.has(who) || !m || typeof m !== 'object') return;
  if (m.type === 'past') return mergeChat(m.list);
  if (m.type === 'talk' || m.type === 'emote') return hostSaid(who, m);
  if (m.type !== 'state') return;
  const st = { ...stateOf(who, { staff: m.staff, spot: m.spot, hand: m.hand, idle: m.idle, away: m.away, look: m.look, wear: m.wear, noPrank: true }), crew: true };
  if (st.sessions) { lastState.set(who, st); relay(st); } else crewHome(who); // 일하는 클로드가 없으면 퇴근
}
function crewHome(who) { if (lastState.delete(who)) relay({ type: 'gone', who }); }
function crewLeave(who, out) {
  if (crew.get(who) !== out) return;
  crew.delete(who);
  crewHome(who);
  report();
}
let branch = { status: () => ({}), on: () => false, state() {}, talk() {} }; // branch.cjs가 채운다
function setBranch(api) { branch = api; }

// 책장: 목록은 들어올 때와 바뀔 때 주고, 글과 그림은 펼친 책만 그 손님에게 준다
function booksChanged() { toWeb({ type: 'books', list: books.shown() }); }
function webSay(who, m) {
  if (m && m.type === 'honor') { const out = clients.get(who), st = lastState.get(who); if (out && out.web) { out.honor = String(m.id || ''); webBeat(who, st ? st.motto : ''); } return; }
  if (clients.has(who) && m && m.type === 'book') { const b = books.page(String(m.id)); if (b) line(clients.get(who), { ...b, type: 'book' }); return; }
  if (clients.has(who) && m && typeof m === 'object' && !play.take(who, m)) hostSaid(who, m);
}
function cat(m) { if (server) play.cat(m); }
function desk(m) { if (server || (m && m.list)) play.desk(m); }
let web = { status: () => ({}), start() {}, stop() {}, kick() {}, unbanAll() {} }; // web.cjs나 relay.cjs가 채운다
function setWeb(api) { web = api; }
function newLink() { if (web.newLink) web.newLink(); }
function isHost() { return Boolean(server); }

function startHost(s) {
  server = net.createServer((sock) => {
    const addr = ipv4(sock.remoteAddress);
    const ban = fails.get(addr);
    if (!privateIp(addr) || (ban && ban.until > Date.now())) return sock.destroy();
    sock.on('error', () => {});
    const nonce = crypto.randomBytes(16).toString('hex');
    let who = null;
    const timer = setTimeout(() => { if (!who) sock.destroy(); }, 5000);
    line(sock, { type: 'hello', nonce });
    reader(sock, (m) => {
      if (!who) {
        if (m.type !== 'auth' || !sameMac(m.mac, mac(s.password, nonce))) {
          const f = fails.get(addr) || { n: 0, until: 0 };
          f.n++;
          if (f.n >= 3) { f.until = Date.now() + 10 * 60000; f.n = 0; } // 세 번 틀리면 10분 막기
          fails.set(addr, f);
          return sock.destroy();
        }
        if (clients.size >= cfg.maxPeers + cfg.guestMax) { line(sock, { type: 'full' }); return sock.end(); } // 세션 있는 동료와 손님(세션 0개)을 합쳐서
        fails.delete(addr);
        clearTimeout(timer);
        who = uniqueName(m.who);
        clients.set(who, sock);
        line(sock, { type: 'welcome', who });
        for (const st of lastState.values()) if (st.who !== who) line(sock, st);
        for (const n of heldNotes(who)) line(sock, { type: 'note', from: n.from, to: n.to, text: n.text });
        for (const p of liveStickies(who)) line(sock, p);
        report();
        return;
      }
      if (m.type === 'state') { const st = stateOf(who, m); lastState.set(who, st); relay(st, who); }
      else hostSaid(who, m);
    });
    sock.on('close', () => {
      clearTimeout(timer);
      if (!who || clients.get(who) !== sock) return;
      clients.delete(who);
      lastState.delete(who);
      relay({ type: 'gone', who }, who);
      report();
    });
  });
  server.on('error', (err) => { lastError = err.code === 'EADDRINUSE' ? '이 포트를 이미 쓰고 있어요' : '방을 열지 못했어요'; stop(); });
  if (cfg.appGuest) server.listen(cfg.port, '0.0.0.0', report); // 앱 손님을 안 받으면 앱끼리 포트는 열지 않는다(브라우저 손님만)
  else report();
}

// ---- 손님 ----
function startGuest(s) {
  if (!privateIp(s.host)) { lastError = '방장 주소는 같은 와이파이 안 주소(192.168.x.x 같은)만 돼요'; on = false; return report(); }
  const sock = net.connect({ host: ipv4(s.host), port: cfg.port });
  guestSock = sock;
  sock.on('error', () => {});
  reader(sock, (m) => {
    if (m.type === 'hello' && typeof m.nonce === 'string') return line(sock, { type: 'auth', who: s.name || '손님', mac: mac(s.password, m.nonce) });
    if (m.type === 'welcome') { sock.authed = true; sock.who = clean(m.who, NAME_MAX); lastError = ''; return report(); }
    if (m.type === 'full') { lastError = '방이 다 찼어요'; return; }
    if (!sock.authed) return;
    if (m.type === 'state') send('share', stateOf(clean(m.who, NAME_MAX), m));
    if (m.type === 'gone') send('share', { type: 'gone', who: clean(m.who, NAME_MAX) });
    if (m.type === 'note') { const n = said(clean(m.from, NAME_MAX), { ...m, to: sock.who }); if (n) send('share', { type: 'note', from: n.from, to: n.to, text: n.text, reply: n.reply }); }
    else if (m.type === 'talk' || m.type === 'emote') { const t = said(clean(m.who, NAME_MAX), m); if (t) send('share', t); }
    else if (m.type === 'prank') { // 내게 붙은 포스트잇은 글 없이 온다
      const from = clean(m.from, NAME_MAX), to = clean(m.to, NAME_MAX);
      if (from && to && PRANKS.has(m.kind)) send('share', { type: 'prank', from, to, kind: m.kind, text: m.kind === 'sticky' ? clean(m.text, cfg.prankMaxChars) : '', left: Math.max(0, Math.min(cfg.stickySeconds * 1000, Number(m.left) || cfg.stickySeconds * 1000)) });
    }
    else if (m.type === 'plane') { const from = clean(m.from, NAME_MAX), to = clean(m.to, NAME_MAX); if (from && to) send('share', { type: 'plane', from, to }); }
  });
  sock.on('close', () => {
    if (guestSock !== sock) return;
    if (!sock.authed && !lastError) lastError = '방장에 붙지 못했어요(주소나 비밀번호를 확인해 주세요)';
    guestSock = null;
    send('share', { type: 'reset' }); // 동료들이 모두 나간다
    report();
    if (on) retry = setTimeout(() => { if (on) startGuest(readSettings()); }, 5000); // 다시 붙기
  });
}

function start() {
  if (branch.on()) return report(); // 본점에 연결한 동안은 손님도 본점 링크로 온다
  stop();
  const s = readSettings();
  if (cfg.appGuest && !s.password) { lastError = '비밀번호를 먼저 정해 주세요'; return report(); }
  on = true;
  lastError = '';
  if (cfg.appGuest && s.role === 'guest') startGuest(s);
  else { startHost(s); if (s.web || !cfg.appGuest) web.start(); } // 나만 방장: 켜면 곧 초대 링크
  report();
}

function stop() {
  on = false;
  clearTimeout(retry);
  web.stop();
  if (server) { for (const sock of clients.values()) sock.destroy(); clients.clear(); crew.clear(); lastState.clear(); play.reset(); notes = []; server.close(); server = null; }
  if (guestSock) { const g = guestSock; guestSock = null; g.destroy(); }
  send('share', { type: 'reset' });
  report();
}

// 화면에서 고친 설정. 보낸 칸만 바꾸고, 비밀번호는 비워 두면 그대로 둔다.
function save(input) {
  const s = readSettings();
  if ('role' in input) s.role = input.role === 'guest' ? 'guest' : 'host';
  if ('name' in input) s.name = clean(input.name, NAME_MAX);
  if ('host' in input) s.host = clean(input.host, 15);
  if (typeof input.password === 'string' && input.password) s.password = input.password.slice(0, 128);
  if (typeof input.away === 'boolean') s.away = input.away;
  if (typeof input.autoOpen === 'boolean') s.autoOpen = input.autoOpen; // 사무실을 켜면 문도 연다(relay.cjs)
  if (typeof input.noPrank === 'boolean') s.noPrank = input.noPrank; // 장난 받지 않기
  if ('look' in input) s.look = lookOf(input.look); // 내 캐릭터
  if ('wear' in input) s.wear = wearOf(input.wear);
  if ('motto' in input) { s.motto = clean(input.motto, cfg.mottoMaxChars); s.mottoDay = today(); } // 자정이 지나면 지워진다
  if (typeof input.web === 'boolean') { // 휴대폰으로 초대(방장일 때만 켜진다)
    s.web = input.web;
    writeSettings(s);
    if (s.web && server) web.start(); else web.stop();
  }
  if (Array.isArray(input.hidden)) s.hidden = [...new Set(input.hidden.map((n) => clean(n, NAME_MAX)).filter(Boolean))].slice(0, 50);
  writeSettings(s);
  report();
}

// 내 상태(화면이 지금 그린 것에서 뽑은 다섯 칸)
function mine(m) {
  if (branch.on()) return branch.state(m);
  const s = readSettings();
  const motto = s.mottoDay === today() ? s.motto : '';
  const noPrank = Boolean(s.noPrank);
  if (server) { const st = stateOf(s.name || '방장', { ...m, motto, noPrank, look: s.look, wear: s.wear }); lastState.set(st.who, st); broadcast(st); }
  else if (guestSock && guestSock.authed) line(guestSock, stateOf(guestSock.who, { ...m, motto, noPrank, look: s.look, wear: s.wear }));
}

// 내가 친 담소(한마디, 이모지, 쪽지)
function say(m) {
  if (!m || typeof m !== 'object') return;
  if (branch.on()) return branch.talk(m);
  if (server) hostSaid(hostName(), m);
  else if (guestSock && guestSock.authed && said(guestSock.who, m)) line(guestSock, said(guestSock.who, m));
}

// 「초대 링크 복사」: 꺼져 있으면 방을 열고, 지금 링크를 돌려준다(켜져 있는 동안은 같은 링크)
function invite() {
  if (!on) start();
  return status().webLink || '';
}

function init(options) {
  cfg = options.config;
  file = options.file;
  demo = Boolean(options.demo);
  send = options.send;
  loadChat();
  setInterval(pruneChat, 600000).unref();
  play.init({ config: cfg, api: { has: (who) => clients.has(who), relay, broadcast, send, hostName, reply: (who, m) => (who === hostName() ? send('share', m) : line(clients.get(who), m)), noPrank: (who) => Boolean((who === hostName() ? readSettings() : lastState.get(who) || {}).noPrank), clean: (n) => clean(n, NAME_MAX), to: (who, m) => line(clients.get(who), m) } });
}

module.exports = { init, crewJoin, crewSay, crewLeave, setBranch, hostName, toWindow: (ch, m) => send(ch, m), booksChanged, invite, readGuestbook, deleteGuestbook, readChat, deleteChat, kick, unbanAll, inviteAddress, start, stop, save, status, mine, cat, desk, say, clean, report, privateIp, ipv4, isHost, setWeb, webJoin, webBeat, webLook, webLeave, webSay, newLink, readSettings, writeSettings, NAME_MAX };
