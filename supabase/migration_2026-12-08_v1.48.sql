-- 2026-12-08 v1.48: 디자인 작업 요청 — 단계별 URL 칸 분리 (1회 실행)
--   - figma_url        : 기획안 Figma URL (요청 · 보완필요 · 보완완료 · 작업중)
--   - result_figma_url : 결과물 Figma URL (검수필요 · 수정필요 · 검수완료)  ← 신규
--   - share_path       : 공유파일 경로 (아카이빙완료)                       ← 신규
--   같은 묶음의 단계에서는 한 번 입력한 주소가 그대로 이어짐. 기존 값은 figma_url 에 그대로 둠.

alter table public.design_requests add column if not exists result_figma_url text;
alter table public.design_requests add column if not exists share_path text;

drop trigger if exists t10_guard on public.design_requests;
create trigger t10_guard  before insert or update on public.design_requests for each row
  execute function public.guard_request('brand', 'status,assignee_id,assignee_ids,expected_date,work_memo,figma_url,result_figma_url,share_path,figma_comment_done,revision_comment_done,result_url,completed_date');

notify pgrst, 'reload schema';
