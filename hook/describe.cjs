// 두 훅이 같이 쓰는 도움 함수: 대상 한 줄 만들기, 비밀 가리기, 프로젝트 이름.
const path = require('path');

function trim(s, max) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
// 명령어에서 비밀일 수 있는 값을 가린다. 환경 변수 값은 절대 남기지 않는다.
function redact(cmd) {
  return String(cmd || '')
    .split(/\r?\n/)[0]
    .replace(/\b([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g, '$1=***')
    .replace(/(\$env:[A-Za-z0-9_]+\s*=\s*)("[^"]*"|'[^']*'|\S+)/gi, '$1***')
    .replace(/(--?(?:token|key|password|passwd|pwd|secret|auth|apikey|api-key)[= ]+)\S+/gi, '$1***')
    .replace(/(bearer\s+)\S+/gi, '$1***')
    .replace(/[A-Za-z0-9_\-+/]{24,}={0,2}/g, '***')
    .replace(/(https?:\/\/)[^\s/@]+@/gi, '$1***@');
}

// 결재판에 보여 줄 내용. 기록(targetOf)과 달리 줄이거나 빼지 않는다.
// 다 보여 줄 수 없으면 full이 false이고, 그때는 결재판에서 허락할 수 없다(approve.cjs, app/approval.js).
const SECRET = /((?:--?(?:token|key|password|passwd|pwd|secret|auth|api-?key)|[\w:]*(?:token|key|secret|password|passwd)\w*)["']?\s*[=:]\s*|--?(?:token|password|passwd|secret|api-?key)\s+|bearer\s+)("[^"]+"|'[^']+'|[^\s"']+)|(https?:\/\/)[^\s/@]+(?=@)|\b(?:gh[a-z]_|github_pat_|sk-|xox[a-z]-|AKIA)[\w-]{12,}/gi;
const UNSEEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb]|[\u{e0000}-\u{e0fff}]/gu;
function askOf(tool, input, max) {
  const rest = input && typeof input === 'object' ? { ...input } : {};
  const take = (k) => { const v = rest[k]; delete rest[k]; return typeof v === 'string' ? v.replace(/\r\n/g, '\n') : v === undefined ? '' : JSON.stringify(v); };
  const mark = (sign, s) => (s ? s.split('\n').map((l) => `${sign} ${l}`) : []);
  const out = [];
  if (/^(Bash|PowerShell)$/.test(tool)) {
    out.push(take('command'));
    for (const k of ['description', 'timeout', 'run_in_background']) delete rest[k]; // 무엇을 하는지는 명령에 다 있다
  } else if ('file_path' in rest || 'notebook_path' in rest) {
    out.push(take('file_path' in rest ? 'file_path' : 'notebook_path'), ...mark('-', take('old_string')), ...mark('+', take('new_string')), ...mark('+', take('content')));
  }
  for (const k of Object.keys(rest)) out.push(`${k}: ${take(k)}`); // 모르는 칸도 빼지 않는다
  const raw = out.join('\n');
  const safe = raw.replace(UNSEEN, '�').replace(SECRET, (_m, a, _v, url) => `${a || url || ''}***`);
  return { what: safe.length > max ? `${safe.slice(0, max)}…` : safe, full: safe === raw && safe.length <= max };
}

function base(p) {
  return p ? path.basename(String(p)) : '';
}

function targetOf(tool, input) {
  input = input || {};
  if (/^(Bash|PowerShell)$/.test(tool)) return redact(input.command);
  if (input.file_path || input.notebook_path) return base(input.file_path || input.notebook_path);
  if (tool === 'Grep' || tool === 'Glob') return input.pattern;
  if (tool === 'Agent' || tool === 'Task') return input.description || input.subagent_type;
  if (tool === 'WebFetch') { try { return new URL(input.url).hostname; } catch { return ''; } }
  if (tool === 'WebSearch') return input.query;
  if (tool === 'Skill') return input.skill;
  // 세션끼리: 메시지는 받는 쪽 표시만, 세션 시작은 제목만(내용은 남기지 않는다)
  if (tool === 'SendMessage' || tool.endsWith('__send_message')) return input.to || input.session_id || '';
  if (tool.endsWith('__start_session')) return input.title || '';
  if (tool.startsWith('mcp__')) return tool.split('__').slice(2).join('__');
  return input.description || '';
}

// 워크트리 경로(…/repo/.claude/worktrees/xxx)는 원래 저장소 이름으로 묶는다.
function projectOf(cwd) {
  if (!cwd) return '';
  const norm = String(cwd).replace(/\\/g, '/');
  const m = norm.match(/([^/]+)\/\.claude\/worktrees\//);
  return m ? m[1] : base(norm.replace(/\/+$/, ''));
}

// 고친 파일이 속한 저장소 이름: 위로 올라가며 .git(폴더나 파일)이 있는 곳을 찾는다. 이름만 돌려주고 경로는 남기지 않는다.
const fs = require('fs');
function repoOf(file, cwd) {
  if (!file) return '';
  let dir = path.dirname(path.resolve(String(cwd || '.'), String(file)));
  for (let i = 0; i < 40; i++) {
    try { if (fs.existsSync(path.join(dir, '.git'))) return projectOf(dir); } catch { return ''; }
    const up = path.dirname(dir);
    if (up === dir) return '';
    dir = up;
  }
  return '';
}

// 명령에 git commit이 있으면 커밋한 저장소 이름. 앞의 cd(또는 Set-Location)나 git -C 경로를 따른다.
function commitRepoOf(command, cwd) {
  const cmd = String(command || '');
  const m = /\bgit\s+(?:-C\s+("[^"]*"|'[^']*'|\S+)\s+)?(?:-c\s+\S+\s+)*commit\b/.exec(cmd);
  if (!m) return '';
  const unq = (s) => s.replace(/^["']|["']$/g, '');
  let dir = String(cwd || '.');
  const before = cmd.slice(0, m.index);
  const cds = [...before.matchAll(/(?:^|[;&|(]\s*)(?:cd|Set-Location|pushd)\s+(?:-LiteralPath\s+|-Path\s+)?("[^"]*"|'[^']*'|[^\s;&|]+)/gi)];
  if (cds.length) dir = path.resolve(dir, unq(cds[cds.length - 1][1]));
  if (m[1]) dir = path.resolve(dir, unq(m[1]));
  return repoOf(path.join(dir, 'x'), dir);
}

function readStdin(cb) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    let e = null;
    try { e = JSON.parse(raw); } catch {}
    cb(e);
  });
}

module.exports = { trim, targetOf, askOf, projectOf, repoOf, commitRepoOf, readStdin };
