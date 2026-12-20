// 도구 도감: 처음 써 본 도구를 모은다. 로그는 2MB에서 넘어가 사라지므로 따로 남긴다.
// 기본 도구는 도구 하나가 한 칸, MCP 도구는 서버 하나가 한 칸(mcp:서버)이다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { config, logFile } = require('../shared.cjs');

const FILE = config.dexFile.replace(/^~/, os.homedir());
let dex = null; // { entries: { key: { first, by, count, tools? } }, lastT }
let saveTimer = null;

function keyOf(tool) {
  if (!tool) return null;
  if (tool.startsWith('mcp__')) {
    const [, server, ...rest] = tool.split('__');
    return { key: `mcp:${server}`, sub: rest.join('__') };
  }
  return { key: tool, sub: null };
}

// 한 이벤트를 센다. 처음 보는 칸이면 그 칸 이름을 돌려준다.
function count(e, who) {
  if (e.ev !== 'PreToolUse' || !e.tool || !(e.t > dex.lastT)) return null;
  dex.lastT = e.t;
  const k = keyOf(e.tool);
  let item = dex.entries[k.key];
  const fresh = !item;
  if (fresh) item = dex.entries[k.key] = { first: e.t, by: who, count: 0 };
  item.count++;
  if (k.sub) {
    item.tools = item.tools || [];
    if (!item.tools.includes(k.sub)) item.tools.push(k.sub);
  }
  return fresh ? k.key : null;
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(dex, null, 2));
  }, 1000);
}

function readLines(file) {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

// 처음 한 번: 파일이 없으면 남아 있는 로그로 조용히 채운다.
function load(whoOf) {
  if (dex) return dex;
  try { dex = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { dex = null; }
  if (!dex || !dex.entries) {
    dex = { entries: {}, lastT: 0 };
    const old = [...readLines(logFile + '.old'), ...readLines(logFile)].sort((a, b) => a.t - b.t);
    for (const e of old) count(e, whoOf(e));
    save();
  }
  return dex;
}

// 새 이벤트를 세고, 처음 쓴 도구가 나온 이벤트에는 dexNew를 붙인다.
function record(events, whoOf) {
  load(whoOf);
  let changed = false;
  for (const e of events) {
    const before = dex.lastT;
    const fresh = count(e, whoOf(e));
    if (dex.lastT !== before) changed = true;
    if (fresh) e.dexNew = fresh;
  }
  if (changed) save();
  return events;
}

module.exports = { load, record };
