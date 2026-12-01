-- 2026-12-01 v1.31: 모든 요청 탭 일괄 완료 (1회 실행)
--   - 패키지·디자인 작업 요청도 디자인팀 일괄 완료 (촬영은 v1.30)
--   - 협업 요청: 완료일(completed_date) 추가 + 물류/발주팀 일괄 완료
--   - 일괄 처리 시 요약 알림 1건 (협업은 요청자별 1건)

alter table public.collab_requests add column if not exists completed_date date;
update public.collab_requests set completed_date = (status_changed_at at time zone 'Asia/Seoul')::date
 where status = '완료' and completed_date is null;

create or replace function public.collab_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r    text := public.my_role();
  proc boolean := r in ('admin','logistics');
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.requester_id := auth.uid();
      if not proc then new.status := '요청'; new.response := null; new.completed_date := null; end if;
    end if;
    new.assignee_ids := coalesce(new.assignee_ids, '{}');
    new.status_changed_at := now();
    new.status_changed_by := auth.uid();
    return new;
  end if;

  if new.code is distinct from old.code or new.requester_id is distinct from old.requester_id
     or new.created_at is distinct from old.created_at then
    raise exception '요청번호, 요청자, 등록일은 변경할 수 없습니다.';
  end if;
  if auth.uid() is not null and not proc then
    if old.requester_id <> auth.uid() then
      raise exception '본인이 등록한 요청만 수정할 수 있습니다.';
    end if;
    if new.status is distinct from old.status or new.response is distinct from old.response
       or new.completed_date is distinct from old.completed_date then
      raise exception '진행 상태·답변·완료일은 물류/발주팀만 변경할 수 있습니다.';
    end if;
    if old.status <> '요청' then
      raise exception '물류/발주팀이 수락한 요청은 수정할 수 없습니다. 변경 사항은 댓글로 남겨 주세요.';
    end if;
  end if;
  new.assignee_ids := coalesce(new.assignee_ids, '{}');
  new.updated_at := now();
  new.updated_by := auth.uid();
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    new.status_changed_by := auth.uid();
    if new.status = '완료' and new.completed_date is null then
      new.completed_date := (now() at time zone 'Asia/Seoul')::date;
    end if;
  end if;
  if new.status <> '완료' then new.completed_date := null; end if;
  return new;
end $$;

create or replace function public.collab_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  label text := coalesce(new.code, '') || ' · '
             || case when new.purpose = '기타' and coalesce(new.purpose_etc, '') <> '' then new.purpose_etc else new.purpose end
             || ' · ' || to_char(new.req_date, 'MM/DD')
             || coalesce(' ' || to_char(new.time_start, 'HH24:MI'), '');
begin
  if tg_op = 'INSERT' then
    if cardinality(new.assignee_ids) > 0 then
      -- 요청 받는 자에게만
      insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
      select distinct u, 'collab', new.id, '협업 요청이 도착했습니다 (' || new.purpose || ')', label, auth.uid()
        from unnest(new.assignee_ids) u;
    else
      insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
      values ('logistics', 'collab', new.id, '신규 협업 요청 (' || new.purpose || ')', label, auth.uid());
    end if;
    return new;
  end if;
  if new.status is distinct from old.status and coalesce(current_setting('app.bulk', true), '') <> 'on' then
    insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
    values (new.requester_id, 'collab', new.id,
            case when new.status = '완료' then '협업 요청 완료' else '협업 요청 상태 변경: ' || new.status end,
            label, auth.uid());
  end if;
  -- 새로 지정된 요청 받는 자(담당자)에게만
  insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
  select u, 'collab', new.id,
         case when auth.uid() = new.requester_id then '협업 요청이 도착했습니다 (' || new.purpose || ')' else '협업 요청 담당자로 배정됨' end,
         label, auth.uid()
    from unnest(new.assignee_ids) u
   where not (u = any(coalesce(old.assignee_ids, '{}')));
  if new.response is distinct from old.response and coalesce(trim(new.response), '') <> '' then
    insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
    values (new.requester_id, 'collab', new.id, '협업 요청에 답변이 등록되었습니다', label || ' · ' || left(new.response, 80), auth.uid());
  end if;
  return new;
end $$;

-- 일괄 완료: p_kind = package | shoot | design (디자인팀) / collab (물류/발주팀)
--   건별 상태 알림 대신 요약 알림 1건 (협업은 요청자별 1건)
create or replace function public.bulk_complete(p_kind text, p_ids uuid[], p_date date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n     integer := 0;
  first text;
  fid   uuid;
  tbl   text;
  ttl   text;
  tgt   text;
begin
  if p_date is null then raise exception '완료일을 입력하세요.'; end if;
  if p_kind = 'collab' then
    if public.my_role() not in ('admin','logistics') then
      raise exception '권한이 없습니다: 협업 요청 일괄 완료는 물류/발주팀만 할 수 있습니다.';
    end if;
  elsif p_kind in ('package','shoot','design') then
    if public.my_role() not in ('admin','design') then
      raise exception '권한이 없습니다: 일괄 완료는 디자인팀만 할 수 있습니다.';
    end if;
  else
    raise exception '알 수 없는 업무입니다: %', p_kind;
  end if;

  perform set_config('app.bulk', 'on', true);
  if p_kind = 'collab' then
    with u as (
      update public.collab_requests set status = '완료', completed_date = p_date
       where id = any(p_ids) and (status is distinct from '완료' or completed_date is distinct from p_date)
      returning id, code, requester_id
    ), ins as (
      insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
      select requester_id, 'collab', (array_agg(id order by code))[1], '협업 요청 ' || count(*) || '건 완료',
             '완료일 ' || to_char(p_date, 'YYYY-MM-DD') || ' · ' || min(code) || case when count(*) > 1 then ' 외 ' || (count(*) - 1) || '건' else '' end,
             auth.uid()
        from u group by requester_id
      returning 1
    )
    select count(*) into n from u;
  else
    tbl := p_kind || '_requests';
    ttl := case p_kind when 'package' then '패키지 디자인 요청' when 'shoot' then '촬영 요청' else '디자인 작업 요청' end;
    tgt := case p_kind when 'package' then 'logistics' else 'brand' end;
    execute format('with u as (update public.%I set status = ''완료'', completed_date = $2
                     where id = any($1) and not cancelled
                       and (status is distinct from ''완료'' or completed_date is distinct from $2)
                    returning id, code)
                    select count(*), min(code), (array_agg(id order by code))[1] from u', tbl)
      into n, first, fid using p_ids, p_date;
    if n > 0 then
      insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
      values (tgt, p_kind, fid, ttl || ' ' || n || '건 완료',
              '완료일 ' || to_char(p_date, 'YYYY-MM-DD') || ' · ' || first || case when n > 1 then ' 외 ' || (n - 1) || '건' else '' end,
              auth.uid());
    end if;
  end if;
  perform set_config('app.bulk', 'off', true);
  return n;
end $$;
revoke all on function public.bulk_complete(text, uuid[], date) from public, anon;
grant execute on function public.bulk_complete(text, uuid[], date) to authenticated;

-- (v1.30 호환) 촬영 요청 전용
create or replace function public.bulk_complete_shoot(p_ids uuid[], p_date date) returns integer
language sql security definer set search_path = public as $$
  select public.bulk_complete('shoot', p_ids, p_date)
$$;

-- 확인용
select proname from pg_proc where proname in ('bulk_complete','bulk_complete_shoot');
