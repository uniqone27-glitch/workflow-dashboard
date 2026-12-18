-- 2026-12-18 v1.67: 디자인 작업 요청 — 「직접 입력」 제품 정보 칸 추가 (1회 실행)
--   - manual_product : 등록되지 않은 제품을 요청서에서 직접 적을 때의 정보 (jsonb)
--       { online_name, online_name_en, retail_name, retail_name_en, category, specs: { 항목: 값 }, spec_notes }
--   기존 요청은 이 칸이 비어 있음(null) — 기존 요청 내용은 바뀌지 않음.
--   권한 · 변경 이력 규칙은 기존 그대로(요청 부서가 고칠 수 있는 요청 내용 칸으로 취급).

alter table public.design_requests add column if not exists manual_product jsonb;
