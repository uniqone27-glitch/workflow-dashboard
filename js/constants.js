// 업무 기준 정보 — 카테고리/옵션 목록을 늘리려면 이 파일만 수정하면 됩니다.

export const ROLES = {
  admin: '관리자',
  logistics: '물류/발주팀',
  brand: '브랜드팀',
  design: '디자인팀',
  pending: '승인 대기',
};

// 요청 진행 상태 (v1.36): 요청 부서(물류/발주·브랜드팀)와 작업자(디자인팀)가 각자 바꿀 수 있는 상태가 다름
export const STATUSES = ['요청', '보완필요', '보완완료', '작업중', '검수필요', '수정필요', '검수완료', '아카이빙완료'];
export const REQUESTER_STATUSES = ['요청', '보완완료', '수정필요', '검수완료'];
export const WORKER_STATUSES = ['보완필요', '작업중', '검수필요', '아카이빙완료'];
// 촬영 요청은 요청 → 작업중 → 아카이빙완료 3단계만 사용 (v1.52)
export const SHOOT_STATUSES = ['요청', '작업중', '아카이빙완료'];
// 디자인 작업 요청은 보완필요 · 보완완료 없이 6단계 (v1.76)
export const DESIGN_STATUSES = STATUSES.filter((s) => !['보완필요', '보완완료'].includes(s));
export const kindStatuses = (kind) => (kind === 'shoot' ? SHOOT_STATUSES : kind === 'design' ? DESIGN_STATUSES : STATUSES);
export const DONE_STATUS = '아카이빙완료';   // 최종 완료 (실제 완료일·완료 집계 기준)
// 대시보드 막대·현황 집계용 3단계
export const statusGroup = (s) => (s === '요청' ? '요청' : s === DONE_STATUS || s === '완료' ? '완료' : '진행중');
export const PRIORITIES = ['긴급', '높음', '보통', '낮음'];
export const PRIORITY_RANK = { 긴급: 0, 높음: 1, 보통: 2, 낮음: 3 };
export const PRODUCT_KINDS = ['신제품', '리뉴얼', '패키지 변경'];
// 론칭 상태는 론칭일로 자동 판단: 날짜 없음 = 미정, 오늘 이후 = 예정, 오늘이거나 지남 = 완료 (v1.78)
export const LAUNCH_STATES = ['미정', '예정', '완료'];

// 업무 유형별 메타 정보
export const KINDS = {
  package: {
    table: 'package_requests', label: '패키지 디자인 요청', short: '패키지',
    requester: 'logistics', route: 'package',
    workCols: ['status', 'assignee_ids', 'expected_date', 'work_memo', 'work_url', 'result_url', 'completed_date'],
  },
  shoot: {
    table: 'shoot_requests', label: '촬영 요청', short: '촬영',
    requester: 'brand', route: 'shoot',
    workCols: ['status', 'assignee_ids', 'scheduled_date', 'expected_date', 'work_memo', 'share_path', 'result_url', 'completed_date'],
  },
  design: {
    table: 'design_requests', label: '디자인 작업 요청', short: '디자인',
    requester: 'brand', route: 'design',
    workCols: ['status', 'assignee_ids', 'expected_date', 'work_memo', 'figma_url', 'result_figma_url', 'share_path', 'figma_comment_done', 'revision_comment_done', 'result_url', 'completed_date'],
  },
};

export const PACKAGE_TYPES = ['제품 박스', '라벨', '스티커', '설명서', '기타'];
export const SHOOT_PURPOSES = ['신제품 론칭', '제품 리뉴얼', '영상 제작', '기타'];
export const SHOOT_TYPES = ['호리존 촬영', '콘셉트 촬영(세트장 연출)', '제품 디테일 촬영', '영상 촬영', '기타'];
export const SHOOT_LOCATIONS = ['외부 스튜디오', '쇼룸', '기타'];
// 디자인 작업 요청 「사용처」 (v1.60): 기존 purpose 칸에 '이커머스팀, 유통' 형태로 저장
// 디자인 작업 요청서 새 양식 (v1.64): 이 시각 이후 등록된 요청부터 새 양식.
// 그 전에 등록된 요청은 수정 창·상세 화면 모두 예전 양식 그대로 (기존 요청 내용 보존)
export const DESIGN_V2_FROM = '2026-12-18T06:20:00Z';
export const designLegacy = (r) => !!r?.created_at && new Date(r.created_at) < new Date(DESIGN_V2_FROM);
export const USAGES = ['이커머스팀', '유통'];

// 이미지 미리보기 (v1.72): 이 시각 이후 올린 사진은 「원본 경로 + THUMB_SUFFIX」에 작은 사진을 함께 저장.
// 목록·상세에는 작은 사진, 크게 보기·내려받기는 원본. 작은 사진이 없으면(예전 사진 등) 원본을 그대로 씀.
export const THUMB_SUFFIX = '.thumb.jpg';
export const THUMB_FROM = Date.parse('2026-12-21T00:00:00Z');
export const thumbPathOf = (p) => `${p}${THUMB_SUFFIX}`;
// 올린 파일 경로: <분류>/<id>/<올린 시각 ms>-<임의값>.<확장자>
export const mayHaveThumb = (p) => { const m = /\/(\d{13})-[a-z0-9]+\.[a-z0-9]+$/.exec(p || ''); return !!m && Number(m[1]) >= THUMB_FROM; };
// 저장된 값이 사용처면 목록으로, v1.60 전의 「제작 목적」 글이면 빈 목록
export const usageOf = (v) => {
  const list = String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
  return list.every((x) => USAGES.includes(x)) ? list : [];
};
export const CHANNELS = ['자사몰', '스마트스토어', '쿠팡', '오늘의집', '인스타그램', '유튜브', '메타 광고', '네이버 광고', '기타'];

// 공통 상세 사양
export const COMMON_SPECS = [
  { key: 'color', label: '컬러' },
  { key: 'size', label: '사이즈' },
  { key: 'material', label: '소재' },
  { key: 'design_feature', label: '디자인 특징' },
  { key: 'main_function', label: '주요 기능' },
  { key: 'components', label: '제품 구성품' },
  { key: 'caution', label: '특이사항 및 유의사항', type: 'textarea', wide: true },
];

const YN = ['있음', '없음'];

// 카테고리별 상세 사양 (카테고리 추가 시 여기에 항목을 정의)
// many: 디자인 작업 요청 「직접 입력」에서 여러 개 고를 수 있음. 값은 「벽걸이, 스탠드」처럼 저장 (v1.86)
const DIM = (dims = '가로 × 깊이 × 높이') => ({ key: 'dimension', label: `사이즈(mm) ${dims.replace(/\s*\(mm\)\s*$/, '')}` });
const ETC = { key: 'etc_function', label: '기타 기능' };
export const CATEGORY_SPECS = {
  테이블: [
    { key: 'top_color', label: '상판 컬러' },
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'top_material', label: '상판 소재' },
    { key: 'under_frame_material', label: '상판 하부 프레임 소재' },
    { key: 'leg_material', label: '다리/프레임 소재' },
    DIM('가로 × 세로 × 높이 (mm)'),
    { key: 'top_thickness', label: '상판 두께(mm)' },
    { key: 'frame_thickness', label: '프레임 두께(mm)' },
    { key: 'shape', label: '디자인 형태', options: ['직선', '유선', '라운드', '아치형', '기타'] },
    { key: 'leveler', label: '조절발 유무', options: YN },
    { key: 'assembly', label: '조립 방식', options: ['완제품', '반조립', 'DIY 조립'] },
    ETC,
  ],
  의자: [
    { key: 'seat_color', label: '좌판/쿠션 컬러' },
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'seat_material', label: '좌판 소재' },
    { key: 'back_material', label: '등받이 소재' },
    { key: 'frame_material', label: '프레임 소재' },
    DIM('전체 폭 × 깊이 × 높이 (mm)'),
    { key: 'seat_height', label: '좌판 높이(mm)' },
    { key: 'seat_thickness', label: '좌판 두께(mm)' },
    { key: 'back_design', label: '등받이 디자인' },
    { key: 'armrest', label: '팔걸이 유무', options: YN },
    { key: 'swivel', label: '회전 기능 유무', options: YN },
    { key: 'stackable', label: '적재(스태킹) 가능', options: ['가능', '불가'] },
    ETC,
  ],
  데스크: [
    { key: 'top_color', label: '상판 컬러' },
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'top_material', label: '상판 소재' },
    { key: 'frame_material', label: '프레임/다리 소재' },
    DIM('가로 × 깊이 × 높이 (mm)'),
    { key: 'top_thickness', label: '상판 두께(mm)' },
    { key: 'height_adjust', label: '높이 조절', options: ['고정', '수동 조절', '전동 조절'] },
    { key: 'storage', label: '수납 구성 (서랍·선반)' },
    { key: 'cable', label: '배선 정리 기능', options: YN },
    { key: 'leveler', label: '조절발 유무', options: YN },
    { key: 'assembly', label: '조립 방식', options: ['완제품', '반조립', 'DIY 조립'] },
    ETC,
  ],
  소파: [
    { key: 'fabric_color', label: '패브릭/가죽 컬러' },
    { key: 'frame_color', label: '프레임/다리 컬러' },
    { key: 'fabric_material', label: '커버 소재' },
    { key: 'frame_material', label: '프레임 소재' },
    { key: 'filling', label: '충전재 (쿠션 구성)' },
    DIM('폭 × 깊이 × 높이 (mm)'),
    { key: 'seat_height', label: '좌석 높이(mm)' },
    { key: 'seats', label: '인승', options: ['1인', '2인', '3인', '4인 이상', '모듈형'] },
    { key: 'cover', label: '커버 분리 세탁', options: ['가능', '불가'] },
    { key: 'reclining', label: '리클라이닝', options: YN },
    ETC,
  ],
  침대프레임: [
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'headboard_material', label: '헤드보드 소재' },
    { key: 'frame_material', label: '프레임 소재' },
    { key: 'bed_size', label: '사이즈 규격', options: ['SS', 'Q', 'K', 'LK', '기타'] },
    DIM('폭 × 길이 × 높이 (mm)'),
    { key: 'under_height', label: '하부 높이(mm)' },
    { key: 'slat', label: '깔판 구조' },
    { key: 'storage', label: '수납 기능', options: YN },
    { key: 'headboard_light', label: '헤드 조명·콘센트', options: YN },
    ETC,
  ],
  매트리스: [
    { key: 'bed_size', label: '옵션', options: ['SS', 'Q', 'K', 'LK', '기타'] },
    { key: 'dimension', label: '사이즈(폭 × 길이 × 두께)mm' },
    { key: 'mattress_type', label: '매트리스 유형', options: ['독립 스프링', '본넬 스프링', '폼(메모리·라텍스)', '하이브리드', '기타'] },
    { key: 'firmness', label: '경도', options: ['소프트', '미디엄 소프트', '미디엄', '미디엄 하드', '하드'] },
    { key: 'inner', label: '내장재 구성' },
    { key: 'cover_material', label: '커버 소재' },
    { key: 'cover_color', label: '커버 컬러' },
    { key: 'roll_pack', label: '압축(롤) 포장', options: ['압축 포장', '일반 포장'] },
    { key: 'certification', label: '인증 (KC·라돈 등)' },
    ETC,
  ],
  거울: [
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'frame_material', label: '프레임 소재' },
    { key: 'shape', label: '거울 형태', options: ['사각', '라운드', '아치형', '비정형', '기타'] },
    DIM('가로 × 세로 × 두께 (mm)'),
    { key: 'install', label: '설치 방식', options: ['벽걸이', '스탠드', '벽기대기', '탁상'], many: true },
    { key: 'glass', label: '유리 사양 (비산방지 등)' },
    { key: 'light', label: 'LED 조명', options: YN },
    ETC,
  ],
  서랍장: [
    { key: 'body_color', label: '본체 컬러' },
    { key: 'front_color', label: '서랍 전면 컬러' },
    { key: 'body_material', label: '본체 소재' },
    DIM('가로 × 깊이 × 높이 (mm)'),
    { key: 'drawer_count', label: '서랍 개수(단)' },
    { key: 'rail', label: '레일 종류', options: ['볼레일', '언더레일', '댐핑레일', '우드레일', '기타'] },
    { key: 'handle', label: '손잡이 형태' },
    { key: 'anti_tip', label: '전도 방지 장치', options: YN },
    { key: 'assembly', label: '조립 방식', options: ['완제품', '반조립', 'DIY 조립'] },
    ETC,
  ],
  선반: [
    { key: 'body_color', label: '선반 컬러' },
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'shelf_material', label: '선반 소재' },
    { key: 'frame_material', label: '프레임 소재' },
    DIM('가로 × 깊이 × 높이 (mm)'),
    { key: 'shelf_count', label: '선반 개수(단)' },
    { key: 'load', label: '선반당 내하중(kg)' },
    { key: 'install', label: '설치 방식', options: ['스탠드형', '벽걸이형', '코너형'], many: true },
    { key: 'wall_fix', label: '벽 고정 여부', options: ['필요', '선택', '불필요'] },
    ETC,
  ],
  책장: [
    { key: 'body_color', label: '본체 컬러' },
    { key: 'frame_color', label: '프레임 컬러' },
    { key: 'shelf_material', label: '선반/본체 소재' },
    { key: 'frame_material', label: '프레임 소재' },
    DIM('가로 × 깊이 × 높이 (mm)'),
    { key: 'shelf_thickness', label: '선반 두께(mm)' },
    { key: 'shelf_gap', label: '선반 간격(mm)' },
    { key: 'shelf_count', label: '선반 개수(단)' },
    { key: 'reinforcement', label: '보강 구조 (X 와이어 등)' },
    { key: 'wall_fix', label: '벽 고정 여부', options: ['필요', '선택', '불필요'] },
    ETC,
  ],
  화장대: [
    { key: 'body_color', label: '본체 컬러' },
    { key: 'top_material', label: '상판/본체 소재' },
    DIM('가로 × 깊이 × 높이 (mm)'),
    { key: 'mirror', label: '거울 구성', options: ['일체형', '분리형', '접이식', '없음'] },
    { key: 'light', label: '조명 (LED)', options: YN },
    { key: 'drawer_count', label: '서랍 개수(개)' },
    { key: 'outlet', label: '콘센트', options: YN },
    { key: 'stool', label: '스툴 포함', options: ['포함', '미포함'] },
    ETC,
  ],
  스툴: [
    { key: 'seat_color', label: '좌판 컬러' },
    { key: 'frame_color', label: '다리/프레임 컬러' },
    { key: 'seat_material', label: '좌판 소재' },
    { key: 'frame_material', label: '다리/프레임 소재' },
    { key: 'seat_shape', label: '좌판 형태', options: ['원형', '사각', '비정형'] },
    DIM('지름(폭) × 높이 (mm)'),
    { key: 'seat_height', label: '좌판 높이(mm)' },
    { key: 'stackable', label: '적재(스태킹) 가능', options: ['가능', '불가'] },
    { key: 'storage', label: '수납 기능', options: YN },
    ETC,
  ],
};
export const CATEGORIES = Object.keys(CATEGORY_SPECS);

// 옵션별 사양 입력 칸 (순서대로 표시)
export const OPTION_FIELDS = [
  ['size', '사이즈(mm)'],
  ['color1', '컬러1(상판/쿠션)'],
  ['color2', '컬러2(상판 하부 프레임)'],
  ['color3', '컬러3(프레임)'],
  ['material', '소재'],
];
// 옵션 표시명 (이전 버전의 name/color 값도 지원)
export const optionLabel = (o = {}) => o.name || [o.size, o.color1 || o.color, o.color2, o.color3, o.material].filter(Boolean).join(' / ');
// 제품의 옵션 목록 (옵션별 사양 행 → 없으면 다중 옵션 세부 사양의 옵션명)
export function optionNames(p) {
  const fromRows = (p?.options || []).map(optionLabel).filter(Boolean);
  if (fromRows.length) return fromRows;
  return (p?.specs?.option_mode === 'multi' ? p.specs.variants || [] : []).map((v, i) => v.name || `옵션 ${i + 1}`);
}

export function specLabel(key) {
  const all = [...COMMON_SPECS, ...Object.values(CATEGORY_SPECS).flat()];
  return all.find((s) => s.key === key)?.label ?? FIELD_LABELS[key] ?? key;
}

// 이력 표시용 컬럼 한글명 (디자인 요청의 purpose 는 「사용처」)
export const fieldLabel = (entity, k) => (entity === 'design' && k === 'purpose' ? '사용처' : FIELD_LABELS[k] || k);
export const FIELD_LABELS = {
  status: '상태', assignee_id: '담당자', assignee_ids: '담당자', expected_date: '예상 완료일', work_memo: '작업 메모',
  retail_name_en: '유통 제품명(영문)', shoot_colors: '촬영 컬러', work_url: '초안 확인 피그마 URL', result_url: '결과물 URL', figma_url: '기획안 Figma URL', result_figma_url: '결과물 Figma URL', share_path: '공유파일 경로', figma_comment_done: 'Figma 내 코멘트 작성 완료', revision_comment_done: 'Figma 내 코멘트 작성 완료(수정필요)', completed_date: '실제 완료일',
  scheduled_date: '촬영 예정일', priority: '우선순위', due_date: '희망 완료일', cancelled: '취소',
  cancel_reason: '취소 사유', design_type: '디자인 유형', design_type_etc: '디자인 유형(기타)',
  package_spec: '패키지 규격(mm)', required_text: '필수 기재 문구', print_notes: '인쇄 유의사항',
  reference_url: '레퍼런스 URL', request_note: '추가 요청사항', purpose: '목적', purpose_etc: '목적(기타)',
  shoot_types: '촬영 유형', shoot_types_etc: '촬영 유형(기타)', location: '촬영 장소', location_etc: '촬영 장소(기타)',
  shoot_options: '촬영 옵션', quantity: '촬영 최소 수량', caution: '유의사항', desired_shoot_date: '촬영 희망일',
  work_type: '작업 유형', title: '작업명', channels: '노출 플랫폼', channels_etc: '노출 플랫폼(기타)',
  plan_url: '기획안 URL', manual_product: '요청서 제품 정보', care_guide: '케어 가이드', online_name_en: '온라인 제품명(영문)',core_points: '마케팅 소구 포인트', brand_id: '브랜드', product_id: '제품', shoot_request_id: '연결 촬영',
  online_name: '온라인 제품명', retail_name: '유통 제품명(한글)', sku: '제품 코드/SKU', category: '카테고리',
  product_kind: '요청 구분', arrival_date: '입고 예정일', arrival_qty: '입고 예정 수량(옵션 총 수량 합계)', specs: '상세 사양', options: '옵션',
  spec_changes: '사양 변경사항', spec_notes: '추가 설명', followup: '후속 업무', shoot_needed: '촬영 필요',
  detail_needed: '상세페이지 필요', thumb_needed: '썸네일 필요', launch_date: '론칭일', launch_url: '론칭 대표 URL',
  launch_state: '론칭 준비 상태', note: '메모',
};
