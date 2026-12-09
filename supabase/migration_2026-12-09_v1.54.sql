-- 2026-12-09 v1.54: 촬영 요청 — 아카이빙완료 「공유폴더 경로」 (1회 실행)
alter table public.shoot_requests add column if not exists share_path text;

drop trigger if exists t10_guard on public.shoot_requests;
create trigger t10_guard  before insert or update on public.shoot_requests for each row
  execute function public.guard_request('brand', 'status,assignee_id,assignee_ids,scheduled_date,expected_date,work_memo,share_path,result_url,completed_date');

notify pgrst, 'reload schema';
