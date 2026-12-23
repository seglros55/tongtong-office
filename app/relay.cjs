// 인터넷으로 초대: 내 사무실이 중계 서버(relay/)에 먼저 연결하고, 손님은 그 서버 주소로 들어온다. 내 컴퓨터는 포트를 열지 않는다.
// 열쇠 확인, 내보내기, 글 다듬기는 모두 여기(방장)서 한다. 서버는 전달만 한다. 같은 와이파이 초대(web.cjs)와 자리를 바꿔 끼운다.
'use strict';
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const share = require('./share.cjs');

const PING_MS = 20000, SILENT_MS = 50000, JOIN_MS = 15000, SEND_MS = 60, KEY_MS = 3000;

let cfg, setup, tokenFile;
let sock = null, live = false, wanted = false, retry = null, tries = 0, beat = null, heardAt = 0, lastError = '';
let outbox = [], flushTimer = null;
const guests = new Map(); // 연결 id → { id, addr, mark, who, motto, out, beat }
const fails = new Map(); // 주소 표 → { n, until }
const bookDays = new Map(); // 브라우저 표 → 방명록 쓴 날

function baseUrl() { // https만. 내 컴퓨터에서 시험할 때만 http
  try {
    const u = new URL(cfg.relayUrl);
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname)) ? u.origin : '';
  } catch { return ''; }
}
function token() { try { return fs.readFileSync(tokenFile, 'utf8').trim(); } catch { return ''; } }

// 초대 열쇠는 사무실을 껐다 켜도 그대로다. 「새 링크로 바꾸기」를 눌러야 바뀐다.
function key() {
  const s = share.readSettings();
  if (s.relayKey) return s.relayKey;
  s.relayKey = crypto.randomBytes(18).toString('base64url');
  share.writeSettings(s);
  return s.relayKey;
}
// 다른 컴퓨터가 직원으로 출근할 때 쓰는 연결 열쇠. 초대 링크와 다르고, 복사를 누르기 전에는 없다
function crewCode() {
  if (!baseUrl()) return '';
  const s = share.readSettings();
  if (!s.crewKey) { s.crewKey = crypto.randomBytes(24).toString('base64url'); share.writeSettings(s); share.report(); }
  return `${baseUrl()}/crew#${s.crewKey}`;
}
// 옛 열쇠를 버리고 붙어 있던 컴퓨터도 끊는다
function crewCut() {
  const s = share.readSettings();
  delete s.crewKey;
  share.writeSettings(s);
  for (const g of [...guests.values()]) if (g.crew) end(g, 'cut');
  share.report();
}
function bans() { const b = share.readSettings().relayBans || {}; return { addrs: b.addrs || [], marks: b.marks || [] }; }
function setBans(b) { const s = share.readSettings(); s.relayBans = { addrs: [...new Set(b.addrs)].slice(-200), marks: [...new Set(b.marks)].slice(-200) }; share.writeSettings(s); }
function unbanAll() { setBans({ addrs: [], marks: [] }); share.report(); }

function status() {
  return { relay: true, relayLive: live, webOn: wanted, webLink: baseUrl() ? `${baseUrl()}/#${key()}` : '', webUntil: 0, webError: lastError, webBanned: bans().addrs.length, autoOpen: Boolean(share.readSettings().autoOpen), crewOk: Boolean(baseUrl()) && token().length >= 32, crewKeyed: Boolean(share.readSettings().crewKey) };
}

// ---- 서버와 연결 ----
function start() {
  clearTimeout(retry);
  if (wanted || !share.isHost()) return;
  const before = lastError;
  lastError = '';
  if (!baseUrl()) lastError = '중계 서버 주소(config.json의 share.relayUrl)는 https로 시작해야 해요';
  else if (token().length < 32) {
    lastError = `방장 열쇠 파일이 없어요(${cfg.relayTokenFile}). 파일을 넣으면 저절로 열려요`;
    retry = setTimeout(start, KEY_MS); // 열쇠가 나중에 생겨도 문을 다시 열 필요가 없게
  }
  wanted = !lastError;
  if (wanted) connect();
  if (wanted || lastError !== before) share.report();
}
function connect() {
  clearTimeout(retry);
  if (!wanted || sock) return;
  const ws = new WebSocket(`${baseUrl().replace(/^http/, 'ws')}/host`, { headers: { Authorization: `Bearer ${token()}` } });
  sock = ws;
  heardAt = Date.now();
  const slow = setTimeout(() => lost(ws), 15000);
  ws.addEventListener('open', () => {
    clearTimeout(slow);
    if (sock !== ws) return ws.close();
    live = true; tries = 0; lastError = ''; heardAt = Date.now();
    beat = setInterval(() => {
      if (Date.now() - heardAt > SILENT_MS) return lost(ws); // 잠자기에서 깨어나면 옛 연결은 버린다
      try { ws.send('ping'); } catch {}
    }, PING_MS);
    share.report();
  });
  ws.addEventListener('message', (ev) => {
    if (sock !== ws) return;
    heardAt = Date.now();
    if (typeof ev.data !== 'string' || ev.data === 'pong') return;
    let p; try { p = JSON.parse(ev.data); } catch { return; }
    if (!p || typeof p.id !== 'string') return;
    if (p.left) return gone(guests.get(p.id));
    if (p.m && typeof p.m === 'object') onGuest(p.id, String(p.addr || ''), p.m);
  });
  ws.addEventListener('error', () => {});
  ws.addEventListener('close', (ev) => { clearTimeout(slow); lost(ws, ev.code); });
}
function lost(ws, code) {
  if (sock !== ws) return;
  const was = live;
  sock = null; live = false;
  clearInterval(beat); clearTimeout(flushTimer); flushTimer = null; outbox = [];
  try { ws.close(); } catch {}
  for (const g of [...guests.values()]) gone(g);
  if (code === 4001) { // 같은 방장 열쇠로 다른 컴퓨터가 문을 열었다. 서로 빼앗지 않게 여기는 멈춘다
    wanted = false; lastError = '다른 컴퓨터의 사무실이 이 주소를 쓰고 있어서 여기는 닫았어요';
    setTimeout(() => { share.stop(); lastError = '다른 컴퓨터의 사무실이 이 주소를 쓰고 있어서 여기는 닫았어요'; share.report(); }, 0);
    return;
  }
  if (!wanted) return;
  tries++;
  if (!was && tries > 2) lastError = '중계 서버에 닿지 못했어요. 계속 다시 붙어 볼게요';
  retry = setTimeout(connect, Math.min(30000, 1500 * 2 ** Math.min(tries, 5)));
  share.report();
}
// 문 닫기. 손님 화면은 「불 꺼진 사무실」로 바뀌고 링크는 그대로 남는다
function stop() {
  wanted = false;
  clearTimeout(retry);
  tries = 0; lastError = '';
  if (sock) lost(sock);
}

// 짧은 동안 나갈 것을 모아 한 번에 보낸다(서버가 세는 메시지 수를 줄인다)
function push(item) {
  if (!live) return;
  outbox.push(item);
  if (!flushTimer) flushTimer = setTimeout(flush, SEND_MS);
}
function flush() {
  clearTimeout(flushTimer); flushTimer = null;
  while (outbox.length && live) { try { sock.send(JSON.stringify(outbox.splice(0, 100))); } catch { return; } }
}

// ---- 손님 ----
function gone(g) {
  if (!g) return;
  clearInterval(g.beat);
  guests.delete(g.id);
  if (g.out) { g.out.destroyed = true; (g.crew ? share.crewLeave : share.webLeave)(g.who, g.out); }
}
function end(g, why) { if (why) push({ id: g.id, m: { type: why } }); push({ id: g.id, close: true }); gone(g); }

function onGuest(id, addr, m) {
  const answer = (status, body) => push({ id, m: { rid: m.rid, status, body: body || {} } });
  const body = m.body && typeof m.body === 'object' ? m.body : {};
  if (m.path === '/join') return join(id, addr, body, answer);
  if (m.path === '/crew') return crewJoin(id, addr, body, answer);
  const g = guests.get(id);
  if (!g) return answer(401);
  if (m.path === '/leave') { answer(200); return gone(g); }
  if (m.path !== '/say') return answer(404);
  if (g.crew) share.crewSay(g.who, body);
  else if (body.type === 'look') share.webLook(g.who, body.look, body.wear);
  else if (body.type === 'motto') { g.motto = share.clean(body.text, setup.mottoMaxChars); share.webBeat(g.who, g.motto); }
  else if (body.type === 'guestbook') { // 방명록은 하루 한 번
    const day = new Date().toDateString();
    if (bookDays.get(g.mark) === day) return answer(409, { error: '방명록은 오늘 이미 썼어요' });
    bookDays.set(g.mark, day);
    share.webSay(g.who, body);
  } else share.webSay(g.who, body); // 길이 자르기와 제어 문자 빼기는 share.cjs의 said가 한다
  answer(200, { ok: true });
}
function sameKey(k, real) {
  const a = Buffer.from(String(k || '')), b = Buffer.from(real || '');
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}
// 틀리면 답까지 하고 true. 다섯 번 틀린 곳은 10분 막는다
function refused(addr, body, real, answer) {
  const f = fails.get(addr) || { n: 0, until: 0 };
  if (f.until > Date.now()) { answer(429, { error: '여러 번 틀려서 10분 동안 막혔어요' }); return true; }
  if (!sameKey(body.key, real)) {
    f.n++;
    if (f.n >= 5) { f.until = Date.now() + 10 * 60000; f.n = 0; }
    if (fails.size > 500) fails.clear();
    fails.set(addr, f);
    answer(403, { error: '링크가 바뀌었거나 맞지 않아요. 방장에게 새 링크를 받아 주세요.' });
    return true;
  }
  fails.delete(addr);
  return false;
}
function crewJoin(id, addr, body, answer) {
  if (refused(addr, body, share.readSettings().crewKey, answer)) return;
  const mark = `crew-${/^[\w-]{16,40}$/.test(body.mark) ? body.mark : addr}`;
  gone(guests.get(id));
  for (const o of [...guests.values()]) if (o.mark === mark) end(o, 'moved');
  const g = { id, addr, mark, crew: true, who: null, out: null, beat: null };
  const out = { destroyed: false, write: (text) => { if (!out.destroyed) push({ id, m: JSON.parse(text) }); }, destroy: () => { if (!out.destroyed) end(g, ''); } };
  g.who = share.crewJoin(share.clean(body.name, share.NAME_MAX) || '원격', out);
  if (!g.who) return answer(409, { error: '본점에 연결할 수 있는 컴퓨터가 다 찼어요' });
  g.out = out;
  guests.set(id, g);
  answer(200, { who: g.who });
}
function join(id, addr, body, answer) {
  if (refused(addr, body, key(), answer)) return;
  const mark = /^[\w-]{16,40}$/.test(body.mark) ? body.mark : addr, b = bans();
  if (b.addrs.includes(addr) || b.marks.includes(mark)) return answer(403, { error: '방장이 이 링크로는 다시 들어오지 못하게 했어요.' });
  gone(guests.get(id));
  for (const o of [...guests.values()]) if (o.mark === mark) end(o, 'moved'); // 같은 브라우저의 앞 창은 닫는다
  const g = { id, addr, mark, who: null, motto: '', out: null, beat: null };
  const out = {
    web: true, relay: true, destroyed: false, look: body.look, wear: body.wear,
    write: (text) => { if (!out.destroyed) push({ id, m: JSON.parse(text) }); },
    destroy: () => { if (!out.destroyed) end(g, ''); },
  };
  answer(200, { ok: true });
  push({ id, m: { type: 'setup', ...setup } });
  g.who = share.webJoin(share.clean(body.name, share.NAME_MAX) || '손님', out);
  if (!g.who) return push({ id, m: { type: 'full' } });
  g.out = out;
  guests.set(id, g);
  g.beat = setInterval(() => share.webBeat(g.who, g.motto), cfg.relayBeatSeconds * 1000);
}

// 「내보내기」: 새 링크로 바꿀 때까지 그 주소와 그 브라우저로는 다시 못 들어온다
function kick(who) {
  for (const g of [...guests.values()]) if (g.who === who) {
    const b = bans();
    setBans({ addrs: [...b.addrs, g.addr], marks: [...b.marks, g.mark] });
    end(g, 'kicked');
  }
  share.report();
}
// 「새 링크로 바꾸기」: 옛 링크는 못 쓰고, 들어온 손님은 나가고, 내보낸 목록은 비운다
function newLink() {
  for (const g of [...guests.values()]) if (!g.crew) end(g, 'bye');
  const s = share.readSettings();
  delete s.relayKey; delete s.relayBans;
  share.writeSettings(s);
  fails.clear();
  share.report();
}

function init(options) {
  cfg = options.config;
  setup = options.setup;
  tokenFile = cfg.relayTokenFile.replace(/^~/, os.homedir());
  share.setWeb({ status, start, stop, kick, unbanAll, newLink });
  if (options.autoOpen && share.readSettings().autoOpen) setTimeout(() => share.start(), 1500);
}

module.exports = { init, crewCode, crewCut };
