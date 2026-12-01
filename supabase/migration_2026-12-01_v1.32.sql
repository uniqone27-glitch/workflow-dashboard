-- 2026-12-01 v1.32: 일괄 처리 — 상태(작업중 등)·담당자 선택 (1회 실행)
--   - bulk_update(p_kind, p_ids, p_status, p_date, p_assignee): 상태·완료일·담당자 일괄 변경
--   - 일괄 처리 중에는 건별 상태·담당자 알림 생략, 요약 알림만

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
      insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
      values (req_role, ent, rid,
              case when n->>'status' = '완료' then title || ' 완료' else title || ' 상태 변경: ' || (n->>'status') end,
              label, auth.uid());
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
  -- 새로 지정된 요청 받는 자(담당자)에게만 (일괄 처리 중에는 요약 알림 1건)
  insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
  select u, 'collab', new.id,
         case when auth.uid() = new.requester_id then '협업 요청이 도착했습니다 (' || new.purpose || ')' else '협업 요청 담당자로 배정됨' end,
         label, auth.uid()
    from unnest(new.assignee_ids) u
   where not (u = any(coalesce(old.assignee_ids, '{}')))
     and coalesce(current_setting('app.bulk', true), '') <> 'on';
  if new.response is distinct from old.response and coalesce(trim(new.response), '') <> '' then
    insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
    values (new.requester_id, 'collab', new.id, '협업 요청에 답변이 등록되었습니다', label || ' · ' || left(new.response, 80), auth.uid());
  end if;
  return new;
end $$;

-- 일괄 처리: p_kind = package | shoot | design (디자인팀) / collab (물류/발주팀)
--   p_status·p_assignee 가 null 이면 그 항목은 변경 안 함, 완료일은 상태가 '완료'일 때만
--   건별 알림 대신 요약 알림 (상태: 요청 부서 또는 협업 요청자별 1건, 담당자: 지정된 사람 1건)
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
  cond_s text := '($2::text is not null and (t.status is distinct from $2 or ($2 = ''완료'' and t.completed_date is distinct from $3)))';
  cond_a text := '($4::uuid is not null and t.assignee_ids is distinct from array[$4]::uuid[])';
begin
  if p_status is null and p_assignee is null then raise exception '변경할 상태나 담당자를 고르세요.'; end if;
  if p_status = '완료' and p_date is null then raise exception '완료일을 입력하세요.'; end if;
  if p_status <> '완료' then p_date := null; end if;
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
    if p_status is not null and p_status not in ('요청','작업중','완료') then raise exception '알 수 없는 상태입니다: %', p_status; end if;
    if p_assignee is not null and not exists (select 1 from public.profiles where id = p_assignee and role in ('design','admin')) then
      raise exception '담당자는 디자인팀 구성원만 지정할 수 있습니다.';
    end if;
    tbl := p_kind || '_requests';
    ttl := case p_kind when 'package' then '패키지 디자인 요청' when 'shoot' then '촬영 요청' else '디자인 작업 요청' end;
    tgt := case p_kind when 'package' then 'logistics' else 'brand' end;
  else
    raise exception '알 수 없는 업무입니다: %', p_kind;
  end if;
  stx := case when p_status = '완료' then '완료' else '상태 변경: ' || p_status end;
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
                    completed_date = case when $2 = ''완료'' then $3 else t.completed_date end,
                    assignee_ids = case when $4::uuid is null then t.assignee_ids else array[$4]::uuid[] end
                  where id = any($1) %s and (%s or %s)',
                 tbl, case when tbl = 'collab_requests' then '' else 'and not cancelled' end, cond_s, cond_a)
    using p_ids, p_status, p_date, p_assignee;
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
revoke all on function public.bulk_update(text, uuid[], text, date, uuid) from public, anon;
grant execute on function public.bulk_update(text, uuid[], text, date, uuid) to authenticated;

-- (v1.30·v1.31 호환) 일괄 완료
create or replace function public.bulk_complete(p_kind text, p_ids uuid[], p_date date) returns integer
language sql security definer set search_path = public as $$
  select public.bulk_update(p_kind, p_ids, '완료', p_date, null)
$$;

-- 확인용
select proname from pg_proc where proname in ('bulk_update','bulk_complete','bulk_complete_shoot');
