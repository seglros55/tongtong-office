// 손님 화면을 app/에서 public/으로 복사한다. 화면 코드는 app/ 한 곳에서만 고친다.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs';
const from = new URL('../app/', import.meta.url), to = new URL('./public/', import.meta.url);
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
const files = ['room.js', 'petcare.js', 'fishing.js', 'arcade.js', 'books.js', 'fortune.js', 'wear.js', 'toy.js', 'drink.js', 'toss.js', 'like.js', 'library.js', 'walk.js', 'catart.js', 'fun.js', 'guestvs.js', 'guestplay.js', 'guest.js'];
for (const f of files) copyFileSync(new URL(f, from), new URL(f, to));
// src/index.js는 목록에 있는 파일만 준다. 새 파일을 빠뜨리면 여기서 멈춘다
const relay = readFileSync(new URL('./src/index.js', import.meta.url), 'utf8');
for (const f of files) if (!relay.includes(`'/${f}'`)) throw new Error(`src/index.js의 PAGES에 /${f}가 없어요`);
const html = readFileSync(new URL('guest.html', from), 'utf8');
// 화면 판 번호: 열려 있던 손님 화면이 새 판을 알아보고 새로고침한다(guest.js의 freshPage)
const build = createHash('sha256').update(html + files.map((f) => readFileSync(new URL(f, from), 'utf8')).join('')).digest('hex').slice(0, 12);
const out = html.replace('<html lang="ko">', `<html lang="ko" data-relay="1" data-build="${build}">`);
if (out === html) throw new Error('guest.html에서 <html lang="ko">를 못 찾았어요');
writeFileSync(new URL('index.html', to), out);
