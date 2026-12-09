// 06 업무 캘린더: 디자인팀이 입력한 「예상 완료일」 기준으로 요청을 달력에 표시 (촬영 요청은 「촬영 예정일」 기준, v1.55)
import { S, allRequests, requestTitle, designers, assigneesOf, assigneeNames, isDone } from './store.js?v=202612091108';
import { KINDS } from './constants.js?v=202612091108';
import { $, $$, esc, options, today } from './ui.js?v=202612091108';
import { openDetail } from './detail.js?v=202612091108';

const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');
const calDate = (r) => (r._kind === 'shoot' ? r.scheduled_date : r.expected_date);
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function calendarView(route, el) {
  const now = new Date();
  // 화면을 다시 그려도 보던 달·필터 유지
  const st = (el._cal ||= { y: now.getFullYear(), m: now.getMonth(), kind: '', who: '', hideDone: false });

  const items = () => allRequests().filter((r) => !r.cancelled && calDate(r)
    && (!st.kind || r._kind === st.kind)
    && (!st.who || (st.who === 'none' ? !assigneesOf(r).length : assigneesOf(r).includes(st.who)))
    && (!st.hideDone || !isDone(r)));

  const draw = () => {
    const list = items();
    const byDay = {};
    list.forEach((r) => (byDay[calDate(r)] ||= []).push(r));
    const first = new Date(st.y, st.m, 1);
    const start = new Date(st.y, st.m, 1 - first.getDay());
    const last = new Date(st.y, st.m + 1, 0);
    const weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
    const monthKey = `${st.y}-${pad(st.m + 1)}`;
    const inMonth = list.filter((r) => calDate(r).startsWith(monthKey));
    const noDate = allRequests().filter((r) => !r.cancelled && !calDate(r) && !isDone(r) && (!st.kind || r._kind === st.kind)).length;
    const t = today();
    let cells = '';
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = ymd(d);
      const rs = (byDay[key] || []).sort((a, b) => isDone(a) - isDone(b) || String(a.code).localeCompare(String(b.code)));
      cells += `<div class="cal-cell${d.getMonth() !== st.m ? ' out' : ''}${key === t ? ' today' : ''}${d.getDay() === 0 ? ' sun' : d.getDay() === 6 ? ' sat' : ''}">
        <div class="cal-day">${d.getDate()}${rs.length ? `<span class="cal-n">${rs.length}건</span>` : ''}</div>
        ${rs.map((r) => `<button class="cal-item k-${r._kind}${isDone(r) ? ' done' : ''}" data-cal="${r._kind}:${r.id}"
            title="${esc(`[${KINDS[r._kind].short}] ${r.code || ''} ${requestTitle(r)}\n상태: ${r.status}\n담당: ${assigneeNames(r) || '미배정'}`)}">
            <b>${esc(KINDS[r._kind].short)}</b> ${esc(requestTitle(r))}<small>${esc(assigneeNames(r) || '미배정')} · ${esc(r.status)}</small></button>`).join('')}
      </div>`;
    }
    el.innerHTML = `
      <div class="toolbar">
        <button class="btn btn-sm" data-mv="-1" aria-label="이전 달">‹</button>
        <h3 class="cal-title">${st.y}년 ${st.m + 1}월</h3>
        <button class="btn btn-sm" data-mv="1" aria-label="다음 달">›</button>
        <button class="btn btn-sm" data-mv="0">오늘</button>
        <span class="grow"></span>
        <div class="seg-ctl">
          <button data-kind="" class="${!st.kind ? 'on' : ''}">전체</button>
          ${['package', 'shoot', 'design'].map((k) => `<button data-kind="${k}" class="${st.kind === k ? 'on' : ''}"><i class="cal-dot k-${k}"></i>${KINDS[k].short}</button>`).join('')}
        </div>
        <select class="input" data-who>${options([['none', '미배정'], ...designers().map((d) => [d.id, d.name])], st.who, { empty: '담당자 전체' })}</select>
        <label class="row gap-sm small"><input type="checkbox" data-hide-done ${st.hideDone ? 'checked' : ''}> 완료 건 숨기기</label>
      </div>
      <p class="muted small">디자인팀이 요청 상세에서 입력한 「예상 완료일」(촬영 요청은 「촬영 예정일」) 날짜에 표시됩니다. 이번 달 ${inMonth.length}건${noDate ? ` · 날짜 미입력(진행 중) ${noDate}건` : ''} · 항목을 누르면 상세가 열립니다.</p>
      <div class="cal">
        ${WEEK.map((w, i) => `<div class="cal-head${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${w}</div>`).join('')}
        ${cells}
      </div>`;
    $$('[data-mv]', el).forEach((b) => b.addEventListener('click', () => {
      const v = Number(b.dataset.mv);
      if (!v) { st.y = now.getFullYear(); st.m = now.getMonth(); } else { const d = new Date(st.y, st.m + v, 1); st.y = d.getFullYear(); st.m = d.getMonth(); }
      draw();
    }));
    $$('[data-kind]', el).forEach((b) => b.addEventListener('click', () => { st.kind = b.dataset.kind; draw(); }));
    $('[data-who]', el).addEventListener('change', (e) => { st.who = e.target.value; draw(); });
    $('[data-hide-done]', el).addEventListener('change', (e) => { st.hideDone = e.target.checked; draw(); });
    $$('[data-cal]', el).forEach((b) => b.addEventListener('click', () => { const [k, id] = b.dataset.cal.split(':'); openDetail(k, id); }));
  };
  draw();
  el._update = draw;
}
