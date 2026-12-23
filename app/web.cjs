// 브라우저로 초대: 방장 창이 같은 와이파이 안에서만 작은 웹 서버를 연다(Node 기본 http).
// 손님은 초대 링크(# 뒤 긴 열쇠)와 이름으로 PC나 휴대폰 브라우저에서 들어와, 공유 상태만으로 다시 그린 사무실을 보고 탕비실 담소를 한다.
// 주는 파일은 아래 허용 목록 셋뿐이다. 저장소의 다른 파일은 열지 않는다.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const share = require('./share.cjs');

const FILES = {
  '/': ['guest.html', 'text/html; charset=utf-8'],
  '/room.js': ['room.js', 'text/javascript; charset=utf-8'],
  '/petcare.js': ['petcare.js', 'text/javascript; charset=utf-8'],
  '/fishing.js': ['fishing.js', 'text/javascript; charset=utf-8'],
  '/arcade.js': ['arcade.js', 'text/javascript; charset=utf-8'],
  '/books.js': ['books.js', 'text/javascript; charset=utf-8'],
  '/fortune.js': ['fortune.js', 'text/javascript; charset=utf-8'],
  '/wear.js': ['wear.js', 'text/javascript; charset=utf-8'],
  '/toy.js': ['toy.js', 'text/javascript; charset=utf-8'],
  '/drink.js': ['drink.js', 'text/javascript; charset=utf-8'],
  '/toss.js': ['toss.js', 'text/javascript; charset=utf-8'],
  '/like.js': ['like.js', 'text/javascript; charset=utf-8'],
  '/library.js': ['library.js', 'text/javascript; charset=utf-8'],
  '/walk.js': ['walk.js', 'text/javascript; charset=utf-8'],
  '/catart.js': ['catart.js', 'text/javascript; charset=utf-8'],
  '/fun.js': ['fun.js', 'text/javascript; charset=utf-8'],
  '/guestvs.js': ['guestvs.js', 'text/javascript; charset=utf-8'],
  '/guestplay.js': ['guestplay.js', 'text/javascript; charset=utf-8'],
  '/guest.js': ['guest.js', 'text/javascript; charset=utf-8'],
};
const MAX_BODY = 2048;
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src https://move-just-one.pages.dev; frame-ancestors 'none'",
};

let cfg, setup, server = null, key = '', until = 0, endTimer = null, lastError = '';
const tokens = new Map(); // 입장 표 → { name, who, motto, res, beat }
const fails = new Map(); // 주소 → { n, until }
// 내보낸 사람: 이 링크가 살아 있는 동안 다시 못 들어온다. 기기 주소와 그 브라우저에 남은 입장 표(쿠키)로 알아본다.
// 메모리에만 두고 링크를 새로 열거나 끊으면 비운다. 이름으로는 막지 않는다.
const banned = { addrs: new Set(), marks: new Set() };
function unbanAll() { banned.addrs.clear(); banned.marks.clear(); share.report(); }

// 초대 링크: http://내 주소:포트/#열쇠. 열쇠는 # 뒤라 서버 요청 줄과 기록에 남지 않고, 손님 화면이 POST로 보낸다.
function link() {
  const addr = share.inviteAddress();
  return server && addr ? `http://${addr}:${cfg.webPort}/#${key}` : '';
}

function status() {
  return { webOn: Boolean(server), webLink: link(), webUntil: server ? until : 0, webPort: cfg.webPort, webError: lastError, webBanned: banned.addrs.size };
}

function start() {
  if (server || !share.isHost()) return;
  lastError = '';
  server = http.createServer(handle);
  server.on('error', (err) => { lastError = err.code === 'EADDRINUSE' ? '초대 포트를 이미 쓰고 있어요' : '브라우저 초대를 열지 못했어요'; stop(); });
  server.listen(cfg.webPort, '0.0.0.0');
  key = crypto.randomBytes(18).toString('base64url'); // 열 때마다 새 열쇠
  banned.addrs.clear(); banned.marks.clear();
  until = Date.now() + cfg.linkHours * 3600000;
  endTimer = setTimeout(() => share.stop(), cfg.linkHours * 3600000); // 링크가 끝나면 방도 닫는다(들어온 손님도 나감)
  share.report();
}

// 끄면 서버를 닫고 브라우저 손님은 모두 나간다(방장 화면에서는 문으로 걸어 나간다)
function stop() {
  clearTimeout(endTimer);
  for (const tk of tokens.values()) leave(tk, 'bye');
  tokens.clear();
  if (server) { server.close(); server = null; }
  key = ''; until = 0;
  banned.addrs.clear(); banned.marks.clear();
  share.report();
}

function json(res, status, body) {
  res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body || {}));
}

function readBody(req, cb) {
  let raw = '';
  req.setEncoding('utf8');
  req.on('data', (c) => { raw += c; if (raw.length > MAX_BODY) req.destroy(); });
  req.on('end', () => { let m = null; try { m = JSON.parse(raw); } catch {} cb(m && typeof m === 'object' ? m : null); });
}

function sameKey(k) {
  const a = Buffer.from(String(k || '')), b = Buffer.from(key);
  return key && a.length === b.length && crypto.timingSafeEqual(a, b);
}

function cookieOf(req) {
  const m = /(?:^|;\s*)office=([a-f0-9]{32})(?:;|$)/.exec(req.headers.cookie || '');
  return m ? m[1] : '';
}
function tokenOf(req) { return tokens.get(cookieOf(req)) || null; }

function leave(tk, why) {
  if (!tk.res) return;
  clearInterval(tk.beat);
  const { res, out } = tk;
  tk.res = null;
  if (why) { try { res.write(`data: ${JSON.stringify({ type: why })}\n\n`); } catch {} }
  res.end();
  share.webLeave(tk.who, out);
}

// 받기: 서버 보냄 이벤트(EventSource). 상태 줄과 담소를 흘려보낸다.
function events(req, res, tk) {
  if (tk.res) leave(tk, 'moved'); // 같은 표로 다른 창을 열면 앞 창은 끊는다
  res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
  res.write(`data: ${JSON.stringify({ type: 'setup', ...setup })}\n\n`);
  const out = {
    web: true, destroyed: false, look: tk.look, wear: tk.wear,
    write: (text) => { if (!out.destroyed) res.write(`data: ${text.trim()}\n\n`); },
    destroy: () => { out.destroyed = true; res.end(); },
  };
  const who = share.webJoin(tk.name, out);
  if (!who) { res.write(`data: ${JSON.stringify({ type: 'full' })}\n\n`); return res.end(); }
  Object.assign(tk, { who, res, out });
  tk.beat = setInterval(() => { share.webBeat(who, tk.motto); res.write(': ping\n\n'); }, cfg.heartbeatSeconds * 1000);
  req.on('close', () => { if (tk.res === res) { clearInterval(tk.beat); tk.res = null; out.destroyed = true; share.webLeave(who, out); } });
}

function handle(req, res) {
  const addr = share.ipv4(req.socket.remoteAddress);
  if (!share.privateIp(addr)) { req.socket.destroy(); return; } // 같은 와이파이 밖은 받지 않는다
  let url;
  try { url = new URL(req.url, 'http://office'); } catch { return json(res, 400); }
  const p = url.pathname;

  if (req.method === 'GET' && Object.hasOwn(FILES, p)) {
    const [name, type] = FILES[p];
    return fs.readFile(path.join(__dirname, name), (err, buf) => {
      if (err) return json(res, 404);
      res.writeHead(200, { ...HEADERS, 'Content-Type': type });
      res.end(buf);
    });
  }

  if (req.method === 'POST' && p === '/join') {
    const ban = fails.get(addr);
    if (ban && ban.until > Date.now()) return json(res, 429, { error: '여러 번 틀려서 10분 동안 막혔어요' });
    return readBody(req, (m) => {
      if (!m || !sameKey(m.key) || Date.now() > until) {
        const f = fails.get(addr) || { n: 0, until: 0 };
        f.n++;
        if (f.n >= 3) { f.until = Date.now() + 10 * 60000; f.n = 0; } // 세 번 틀리면 10분 막기
        fails.set(addr, f);
        return json(res, 403, { error: '링크가 끝났거나 맞지 않아요. 방장에게 새 링크를 받아 주세요.' });
      }
      fails.delete(addr);
      if (banned.addrs.has(addr) || banned.marks.has(cookieOf(req))) return json(res, 403, { error: '방장이 이 링크로는 다시 들어오지 못하게 했어요.' });
      const token = crypto.randomBytes(16).toString('hex');
      tokens.set(token, { name: share.clean(m.name, share.NAME_MAX) || '손님', who: null, motto: '', look: m.look, wear: m.wear, res: null, addr });
      res.setHeader('Set-Cookie', `office=${token}; HttpOnly; SameSite=Strict; Path=/`);
      json(res, 200, { ok: true });
    });
  }

  const tk = tokenOf(req);
  if (req.method === 'GET' && p === '/events') return tk ? events(req, res, tk) : json(res, 401);
  if (req.method === 'POST' && p === '/leave') { // 손님이 「나가기」
    if (tk) { leave(tk, ''); for (const [k, v] of tokens) if (v === tk) tokens.delete(k); }
    return json(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/say') {
    if (!tk || !tk.who) return json(res, 401);
    return readBody(req, (m) => {
      if (!m) return json(res, 400);
      if (m.type === 'look') { tk.look = m.look; tk.wear = m.wear; share.webLook(tk.who, m.look, m.wear); }
      else if (m.type === 'motto') { tk.motto = share.clean(m.text, setup.mottoMaxChars); share.webBeat(tk.who, tk.motto); }
      else if (m.type === 'guestbook') { // 방명록은 입장 표 하나에 하루 한 번
        const day = new Date().toDateString();
        if (tk.bookDay === day) return json(res, 409, { error: '방명록은 오늘 이미 썼어요' });
        tk.bookDay = day;
        share.webSay(tk.who, m);
      }
      else share.webSay(tk.who, m); // 길이 자르기와 제어 문자 빼기는 share.cjs의 said가 한다
      json(res, 200, { ok: true });
    });
  }
  json(res, 404);
}

// 방장이 「내보내기」: 입장 표를 끊고, 이 링크가 살아 있는 동안 그 기기 주소와 입장 표로는 다시 못 들어온다
function kick(who) {
  for (const [k, tk] of tokens) if (tk.who === who) { leave(tk, 'kicked'); tokens.delete(k); banned.addrs.add(tk.addr); banned.marks.add(k); }
  share.report();
}

function init(options) {
  cfg = options.config;
  setup = options.setup; // 손님 화면에 줄 값(하늘 시각, 글자 수 한도, 말풍선 시간)
  share.setWeb({ status, start, stop, kick, unbanAll });
}

module.exports = { init };
