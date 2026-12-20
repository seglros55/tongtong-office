// 내가 쓴 책(시, 수필, 그림일기): 이 컴퓨터의 booksFile에만 둔다. 손님에게는 「보여주기」를 켠 책만 share.cjs가 보낸다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const KINDS = new Set(['poem', 'essay', 'diary']);
const TITLE_MAX = 30;
const PIC = /^[.a-l]{960}$/; // 40×24칸, 점은 빈칸, 글자는 색(app/books.js)

let cfg, demo = false, list = [], broken = false, onChange = () => {};

function file() { return cfg.booksFile.replace(/^~/, os.homedir()); }
function strip(s) { return String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' '); }
function tidy(b) {
  if (!b || typeof b !== 'object' || !KINDS.has(b.kind)) return null;
  const pic = b.kind === 'diary' && PIC.test(b.pic) && /[a-l]/.test(b.pic) ? b.pic : '';
  const text = strip(b.text).slice(0, cfg.bookMaxChars).trimEnd();
  if (!text.trim() && !pic) return null;
  return { id: /^[a-f0-9]{12}$/.test(b.id) ? b.id : crypto.randomBytes(6).toString('hex'), kind: b.kind, title: strip(b.title).replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX) || '제목 없음', text, pic, at: Number(b.at) || Date.now(), show: b.show === true };
}

function load() {
  if (demo) return;
  let raw;
  try { raw = fs.readFileSync(file(), 'utf8'); } catch (err) { broken = err.code !== 'ENOENT'; return; }
  try { const all = JSON.parse(raw); if (!Array.isArray(all)) throw new Error(); list = all.map(tidy).filter(Boolean); }
  catch { try { fs.renameSync(file(), `${file()}.${Date.now()}.bak`); } catch { broken = true; } } // 못 읽는 파일은 덮어쓰지 않고 옆에 남긴다
}
// 쓰다가 꺼져도 예전 책이 남게, 새 파일을 다 쓴 다음 바꿔 끼운다
function write(next) {
  if (broken) return false;
  if (!demo) {
    try { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(`${file()}.new`, JSON.stringify(next, null, 1)); fs.renameSync(`${file()}.new`, file()); } catch { return false; }
  }
  list = next;
  onChange();
  return true;
}

function all() { return list; }
const FAIL = { error: '저장하지 못했어요. 쓰던 글은 그대로 있어요.' };
function save(input) {
  const old = list.find((b) => b.id === (input && input.id));
  const b = tidy({ ...input, id: old ? old.id : '', at: old ? old.at : Date.now(), show: old ? old.show : false });
  if (!b) return { error: '글이나 그림을 조금이라도 남겨 주세요.' };
  if (!old && list.length >= cfg.booksMax) return { error: `책장이 꽉 찼어요. ${cfg.booksMax}권까지 꽂을 수 있어요.` };
  return write(old ? list.map((x) => (x === old ? b : x)) : [...list, b]) ? { id: b.id } : FAIL;
}
function show(id, on) { return write(list.map((b) => (b.id === id ? { ...b, show: Boolean(on) } : b))); }
function remove(id) { return write(list.filter((b) => b.id !== id)); }

// 손님에게: 목록에는 제목만, 글과 그림은 펼친 책만
function shown() { return list.filter((b) => b.show).map(({ id, kind, title, at }) => ({ id, kind, title, at })); }
function page(id) { const b = list.find((x) => x.id === id && x.show); if (!b) return null; const { show: _s, ...rest } = b; return rest; }

function init(options) { cfg = options.config; demo = Boolean(options.demo); onChange = options.onChange; load(); }

module.exports = { init, all, save, show, remove, shown, page };
