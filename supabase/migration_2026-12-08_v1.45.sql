-- 2026-12-08 v1.45: 디자인 작업 요청 「수정필요」 단계 — Figma 내 코멘트 작성 완료 체크 (1회 실행)
--   - design_requests.revision_comment_done 컬럼 추가
--   - 디자인팀(작업자)과 요청 부서(브랜드팀) 모두 체크 가능

alter table public.design_requests add column if not exists revision_comment_done boolean default false;

create or replace function public.guard_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r         text := public.my_role();
  work_cols text[] := string_to_array(tg_argv[1], ',');
  sys_cols  text[] := array['updated_at','updated_by','status_changed_at','status_changed_by'];
  changed   text[];
  bad       text[];
begin
  if auth.uid() is null or r = 'admin' then
    return new;  -- SQL Editor(서비스 계정) 또는 관리자
  end if;

  if tg_op = 'INSERT' then
    -- 요청 등록 시 처리 항목(담당자/상태/결과물)은 초기값으로 고정
    new := jsonb_populate_record(new,
      (select jsonb_object_agg(c, case when c = 'status' then to_jsonb('요청'::text) else 'null'::jsonb end)
         from unnest(work_cols) c));
    new.cancelled := false;
    return new;
  end if;

  if new.id is distinct from old.id or new.code is distinct from old.code
     or new.requester_id is distinct from old.requester_id
     or new.created_at is distinct from old.created_at then
    raise exception '요청번호, 요청자, 등록일은 변경할 수 없습니다.';
  end if;

  select coalesce(array_agg(n.key), '{}') into changed
    from jsonb_each(to_jsonb(new)) n
   where n.value is distinct from (to_jsonb(old) -> n.key)
     and not (n.key = any(sys_cols));

  -- 디자인팀이 직접 작성한 요청(촬영 요청)은 작성자처럼 내용 수정 가능
  if r = 'design' and old.requester_id = auth.uid() then
    return new;
  end if;

  if r = 'design' then
    bad := array(select unnest(changed) except select unnest(work_cols));
    if cardinality(bad) > 0 then
      raise exception '디자인팀은 담당자·진행 상태·일정·결과물·작업 메모만 수정할 수 있습니다. (수정 불가 항목: %)', array_to_string(bad, ', ');
    end if;
    -- 작업자(디자인팀) 상태만 선택 가능 (v1.36)
    if 'status' = any(changed) and new.status not in ('보완필요','작업중','검수필요','아카이빙완료') then
      raise exception '디자인팀은 진행 상태를 보완필요·작업중·검수필요·아카이빙완료로만 바꿀 수 있습니다.';
    end if;
    return new;
  elsif r = tg_argv[0] then
    -- 요청 부서: 진행 상태는 요청자 상태로만 변경 가능, 나머지 처리 항목은 디자인팀 전용 (v1.36)
    -- 수정필요 단계의 Figma 코멘트 작성 완료 체크는 요청 부서도 가능 (v1.45)
    bad := array(select unnest(changed) intersect select unnest(work_cols) except select unnest(array['status','revision_comment_done']));
    if cardinality(bad) > 0 then
      raise exception '담당자·일정·결과물은 디자인팀만 변경할 수 있습니다. (수정 불가 항목: %)', array_to_string(bad, ', ');
    end if;
    if 'status' = any(changed) and new.status not in ('요청','보완완료','수정필요','검수완료') then
      raise exception '요청 부서는 진행 상태를 요청·보완완료·수정필요·검수완료로만 바꿀 수 있습니다.';
    end if;
    return new;
  end if;

  raise exception '이 업무를 수정할 권한이 없습니다.';
end $$;

drop trigger if exists t10_guard on public.design_requests;
create trigger t10_guard  before insert or update on public.design_requests for each row
  execute function public.guard_request('brand', 'status,assignee_id,assignee_ids,expected_date,work_memo,figma_url,figma_comment_done,revision_comment_done,result_url,completed_date');

notify pgrst, 'reload schema';
