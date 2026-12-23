-- 2026-12-23 v1.78: 제품 통합 관리 — 「신제품 론칭 현황」에 론칭 대표 URL 칸 추가 (1회 실행)
--   - launch_url : 론칭한 대표 판매 페이지 주소
--   기존 칸(후속 업무 · 필요 여부 · 론칭 준비 상태 · 메모)은 화면에서만 빠지고 DB 에는 그대로 남음.
--   권한 · 변경 이력 규칙은 기존 그대로(브랜드팀 · 관리자만 수정).

alter table public.launch_readiness add column if not exists launch_url text;
