-- 2026-12-08 v1.36: 요청 진행 상태 8단계 (1회 실행)
--   요청 부서(물류/발주·브랜드팀): 요청 · 보완완료 · 수정필요 · 검수완료
--   작업자(디자인팀): 보완필요 · 작업중 · 검수필요 · 아카이빙완료
--   - 최종 완료 = 아카이빙완료 (실제 완료일 자동 입력), 기존 '완료' → '아카이빙완료'
--   - 요청 부서가 상태를 바꾸면 담당 디자이너(미배정이면 디자인팀)에게 알림

-- 1) 상태 값 제약 교체 + 기존 데이터 변환 (변환 중에는 트리거를 꺼서 이력·알림이 쌓이지 않게)
do $$
declare c record;
begin
  for c in select conrelid::regclass as t, conname from pg_constraint
            where contype = 'c' and conrelid in ('public.package_requests'::regclass, 'public.shoot_requests'::regclass, 'public.design_requests'::regclass)
              and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table %s drop constraint %I', c.t, c.conname);
  end loop;
end $$;
alter table public.package_requests disable trigger user;
alter table public.shoot_requests disable trigger user;
alter table public.design_requests disable trigger user;
update public.package_requests set status = '아카이빙완료' where status = '완료';
update public.shoot_requests set status = '아카이빙완료' where status = '완료';
update public.design_requests set status = '아카이빙완료' where status = '완료';
alter table public.package_requests enable trigger user;
alter table public.shoot_requests enable trigger user;
alter table public.design_requests enable trigger user;
alter table public.package_requests add constraint package_requests_status_check check (status in ('요청','보완필요','보완완료','작업중','검수필요','수정필요','검수완료','아카이빙완료'));
alter table public.shoot_requests add constraint shoot_requests_status_check check (status in ('요청','보완필요','보완완료','작업중','검수필요','수정필요','검수완료','아카이빙완료'));
alter table public.design_requests add constraint design_requests_status_check check (status in ('요청','보완필요','보완완료','작업중','검수필요','수정필요','검수완료','아카이빙완료'));

-- 2) 완료일 자동 입력 기준
create or replace function public.stamp_status() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    new.status_changed_at := now();
    new.status_changed_by := coalesce(auth.uid(), new.status_changed_by);
    if new.status = '아카이빙완료' and new.completed_date is null then
      new.completed_date := (now() at time zone 'Asia/Seoul')::date;
    elsif new.status <> '아카이빙완료' then
      new.completed_date := null;
    end if;
  end if;
  return new;
end $$;

-- 3) 팀별 상태 변경 권한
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
    bad := array(select unnest(changed) intersect select unnest(work_cols) except select 'status');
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

-- 4) 상태 변경 알림
create or replace function public.log_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ent      text := tg_argv[0];
  req_role text := nullif(tg_argv[1], '');
  new_to   text[] := string_to_array(nullif(tg_argv[2], ''), ',');
  o        jsonb;
  n        jsonb;
  diff     jsonb := '{}'::jsonb;
  k        text;
  act      text;
  rid      uuid;
  rcode    text;
  label    text;
  title    text;
  ent_name text;
  role_t   text;
begin
  if tg_op = 'DELETE' then
    o := to_jsonb(old);
    rid := coalesce((o->>'id')::uuid, (o->>'product_id')::uuid);
    insert into public.history (entity_type, entity_id, entity_code, action, changes, actor_id)
    values (ent, rid, o->>'code', 'delete', '{}'::jsonb, auth.uid());
    return old;
  end if;

  n := to_jsonb(new);
  rid := coalesce((n->>'id')::uuid, (n->>'product_id')::uuid);
  rcode := n->>'code';

  if tg_op = 'INSERT' then
    act := 'create';
  else
    o := to_jsonb(old);
    for k in select jsonb_object_keys(n) loop
      if k in ('updated_at','updated_by','status_changed_at','status_changed_by') then continue; end if;
      if (n->k) is distinct from (o->k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('from', o->k, 'to', n->k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return new; end if;
    act := case
      when diff ? 'status' then 'status'
      when diff ? 'cancelled' then 'cancel'
      else 'update' end;
  end if;

  insert into public.history (entity_type, entity_id, entity_code, action, changes, from_status, to_status, actor_id)
  values (ent, rid, rcode, act, diff,
          case when act = 'status' then o->>'status' end,
          case when act = 'status' then n->>'status' end,
          auth.uid());

  -- ---- 알림 ----
  if ent = 'product' then
    if tg_op = 'INSERT' and n ? 'retail_name' and n->>'product_kind' in ('신제품','리뉴얼') then
      insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
      values ('brand', 'product', rid, n->>'product_kind' || ' 등록', coalesce(n->>'retail_name', n->>'online_name'), auth.uid());
    end if;
    return new;
  end if;

  if n ? 'product_id' and (n->>'product_id') is not null then
    select coalesce(retail_name, online_name) into ent_name from public.products where id = (n->>'product_id')::uuid;
  end if;
  ent_name := coalesce(ent_name, n->>'product_retail_name', n->>'product_online_name');
  label := rcode || ' · ' || coalesce(n->>'title', ent_name, '');
  title := case ent when 'package' then '패키지 디자인 요청'
                    when 'shoot'   then '촬영 요청'
                    else '디자인 작업 요청' end;

  if tg_op = 'INSERT' then
    foreach role_t in array coalesce(new_to, '{}') loop
      insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
      values (role_t, ent, rid, '신규 ' || title, label, auth.uid());
    end loop;
  else
    -- 일괄 완료(bulk_complete_shoot) 중에는 건별 상태 알림 생략 (요약 알림 1건만)
    if diff ? 'status' and coalesce(current_setting('app.bulk', true), '') <> 'on' then
      if n->>'status' in ('요청','보완완료','수정필요','검수완료') then
        -- 요청 부서가 바꾼 상태 → 담당 디자이너 (미배정이면 디자인팀 전체)
        if jsonb_array_length(coalesce(n->'assignee_ids', '[]'::jsonb)) > 0 then
          insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
          select x::uuid, ent, rid, title || ' 상태 변경: ' || (n->>'status'), label, auth.uid()
            from jsonb_array_elements_text(n->'assignee_ids') x;
        else
          insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
          values ('design', ent, rid, title || ' 상태 변경: ' || (n->>'status'), label, auth.uid());
        end if;
      else
        insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
        values (req_role, ent, rid,
                case when n->>'status' = '아카이빙완료' then title || ' 완료' else title || ' 상태 변경: ' || (n->>'status') end,
                label, auth.uid());
      end if;
    end if;
    -- 담당자(여러 명): 새로 추가된 담당자에게만 알림 (일괄 처리 중에는 요약 알림 1건)
    if diff ? 'assignee_ids' and coalesce(current_setting('app.bulk', true), '') <> 'on' then
      insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
      select x::uuid, ent, rid, title || ' 담당자로 배정됨', label, auth.uid()
        from jsonb_array_elements_text(coalesce(n->'assignee_ids', '[]'::jsonb)) x
       where not coalesce(o->'assignee_ids', '[]'::jsonb) ? x;
    end if;
    if diff ? 'cancelled' and (n->>'cancelled')::boolean then
      insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
      values ('design', ent, rid, title || ' 취소', label, auth.uid());
    end if;
  end if;
  return new;
end $$;

-- 5) 일괄 처리
create or replace function public.bulk_update(p_kind text, p_ids uuid[], p_status text, p_date date, p_assignee uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n      integer := 0;
  ns     integer := 0;
  na     integer := 0;
  sfirst text;
  sfid   uuid;
  afirst text;
  afid   uuid;
  tbl    text;
  ttl    text;
  tgt    text;
  stx    text;
  dtx    text;
  done   text := case when p_kind = 'collab' then '완료' else '아카이빙완료' end;   -- 최종 완료 상태
  cond_s text := '($2::text is not null and (t.status is distinct from $2 or ($2 = $5 and t.completed_date is distinct from $3)))';
  cond_a text := '($4::uuid is not null and t.assignee_ids is distinct from array[$4]::uuid[])';
begin
  if p_status is null and p_assignee is null then raise exception '변경할 상태나 담당자를 고르세요.'; end if;
  if p_status = done and p_date is null then raise exception '완료일을 입력하세요.'; end if;
  if p_status is distinct from done then p_date := null; end if;
  if p_kind = 'collab' then
    if public.my_role() not in ('admin','logistics') then
      raise exception '권한이 없습니다: 협업 요청 일괄 처리는 물류/발주팀만 할 수 있습니다.';
    end if;
    if p_status is not null and p_status not in ('요청','수락','완료','반려') then raise exception '알 수 없는 상태입니다: %', p_status; end if;
    if p_assignee is not null and not exists (select 1 from public.profiles where id = p_assignee and role in ('logistics','admin')) then
      raise exception '담당자는 물류/발주팀 구성원만 지정할 수 있습니다.';
    end if;
    tbl := 'collab_requests'; ttl := '협업 요청';
  elsif p_kind in ('package','shoot','design') then
    if public.my_role() not in ('admin','design') then
      raise exception '권한이 없습니다: 일괄 처리는 디자인팀만 할 수 있습니다.';
    end if;
    if p_status is not null and p_status not in ('요청','보완필요','보완완료','작업중','검수필요','수정필요','검수완료','아카이빙완료') then raise exception '알 수 없는 상태입니다: %', p_status; end if;
    if p_status is not null and public.my_role() = 'design' and p_status not in ('보완필요','작업중','검수필요','아카이빙완료') then
      raise exception '디자인팀은 진행 상태를 보완필요·작업중·검수필요·아카이빙완료로만 바꿀 수 있습니다.';
    end if;
    if p_assignee is not null and not exists (select 1 from public.profiles where id = p_assignee and role in ('design','admin')) then
      raise exception '담당자는 디자인팀 구성원만 지정할 수 있습니다.';
    end if;
    tbl := p_kind || '_requests';
    ttl := case p_kind when 'package' then '패키지 디자인 요청' when 'shoot' then '촬영 요청' else '디자인 작업 요청' end;
    tgt := case p_kind when 'package' then 'logistics' else 'brand' end;
  else
    raise exception '알 수 없는 업무입니다: %', p_kind;
  end if;
  stx := case when p_status = done then '완료' else '상태 변경: ' || p_status end;
  dtx := case when p_date is not null then '완료일 ' || to_char(p_date, 'YYYY-MM-DD') || ' · ' else '' end;

  -- 요약 알림 대상 집계 (변경 전 값 기준)
  execute format('select count(*), min(code), (array_agg(id order by code))[1] from public.%I t
                   where id = any($1) %s and $2::text is not null and t.status is distinct from $2',
                 tbl, case when tbl = 'collab_requests' then '' else 'and not cancelled' end)
    into ns, sfirst, sfid using p_ids, p_status;
  execute format('select count(*), min(code), (array_agg(id order by code))[1] from public.%I t
                   where id = any($1) %s and $2::uuid is not null and not ($2 = any(coalesce(t.assignee_ids, ''{}'')))',
                 tbl, case when tbl = 'collab_requests' then '' else 'and not cancelled' end)
    into na, afirst, afid using p_ids, p_assignee;
  if p_kind = 'collab' and ns > 0 then
    insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
    select requester_id, 'collab', (array_agg(id order by code))[1], ttl || ' ' || count(*) || '건 ' || stx,
           dtx || min(code) || case when count(*) > 1 then ' 외 ' || (count(*) - 1) || '건' else '' end, auth.uid()
      from public.collab_requests
     where id = any(p_ids) and status is distinct from p_status
     group by requester_id;
  end if;

  perform set_config('app.bulk', 'on', true);
  execute format('update public.%I t set
                    status = coalesce($2, t.status),
                    completed_date = case when $2 = $5 then $3 else t.completed_date end,
                    assignee_ids = case when $4::uuid is null then t.assignee_ids else array[$4]::uuid[] end
                  where id = any($1) %s and (%s or %s)',
                 tbl, case when tbl = 'collab_requests' then '' else 'and not cancelled' end, cond_s, cond_a)
    using p_ids, p_status, p_date, p_assignee, done;
  get diagnostics n = row_count;
  perform set_config('app.bulk', 'off', true);

  if p_kind <> 'collab' and ns > 0 then
    insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
    values (tgt, p_kind, sfid, ttl || ' ' || ns || '건 ' || stx,
            dtx || sfirst || case when ns > 1 then ' 외 ' || (ns - 1) || '건' else '' end, auth.uid());
  end if;
  if na > 0 then
    insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
    values (p_assignee, p_kind, afid, ttl || ' ' || na || '건 담당자로 배정됨',
            afirst || case when na > 1 then ' 외 ' || (na - 1) || '건' else '' end, auth.uid());
  end if;
  return n;
end $$;

create or replace function public.bulk_complete(p_kind text, p_ids uuid[], p_date date) returns integer
language sql security definer set search_path = public as $$
  select public.bulk_update(p_kind, p_ids, case when p_kind = 'collab' then '완료' else '아카이빙완료' end, p_date, null)
$$;

-- 확인용
select status, count(*) from (
  select status from public.package_requests union all
  select status from public.shoot_requests union all
  select status from public.design_requests) s group by status order by 1;
