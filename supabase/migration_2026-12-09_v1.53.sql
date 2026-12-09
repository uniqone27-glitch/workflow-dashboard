-- 2026-12-09 v1.53: 목록 일괄 변경에서 담당자 여러 명 지정 (1회 실행)
--   - bulk_update_v2 신규 (p_assignees uuid[])
--   - 기존 bulk_update(담당자 1명)는 bulk_update_v2 로 위임 (예전 화면 · bulk_complete 호환)

-- 담당자 여러 명 일괄 지정 (v1.53): p_assignees 배열로 선택한 요청의 담당자를 통째로 바꿈, 새로 배정된 사람마다 요약 알림 1건
create or replace function public.bulk_update_v2(p_kind text, p_ids uuid[], p_status text, p_date date, p_assignees uuid[]) returns integer
language plpgsql security definer set search_path = public as $$
declare
  n      integer := 0;
  ns     integer := 0;
  sfirst text;
  sfid   uuid;
  u      uuid;
  tbl    text;
  ttl    text;
  tgt    text;
  stx    text;
  dtx    text;
  done   text := case when p_kind = 'collab' then '완료' else '아카이빙완료' end;   -- 최종 완료 상태
  cond_s text := '($2::text is not null and (t.status is distinct from $2 or ($2 = $5 and t.completed_date is distinct from $3)))';
  cond_a text := '($4::uuid[] is not null and t.assignee_ids is distinct from $4)';
begin
  -- 담당자 여러 명 (v1.53): 빈 배열 = 변경 안 함, 중복 제거 · 고른 순서 유지
  if cardinality(p_assignees) = 0 then p_assignees := null; end if;
  if p_assignees is not null then
    select array_agg(x order by o) into p_assignees
      from (select x, min(o) o from unnest(p_assignees) with ordinality a(x, o) group by x) d;
  end if;
  if p_status is null and p_assignees is null then raise exception '변경할 상태나 담당자를 고르세요.'; end if;
  if p_status = done and p_date is null then raise exception '완료일을 입력하세요.'; end if;
  if p_status is distinct from done then p_date := null; end if;
  if p_kind = 'collab' then
    if public.my_role() not in ('admin','logistics') then
      raise exception '권한이 없습니다: 협업 요청 일괄 처리는 물류/발주팀만 할 수 있습니다.';
    end if;
    if p_status is not null and p_status not in ('요청','수락','완료','반려') then raise exception '알 수 없는 상태입니다: %', p_status; end if;
    if p_assignees is not null and exists (select 1 from unnest(p_assignees) x where not exists (select 1 from public.profiles where id = x and role in ('logistics','admin'))) then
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
    if p_assignees is not null and exists (select 1 from unnest(p_assignees) x where not exists (select 1 from public.profiles where id = x and role in ('design','admin'))) then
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
  -- 새로 배정되는 사람마다 요약 알림 1건 (변경 전 값 기준 · 오류 시 전체가 취소되므로 미리 넣어도 안전)
  if p_assignees is not null then
    foreach u in array p_assignees loop
      execute format('insert into public.notifications (target_user, entity_type, entity_id, title, body, actor_id)
                       select $2, $3, (array_agg(id order by code))[1], $4 || '' '' || count(*) || ''건 담당자로 배정됨'',
                              min(code) || case when count(*) > 1 then '' 외 '' || (count(*) - 1) || ''건'' else '''' end, auth.uid()
                         from public.%I t
                        where id = any($1) %s and not ($2 = any(coalesce(t.assignee_ids, ''{}'')))
                       having count(*) > 0',
                     tbl, case when tbl = 'collab_requests' then '' else 'and not cancelled' end)
        using p_ids, u, p_kind, ttl;
    end loop;
  end if;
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
                    assignee_ids = case when $4::uuid[] is null then t.assignee_ids else $4 end
                  where id = any($1) %s and (%s or %s)',
                 tbl, case when tbl = 'collab_requests' then '' else 'and not cancelled' end, cond_s, cond_a)
    using p_ids, p_status, p_date, p_assignees, done;
  get diagnostics n = row_count;
  perform set_config('app.bulk', 'off', true);

  if p_kind <> 'collab' and ns > 0 then
    insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
    values (tgt, p_kind, sfid, ttl || ' ' || ns || '건 ' || stx,
            dtx || sfirst || case when ns > 1 then ' 외 ' || (ns - 1) || '건' else '' end, auth.uid());
  end if;
  return n;
end $$;
revoke all on function public.bulk_update_v2(text, uuid[], text, date, uuid[]) from public, anon;
grant execute on function public.bulk_update_v2(text, uuid[], text, date, uuid[]) to authenticated;

-- (v1.53 이전 화면 호환) 담당자 1명 → bulk_update_v2 로 위임
create or replace function public.bulk_update(p_kind text, p_ids uuid[], p_status text, p_date date, p_assignee uuid) returns integer
language sql security definer set search_path = public as $$
  select public.bulk_update_v2(p_kind, p_ids, p_status, p_date, case when p_assignee is null then null else array[p_assignee] end)
$$;
revoke all on function public.bulk_update(text, uuid[], text, date, uuid) from public, anon;
grant execute on function public.bulk_update(text, uuid[], text, date, uuid) to authenticated;
