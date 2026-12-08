-- 2026-12-08 v1.44: 디자인 작업 요청 「보완필요」 단계 — Figma 내 코멘트 작성 완료 체크 (1회 실행)
--   - design_requests.figma_comment_done 컬럼 추가
--   - 디자인팀(작업자)만 체크 가능하도록 처리 항목(guard_request)에 포함

alter table public.design_requests add column if not exists figma_comment_done boolean default false;

drop trigger if exists t10_guard on public.design_requests;
create trigger t10_guard  before insert or update on public.design_requests for each row
  execute function public.guard_request('brand', 'status,assignee_id,assignee_ids,expected_date,work_memo,figma_url,figma_comment_done,result_url,completed_date');

notify pgrst, 'reload schema';
