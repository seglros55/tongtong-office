// Claude Code 훅(SessionStart, UserPromptSubmit): 사무실 창이 꺼져 있으면 조용히 띄운다.
// 훅 입력은 읽지 않는다(경로나 인자를 세션이 보낸 값으로 만들지 않는다). 출력 없이 항상 0으로 끝난다.
'use strict';
const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
function quit() { process.exit(0); }

process.stdin.on('error', () => {});
process.stdin.resume(); // 들어오는 입력은 받아서 버린다

try {
  const { config } = require('../shared.cjs');
  if (!config.autoLaunch) quit();
  // 사용자가 끈 상태, 또는 ×로 닫은 지 얼마 안 됐으면 쉰다
  let st = {};
  try { st = JSON.parse(fs.readFileSync(config.launchFile.replace(/^~/, os.homedir()), 'utf8').replace(/^\uFEFF/, '')); } catch {} // 메모장 등이 붙인 BOM은 뗀다
  if (st.off) quit();
  if (st.closedAt && Date.now() - st.closedAt < config.autoLaunchPauseMinutes * 60000) quit();
  const exe = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
  if (!fs.existsSync(exe)) quit(); // npm install 전
  // 결재판 파이프에 붙으면 창이 이미 떠 있다
  const sock = net.connect(config.approvalPipe);
  const timer = setTimeout(() => { sock.destroy(); quit(); }, 1500);
  sock.on('connect', () => { clearTimeout(timer); sock.destroy(); quit(); });
  sock.on('error', () => {
    clearTimeout(timer);
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE; // 이 값이 있으면 창 대신 node로 돈다
    spawn(exe, [ROOT, '--auto'], { detached: true, stdio: 'ignore', cwd: ROOT, env }).unref();
    setTimeout(quit, 200);
  });
} catch { quit(); }
