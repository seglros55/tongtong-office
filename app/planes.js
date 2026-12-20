// 종이비행기와 채용: 세션끼리 주고받는 메시지와 새 세션 시작을 보이게 한다.
// 짝은 이름으로 맞춘다(사무실 직원 번호와 세션 주소가 서로 달라서). 메시지 글은 보지도 남기지도 않는다.
'use strict';

const planes = []; // { fromSid, x0, y0, at, to: { x, y, sid } | null, out, launchAt, sx, sy }
const notices = []; // { fromSid, title, at }
const WINDOW_OUT = { x: 216, y: 30 }; // 받는 쪽이 없으면 창밖으로
const SIGN = { x: 125, y: 64 }; // 채용 팻말(문 오른쪽 바닥)

function isMsgTool(tool) { return tool === 'SendMessage' || /__send_message$/.test(tool || ''); }
function isStartTool(tool) { return /__start_session$/.test(tool || ''); }

function deskTop(p) {
  if (p.desk === null || p.desk === undefined) return { x: p.x, y: p.y - 14 };
  const d = DESKS[p.desk];
  return { x: d.x + 28, y: d.y - 2 };
}

// 이름이 같은 직원(가장 최근에 움직인 쪽)
function personNamed(name, except) {
  return [...people.values()]
    .filter((p) => p.sid !== except && !p.leaving && (p.title === name || nameOf(p) === name))
    .sort((a, b) => b.last - a.last)[0] || null;
}

function launch(from, at) {
  const s = deskTop(from);
  const pl = { fromSid: from.sid, x0: s.x, y0: s.y, at, to: null, out: false };
  planes.push(pl);
  return pl;
}

function sendTo(pl, target, sid) {
  const cur = planePos(pl, now());
  Object.assign(pl, { to: { ...target, sid }, sx: cur.x, sy: cur.y, launchAt: now() });
}

function planeEvent(e) {
  if (e.agent) return;
  const p = people.get(e.sid);
  if (!p) return;
  if (e.ev === 'PreToolUse' && isMsgTool(e.tool)) {
    launch(p, now()); // 받는 쪽 기록(msgFrom)이 오면 그 책상으로 내려앉는다
  }
  if (e.ev === 'UserPromptSubmit' && e.msgFrom) {
    const from = personNamed(e.msgFrom, p.sid);
    const limit = cfg.msgMatchSeconds * 1000;
    let pl = from && planes.find((x) => x.fromSid === from.sid && !x.to && now() - x.at < limit);
    if (!pl) {
      // 보낸 쪽 기록이 없으면(이 사무실에 없거나 놓쳤으면) 문에서 날아 들어온다
      pl = from ? launch(from, now()) : { fromSid: null, x0: PLACES.door.x, y0: 40, at: now(), to: null, out: false };
      if (!from) planes.push(pl);
    }
    sendTo(pl, deskTop(p), p.sid);
    pl.fromName = from ? nameOf(from) : e.msgFrom;
  }
  if (e.ev === 'PreToolUse' && isStartTool(e.tool) && e.target) {
    notices.push({ fromSid: p.sid, title: e.target, at: e.t });
  }
}

// 위치: 보낸 책상 위에서 떠올라 맴돌다가, 받는 쪽이 정해지면 포물선으로 날아간다
function planePos(pl, t) {
  if (!pl.to) {
    const k = Math.min(1, (t - pl.at) / 500);
    return { x: pl.x0 + Math.sin((t - pl.at) / 200) * 3 * k, y: pl.y0 - 14 * k };
  }
  const k = Math.min(1, (t - pl.launchAt) / (cfg.planeSeconds * 1000));
  const x = pl.sx + (pl.to.x - pl.sx) * k;
  const y = pl.sy + (pl.to.y - pl.sy) * k - Math.sin(k * Math.PI) * 18;
  return { x, y, k };
}

function landed(pl) {
  const to = people.get(pl.to.sid);
  if (!to || pl.out) return;
  say(to, `${pl.fromName}에게서 쪽지`);
  pushTicker(pl.fromName, `→ ${nameOf(to)} 쪽지`, to.shirt);
}

function drawPlanes(t) {
  // 채용 팻말: 공고가 있으면 문 오른쪽에 선다. 같은 이름의 새 세션이 나타나면 그 직원이 데려간다.
  for (let i = notices.length - 1; i >= 0; i--) {
    const n = notices[i];
    const hire = [...people.values()].find((p) => p.sid !== n.fromSid && p.first >= n.at - 5000 && (p.title === n.title || nameOf(p) === n.title));
    const from = people.get(n.fromSid);
    if (hire) {
      hire.broughtBy = from ? nameOf(from) : '';
      hire.broughtFrom = n.fromSid;
      hire.threadUntil = now() + 5000;
      say(hire, '채용 공고 보고 왔어요');
      notices.splice(i, 1);
    } else if (t - n.at > cfg.hireNoticeMinutes * 60000) notices.splice(i, 1);
  }
  if (notices.length) {
    rect(SIGN.x + 4, SIGN.y + 6, 2, 7, C.woodDark);
    rect(SIGN.x, SIGN.y, 11, 7, C.paper);
    rect(SIGN.x, SIGN.y + 6, 11, 1, C.woodDark);
    ctx.save();
    ctx.font = `700 4.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = C.bad;
    ctx.fillText('채용', SIGN.x + 5.5, SIGN.y + 5);
    ctx.restore();
  }
  // 누가 데려왔는지: 새 직원 책상에서 데려온 직원 책상까지 실 한 가닥(잠깐)
  for (const p of people.values()) {
    if (!(p.threadUntil > t)) continue;
    const from = people.get(p.broughtFrom);
    if (!from || from.desk === null || p.desk === null) continue;
    const a = deskTop(p), b = deskTop(from);
    for (let k = 0; k <= 1; k += 0.03) {
      if (Math.floor(k * 33 + t / 120) % 2) rect(a.x + (b.x - a.x) * k, a.y + 8 + (b.y - a.y) * k - Math.sin(k * Math.PI) * 6, 1, 1, C.hand);
    }
  }
  // 비행기
  for (let i = planes.length - 1; i >= 0; i--) {
    const pl = planes[i];
    if (!pl.to && t - pl.at > cfg.msgMatchSeconds * 1000) { sendTo(pl, WINDOW_OUT, null); pl.out = true; } // 받는 쪽이 없다
    const pos = planePos(pl, t);
    if (pl.to && pos.k >= 1) { planes.splice(i, 1); landed(pl); continue; }
    const dir = pl.to && pl.to.x < (pl.sx ?? pl.x0) ? -1 : 1;
    const x = Math.round(pos.x), y = Math.round(pos.y);
    rect(x - 3 * dir, y, 1, 1, C.paper); rect(x - 2 * dir, y, 2, 1, C.paper);
    rect(x - 2 * dir, y - 1, 4, 1, C.bubble); rect(x, y, 3, 1, C.bubble); rect(x + 2 * dir, y - 1, 1, 1, C.bubble);
    rect(x - 1 * dir, y + 1, 2, 1, C.metal);
  }
}
