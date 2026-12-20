// 정보 카드의 연필 단추로 이름을 고친다. 비우고 저장하면 세션 이름으로 돌아간다.
'use strict';

const input = document.getElementById('rename');
const hint = document.getElementById('renameHint');
let editing = null; // 고치는 중인 세션 id

function startRename(p) {
  editing = p.sid;
  input.value = customNames[p.sid] || '';
  input.placeholder = p.title || p.proj;
  input.hidden = hint.hidden = false;
  placeInfo();
  input.focus();
  input.select();
}

async function finish(save) {
  if (!editing) return;
  const id = editing;
  editing = null;
  input.hidden = hint.hidden = true;
  if (save) {
    setNames(await window.office.rename(id, input.value));
    const p = people.get(id);
    if (p && p.desk !== null && deptOf(p).name !== (p.dept && p.dept.name)) reseat(p); // 부서가 바뀌면 자리 옮기기
  }
  if (infoSid) { fillInfo(); placeInfo(); }
}

input.addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter') finish(true);
  if (ev.key === 'Escape') { ev.stopPropagation(); finish(false); } // Esc는 이름 고치기만 취소, 카드는 그대로
});
input.addEventListener('blur', () => finish(true));
