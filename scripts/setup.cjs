// 처음 한 번: 필요한 파일 받기, 창 프로그램 확인, 바탕화면 바로가기, Claude Code와 잇기.
//   npm run setup                  모두
//   npm run setup -- --no-hooks    Claude Code 설정은 건드리지 않기(구경만)
//   npm run setup -- --no-shortcut 바탕화면 바로가기 빼기
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const has = (a) => process.argv.includes(a);
const say = (t) => console.log(`\n▶ ${t}`);
function run(cmd, args, shell) {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: Boolean(shell) });
  return r.status === 0;
}
function stop(t) { console.log(`\n멈췄어요: ${t}`); process.exit(1); }

if (process.platform !== 'win32') stop('지금은 윈도우에서만 돼요.');
if (+process.versions.node.split('.')[0] < 20) stop(`Node.js 20 이상이 필요해요(지금 ${process.versions.node}). https://nodejs.org`);

say('필요한 파일을 받아요');
if (!run('npm install --no-fund --no-audit', [], true)) stop('파일을 받지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.');

// npm 설정에 따라 창 프로그램(Electron)이 안 받아질 때가 있어서 직접 받는다
const exe = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
if (!fs.existsSync(exe)) {
  say('창 프로그램을 받아요');
  if (!run(process.execPath, [path.join(ROOT, 'node_modules', 'electron', 'install.js')]) || !fs.existsSync(exe)) stop('창 프로그램(Electron)을 받지 못했어요. 다시 실행해 주세요.');
}

if (!has('--no-shortcut')) {
  say('바탕화면 바로가기를 만들어요');
  if (!run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'make-shortcut.ps1')])) console.log('바로가기는 못 만들었어요. npm start로 열 수 있어요.');
}
if (!has('--no-hooks')) {
  say('Claude Code와 이어요');
  if (!run(process.execPath, [path.join(__dirname, 'hooks.cjs'), 'install'])) stop('Claude Code 설정에 넣지 못했어요.');
}
console.log(`\n다 됐어요! ${has('--no-hooks') ? 'npm run demo로 구경해 보세요.' : 'npm start로 사무실을 열고, Claude Code를 새로 시작하면 직원이 출근해요.'}`);
