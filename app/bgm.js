// 배경음: 판(LP) 네 장을 코드로 만들어 튼다(소리 파일 없음). 위쪽 띠의 소리 단추로 켜고 끄고, 방의 LP 플레이어를 누르면 판이 바뀐다.
// 곡마다 들머리, 주제, 즉흥, 다시 주제, 맺음이 있고 2분쯤 뒤 끝나면 다음 판으로 저절로 넘어간다.
// 악기는 모두 band.ch(악기별 줄: 좌우 자리와 울림)에 꽂는다. 음 높이는 MIDI 번호, 때는 박.
'use strict';

const BGM_AHEAD = 3; // 몇 초 앞까지 미리 잡아 둘지(창을 내려 두면 타이머가 1초에 한 번만 돈다)
const BGM_GAP = 2.5; // 판과 판 사이 쉬는 때(초)
const SW = 2 / 3; // 스윙: 엇박은 반이 아니라 셋 중 둘째 뒤에 온다
const bgmHz = (m) => 440 * 2 ** ((m - 69) / 12);
const bgmPick = (list, rand) => list[Math.floor(rand() * list.length)];

// ---- 무대: 악기별 줄 [크기, 좌우, 울림] ----
const BGM_STAGE = {
  bass: [0.95, 0, 0.05], keys: [0.8, -0.3, 0.22], guitar: [0.8, 0.3, 0.2], lead: [0.9, 0.12, 0.35], vibes: [0.8, 0.35, 0.4],
  pad: [0.7, 0, 0.5], drum: [0.8, -0.08, 0.12], high: [0.7, 0.28, 0.2],
};
function bgmBand(ctx, vol) {
  const out = ctx.createGain(), level = ctx.createGain(), press = ctx.createDynamicsCompressor(), soft = ctx.createBiquadFilter(), room = ctx.createConvolver(), ch = {};
  out.gain.value = vol;
  press.threshold.value = -16; press.ratio.value = 3; press.attack.value = 0.01; press.release.value = 0.2; // 소리가 겹쳐도 튀지 않게
  soft.type = 'lowpass'; soft.frequency.value = 9000;
  // 작은 홀의 울림: 2초 동안 잦아드는 잡음, 뒤로 갈수록 둥글게
  const n = Math.floor(ctx.sampleRate * 2), ir = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0, y = 0; i < n; i++) { const k = i / n; y += (Math.random() * 2 - 1 - y) * (0.6 - 0.5 * k); d[i] = y * (1 - k) ** 3; }
  }
  room.buffer = ir;
  room.connect(press); press.connect(soft).connect(level).connect(out).connect(ctx.destination);
  for (const [name, [gain, pan, wet]] of Object.entries(BGM_STAGE)) {
    const g = ctx.createGain(), p = ctx.createStereoPanner(), w = ctx.createGain();
    g.gain.value = gain; p.pan.value = pan; w.gain.value = wet;
    g.connect(p).connect(press); g.connect(w).connect(room);
    ch[name] = g;
  }
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return { ctx, out, level, ch, noise, strings: new Map() };
}

// ---- 악기 ----
// 퉁겨서 잦아드는 소리
function bgmNote(b, to, type, hz, at, len, vol, attack = 0.006) {
  const o = b.ctx.createOscillator(), g = b.ctx.createGain();
  o.type = type; o.frequency.value = hz;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(b.ch[to]);
  o.start(at); o.stop(at + len + 0.02);
  return o;
}
// 전기 피아노: 칠 때 반짝이고 금세 둥글어진다
function epiano(b, m, at, len, vol, to = 'keys') {
  const hz = bgmHz(m), o = bgmNote(b, to, 'sine', hz, at, len + 0.25, vol);
  const mod = b.ctx.createOscillator(), depth = b.ctx.createGain();
  mod.frequency.value = hz; depth.gain.setValueAtTime(hz * 1.4, at); depth.gain.exponentialRampToValueAtTime(hz * 0.15, at + 0.5);
  mod.connect(depth).connect(o.frequency); mod.start(at); mod.stop(at + len + 0.3);
  bgmNote(b, to, 'sine', hz * 4, at, 0.16, vol * 0.18);
}
// 비브라폰과 오르골: 맑게 울리고 오래 남는다
function vibes(b, m, at, len, vol) {
  const hz = bgmHz(m);
  bgmNote(b, 'vibes', 'sine', hz, at, len + 0.9, vol);
  bgmNote(b, 'vibes', 'sine', hz * 4, at, 0.35, vol * 0.25);
}
function musicBox(b, m, at, len, vol) {
  const hz = bgmHz(m);
  bgmNote(b, 'vibes', 'sine', hz, at, len + 1, vol, 0.003);
  bgmNote(b, 'vibes', 'sine', hz * 3, at, 0.5, vol * 0.2, 0.003);
  bgmNote(b, 'vibes', 'sine', hz * 5.4, at, 0.12, vol * 0.12, 0.003);
}
// 길게 부는 소리: 살짝 떨린다. kind는 [물결 모양, 깎는 높이, 떨림]
const WIND = { flute: ['sine', 4000, 0.005], clarinet: ['square', 1500, 0.004], sax: ['sawtooth', 1300, 0.006] };
function wind(b, kind, m, at, len, vol) {
  const [type, cut, shake] = WIND[kind], hz = bgmHz(m), { ctx } = b;
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), v = ctx.createOscillator(), d = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(hz * 0.985, at); o.frequency.linearRampToValueAtTime(hz, at + 0.06); // 살짝 밀어 올린다
  v.frequency.value = 5.2; d.gain.setValueAtTime(0, at); d.gain.linearRampToValueAtTime(hz * shake, at + 0.35);
  f.type = 'lowpass'; f.frequency.value = cut;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.05); g.gain.setValueAtTime(vol, at + Math.max(0.06, len * 0.7)); g.gain.linearRampToValueAtTime(0, at + len + 0.12);
  v.connect(d).connect(o.frequency); o.connect(f).connect(g).connect(b.ch.lead);
  for (const x of [o, v]) { x.start(at); x.stop(at + len + 0.15); }
  if (kind === 'flute') { bgmHit(b, 'lead', 'bandpass', 2600, at, len * 0.6, vol * 0.07, 0.04); bgmNote(b, 'lead', 'sine', hz * 2, at, len + 0.1, vol * 0.12, 0.05); } // 숨소리
}
// 현악: 조금씩 어긋난 톱니 둘을 둥글게 깎아 천천히 부풀린다
function strings(b, notes, at, len, vol) {
  const f = b.ctx.createBiquadFilter(), g = b.ctx.createGain();
  f.type = 'lowpass'; f.frequency.setValueAtTime(500, at); f.frequency.linearRampToValueAtTime(1500, at + len * 0.6);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + Math.min(0.5, len * 0.4)); g.gain.setValueAtTime(vol, at + len * 0.85); g.gain.linearRampToValueAtTime(0, at + len + 0.5);
  f.connect(g).connect(b.ch.pad);
  for (const m of notes) for (const off of [-7, 7]) {
    const o = b.ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = bgmHz(m); o.detune.value = off;
    o.connect(f); o.start(at); o.stop(at + len + 0.52);
  }
}
// 줄 퉁기기(기타, 콘트라베이스): 짧은 잡음을 줄 길이만큼 돌리며 깎으면 진짜 줄처럼 울린다. 음마다 한 번만 만든다
function pluck(b, to, m, at, len, vol, soft) {
  const sr = b.ctx.sampleRate, hz = bgmHz(m), N = Math.max(2, Math.round(sr / hz - 0.5)), key = `${m}-${soft}`;
  if (!b.strings.has(key)) {
    const n = Math.floor(sr * 1.8), buf = b.ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    let y = 0, peak = 0;
    for (let i = 0; i <= N; i++) { y += (Math.random() * 2 - 1 - y) * soft; d[i] = y; }
    const mean = d.slice(0, N + 1).reduce((p, q) => p + q, 0) / (N + 1);
    for (let i = 0; i <= N; i++) { d[i] -= mean; peak = Math.max(peak, Math.abs(d[i])); }
    for (let i = 0; i <= N; i++) d[i] /= peak;
    const keep = 0.001 ** (1 / (hz * (m < 55 ? 2.6 : 2))); // 2초쯤에 걸쳐 잦아든다
    for (let i = N + 1; i < n; i++) d[i] = (d[i - N] + d[i - N - 1]) * 0.5 * keep;
    b.strings.set(key, buf);
  }
  const s = b.ctx.createBufferSource(), g = b.ctx.createGain();
  s.buffer = b.strings.get(key); s.playbackRate.value = hz / (sr / (N + 0.5));
  g.gain.setValueAtTime(vol, at); g.gain.setValueAtTime(vol, at + len); g.gain.exponentialRampToValueAtTime(0.0001, at + len + 0.12);
  s.connect(g).connect(b.ch[to]); s.start(at); s.stop(at + len + 0.14);
}
function bass(b, m, at, len, vol) {
  pluck(b, 'bass', m, at, len, vol * 0.75, 0.16);
  bgmNote(b, 'bass', 'sine', bgmHz(m), at, len + 0.1, vol * 0.5, 0.012);
}
// 북과 방울: 잡음을 걸러 쓴다
function bgmHit(b, to, type, cut, at, len, vol, attack = 0.002) {
  const s = b.ctx.createBufferSource(), f = b.ctx.createBiquadFilter(), g = b.ctx.createGain();
  s.buffer = b.noise; s.loop = true; f.type = type; f.frequency.value = cut;
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(len, attack + 0.02));
  s.connect(f).connect(g).connect(b.ch[to]);
  s.start(at, (at * 0.37) % 0.9); s.stop(at + Math.max(len, attack + 0.02) + 0.02);
}
function kick(b, at, vol) { const o = bgmNote(b, 'drum', 'sine', 110, at, 0.22, vol); o.frequency.exponentialRampToValueAtTime(45, at + 0.09); }
const brush = (b, at, vol) => { bgmHit(b, 'drum', 'bandpass', 2200, at, 0.16, vol, 0.012); };
const ride = (b, at, vol) => { bgmHit(b, 'high', 'highpass', 6500, at, 0.3, vol); bgmNote(b, 'high', 'triangle', 5200, at, 0.12, vol * 0.1); };
const hat = (b, at, vol) => bgmHit(b, 'high', 'highpass', 7500, at, 0.045, vol);
const rim = (b, at, vol) => { bgmNote(b, 'drum', 'triangle', 1700, at, 0.04, vol, 0.001); bgmNote(b, 'drum', 'triangle', 820, at, 0.05, vol * 0.7, 0.001); };
const bells = (b, at, vol) => { for (const hz of [5100, 6300, 7900]) bgmNote(b, 'high', 'sine', hz, at, 0.14, vol * 0.4, 0.002); bgmHit(b, 'high', 'highpass', 8000, at, 0.07, vol); }; // 썰매 방울
const swell = (b, at, len, vol) => bgmHit(b, 'high', 'highpass', 5000, at, len * 1.4, vol, len); // 다음 대목으로 부풀어 오르는 심벌
function crackle(b, at) { for (let i = 0; i < 9; i++) bgmHit(b, 'high', 'bandpass', 3000 + i * 300, at + (i * i * 0.013) % 0.9, 0.012, 0.05 + (i % 3) * 0.03); } // 바늘 내려놓는 소리

// 정해 둔 가락 한 마디: [때, 음, 길이]
function bgmTheme(line, at, beat, f) { for (const [t, m, len] of line) f(m, at + t * beat, len * beat); }
// 즉흥 가락: 화음 음 가운데 바로 앞 음과 가까운 것을 고른다
let bgmLead = 79;
function bgmSolo(keys, beats, at, beat, rand, long, f) {
  const tones = [...keys, ...keys.map((m) => m + 12), ...keys.map((m) => m + 24)].filter((m) => m >= 70 && m <= 87);
  beats.forEach((t, i) => {
    const last = i === beats.length - 1;
    const to = bgmPick(tones.filter((m) => m !== bgmLead).sort((x, y) => Math.abs(x - bgmLead) - Math.abs(y - bgmLead)).slice(0, 4), rand);
    const slide = !last && t % 1 !== 0 && rand() < 0.35; // 엇박에서는 가끔 반음 아래에서 미끄러져 든다
    f(slide ? to - 1 : to, at + t * beat, beat * (last ? long * 2 : long), slide);
    bgmLead = to;
  });
}
// 가락 바로 아래의 화음 음(둘이 나란히 부를 때)
function bgmUnder(m, keys) {
  for (let d = 3; d < 12; d++) if (keys.some((k) => (m - d - k) % 12 === 0)) return m - d;
  return m - 12;
}
// 맺음: 화음을 훑어 올리고 길게 남긴다
function bgmEnd(b, root, keys, at) {
  bass(b, root, at, 1.6, 0.5); kick(b, at, 0.3); ride(b, at, 0.12);
  strings(b, keys, at, 2.6, 0.05);
  [...keys, ...keys.map((m) => m + 12)].forEach((m, i) => epiano(b, m, at + i * 0.055, 2.6, 0.1));
  vibes(b, keys[3] + 24, at + 0.5, 2, 0.1);
}

// ---- 경쾌한 재즈 ----
const JAZZ_BEAT = 60 / 132;
// 화음: [베이스 밑음, 3음까지, 5음까지, 건반 음들]
const JAZZ_CHORD = {
  Dm9: [38, 3, 7, [53, 57, 60, 64]], G13: [43, 4, 7, [53, 57, 59, 64]], CM9: [36, 4, 7, [52, 55, 59, 62]], C9: [36, 4, 7, [52, 58, 62, 64]],
  A7b9: [45, 4, 7, [55, 58, 61, 64]], Em7: [40, 3, 7, [55, 59, 62, 67]], FM9: [41, 4, 7, [57, 60, 64, 67]], Fsdim: [42, 3, 6, [57, 60, 63, 66]], C69: [36, 4, 7, [52, 57, 62, 67]],
};
const JAZZ = ['C69', 'A7b9', 'Dm9', 'G13', 'CM9', 'A7b9', 'Dm9', 'G13', 'C69', 'C9', 'FM9', 'Fsdim', 'Em7', 'A7b9', 'Dm9', 'G13'];
const JAZZ_HEAD = [
  [[0, 79, 0.6], [SW, 81, 0.3], [1, 79, 0.6], [2, 76, 1.2]], [[1, 76, 0.6], [1 + SW, 79, 0.3], [2, 82, 1.4]],
  [[0, 81, 0.6], [SW, 77, 0.3], [1, 74, 1], [2 + SW, 76, 0.3], [3, 77, 0.8]], [[0, 79, 0.6], [SW, 76, 0.3], [1, 74, 0.8], [2, 71, 1.5]],
  [[0, 79, 0.6], [SW, 81, 0.3], [1, 79, 0.6], [2, 76, 1.2]], [[1, 76, 0.6], [1 + SW, 79, 0.3], [2, 82, 1.4]],
  [[0, 84, 0.6], [SW, 81, 0.3], [1, 77, 1], [2 + SW, 74, 0.3], [3, 76, 0.8]], [[0, 77, 0.6], [SW, 74, 0.3], [1, 71, 1], [3, 74, 0.6], [3 + SW, 76, 0.3]],
  [[0, 79, 1.5], [2, 76, 0.6], [2 + SW, 79, 1]], [[0, 82, 1.5], [2, 79, 0.6], [2 + SW, 76, 1]],
  [[0, 81, 0.6], [SW, 84, 0.3], [1, 81, 0.8], [2, 79, 0.6], [2 + SW, 77, 1]], [[0, 81, 0.6], [SW, 78, 0.3], [1, 75, 1], [2 + SW, 78, 0.3], [3, 81, 0.8]],
  [[0, 79, 0.6], [SW, 83, 0.3], [1, 79, 0.6], [2, 76, 1.2]], [[0, 79, 0.6], [SW, 76, 0.3], [1, 73, 1], [3, 76, 0.6]],
  [[0, 77, 0.6], [SW, 81, 0.3], [1, 77, 0.6], [2, 74, 0.6], [2 + SW, 71, 0.8]], [[0, 74, 0.6], [SW, 76, 0.3], [1, 79, 1.5]],
];
const JAZZ_COMPS = [[0, 1 + SW], [SW, 2, 3 + SW], [0, 1 + SW, 3], [1, 1 + SW, 3], [SW, 2 + SW]]; // 건반이 화음을 짧게 짚는 때
const JAZZ_LICKS = [[0, SW, 1, 2 + SW], [SW, 1, 1 + SW, 2], [0, 1 + SW, 2, 2 + SW, 3], [1, 1 + SW, 2 + SW], [0, SW, 1, 1 + SW, 2, 3 + SW]];
// 들머리 4마디, 비브라폰 주제 16, 클라리넷 즉흥 16, 다 같이 주제 16, 맺음
function jazzBar(b, bar, at, rand) {
  if (bar === 52) return bgmEnd(b, 36, JAZZ_CHORD.C69[3], at);
  const n = bar < 4 ? 12 + bar : (bar - 4) % 16, part = bar < 4 ? 0 : 1 + Math.floor((bar - 4) / 16), when = (t) => at + t * JAZZ_BEAT;
  const [root, third, fifth, keys] = JAZZ_CHORD[JAZZ[n]], next = JAZZ_CHORD[JAZZ[(n + 1) % 16]][0], mid = rand() < 0.5 ? [third, fifth] : [fifth, third];
  // 걸어가는 베이스: 밑음, 화음 음 둘, 다음 밑음 바로 옆 음
  [root, root + mid[0], root + mid[1], next + (rand() < 0.5 ? 1 : -1)].forEach((m, i) => bass(b, m, when(i), JAZZ_BEAT * 0.95, 0.5));
  for (const t of bgmPick(JAZZ_COMPS, rand)) for (const m of keys) epiano(b, m, when(t), JAZZ_BEAT * 0.5, part === 2 ? 0.06 : 0.075);
  for (const [t, v] of [[0, 0.7], [1, 1], [1 + SW, 0.6], [2, 0.7], [3, 1], [3 + SW, 0.6]]) ride(b, when(t), v * 0.1);
  for (const t of [1, 3]) { hat(b, when(t), 0.12); brush(b, when(t), 0.16); }
  if (part > 0) for (const t of [0, 2]) kick(b, when(t), 0.12);
  if (part >= 2) strings(b, keys.slice(1).map((m) => m + (part === 3 ? 12 : 0)), at, JAZZ_BEAT * 4, part === 3 ? 0.035 : 0.04);
  if (n % 8 === 7) { for (const [i, t] of [2, 2 + SW, 3, 3 + SW].entries()) brush(b, when(t), 0.12 + i * 0.04); if (part < 3) swell(b, when(2), JAZZ_BEAT * 2, 0.07); }
  if (part === 1) bgmTheme(JAZZ_HEAD[n], at, JAZZ_BEAT, (m, t, len) => vibes(b, m, t, len, 0.2));
  if (part === 2 && n % 4 !== 3) bgmSolo(keys, bgmPick(JAZZ_LICKS, rand), at, JAZZ_BEAT, rand, 0.7, (m, t, len, slide) => wind(b, 'clarinet', m - 12, t, len, slide ? 0.07 : 0.1));
  if (part === 2 && n % 4 === 3) bgmSolo(keys, [SW, 1, 1 + SW, 2 + SW], at, JAZZ_BEAT, rand, 0.6, (m, t, len) => vibes(b, m, t, len, 0.12)); // 쉬는 마디는 비브라폰이 받는다
  if (part === 3) bgmTheme(JAZZ_HEAD[n], at, JAZZ_BEAT, (m, t, len) => { vibes(b, m, t, len, 0.18); wind(b, 'clarinet', bgmUnder(m, keys), t, len, 0.06); epiano(b, m - 12, t, len, 0.07); });
}

// ---- 캐럴: 「징글벨」과 「아름답게 장식하세」(둘 다 저작권이 끝난 옛 노래). 한 줄이 한 마디, [음, 박] ----
const CAROL_BEAT = 60 / 126;
const J1 = [[[76, 1], [76, 1], [76, 2]], [[76, 1], [76, 1], [76, 2]], [[76, 1], [79, 1], [72, 1.5], [74, 0.5]], [[76, 4]], [[77, 1], [77, 1], [77, 1.5], [77, 0.5]], [[77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5]]];
const D1 = [[[79, 1.5], [77, 0.5], [76, 1], [74, 1]], [[72, 1], [74, 1], [76, 1], [72, 1]], [[74, 0.5], [76, 0.5], [77, 0.5], [74, 0.5], [76, 1.5], [74, 0.5]], [[72, 1], [71, 1], [72, 2]]];
const CAROL = [...J1, [[76, 1], [74, 1], [74, 1], [76, 1]], [[74, 2], [79, 2]], ...J1, [[79, 1], [79, 1], [77, 1], [74, 1]], [[72, 4]],
  ...D1, ...D1, [[74, 1.5], [76, 0.5], [77, 1], [74, 1]], [[76, 1.5], [77, 0.5], [79, 1], [74, 1]], [[76, 0.5], [78, 0.5], [79, 1], [81, 0.5], [83, 0.5], [84, 1]], [[83, 1], [81, 1], [79, 2]],
  D1[0], D1[1], [[81, 0.5], [81, 0.5], [81, 0.5], [81, 0.5], [79, 1.5], [77, 0.5]], [[76, 1], [74, 1], [72, 2]]];
const CAROL_CHORDS = 'CCCCFCDGCCCCFCGC' + 'CCGCCCGCGCGGCCFC';
const CAROL_TRIAD = { C: [36, 60, 64, 67], F: [41, 60, 65, 69], G: [43, 59, 62, 67], D: [38, 57, 62, 66] };
// 방울 2마디, 오르골로 한 바퀴, 현악과 북까지 다 같이 한 바퀴, 맺음
function carolBar(b, bar, at, rand) {
  const when = (t) => at + t * CAROL_BEAT;
  if (bar === 66) return bgmEnd(b, 36, [60, 64, 67, 72], at);
  for (let i = 0; i < 8; i++) bells(b, when(i * 0.5), i % 2 ? 0.03 : 0.07);
  if (bar < 2) return [60, 64, 67, 72, 76, 72, 67, 64].forEach((m, i) => musicBox(b, m + 12, when(i * 0.5), 0.3, 0.09));
  const n = (bar - 2) % 32, full = bar >= 34, [root, ...tri] = CAROL_TRIAD[CAROL_CHORDS[n]], deck = n >= 16;
  let t = 0;
  for (const [m, len] of CAROL[n]) {
    musicBox(b, m + 12, when(t), len * CAROL_BEAT, 0.16);
    if (full) { wind(b, deck ? 'clarinet' : 'flute', m, when(t), len * CAROL_BEAT * 0.9, deck ? 0.07 : 0.15); musicBox(b, bgmUnder(m, tri) + 12, when(t), len * CAROL_BEAT, 0.07); }
    else epiano(b, m, when(t), len * CAROL_BEAT, 0.1, 'lead');
    t += len;
  }
  for (const k of [0, 2]) { bass(b, k ? root + (root > 40 ? -5 : 7) : root, when(k), CAROL_BEAT * 1.5, 0.45); if (full) kick(b, when(k), 0.22); }
  for (const k of [1, 3]) { for (const m of tri) epiano(b, m, when(k), CAROL_BEAT * 0.5, 0.06); if (full || deck) brush(b, when(k), full ? 0.2 : 0.1); }
  if (full || deck) strings(b, full ? [...tri, tri[0] + 12] : tri, at, CAROL_BEAT * 4, full ? 0.04 : 0.03);
  if (!full) [tri[0], tri[2], tri[1], tri[2]].forEach((m, i) => pluck(b, 'guitar', m, when(i + 0.5), CAROL_BEAT * 0.5, 0.12, 0.5));
  if (n % 16 === 15) swell(b, when(2), CAROL_BEAT * 2, 0.07);
}

// ---- 살랑살랑 보사노바 ----
const BOSSA_BEAT = 60 / 124;
const BOSSA = [[45, [55, 60, 64, 71]], [38, [54, 60, 64, 69]], [43, [54, 59, 62, 69]], [36, [52, 59, 62, 67]], [42, [52, 57, 60, 64]], [47, [51, 57, 60, 66]], [40, [55, 59, 62, 66]], [40, [56, 59, 62, 65]]];
const BOSSA_HEAD = [
  [[0, 83, 1.4], [1.5, 81, 0.5], [2, 79, 1], [3, 76, 1]], [[0, 78, 2.3], [2.5, 76, 0.5], [3, 74, 1]], [[0, 81, 1.4], [1.5, 79, 0.5], [2, 78, 1], [3, 74, 1]], [[0, 76, 3]],
  [[0, 81, 1.4], [1.5, 78, 0.5], [2, 76, 1], [3, 72, 1]], [[0, 75, 2.3], [2.5, 78, 0.5], [3, 81, 1]], [[0, 79, 1.4], [1.5, 78, 0.5], [2, 76, 2]], [[1, 77, 0.5], [1.5, 76, 0.5], [2, 74, 0.5], [2.5, 71, 1.5]],
];
// 기타 들머리 4마디, 플루트 주제 16, 비브라폰 즉흥 16, 플루트와 현악 16, 맺음
function bossaBar(b, bar, at, rand) {
  if (bar === 52) return bgmEnd(b, 43, [54, 59, 62, 69], at);
  const n = bar < 4 ? bar + 4 : (bar - 4) % 8, part = bar < 4 ? 0 : 1 + Math.floor((bar - 4) / 16), when = (t) => at + t * BOSSA_BEAT, [root, keys] = BOSSA[n];
  for (const t of bar % 2 ? [0.5, 1.5, 3] : [0, 1, 2.5, 3.5]) keys.forEach((m, i) => pluck(b, 'guitar', m, when(t) + i * 0.008, BOSSA_BEAT * 0.8, 0.2, 0.55));
  for (let i = 0; i < 8; i++) hat(b, when(i * 0.5), i % 2 ? 0.05 : 0.09);
  if (part === 0 && bar < 2) return;
  for (const [t, m, v] of [[0, root, 0.5], [1.5, root + (root > 42 ? -5 : 7), 0.35], [2, root + (root > 42 ? -5 : 7), 0.5], [3.5, root, 0.35]]) { bass(b, m, when(t), BOSSA_BEAT * (v > 0.4 ? 1.3 : 0.45), v); kick(b, when(t), v * 0.35); }
  for (const t of bar % 2 ? [1, 2.5] : [0, 1.5, 3]) rim(b, when(t), 0.13); // 손북 가락
  if (part === 0) return;
  if (part > 1) { strings(b, keys.slice(1), at, BOSSA_BEAT * 4, 0.04); if (bar % 2 === 0) epiano(b, keys[3] + 12, when(2.5), 0.6, 0.05); }
  if ((bar - 4) % 16 === 15) swell(b, when(2), BOSSA_BEAT * 2, 0.06);
  if (part === 2) { if (n % 4 < 3) bgmSolo(keys, bgmPick([[0, 1.5, 2.5], [0.5, 1, 2, 3.5], [1, 2.5], [0, 0.5, 1.5, 3]], rand), at, BOSSA_BEAT, rand, 0.9, (m, t, len) => vibes(b, m, t, len, 0.18)); return; }
  bgmTheme(BOSSA_HEAD[n], at, BOSSA_BEAT, (m, t, len) => { wind(b, 'flute', m, t, len, 0.17); if (part === 3) vibes(b, bgmUnder(m, keys), t, len, 0.1); });
}

// ---- 느긋한 밤 ----
const NIGHT_BEAT = 60 / 68;
const NIGHT = [[41, [57, 60, 64, 67]], [40, [55, 59, 62, 67]], [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [45, [55, 60, 64, 67]], [38, [53, 57, 60, 65]], [43, [53, 57, 59, 64]]];
const NIGHT_HEAD = [
  [[0.5, 76, 0.5], [1, 79, 1], [2, 84, 2]], [[0, 83, 1.5], [1.5, 79, 0.5], [2, 74, 2]], [[0.5, 77, 0.5], [1, 81, 1], [2, 76, 2]], [[0, 77, 1], [1, 76, 1], [2, 71, 2]],
  [[0.5, 72, 0.5], [1, 76, 1], [2, 83, 1.5], [3.5, 79, 0.5]], [[0, 79, 1.5], [1.5, 76, 0.5], [2, 72, 2]], [[0, 74, 1], [1, 77, 1], [2, 81, 2]], [[0, 79, 1], [1, 77, 0.5], [1.5, 74, 0.5], [2, 76, 2]],
];
// 건반 들머리 2마디, 색소폰 주제 8, 건반 즉흥 8, 색소폰과 현악 8, 비브라폰으로 내려놓기 8, 맺음
function nightBar(b, bar, at, rand) {
  if (bar === 34) return bgmEnd(b, 36, [52, 55, 59, 62], at);
  const n = bar < 2 ? 6 + bar : (bar - 2) % 8, part = bar < 2 ? 0 : 1 + Math.floor((bar - 2) / 8), when = (t) => at + t * NIGHT_BEAT, [root, keys] = NIGHT[n];
  keys.forEach((m, i) => epiano(b, m, when(0) + i * 0.035, NIGHT_BEAT * 2.2, 0.1)); // 손가락으로 훑듯이
  for (const m of keys.slice(1)) epiano(b, m, when(2.5), NIGHT_BEAT * 1.2, 0.07);
  if (part === 0) return;
  bass(b, root, when(0), NIGHT_BEAT * 1.9, 0.5); bass(b, root + (root > 42 ? -5 : 7), when(2.5), NIGHT_BEAT * 0.9, 0.36); bass(b, NIGHT[(n + 1) % 8][0] + 1, when(3.5), NIGHT_BEAT * 0.4, 0.25);
  kick(b, when(0), 0.2); kick(b, when(2.5), 0.14);
  for (const t of [1, 3]) brush(b, when(t), 0.16);
  for (let i = 0; i < 4; i++) { hat(b, when(i), 0.05); hat(b, when(i + SW), 0.03); }
  strings(b, part === 3 ? [...keys.slice(1), keys[1] + 12] : keys.slice(1), at, NIGHT_BEAT * 4, part === 1 ? 0.025 : 0.04);
  if (n === 7) swell(b, when(2), NIGHT_BEAT * 2, 0.05);
  if (part === 2) return bgmSolo(keys, bgmPick([[0.5, 1.5, 3], [1, 1 + SW, 2], [0, 1.5, 2, 3.5]], rand), at, NIGHT_BEAT, rand, 1.2, (m, t, len) => epiano(b, m, t, len, 0.16, 'lead'));
  bgmTheme(NIGHT_HEAD[n], at, NIGHT_BEAT, (m, t, len) => {
    if (part === 4) return vibes(b, m, t, len, 0.17);
    wind(b, 'sax', m - 12, t, len, 0.12);
    if (part === 3) vibes(b, m, t, len, 0.07);
  });
}

// ---- 판 ---- color는 판 가운데 종이 색, bars는 맺음까지의 마디 수
const RECORDS = [
  { name: '경쾌한 재즈', color: 'bad', len: JAZZ_BEAT * 4, bars: 53, gain: 1.2, play: jazzBar },
  { name: '크리스마스 캐럴', color: 'plant', len: CAROL_BEAT * 4, bars: 67, gain: 1.3, play: carolBar },
  { name: '살랑살랑 보사노바', color: 'hand', len: BOSSA_BEAT * 4, bars: 53, gain: 1.05, play: bossaBar },
  { name: '느긋한 밤', color: 'pinDesk', len: NIGHT_BEAT * 4, bars: 35, gain: 1.7, play: nightBar },
];
// 한 마디를 잡아 두고 다음 마디까지의 초를 돌려준다. 판의 마지막 마디면 여운과 쉬는 때까지
function recordBar(b, r, bar, at, rand) {
  b.level.gain.setValueAtTime(r.gain, at); // 판마다 크기를 비슷하게
  if (bar === 0) crackle(b, at);
  r.play(b, bar, at, rand);
  return bar === r.bars - 1 ? 3.5 + BGM_GAP : r.len;
}
let recordNo = Math.max(0, RECORDS.findIndex((r) => r.name === localStorage.getItem('record'))); // 지금 들리는 판

let bgmOn = localStorage.getItem('bgm') === '1'; // 처음엔 꺼짐(창이 저절로 떠도 갑자기 울리지 않게)
let band = null, bgmBarNo = 0, bgmNext = 0;
let bgmTurn = null; // 다음 판으로 넘어가는 때 { no, at }. 소리는 몇 초 앞서 잡아 두니 판 그림은 들릴 때 바꾼다

function bgmStop() { // 0.3초 동안 줄이고 잡아 둔 음까지 버린다
  if (!band) return;
  const { ctx, out } = band;
  out.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  setTimeout(() => ctx.close(), 400);
  if (bgmTurn) bgmBarNo = 0; // 다음 판을 앞서 잡던 중이면 그 판 처음부터
  if (bgmTurn) { recordNo = bgmTurn.no; localStorage.setItem('record', RECORDS[recordNo].name); bgmTurn = null; }
  band = null;
}
function lpNow() { return { color: RECORDS[recordNo].color, on: Boolean(band) }; }
// LP를 누르면: 쉬고 있으면 지금 판을 틀고, 틀어져 있으면 다음 판으로
function nextRecord() {
  const no = bgmOn && !muted ? (recordNo + 1) % RECORDS.length : recordNo;
  bgmStop();
  recordNo = no; bgmBarNo = 0;
  localStorage.setItem('record', RECORDS[no].name);
  soundSet(SOUND_MODES[0]);
  toastNote(`♪ ${RECORDS[no].name}`);
}

function bgmTick() {
  // 소리 끄기, 단축키로 숨긴 동안에는 쉰다
  const play = cfg && bgmOn && !muted && !window.hiddenByKey;
  if (!play) {
    bgmStop();
    return;
  }
  if (!band) {
    const ctx = new AudioContext();
    band = bgmBand(ctx, Math.max(0, Math.min(1, (cfg.sound || {}).bgmVolume ?? 0.6)));
    bgmNext = ctx.currentTime + 0.1;
  }
  const t = band.ctx.currentTime;
  if (bgmTurn && t >= bgmTurn.at) { // 다음 판이 들리기 시작했다
    recordNo = bgmTurn.no; bgmTurn = null;
    localStorage.setItem('record', RECORDS[recordNo].name);
    toastNote(`♪ ${RECORDS[recordNo].name}`);
  }
  if (bgmNext < t) bgmNext = t + 0.1; // 절전에서 깨어났을 때
  while (bgmNext < t + BGM_AHEAD) {
    const no = bgmTurn ? bgmTurn.no : recordNo, r = RECORDS[no];
    bgmNext += recordBar(band, r, bgmBarNo++, bgmNext, Math.random);
    if (bgmBarNo >= r.bars) { bgmBarNo = 0; bgmTurn = { no: (no + 1) % RECORDS.length, at: bgmNext }; } // 끝나면 다음 판
  }
}

// 소리 단추 하나로 「음악과 알림 → 알림만 → 끔」을 돈다
const SOUND_MODES = [
  { icon: '♪', name: '음악과 알림', bgm: true, muted: false },
  { icon: '🔔', name: '알림만', bgm: false, muted: false },
  { icon: '🔕', name: '끔', bgm: false, muted: true },
];
const soundBtn = document.getElementById('soundBtn');
const soundMode = () => (muted ? 2 : bgmOn ? 0 : 1);
function soundShow() {
  const k = soundMode(), m = SOUND_MODES[k];
  soundBtn.textContent = m.icon;
  soundBtn.classList.toggle('on', k === 0);
  soundBtn.title = `소리: ${m.name}. 누르면 ${SOUND_MODES[(k + 1) % 3].name}`;
}
function soundSet(m) {
  bgmOn = m.bgm; muted = m.muted;
  localStorage.setItem('bgm', bgmOn ? '1' : '0');
  localStorage.setItem('muted', muted ? '1' : '0');
  soundShow(); bgmTick();
}
soundBtn.onclick = () => {
  const m = SOUND_MODES[(soundMode() + 1) % 3];
  soundSet(m);
  toastNote(`소리: ${m.name}`);
};
soundShow();
setInterval(bgmTick, 300);
