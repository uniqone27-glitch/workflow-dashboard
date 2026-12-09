-- 2026-12-09 v1.51: 슬랙 · 대시보드 알림 대상 정리 + 미처리 업무 1시간 리마인드 (1회 실행)
--   - 디자이너가 진행 상태를 바꾸면 요청 부서 전체가 아니라 「요청한 사람」에게 알림
--   - 요청 취소 시 담당 디자이너에게 알림 (미배정이면 디자인팀 전체)
--   - 담당자 미배정 · 진행 상태 미선택 · 협업 요청 미확인 건은 평일 09~18시 매시 정각 리마인드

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
        -- 디자이너가 바꾼 상태 → 요청한 사람 (요청자 정보가 없으면 요청 부서 전체) (v1.51)
        insert into public.notifications (target_user, target_role, entity_type, entity_id, title, body, actor_id)
        values ((n->>'requester_id')::uuid, case when n->>'requester_id' is null then req_role end, ent, rid,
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
      -- 취소 → 담당 디자이너 (미배정이면 디자인팀 전체) (v1.51)
      if jsonb_array_length(coalesce(n->'assignee_ids', '[]'::jsonb)) > 0 then
        insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
        select x::uuid, ent, rid, title || ' 취소', label, auth.uid()
          from jsonb_array_elements_text(n->'assignee_ids') x;
      else
        insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
        values ('design', ent, rid, title || ' 취소', label, auth.uid());
      end if;
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 미처리 업무 리마인드 (v1.51): 매시 정각, 평일 09~18시(한국 시간)에만
--   · 작업 요청(패키지·촬영·디자인): 담당 디자이너 미배정 → 디자인팀 전체
--                                     담당자는 있는데 진행 상태가 아직 「요청」 → 담당 디자이너
--   · 협업 요청: 아직 「요청」 상태 → 요청 받는 자 (없으면 물류/발주팀 전체)
--   등록 후 50분이 지나지 않은 건, 최근 50분 안에 이미 리마인드한 건은 건너뜀
--   p_dry = true 면 알림 없이 대상 건수만 돌려줌 (점검용)
create or replace function public.remind_unhandled(p_dry boolean default false) returns integer
language plpgsql security definer set search_path = public as $$
declare
  kst   timestamp := now() at time zone 'Asia/Seoul';
  r     record;
  cnt   integer := 0;
  label text;
  kname text;
begin
  if not p_dry and (extract(isodow from kst) > 5 or extract(hour from kst) < 9 or extract(hour from kst) > 18) then
    return 0;
  end if;

  for r in
    select x.* from (
      select 'package'::text as ent, t.id, t.code, t.status, t.assignee_ids, t.created_at, to_jsonb(t)->>'title' as title, t.product_id
        from public.package_requests t where not t.cancelled
      union all
      select 'shoot', t.id, t.code, t.status, t.assignee_ids, t.created_at, to_jsonb(t)->>'title', t.product_id
        from public.shoot_requests t where not t.cancelled
      union all
      select 'design', t.id, t.code, t.status, t.assignee_ids, t.created_at, to_jsonb(t)->>'title', t.product_id
        from public.design_requests t where not t.cancelled
    ) x
    where x.status <> '아카이빙완료'
      and (cardinality(x.assignee_ids) = 0 or x.status = '요청')
      and x.created_at < now() - interval '50 minutes'
      and not exists (select 1 from public.notifications nn
                       where nn.entity_id = x.id and nn.title like '⏰%' and nn.created_at > now() - interval '50 minutes')
  loop
    cnt := cnt + 1;
    if p_dry then continue; end if;
    kname := case r.ent when 'package' then '패키지 디자인 요청' when 'shoot' then '촬영 요청' else '디자인 작업 요청' end;
    label := r.code || ' · ' || coalesce(r.title, (select coalesce(retail_name, online_name) from public.products where id = r.product_id), '');
    if cardinality(r.assignee_ids) = 0 then
      insert into public.notifications (target_role, entity_type, entity_id, title, body)
      values ('design', r.ent, r.id, '⏰ 담당자 미배정 ' || kname || ' — 담당자를 정해 주세요', label);
    else
      insert into public.notifications (target_user, entity_type, entity_id, title, body)
      select u, r.ent, r.id, '⏰ 진행 상태 미선택 ' || kname || ' — 진행 상태를 골라 주세요', label
        from unnest(r.assignee_ids) u;
    end if;
  end loop;

  for r in
    select c.* from public.collab_requests c
     where c.status = '요청'
       and c.created_at < now() - interval '50 minutes'
       and not exists (select 1 from public.notifications nn
                        where nn.entity_id = c.id and nn.title like '⏰%' and nn.created_at > now() - interval '50 minutes')
  loop
    cnt := cnt + 1;
    if p_dry then continue; end if;
    label := coalesce(r.code, '') || ' · ' || coalesce(r.purpose, '') || ' · ' || to_char(r.req_date, 'MM/DD');
    if cardinality(r.assignee_ids) > 0 then
      insert into public.notifications (target_user, entity_type, entity_id, title, body)
      select u, 'collab', r.id, '⏰ 협업 요청 확인 필요 — 수락 또는 반려해 주세요', label from unnest(r.assignee_ids) u;
    else
      insert into public.notifications (target_role, entity_type, entity_id, title, body)
      values ('logistics', 'collab', r.id, '⏰ 협업 요청 확인 필요 — 수락 또는 반려해 주세요', label);
    end if;
  end loop;
  return cnt;
end $$;
revoke execute on function public.remind_unhandled(boolean) from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule('fbg-remind-unhandled') where exists (select 1 from cron.job where jobname = 'fbg-remind-unhandled');
select cron.schedule('fbg-remind-unhandled', '0 * * * *', 'select public.remind_unhandled()');
