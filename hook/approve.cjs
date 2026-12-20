// PermissionRequest 훅: 사무실 창의 결재판에 물어보고, 사람이 누른 답만 세션에 돌려준다.
// 창이 없거나 시간 안에 답이 없거나 「앱에서 볼게요」를 누르면 아무 결정도 하지 않는다.
// 그러면 원래 앱의 확인 창이 그대로 뜬다. 이 훅이 스스로 승인하는 길은 없다.
const net = require('net');
const crypto = require('crypto');
const { config } = require('../shared.cjs');
const { askOf, projectOf, readStdin } = require('./describe.cjs');

let finished = false;
function done(decision) {
  if (finished) return;
  finished = true;
  if (decision === 'allow' || decision === 'deny') {
    const d = decision === 'allow'
      ? { behavior: 'allow' }
      : { behavior: 'deny', message: '사용자가 사무실 결재판에서 반려했어요.' };
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: d } }));
  }
  process.exit(0);
}

readStdin((e) => {
  if (!e || !e.tool_name) return done();
  const req = {
    id: crypto.randomUUID(),
    sid: e.session_id,
    proj: projectOf(e.cwd),
    tool: e.tool_name,
    ...askOf(e.tool_name, e.tool_input, config.approvalMaxChars), // what, full(빠짐없이 보여 주는지)
    sub: Boolean(e.agent_id),
  };
  const sock = net.connect(config.approvalPipe);
  const timer = setTimeout(() => { sock.destroy(); done(); }, config.approvalSeconds * 1000);
  let buf = '';
  sock.setEncoding('utf8');
  sock.on('connect', () => sock.write(JSON.stringify(req) + '\n'));
  sock.on('data', (chunk) => {
    buf += chunk;
    const i = buf.indexOf('\n');
    if (i < 0) return;
    let r = null;
    try { r = JSON.parse(buf.slice(0, i)); } catch {}
    clearTimeout(timer);
    sock.destroy();
    if (!r || r.id !== req.id || (r.decision === 'allow' && !req.full)) return done(); // 다 보여 주지 못한 요청은 허락을 받지 않는다
    done(r.decision);
  });
  sock.on('error', () => done());
  sock.on('close', () => done());
});
