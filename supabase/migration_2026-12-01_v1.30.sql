-- 2026-12-01 v1.30: 촬영 요청 일괄 완료 (1회 실행)
--   - 디자인팀·관리자가 여러 촬영 요청을 한 번에 완료 처리 (완료일 지정)
--   - 일괄 처리 중에는 건별 상태 알림을 생략하고 브랜드팀에 요약 알림 1건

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
    -- 담당자(여러 명): 새로 추가된 담당자에게만 알림
    if diff ? 'assignee_ids' then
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

create or replace function public.bulk_complete_shoot(p_ids uuid[], p_date date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n     integer;
  first text;
begin
  if public.my_role() not in ('admin','design') then
    raise exception '권한이 없습니다: 일괄 완료는 디자인팀만 할 수 있습니다.';
  end if;
  if p_date is null then raise exception '완료일을 입력하세요.'; end if;
  perform set_config('app.bulk', 'on', true);
  update public.shoot_requests
     set status = '완료', completed_date = p_date
   where id = any(p_ids) and not cancelled
     and (status is distinct from '완료' or completed_date is distinct from p_date);
  get diagnostics n = row_count;
  perform set_config('app.bulk', 'off', true);
  if n > 0 then
    select code into first from public.shoot_requests where id = any(p_ids) order by code limit 1;
    insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
    values ('brand', 'shoot', p_ids[1], '촬영 요청 ' || n || '건 완료',
            '완료일 ' || to_char(p_date, 'YYYY-MM-DD') || ' · ' || coalesce(first, '') || case when n > 1 then ' 외 ' || (n - 1) || '건' else '' end,
            auth.uid());
  end if;
  return n;
end $$;
revoke all on function public.bulk_complete_shoot(uuid[], date) from public, anon;
grant execute on function public.bulk_complete_shoot(uuid[], date) to authenticated;

-- 확인용
select proname from pg_proc where proname = 'bulk_complete_shoot';
