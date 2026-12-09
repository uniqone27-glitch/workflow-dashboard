// 목록 일괄 처리: 체크박스로 여러 건 선택 → 상태·완료일·담당자를 한 번에 변경
// (패키지·촬영·디자인 작업 요청은 디자인팀, 협업 요청은 물류/발주팀)
import { S, loadTable, profileName } from './store.js?v=202612091108';
import { $, $$, esc, today, toast, errMsg, confirmBox, options } from './ui.js?v=202612091108';

// 목록 화면마다 선택 상태를 따로 보관 (탭을 옮기면 초기화)
export function bulkSelection(el, key) {
  if (el._selKey !== key) { el._selKey = key; el._sel = new Set(); }
  return el._sel;
}

export const pickHead = (sel, ids) =>
  `<th class="pick-col"><input type="checkbox" data-pick-all title="보이는 요청 전체 선택" ${ids.length && ids.every((id) => sel.has(id)) ? 'checked' : ''}></th>`;

export const pickCell = (sel, id, enabled = true) =>
  `<td class="pick-col" data-pick-cell>${enabled ? `<input type="checkbox" data-pick="${esc(id)}" ${sel.has(id) ? 'checked' : ''}>` : ''}</td>`;

// statuses: 선택 가능한 상태, people: [[id, 이름], ...] 담당자 후보
export const bulkBar = ({ statuses, people }) => `<div class="bulk-bar" data-bulk-bar hidden>
  <strong data-bulk-count></strong>
  <label class="row gap-sm">상태 <select class="input" data-bulk-status>${options(statuses, '', { empty: '변경 안 함' })}</select></label>
  <label class="row gap-sm" data-bulk-date-wrap hidden>완료일 <input type="date" class="input" data-bulk-date value="${today()}"></label>
  <div class="row gap-sm">담당자
    <details class="bulk-people" data-bulk-people>
      <summary class="input" data-bulk-people-label>변경 안 함</summary>
      <div class="bulk-people-list">${people.map(([id, name]) => `<label class="check"><input type="checkbox" data-bulk-assignee value="${esc(id)}"><span>${esc(name)}</span></label>`).join('')}</div>
    </details>
  </div>
  <button class="btn btn-primary" data-bulk-apply>선택 항목에 적용</button>
  <button class="btn-link" data-bulk-clear>선택 해제</button>
  <span class="muted small">고른 항목만 바뀝니다. 담당자는 여러 명 고를 수 있고, 고르면 선택한 요청의 담당자가 고른 사람들로 바뀌며, 알림은 건별이 아닌 요약으로 한 번만 갑니다.</span>
</div>`;

function sync(el, sel) {
  const bar = $('[data-bulk-bar]', el);
  if (!bar) return;
  bar.hidden = !sel.size;
  $('[data-bulk-count]', el).textContent = `${sel.size}건 선택`;
  const boxes = $$('[data-pick]', el);
  boxes.forEach((cb) => { cb.checked = sel.has(cb.dataset.pick); cb.closest('tr')?.classList.toggle('is-picked', cb.checked); });
  const all = $('[data-pick-all]', el);
  if (all) { all.checked = boxes.length > 0 && boxes.every((c) => c.checked); all.indeterminate = !all.checked && boxes.some((c) => c.checked); }
}

// 목록을 다시 그릴 때마다 호출: ids = 지금 보이는 선택 가능한 요청
export function bindPicks(el, sel, ids) {
  [...sel].forEach((id) => { if (!ids.includes(id)) sel.delete(id); });
  $$('[data-pick-cell]', el).forEach((td) => td.addEventListener('click', (e) => {
    e.stopPropagation();
    const cb = $('[data-pick]', td);
    if (!cb) return;
    if (e.target !== cb) cb.checked = !cb.checked;
    if (cb.checked) sel.add(cb.dataset.pick); else sel.delete(cb.dataset.pick);
    sync(el, sel);
  }));
  $('[data-pick-all]', el)?.addEventListener('change', (e) => {
    ids.forEach((id) => (e.target.checked ? sel.add(id) : sel.delete(id)));
    sync(el, sel);
  });
  sync(el, sel);
}

// 화면을 만들 때 한 번 호출: kind = package | shoot | design | collab
export function bindBulkBar(el, sel, { kind, table, label }) {
  const bar = $('[data-bulk-bar]', el);
  if (!bar) return;
  const stSel = $('[data-bulk-status]', bar);
  const dateWrap = $('[data-bulk-date-wrap]', bar);
  const done = kind === 'collab' ? '완료' : '아카이빙완료';   // 최종 완료 상태 (이때만 완료일 입력)
  const syncDate = () => { dateWrap.hidden = stSel.value !== done; };
  stSel.addEventListener('change', syncDate);
  syncDate();
  // 담당자 여러 명 (v1.53)
  const people = () => $$('[data-bulk-assignee]', bar).filter((c) => c.checked).map((c) => c.value);
  const syncPeople = () => {
    const ids = people();
    $('[data-bulk-people-label]', bar).textContent = ids.length ? ids.map((id) => profileName(id)).join(', ') : '변경 안 함';
  };
  $$('[data-bulk-assignee]', bar).forEach((c) => c.addEventListener('change', syncPeople));
  const box = $('[data-bulk-people]', bar);
  document.addEventListener('click', (ev) => { if (box.open && !box.contains(ev.target)) box.open = false; });
  $('[data-bulk-clear]', bar).addEventListener('click', () => { sel.clear(); sync(el, sel); });
  $('[data-bulk-apply]', bar).addEventListener('click', async (e) => {
    const status = stSel.value || null;
    const assignees = people();
    const date = status === done ? $('[data-bulk-date]', bar).value : null;
    if (!status && !assignees.length) return toast('변경할 상태나 담당자를 고르세요.', 'error');
    if (status === done && !date) return toast('완료일을 입력하세요.', 'error');
    const ids = [...sel];
    if (!ids.length) return;
    const what = [status && `상태 「${status}」${date ? ` (완료일 ${date})` : ''}`, assignees.length && `담당자 「${assignees.map((id) => profileName(id)).join(', ')}」`].filter(Boolean).join(', ');
    if (!(await confirmBox(`선택한 ${label} ${ids.length}건을 ${what}(으)로 변경합니다.`, { ok: '적용' }))) return;
    e.target.disabled = true;
    try {
      const n = await S.db.rpc('bulk_update_v2', { p_kind: kind, p_ids: ids, p_status: status, p_date: date, p_assignees: assignees.length ? assignees : null });
      await loadTable(table);
      sel.clear();
      stSel.value = ''; $$('[data-bulk-assignee]', bar).forEach((c) => { c.checked = false; }); box.open = false; syncPeople(); syncDate();
      toast(n ? `${n}건을 변경했습니다.` : '이미 같은 값이라 바뀐 요청이 없습니다.');
      S.hooks.rerender();
    } catch (err) { toast(errMsg(err), 'error'); } finally { e.target.disabled = false; }
  });
}
