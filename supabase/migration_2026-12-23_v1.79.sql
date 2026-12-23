-- 2026-12-23 v1.79: 론칭일 · 론칭 대표 URL 을 저장하면 모든 팀에 알림 (1회 실행)
--   - 알림은 팀마다 1건(관리자 · 물류/발주팀 · 브랜드팀 · 디자인팀). 슬랙 DM 은 기존 notifications 트리거가 그대로 보냄.
--   - 값이 실제로 바뀐 경우에만 알림. URL 을 지우기만 한 경우는 알리지 않음.
--   - 저장한 본인은 기존 규칙대로 받지 않음.

create or replace function public.notify_launch() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p_name text;
  t      text;
  b      text;
begin
  if new.launch_date is distinct from old.launch_date then
    t := case when new.launch_date is null then '제품 론칭일 취소'
              when new.launch_date > (now() at time zone 'Asia/Seoul')::date then '제품 론칭 예정'
              else '제품 론칭 완료' end;
  elsif new.launch_url is distinct from old.launch_url and new.launch_url is not null then
    t := '제품 론칭 대표 URL ' || case when old.launch_url is null then '등록' else '변경' end;
  else
    return new;
  end if;

  select coalesce(retail_name, online_name) into p_name from public.products where id = new.product_id;
  b := coalesce(p_name, '제품')
       || coalesce(' · 론칭일 ' || to_char(new.launch_date, 'YYYY.MM.DD'), '')
       || coalesce(chr(10) || new.launch_url, '');

  insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
  select r, 'product', new.product_id, t, b, auth.uid()
    from unnest(array['admin', 'logistics', 'brand', 'design']) r;
  return new;
end $$;

create or replace trigger t91_notify after update on public.launch_readiness
  for each row execute function public.notify_launch();
