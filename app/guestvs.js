// 손님 화면의 손님끼리 놀기: 가위바위보 신청과 고르기, 눈싸움. guestplay.js가 켠다.
'use strict';

let rps = { phase: 'off' }, rpsUntil = 0, snowOn = false, snowAt = 0;

function others() { return [...staff.values()].filter((w) => w.guest && w.who !== me && !w.leaving); }
function fillVersus() {
  const list = others(), sel = $('vsTo'), keep = sel.value, names = list.map((w) => w.who);
  if ([...sel.options].map((o) => o.value).join('|') !== names.join('|')) { sel.replaceChildren(...names.map((n) => new Option(n, n))); if (names.includes(keep)) sel.value = keep; }
  $('vsNone').hidden = list.length > 0; $('vsRow').hidden = !list.length;
  $('rpsBtn').disabled = rps.phase !== 'off';
  $('snowBtn').textContent = snowOn ? '❄️ 눈싸움 그만하기' : '❄️ 눈싸움 들어가기';
  $('snowBtn').hidden = !list.length && !snowOn;
  const foes = list.filter((w) => w.snower).length;
  $('snowSay').hidden = !snowOn;
  $('snowSay').textContent = foes ? '하얀 눈을 든 사람을 누르면 던져요. 걸어서 피해요. 세 번 맞으면 눈사람이 돼요.' : '같이 할 사람을 기다려요. 다른 손님도 「눈싸움 들어가기」를 눌러야 해요.';
  $('snowBoard').replaceChildren(...(snowOn ? snowBoard : []).map((s, i) => { const li = document.createElement('li'); li.textContent = `${i + 1}위 ${s.who} · ${s.n}번 맞힘`; li.classList.toggle('me', s.who === me); return li; }));
}
// 신청과 고르기는 사무실 바로 아래에 뜬다(휴대폰에서도 바로 보이게)
function fillRps() {
  const p = rps.phase, left = Math.max(0, Math.ceil((rpsUntil - now()) / 1000));
  $('call').hidden = p === 'off' && !rps.say;
  $('callSay').textContent = p === 'ask' ? `${rps.foe}님이 가위바위보를 신청했어요(${left}초)`
    : p === 'wait' ? `${rps.foe}님의 답을 기다려요(${left}초)`
      : p === 'pick' ? `${rps.tie ? '비겼어요! 한 판 더. ' : ''}${rps.foe}님과 가위바위보(${left}초)`
        : p === 'picked' ? `${HANDS[rps.hand]} 냈어요. ${rps.foe}님을 기다려요` : rps.say || '';
  $('callAsk').hidden = p !== 'ask'; $('callPick').hidden = p !== 'pick'; $('callStop').hidden = p !== 'wait';
}
function onVersus(m) {
  if (m.type === 'rps') {
    rps = m; rpsUntil = m.left ? now() + m.left : 0;
    if (m.phase === 'off' && m.say) setTimeout(() => { if (rps === m) { rps = { phase: 'off' }; fillRps(); } }, 7000);
    fillRps(); fillVersus();
    return true;
  }
  if (!onFun(m, (who) => staff.get(who), () => staff.values())) return false;
  if (m.type === 'rpsshow' && m.win && m.win === me) honorAdd('rps');
  if (m.type === 'rpsshow' && m.win) news(m.win, `가위바위보에서 ${m.win === m.a ? m.b : m.a}님을 이겼어요`, C.hand);
  if (m.type === 'snowers') { const was = snowOn; snowOn = m.who.includes(me); if (was !== snowOn || snowOn) fillVersus(); }
  return true;
}
function versusReset() {
  rps = { phase: 'off' }; snowBoard = [];
  const again = snowOn && me && !dark;
  snowOn = false;
  if (again) post({ type: 'snow', do: 'on' });
  fillRps(); fillVersus();
}
// 눈싸움 중에 상대를 눌렀으면 던지고 true
function throwAt(w) {
  if (!snowOn || !w || !w.snower) return false;
  const mine = staff.get(me), t = now();
  if ((mine && mine.frozenUntil > t) || w.frozenUntil > t || t - snowAt < 900) return true;
  snowAt = t;
  post({ type: 'snow', do: 'throw', to: w.who });
  return true;
}
function startVersus() {
  $('rpsBtn').addEventListener('click', () => { if ($('vsTo').value) post({ type: 'rps', do: 'ask', to: $('vsTo').value }); });
  $('callYes').addEventListener('click', () => post({ type: 'rps', do: 'yes' }));
  for (const id of ['callNo', 'callStop']) $(id).addEventListener('click', () => post({ type: 'rps', do: 'no' }));
  document.querySelectorAll('[data-hand]').forEach((b) => b.addEventListener('click', () => post({ type: 'rps', do: 'pick', hand: b.dataset.hand })));
  $('snowBtn').addEventListener('click', () => { post({ type: 'snow', do: snowOn ? 'off' : 'on' }); if (!snowOn && (wide.matches || flat.matches)) { openSheet(''); $('roomMsg').textContent = '눈을 든 사람을 누르면 던져요'; } }); // 판이 방을 가리지 않게
  setInterval(() => { if (rpsUntil) fillRps(); fillVersus(); }, 500);
  fillRps(); fillVersus();
}
