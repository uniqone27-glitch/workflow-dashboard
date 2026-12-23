-- 2026-12-23 v1.80: 론칭 알림은 「론칭 완료」 한 가지만 (1회 실행)
--   - 론칭일(오늘이거나 지난 날짜)과 론칭 대표 URL 이 모두 적힌 상태로 저장할 때만 모든 팀에 「제품 론칭 완료」 알림.
--   - 론칭 예정 · 론칭일 취소 · URL 만 등록하는 알림은 보내지 않음.
--   - 값이 바뀐 저장만 알림. 트리거 t91_notify 는 그대로 사용.

create or replace function public.notify_launch() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p_name text;
begin
  if new.launch_date is null or new.launch_url is null
     or new.launch_date > (now() at time zone 'Asia/Seoul')::date
     or (new.launch_date is not distinct from old.launch_date and new.launch_url is not distinct from old.launch_url) then
    return new;
  end if;

  select coalesce(retail_name, online_name) into p_name from public.products where id = new.product_id;
  insert into public.notifications (target_role, entity_type, entity_id, title, body, actor_id)
  select r, 'product', new.product_id, '제품 론칭 완료',
         coalesce(p_name, '제품') || ' · 론칭일 ' || to_char(new.launch_date, 'YYYY.MM.DD') || chr(10) || new.launch_url,
         auth.uid()
    from unnest(array['admin', 'logistics', 'brand', 'design']) r;
  return new;
end $$;
