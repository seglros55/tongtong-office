// 세션 id로 앱 사이드바의 세션 이름을 찾는다.
// 트랜스크립트(~/.claude/projects/*/<id>.jsonl)에 붙는 마지막 custom-title 줄을 읽는다.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { config } = require('../shared.cjs');

const ROOT = config.transcriptsDir.replace(/^~/, os.homedir());
const TAIL = 512 * 1024;
const RE = /"type":"custom-title","customTitle":"((?:[^"\\]|\\.)*)"/g;
const cache = new Map(); // id → { file, title, at, full }

function findFile(id) {
  let dirs = [];
  try { dirs = fs.readdirSync(ROOT); } catch { return null; }
  for (const d of dirs) {
    const f = path.join(ROOT, d, `${id}.jsonl`);
    if (fs.existsSync(f)) return f;
  }
  return null;
}

function lastTitle(text) {
  let m, last = null;
  RE.lastIndex = 0;
  while ((m = RE.exec(text))) last = m[1];
  if (last === null) return null;
  try { return JSON.parse(`"${last}"`); } catch { return null; }
}

function read(file, whole) {
  const size = fs.statSync(file).size;
  const len = whole ? size : Math.min(size, TAIL);
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(len);
  fs.readSync(fd, buf, 0, len, size - len);
  fs.closeSync(fd);
  return buf.toString('utf8');
}

function titleOf(id) {
  if (!/^[\w-]+$/.test(String(id))) return null;
  const now = Date.now();
  let c = cache.get(id);
  if (c && now - c.at < config.titleRefreshSeconds * 1000) return c.title;
  c = c || { file: null, title: null, full: false };
  c.at = now;
  try {
    c.file = c.file || findFile(id);
    if (c.file) {
      let t = lastTitle(read(c.file, false));
      if (t === null && !c.full) { c.full = true; t = lastTitle(read(c.file, true)); }
      if (t) c.title = t;
    }
  } catch {}
  cache.set(id, c);
  return c.title;
}

// 컨텍스트 양: 마지막 응답(본 대화, 서브에이전트 제외)의 사용량에서 입력 토큰 합만 읽는다. 글은 읽어 두지 않는다.
const USAGE_TAIL = 256 * 1024;
const usageCache = new Map(); // id → { file, mtime, value }
function usageOf(id) {
  if (!/^[\w-]+$/.test(String(id))) return null;
  let c = usageCache.get(id) || { file: null, mtime: 0, value: null };
  try {
    c.file = c.file || (cache.get(id) || {}).file || findFile(id);
    if (!c.file) return null;
    const mtime = fs.statSync(c.file).mtimeMs;
    if (mtime === c.mtime) return c.value;
    c.mtime = mtime;
    const lines = read(c.file, false).slice(-USAGE_TAIL).split('\n');
    for (let i = lines.length - 1; i > 0; i--) { // 0번 줄은 잘렸을 수 있다
      const l = lines[i];
      if (!l.includes('"type":"assistant"') || !l.includes('"usage"')) continue;
      let o;
      try { o = JSON.parse(l); } catch { continue; }
      if (o.isSidechain || !o.message || !o.message.usage) continue;
      const u = o.message.usage;
      const tokens = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      c.value = { tokens, at: Date.parse(o.timestamp) || 0 };
      break;
    }
  } catch {}
  usageCache.set(id, c);
  return c.value;
}

module.exports = { titleOf, usageOf };
