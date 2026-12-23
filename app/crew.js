// 환경설정의 「컴퓨터 두 대 함께 쓰기」: 본점은 연결 열쇠를 복사해 주고, 다른 컴퓨터는 그 열쇠를 붙여 넣어 출근한다(branch.cjs, relay.cjs).
'use strict';

const twoPc = document.getElementById('twoPc');
let crewSaid = ''; // 방금 누른 단추의 결과 한 줄
function crewButton(text, press) { const b = el('button', 'mini', text); b.type = 'button'; b.addEventListener('click', press); return b; }
function crewActs(...list) { const row = el('div', 'acts'); row.append(...list); return row; }
// 한 번 더 묻고 한다
function crewAsk(row, text, yes, press) { row.replaceChildren(el('span', 'note', text), crewButton(yes, press), crewButton('그만두기', () => fillCrew(true))); }

let crewKey = '';
function fillCrew(force) {
  const s = shareState, key = JSON.stringify([s.branch, s.branchLive, s.branchWhy, s.branchName, s.crewOk, s.crewKeyed, s.crew, s.on, crewSaid]);
  if (!force && key === crewKey) return; // 쓰던 글이 지워지지 않게 바뀔 때만
  crewKey = key;
  if (s.branch) {
    const row = crewActs(crewButton('연결 끊기', () => crewAsk(row, '다시 이으려면 연결 열쇠가 또 필요해요. 끊을까요?', '끊기', () => window.office.mainLeave())));
    twoPc.replaceChildren(el('p', s.branchLive ? '' : 'warn', s.branchLive ? `본점에 이어져 있어요. 이 컴퓨터의 클로드는 「${s.branchName}」 이름으로 출근해요.` : s.branchWhy || '본점에 붙는 중이에요'),
      el('p', 'note', '채팅은 본점에 모이고, 손님도 본점 초대 링크로 들어와요. 결재는 이 컴퓨터에서만 눌러요.'), row);
    return;
  }
  const out = [];
  if (s.crewOk) {
    const copy = crewButton(s.crewKeyed ? '연결 열쇠 다시 복사' : '연결 열쇠 복사', async () => { crewSaid = (await window.office.crewCode()) ? '복사했어요. 다른 컴퓨터의 환경설정에 붙여 넣어 주세요.' : '열쇠를 만들지 못했어요'; fillCrew(true); });
    const row = crewActs(copy, ...(s.crewKeyed ? [crewButton('열쇠 버리기', () => crewAsk(row, '이어진 컴퓨터가 끊기고 옛 열쇠는 못 써요. 버릴까요?', '버리기', () => { crewSaid = ''; window.office.crewCut(); }))] : []));
    out.push(el('b', '', '이 컴퓨터가 본점일 때'), el('p', 'note', '다른 컴퓨터의 클로드가 이 사무실로 출근하고, 거기서 나눈 채팅도 여기 모여요. 공유가 켜져 있어야 이어져요.'), row);
    if (crewSaid) out.push(el('p', 'note', crewSaid));
    if ((s.crew || []).length) out.push(el('p', '', `지금 이어진 컴퓨터: ${s.crew.join(', ')}`));
    out.push(el('p', 'note', '연결 열쇠는 비밀번호와 같아요. 내 컴퓨터에만 넣고 다른 사람에게 보내지 마세요.'));
  }
  const name = inputOf('text', '', '예: 회사'), code = inputOf('password', '', '본점에서 복사한 연결 열쇠');
  name.maxLength = 12; code.autocomplete = 'off';
  const wrong = el('p', 'warn', s.branchWhy || '');
  const go = async () => { wrong.textContent = await window.office.mainJoin(code.value, name.value); };
  code.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) go(); });
  out.push(el('b', '', '다른 컴퓨터를 본점으로 쓸 때'), shareRow('직원 이름', name), shareRow('연결 열쇠', code), crewActs(crewButton('본점에 연결하기', go)), wrong,
    el('p', 'note', '이름, 일하는지 쉬는지, 결재를 기다리는지, 채팅만 본점으로 가요. 이 컴퓨터에 남은 지난 채팅도 함께 모여요. 연결하면 여기 공유는 꺼져요. 회사 컴퓨터라면 회사 보안 규칙을 먼저 확인해 주세요.'));
  if (!s.crewOk) out.push(el('p', 'note', '이 컴퓨터가 본점이 되려면 내 중계 서버가 있어야 해요. 만드는 법은 설명서에 있어요.'));
  twoPc.replaceChildren(...out);
}
function openCrew() { toggleSettings(true); twoPc.previousElementSibling.scrollIntoView(); }
window.office.onBranchChat((c) => { // 본점에서 온 채팅
  if (c.who !== shareState.branchName) pushTicker(c.who, '본점에서 한마디', C.hand, true);
  if (!chatLog.hidden) fillChat();
});
fillCrew();
