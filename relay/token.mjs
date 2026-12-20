// 방장 열쇠를 만들어 내 컴퓨터(~/.tongtong-office/relay-token)와 중계 서버(HOST_TOKEN)에 같이 넣는다. 값은 화면에 보이지 않는다.
// 다시 실행하면 같은 열쇠를 쓴다. 열쇠를 바꾸려면 파일을 지우고 실행한다.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const file = join(homedir(), '.tongtong-office', 'relay-token');
if (!existsSync(file)) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, randomBytes(36).toString('base64url'), { mode: 0o600 }); }
const r = spawnSync(process.execPath, [join(here, 'node_modules/wrangler/bin/wrangler.js'), 'secret', 'put', 'HOST_TOKEN'], { cwd: here, input: readFileSync(file, 'utf8').trim(), stdio: ['pipe', 'inherit', 'inherit'] });
console.log(r.status === 0 ? '방장 열쇠를 넣었어요.' : '넣지 못했어요. 위 글을 확인해 주세요.');
process.exit(r.status ?? 1);
