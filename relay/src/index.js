// 중계 서버: 방장 사무실(앱) 하나와 브라우저 손님들을 이어 준다. 전달만 하고 아무것도 남기지 않는다.
// 열쇠 확인, 내보내기, 글 다듬기는 모두 방장 앱(app/relay.cjs)이 한다. 여기서는 크기와 횟수만 막는다.
//   손님 → 방장: { id, addr, m }  방장 → 손님: [{ id, m } 또는 { id, close: true }]
//   서버가 손님에게: { type: 'dark' }(사무실이 꺼져 있음), { type: 'lit' }(켜졌음)
import { DurableObject } from 'cloudflare:workers';

const MAX_GUEST_MSG = 2048;
const MAX_HOST_MSG = 256 * 1024;
const MAX_GUESTS = 60; // 아직 이름을 안 넣은 사람까지
const MAX_PER_ADDR = 20; // 같은 인터넷(집, 학교)에서 한꺼번에 와도 들어오게
const RATE = { n: 40, ms: 10000 }; // 손님 하나가 10초에 보낼 수 있는 수
const HOST_CHECK_MS = 60000, HOST_SILENT_MS = 80000; // 앱은 20초마다 ping을 보낸다
const PAGES = new Set(['/', '/room.js', '/petcare.js', '/fishing.js', '/arcade.js', '/books.js', '/fortune.js', '/wear.js', '/toy.js', '/drink.js', '/toss.js', '/like.js', '/library.js', '/walk.js', '/catart.js', '/fun.js', '/guestvs.js', '/guestplay.js', '/guest.js']);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/host') {
      if (!(await sameToken(req.headers.get('Authorization'), env.HOST_TOKEN))) return new Response('no', { status: 403 });
      return room(env).fetch(req);
    }
    if (url.pathname === '/ws') {
      if (req.headers.get('Origin') !== url.origin) return new Response('no', { status: 403 }); // 다른 사이트가 이 방을 쓰지 못하게
      return room(env).fetch(req);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('no', { status: 405 });
    if (!PAGES.has(url.pathname)) return new Response('없는 주소예요', { status: 404 });
    const res = await env.ASSETS.fetch(req);
    const out = new Response(res.body, res);
    const ws = `${url.protocol === 'https:' ? 'wss' : 'ws'}://${url.host}`;
    out.headers.set('Cache-Control', 'no-cache');
    out.headers.set('X-Content-Type-Options', 'nosniff');
    out.headers.set('Referrer-Policy', 'no-referrer');
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    out.headers.set('Content-Security-Policy', `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${ws}; frame-src https://move-just-one.pages.dev; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`);
    return out;
  },
};
function room(env) { return env.ROOM.get(env.ROOM.idFromName('office')); }

async function sameToken(header, token) {
  if (!token || token.length < 32) return false; // 열쇠를 안 넣었으면 아무도 방장이 될 수 없다
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([header || '', `Bearer ${token}`].map((s) => crypto.subtle.digest('SHA-256', enc.encode(s))));
  return crypto.subtle.timingSafeEqual(a, b);
}

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new Map(); // 손님 id → { n, at }. 잠들었다 깨면 비어도 된다
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // 잠든 채로 답한다
  }

  host() { return this.ctx.getWebSockets('host').find((ws) => ws.readyState === WebSocket.OPEN && !ws.deserializeAttachment()?.old) || null; }
  guests() { return this.ctx.getWebSockets('guest').filter((ws) => ws.readyState === WebSocket.OPEN); }
  tell(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch {} }

  // 손님 주소는 방장에게도 그대로 주지 않는다. 이 방에서만 통하는 짧은 표로 바꾼다(내보낸 사람을 알아볼 때 쓴다).
  async mark(req) {
    let ip = req.headers.get('CF-Connecting-IP') || 'local';
    if (ip.includes(':')) ip = ip.split(':').slice(0, 4).join(':'); // IPv6는 집 하나 단위로
    let salt = await this.ctx.storage.get('salt');
    if (!salt) { salt = crypto.randomUUID(); await this.ctx.storage.put('salt', salt); }
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${ip}`)));
    return [...d.slice(0, 8)].map((n) => n.toString(16).padStart(2, '0')).join('');
  }

  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('no', { status: 426 });
    const isHost = new URL(req.url).pathname === '/host';
    const addr = isHost ? '' : await this.mark(req);
    if (!isHost) {
      const now = this.guests();
      if (now.length >= MAX_GUESTS || now.filter((ws) => ws.deserializeAttachment().addr === addr).length >= MAX_PER_ADDR) return new Response('full', { status: 503 });
    }
    const [client, ws] = Object.values(new WebSocketPair());
    if (isHost) {
      for (const old of this.ctx.getWebSockets('host')) { old.serializeAttachment({ old: true }); try { old.close(4001, 'replaced'); } catch {} }
      this.ctx.acceptWebSocket(ws, ['host']);
      ws.serializeAttachment({ at: Date.now() });
      await this.ctx.storage.setAlarm(Date.now() + HOST_CHECK_MS);
      for (const g of this.guests()) this.tell(g, { type: 'lit' });
    } else {
      this.ctx.acceptWebSocket(ws, ['guest']);
      ws.serializeAttachment({ id: crypto.randomUUID(), addr });
      this.tell(ws, { type: this.host() ? 'lit' : 'dark' });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string') return ws.close(1003, 'text only');
    if (this.ctx.getTags(ws).includes('host')) return this.fromHost(ws, raw);
    const { id, addr, gone } = ws.deserializeAttachment();
    if (gone) return; // 이미 끊은 손님이 보내 둔 나머지
    const t = Date.now(), r = this.rate.get(id);
    if (!r || t - r.at > RATE.ms) this.rate.set(id, { n: 1, at: t });
    else if (++r.n > RATE.n) return this.drop(ws, 1008, 'too many');
    if (raw.length > MAX_GUEST_MSG) return this.drop(ws, 1009, 'too big');
    let m;
    try { m = JSON.parse(raw); } catch { return this.drop(ws, 1003, 'bad'); }
    const host = this.host();
    if (!host) return this.tell(ws, { type: 'dark' });
    if (m && typeof m === 'object') this.tell(host, { id, addr, m });
  }

  fromHost(ws, raw) {
    if (ws.deserializeAttachment()?.old || raw.length > MAX_HOST_MSG) return;
    let list;
    try { list = JSON.parse(raw); } catch { return; }
    if (!Array.isArray(list)) return;
    const byId = new Map(this.guests().map((g) => [g.deserializeAttachment().id, g]));
    for (const it of list) {
      const g = it && byId.get(it.id);
      if (!g) continue;
      if (it.close) this.drop(g, 1000, 'bye'); else this.tell(g, it.m);
    }
  }

  // 손님 연결을 이쪽에서 끊을 때도 방장에게 알린다
  drop(ws, code, why) { this.left(ws); try { ws.close(code, why); } catch {} }
  left(ws) {
    const a = ws.deserializeAttachment();
    if (!a || a.gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    this.rate.delete(a.id);
    const host = this.host();
    if (host) this.tell(host, { id: a.id, left: true });
  }
  closed(ws) {
    if (!this.ctx.getTags(ws).includes('host')) return this.left(ws);
    if (!ws.deserializeAttachment()?.old) this.dark(ws);
  }
  dark(ws) {
    ws.serializeAttachment({ old: true });
    if (!this.host()) for (const g of this.guests()) this.tell(g, { type: 'dark' });
  }
  webSocketClose(ws) { this.closed(ws); }
  webSocketError(ws) { this.closed(ws); }

  // 컴퓨터가 잠들면 연결이 끊긴 줄 모를 수 있어서 1분마다 방장 ping을 확인한다
  async alarm() {
    const host = this.host();
    if (!host) return;
    const last = Math.max(host.deserializeAttachment().at, this.ctx.getWebSocketAutoResponseTimestamp(host)?.getTime() || 0);
    if (Date.now() - last > HOST_SILENT_MS) { this.dark(host); try { host.close(4002, 'silent'); } catch {} return; }
    await this.ctx.storage.setAlarm(Date.now() + HOST_CHECK_MS);
  }
}
