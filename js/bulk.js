// 목록 일괄 완료 처리: 체크박스로 여러 건 선택 → 완료일 한 번 입력 → 한 번에 완료
// (패키지·촬영·디자인 작업 요청은 디자인팀, 협업 요청은 물류/발주팀)
import { S, loadTable } from './store.js?v=202612011423';
import { $, $$, esc, today, toast, errMsg, confirmBox } from './ui.js?v=202612011423';

// 목록 화면마다 선택 상태를 따로 보관 (탭을 옮기면 초기화)
export function bulkSelection(el, key) {
  if (el._selKey !== key) { el._selKey = key; el._sel = new Set(); }
  return el._sel;
}

export const pickHead = (sel, ids) =>
  `<th class="pick-col"><input type="checkbox" data-pick-all title="보이는 요청 전체 선택" ${ids.length && ids.every((id) => sel.has(id)) ? 'checked' : ''}></th>`;

export const pickCell = (sel, id, enabled = true) =>
  `<td class="pick-col" data-pick-cell>${enabled ? `<input type="checkbox" data-pick="${esc(id)}" ${sel.has(id) ? 'checked' : ''}>` : ''}</td>`;

export const bulkBar = (notifyTeam) => `<div class="bulk-bar" data-bulk-bar hidden>
  <strong data-bulk-count></strong>
  <label class="row gap-sm">완료일 <input type="date" class="input" data-bulk-date value="${today()}"></label>
  <button class="btn btn-primary" data-bulk-done>선택 항목 완료 처리</button>
  <button class="btn-link" data-bulk-clear>선택 해제</button>
  <span class="muted small">상태가 「완료」로 바뀌고 완료일이 입력됩니다. ${esc(notifyTeam)}에는 알림이 한 번만 갑니다.</span>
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
  $('[data-bulk-clear]', bar).addEventListener('click', () => { sel.clear(); sync(el, sel); });
  $('[data-bulk-done]', bar).addEventListener('click', async (e) => {
    const date = $('[data-bulk-date]', bar).value;
    if (!date) return toast('완료일을 입력하세요.', 'error');
    const ids = [...sel];
    if (!ids.length) return;
    if (!(await confirmBox(`선택한 ${label} ${ids.length}건을 완료일 ${date}로 완료 처리합니다.`, { ok: '완료 처리' }))) return;
    e.target.disabled = true;
    try {
      const n = await S.db.rpc('bulk_complete', { p_kind: kind, p_ids: ids, p_date: date });
      await loadTable(table);
      sel.clear();
      toast(n ? `${n}건을 완료 처리했습니다.` : '이미 같은 완료일로 완료된 요청입니다.');
      S.hooks.rerender();
    } catch (err) { toast(errMsg(err), 'error'); } finally { e.target.disabled = false; }
  });
}
