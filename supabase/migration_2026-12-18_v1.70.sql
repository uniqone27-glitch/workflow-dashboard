-- 2026-12-18 v1.70: 디자인 작업 요청 — 마케팅 소구 포인트(3-CORE) 칸 추가 (1회 실행)
--   - core_points : 요청서의 KBF · POD · USP 표 (jsonb 배열)
--       [ { kbf, pod, usp }, ... ]  내용이 있는 줄만 저장
--   기존 요청은 이 칸이 비어 있음(null) — 기존 요청 내용은 바뀌지 않음.
--   권한 · 변경 이력 규칙은 기존 그대로(요청 부서가 고칠 수 있는 요청 내용 칸으로 취급).

alter table public.design_requests add column if not exists core_points jsonb;
