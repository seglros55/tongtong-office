// 훅과 화면이 같이 쓰는 설정. 값은 config.json 한 곳에서만 바꾼다.
const fs = require('fs');
const os = require('os');
const path = require('path');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
// 내 설정: ~/.tongtong-office/config.json에 바꿀 칸만 적으면 config.json 위에 덮는다(새 버전을 받아도 안 사라진다)
function merge(to, from) {
  for (const [k, v] of Object.entries(from)) {
    if (k === '__proto__') continue;
    const both = [v, to[k]].every((x) => x && typeof x === 'object' && !Array.isArray(x));
    if (both) merge(to[k], v); else to[k] = v;
  }
}
try {
  const mine = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.tongtong-office', 'config.json'), 'utf8').replace(/^\uFEFF/, ''));
  if (mine && typeof mine === 'object' && !Array.isArray(mine)) merge(config, mine);
} catch (e) { if (e.code !== 'ENOENT') console.error('내 설정 파일을 못 읽었어요. 기본 설정으로 켜요:', e.message); }
const logFile = config.logFile.replace(/^~/, os.homedir());

module.exports = { config, logFile };
