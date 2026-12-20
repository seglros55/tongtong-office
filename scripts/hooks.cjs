// ~/.claude/settings.json에 사무실 훅을 넣거나 뺀다. 다른 설정과 훅은 건드리지 않는다.
//   node scripts/hooks.cjs install [--dry] [--no-approval]
//       넣기. --dry면 바꿀 내용만 보여 주고, --no-approval이면 결재판 훅은 빼고 기록 훅만 넣는다.
//   node scripts/hooks.cjs remove  [--dry]   빼기
const fs = require('fs');
const os = require('os');
const path = require('path');

const SETTINGS = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'settings.json');
const { config } = require('../shared.cjs');
const cmd = (file) => `node "${path.resolve(__dirname, '..', 'hook', file).replace(/\\/g, '/')}" ${MARK}`;
const MARK = 'tongtong-office'; // 우리 훅인지 알아보는 표시(명령 끝에 붙인다. 폴더 이름을 바꿔도 찾는다)
const TOOL_EVENTS = ['PreToolUse', 'PostToolUse', 'PostToolUseFailure', 'PermissionRequest'];
const OTHER_EVENTS = ['UserPromptSubmit', 'Notification', 'Stop', 'SubagentStart', 'SubagentStop', 'SessionEnd', 'PreCompact'];

const [mode, dry, noApproval] = [process.argv[2], process.argv.includes('--dry'), process.argv.includes('--no-approval')];
if (!['install', 'remove'].includes(mode)) { console.log('사용법: node scripts/hooks.cjs install|remove [--dry]'); process.exit(1); }

const had = fs.existsSync(SETTINGS);
if (!had && mode === 'remove') { console.log('뺄 것이 없어요.'); process.exit(0); }
const before = had ? fs.readFileSync(SETTINGS, 'utf8') : '';
let s = {};
try { s = JSON.parse(before.replace(/^\uFEFF/, '') || '{}'); } catch {
  console.log(`설정 파일을 읽을 수 없어서 아무것도 바꾸지 않았어요. 글이 깨졌는지 확인해 주세요: ${SETTINGS}`);
  process.exit(1);
}
s.hooks = s.hooks || {};

// 먼저 우리 훅을 모두 뺀다(다시 넣어도 겹치지 않게).
for (const ev of Object.keys(s.hooks)) {
  s.hooks[ev] = s.hooks[ev]
    .map((g) => ({ ...g, hooks: (g.hooks || []).filter((h) => !String(h.command || '').includes(MARK)) }))
    .filter((g) => g.hooks.length);
  if (!s.hooks[ev].length) delete s.hooks[ev];
}

if (mode === 'install') {
  // 기록 훅: 기다리지 않고 뒤에서 돈다.
  const hook = { type: 'command', command: cmd('log-event.cjs'), timeout: 5, async: true };
  // 결재판 훅: 사람의 답을 기다린다. 시간이 지나면 결정 없이 끝난다.
  const approve = { type: 'command', command: cmd('approve.cjs'), timeout: config.approvalSeconds + 5 };
  // 자동 띄우기 훅: 창이 꺼져 있으면 띄운다(SessionStart에는 이것만)
  const launch = { type: 'command', command: cmd('launch.cjs'), timeout: 5, async: true };
  (s.hooks.SessionStart = s.hooks.SessionStart || []).push({ hooks: [launch] });
  for (const ev of [...TOOL_EVENTS, ...OTHER_EVENTS]) {
    const hooks = ev === 'PermissionRequest' && !noApproval ? [hook, approve] : ev === 'UserPromptSubmit' ? [hook, launch] : [hook];
    const group = TOOL_EVENTS.includes(ev) ? { matcher: '*', hooks } : { hooks };
    (s.hooks[ev] = s.hooks[ev] || []).push(group);
  }
}
if (!Object.keys(s.hooks).length) delete s.hooks;

const after = JSON.stringify(s, null, 2) + '\n';
if (after === before) { console.log('바꿀 것이 없어요.'); process.exit(0); }
if (dry) {
  const tmp = path.join(os.tmpdir(), 'tongtong-office-settings.preview.json');
  fs.writeFileSync(tmp, after);
  console.log(tmp);
  process.exit(0);
}
fs.mkdirSync(path.dirname(SETTINGS), { recursive: true });
if (had) fs.writeFileSync(SETTINGS + '.bak-tongtong-office', before);
fs.writeFileSync(SETTINGS, after);
console.log(`${mode === 'install' ? '넣었어요' : '뺐어요'}: ${SETTINGS} ${had ? ' (이전 파일은 settings.json.bak-tongtong-office)' : ''}`);
