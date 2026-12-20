// Claude Code 훅: 받은 이벤트를 한 줄 JSON으로 로그에 붙인다.
// 화면에 아무것도 출력하지 않고 항상 0으로 끝나서 세션 동작에 영향이 없다.
const fs = require('fs');
const path = require('path');
const { config, logFile } = require('../shared.cjs');
const { trim, targetOf, projectOf, repoOf, commitRepoOf, readStdin } = require('./describe.cjs');

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

const MAX = config.targetMaxChars;

// 할 일 도구: 글자(subject, content)는 남기지 않고 칸 수, 끝난 수, 상태, 번호만.
function todoOf(tool, input) {
  if (tool === 'TodoWrite' && Array.isArray(input.todos)) {
    return { todoAll: input.todos.length, todoDone: input.todos.filter((t) => t && t.status === 'completed').length };
  }
  if (tool === 'TaskCreate') return { todo: 'add' };
  if (tool === 'TaskUpdate' && typeof input.status === 'string') {
    return { todo: input.status.slice(0, 12), todoId: String(input.taskId ?? input.task_id ?? input.id ?? '').slice(0, 12) };
  }
  return {};
}

readStdin((e) => {
  try {
    const tool = e.tool_name || '';
    const rec = {
      t: Date.now(),
      sid: e.session_id,
      proj: projectOf(e.cwd),
      ev: e.hook_event_name,
      tool,
      target: tool ? trim(targetOf(tool, e.tool_input), MAX) : '',
    };
    if (e.agent_id) rec.agent = e.agent_id;
    if (e.agent_type) rec.agentType = e.agent_type;
    if (typeof e.permission_mode === 'string') rec.mode = e.permission_mode.slice(0, 20); // 계획 모드인지(plan)
    if (e.hook_event_name === 'PostToolUse') Object.assign(rec, todoOf(tool, e.tool_input || {})); // 할 일은 수와 상태만
    // 편집 열쇠: 고친 파일의 저장소 이름, 성공한 git commit의 저장소 이름(경로는 남기지 않는다)
    const input = e.tool_input || {};
    if (e.hook_event_name === 'PreToolUse' && EDIT_TOOLS.has(tool)) rec.repo = trim(repoOf(input.file_path || input.notebook_path, e.cwd), MAX);
    if (e.hook_event_name === 'PostToolUse' && /^(Bash|PowerShell)$/.test(tool)) {
      const r = commitRepoOf(input.command, e.cwd);
      if (r) { rec.git = 'commit'; rec.repo = trim(r, MAX); }
    }
    if (e.hook_event_name === 'PreCompact') rec.kind = e.trigger === 'manual' ? 'manual' : 'auto'; // 정리 지시 글은 남기지 않는다
    // 다른 세션이 보낸 메시지로 시작한 차례: 보낸 세션 이름만 남긴다(메시지 글은 남기지 않는다)
    if (e.hook_event_name === 'UserPromptSubmit' && typeof e.prompt === 'string') {
      const m = /^\s*<cross-session-message\b[^>]*\bfrom-name="([^"]*)"/.exec(e.prompt);
      if (m) rec.msgFrom = trim(m[1].trim(), MAX);
    }
    if (e.hook_event_name === 'Notification') {
      rec.kind = e.notification_type || '';
      rec.target = trim(e.message, MAX);
    }
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    try {
      if (fs.statSync(logFile).size > config.maxLogBytes) fs.renameSync(logFile, logFile + '.old');
    } catch {}
    fs.appendFileSync(logFile, JSON.stringify(rec) + '\n');
  } catch {}
  process.exit(0);
});
