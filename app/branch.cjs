// 본점에 연결: 다른 컴퓨터(회사, 원격)의 사무실이 본점 사무실로 직원 하나를 출근시키고 채팅을 본점에 모은다.
// 본점의 중계 서버에 손님과 같은 길로 붙고, 초대 링크와 다른 연결 열쇠를 쓴다. 기본은 꺼짐.
// 보내는 것: 이름, 자리, 손 들기, 졸기, 자리 비움, 새 직원 수, 캐릭터, 채팅. 세션 이름, 파일, 명령, 결재 내용은 보내지 않는다.
'use strict';
const crypto = require('crypto');
const share = require('./share.cjs');

const PING_MS = 25000, SILENT_MS = 60000, ASK_MS = 8000, STATE_MS = 10000, PAST_MS = 400;
const PAST_LINES = 8; // 지난 채팅을 한 번에 보내는 줄 수(중계 서버는 2KB보다 긴 글을 끊는다)
const LINES_MAX = 300;

let sock = null, live = false, why = '', who = '', tries = 0, retry = null, beat = null, heardAt = 0, no = 0;
let lines = []; // 이어져 있는 동안 오간 채팅(메모리에만)
let last = '', lastAt = 0, sending = false;
const asks = new Map(); // 번호 → 답을 기다리는 함수

function mine() { return share.readSettings().main || {}; }
function put(part) { const s = share.readSettings(); s.main = { ...s.main, ...part }; share.writeSettings(s); }
function on() { return Boolean(mine().on); }

// 연결 열쇠: https://서버/crew#열쇠. 내 컴퓨터에서 시험할 때만 http
function parse(code) {
  try {
    const u = new URL(String(code).trim());
    const safe = u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname));
    return safe && u.pathname === '/crew' && /^#[\w-]{20,60}$/.test(u.hash) ? { url: u.origin, key: u.hash.slice(1) } : null;
  } catch { return null; }
}

function status() { return { branch: on(), branchLive: live, branchWhy: why, branchName: who || mine().name || '' }; }
function say(text) { why = text; share.report(); }

function join(code, name) {
  const to = parse(code);
  if (!to) return '연결 열쇠가 맞지 않아요. 본점에서 「연결 열쇠 복사」를 누르고 그대로 붙여 넣어 주세요';
  if (to.key === share.readSettings().crewKey) return '이 컴퓨터에서 만든 열쇠예요. 다른 컴퓨터에 붙여 넣어 주세요';
  close();
  share.stop(); // 손님과 채팅이 본점 한곳에 모이게 여기 문은 닫는다
  const old = mine();
  put({ ...to, name: share.clean(name, share.NAME_MAX) || '원격', on: true, mark: old.mark || crypto.randomBytes(16).toString('hex'), sent: old.url === to.url ? old.sent || 0 : 0 });
  lines = [];
  start();
  return '';
}
function leave(text) {
  const s = share.readSettings();
  if (s.main) { s.main.on = false; delete s.main.key; share.writeSettings(s); } // 다시 이으려면 열쇠를 새로 붙여 넣는다
  close();
  lines = [];
  say(text || '');
}

// ---- 연결 ----
function start() { if (!on()) return; why = '본점에 붙는 중이에요'; connect(); share.report(); }
function close() {
  clearTimeout(retry); clearInterval(beat);
  const ws = sock;
  sock = null; live = false; who = ''; last = ''; tries = 0;
  for (const f of asks.values()) f(null);
  asks.clear();
  try { if (ws) ws.close(); } catch {}
}
function lost(ws) {
  if (sock !== ws) return;
  const n = tries + 1;
  close();
  tries = n;
  if (!on()) return;
  if (n > 1) why = '본점에 닿지 못했어요. 계속 다시 붙어 볼게요';
  retry = setTimeout(connect, Math.min(60000, 1500 * 2 ** Math.min(n, 6)));
  share.report();
}
function connect() {
  clearTimeout(retry);
  const { url } = mine();
  if (!on() || sock || !url) return;
  const ws = new WebSocket(`${url.replace(/^http/, 'ws')}/ws`, { headers: { Origin: url } });
  sock = ws; heardAt = Date.now();
  beat = setInterval(() => {
    if (Date.now() - heardAt > SILENT_MS) return lost(ws); // 잠자기에서 깨어나면 옛 연결은 버린다
    try { ws.send('ping'); } catch {}
  }, PING_MS);
  ws.addEventListener('message', (ev) => {
    if (sock !== ws) return;
    heardAt = Date.now();
    if (typeof ev.data !== 'string' || ev.data === 'pong') return;
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.rid !== undefined) { const f = asks.get(m.rid); asks.delete(m.rid); if (f) f(m); return; }
    if (m.type === 'dark') { live = false; return say('본점 사무실이 꺼져 있거나 공유가 꺼져 있어요. 켜지면 저절로 이어져요'); }
    if (m.type === 'lit') return enter(ws);
    if (m.type === 'cut') return leave('본점에서 연결을 끊었어요. 다시 이으려면 새 연결 열쇠를 넣어 주세요');
    if (m.type === 'moved') return leave('같은 설정을 쓰는 다른 컴퓨터가 본점에 붙어서 여기는 끊었어요');
    if (m.type === 'chat') {
      const c = { who: share.clean(m.who, share.NAME_MAX), text: share.clean(m.text, 500), at: Number(m.at) || 0 };
      if (!c.who || !c.text) return;
      lines = [...lines, c].slice(-LINES_MAX);
      share.toWindow('branchChat', c);
    }
    if (m.type === 'chatdel') { lines = m.at ? lines.filter((c) => c.at !== m.at) : []; share.toWindow('chat'); }
  });
  ws.addEventListener('error', () => {});
  ws.addEventListener('close', () => lost(ws));
}
function ask(path, body) {
  const ws = sock;
  if (!ws || ws.readyState !== 1) return Promise.resolve(null);
  return new Promise((resolve) => {
    const rid = ++no, timer = setTimeout(() => { asks.delete(rid); resolve(null); }, ASK_MS);
    asks.set(rid, (m) => { clearTimeout(timer); resolve(m); });
    ws.send(JSON.stringify({ rid, path, body }));
  });
}
async function enter(ws) {
  const s = mine();
  live = false;
  const a = await ask('/crew', { name: s.name, key: s.key, mark: s.mark });
  if (sock !== ws) return;
  if (!a) return lost(ws);
  if (a.status === 200) { live = true; tries = 0; who = a.body.who; last = ''; say(''); sendPast(); return; }
  if (a.status === 403) return leave('연결 열쇠가 바뀌었거나 맞지 않아요. 본점에서 새로 복사해 주세요');
  lost(ws); // 자리가 없거나 잠깐 막혔다. 조금 뒤에 다시
  say((a.body && a.body.error) || '본점에 들어가지 못했어요. 조금 뒤에 다시 해 볼게요');
}

// ---- 보내기 ----
// 화면이 2초마다 준다. 바뀌었거나 10초가 지났을 때만 보낸다
async function state(m) {
  if (!live) return;
  const s = share.readSettings();
  const st = { type: 'state', staff: m.staff, spot: m.spot, hand: m.hand === true, idle: m.idle === true, away: Boolean(s.away), look: s.look, wear: s.wear };
  const text = JSON.stringify(st);
  if (text === last && Date.now() - lastAt < STATE_MS) return;
  last = text; lastAt = Date.now();
  const ws = sock, a = await ask('/say', st);
  if (a && a.status === 401 && sock === ws) enter(ws);
}
function talk(m) { if (live && (m.type === 'talk' || m.type === 'emote')) ask('/say', m); }

// 이 컴퓨터에 남아 있던 채팅을 본점으로 옮겨 모은다. 어디까지 보냈는지 적어 두고 새 줄만 보낸다. 여기 파일은 지우지 않는다
async function sendPast() {
  if (sending) return;
  sending = true;
  const ws = sock, me = share.hostName();
  try {
    for (;;) {
      const list = share.readChat().filter((c) => c.at > (mine().sent || 0)).slice(0, PAST_LINES);
      if (!list.length) return;
      const a = await ask('/say', { type: 'past', list: list.map((c) => ({ ...c, who: c.who === me ? who : c.who })) });
      if (!a || a.status !== 200 || sock !== ws || !live) return;
      put({ sent: list[list.length - 1].at });
      await new Promise((r) => setTimeout(r, PAST_MS));
    }
  } finally { sending = false; }
}

module.exports = { status, on, join, leave: () => leave(), start, state, talk, lines: () => lines };
