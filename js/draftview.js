// 임시저장 글 미리보기 (v1.73): 저장된 내용을 읽기 전용으로 보여 줌. 02 협업 · 03 패키지 · 04 촬영 · 05 디자인 · 08 개발 공통
import { S, product, brandName, profileName, findRequest } from './store.js?v=202612301423';
import { usageOf } from './constants.js?v=202612301423';
import { esc, fmtDate, fmtDateTime, linkify, nl } from './ui.js?v=202612301423';
import { fields, coreTable, designProductView, manualProductCard, productCard, specFields, isImage, zoomImg } from './detail.js?v=202612301423';

const join = (v) => esc([].concat(v || []).filter(Boolean).join(', '));
const etc = (v, more) => [join(v), more ? `(${esc(more)})` : ''].filter(Boolean).join(' ');
const time = (t) => (t ? String(t).slice(0, 5) : '');
const section = (title, html) => `<section class="section">${title ? `<h3>${title}</h3>` : ''}${html}</section>`;

// 목록 제목: 05 디자인은 작업명 (같은 제품으로 저장한 글끼리 구분), 나머지는 저장할 때의 제목
export const draftTitle = (d) => (d.kind === 'design' && String(d.payload?.req?.title || '').trim()) || d.title || '(제목 없음)';
// 제목에 없는 제품 이름을 작은 글씨로 함께 보여 줌
export const draftSub = (d) => { const t = draftTitle(d); return d.title && d.title !== t ? d.title : ''; };

// 임시저장한 첨부파일 (v1.85)
function filesView(title, list = []) {
  if (!list.length) return '';
  return `<div class="att-block"><div class="sub-head"><h4>${title}</h4></div><div class="att-grid" data-gallery>${list.map((f) => {
    const a = { storage_path: f.path, file_name: f.name, mime_type: f.type };
    return `<div class="att">${isImage(a) && S.urls[f.path] ? zoomImg(a) : `<div class="att-file">${esc((f.name.split('.').pop() || '').toUpperCase())}</div>`}<div class="att-meta">${esc(f.name)}</div></div>`;
  }).join('')}</div></div>`;
}
const attached = (title, list) => (list?.length ? section('', filesView(title, list)) : '');

function newProductView(p = {}) {
  return section('제품 정보', fields([
    ['브랜드', p.brand_id ? esc(brandName(p.brand_id)) : ''], ['제품 카테고리', esc(p.category || '')],
    ['유통 제품명(한글)', esc(p.retail_name || '')], ['유통 제품명(영문)', esc(p.retail_name_en || '')],
    ['요청 구분', esc(p.product_kind || '')], ['입고 예정일', p.arrival_date ? fmtDate(p.arrival_date) : ''],
    ['입고 예정 수량', p.arrival_qty ?? ''],
  ]) + (p.category ? `<div class="spec-form" style="margin-top:12px">${specFields(p)}</div>` : ''));
}

const VIEWS = {
  design({ req = {}, productId, manual, mp = {}, files = {} }) {
    const p = productId && product(productId);
    const core = (req.core_points || []).filter((x) => x && (x.kbf || x.pod || x.usp));
    const shoot = req.shoot_request_id && findRequest('shoot', req.shoot_request_id);
    return section('브랜드·제품', p ? designProductView(p, mp) : manual ? manualProductCard(mp, undefined, filesView('제품 이미지', files.prodimg)) : '<div class="product-card muted">선택한 제품 없음</div>')
      + section('마케팅 소구 포인트(3-CORE)', core.length ? coreTable(core) : '<p class="muted small">적은 내용이 없습니다.</p>')
      + section('작업 요청 내용', fields([
        ['작업명', esc(req.title || ''), true],
        ['브랜드', req.brand_id ? esc(brandName(req.brand_id)) : ''], ['작업 유형', join(req.work_types || req.work_type)],
        ['노출 플랫폼', etc(req.channels, req.channels_etc)], ['사용처', join(req.usage || usageOf(req.purpose))],
        ['우선순위', esc(req.priority || '')], ['희망 완료일', req.due_date ? fmtDate(req.due_date) : ''],
        shoot ? ['연결 촬영 요청', esc(shoot.code)] : null,
        req.plan_url ? ['기획안 URL', linkify(req.plan_url), true] : null, req.reference_url ? ['레퍼런스 URL', linkify(req.reference_url), true] : null,
        ['디자인 유의사항', req.caution ? nl(req.caution) : '', true],
      ])) + attached('첨부파일', files.req);
  },
  package({ req = {}, productMode, productId, newProduct, files = {} }) {
    const p = productMode !== 'new' && productId && product(productId);
    return (productMode === 'new' ? newProductView(newProduct) + attached('제품 이미지', files.pimg) : section('', p ? productCard(p, { specs: true }) : '<div class="product-card muted">선택한 제품 없음</div>'))
      + section('패키지 디자인 요청 정보', fields([
        ['요청 디자인 유형', etc(req.design_types || req.design_type, req.design_type_etc)],
        ['우선순위', esc(req.priority || '')], ['희망 완료일', req.due_date ? fmtDate(req.due_date) : ''],
        ['패키지 규격(mm)', req.package_spec ? nl(req.package_spec) : '', true], ['필수 기재 문구', req.required_text ? nl(req.required_text) : '', true],
        ['인쇄 관련 유의사항', req.print_notes ? nl(req.print_notes) : '', true], ['디자인 레퍼런스 URL', req.reference_url ? linkify(req.reference_url) : '', true],
        ['추가 요청사항', req.request_note ? nl(req.request_note) : '', true],
      ])) + attached('첨부파일', files.req);
  },
  shoot({ req = {}, productId, files = {} }) {
    const p = productId && product(productId);
    return section('', p ? productCard(p, { specs: true }) : '<div class="product-card muted">등록된 제품을 고르지 않음</div>')
      + section('촬영 요청 내용', fields([
        ['유통 제품명', esc(p?.retail_name || req.product_retail_name || '')], ['온라인 제품명', esc(req.product_online_name || '')],
        ['브랜드', p ? esc(brandName(p.brand_id)) : req.product_brand_id ? esc(brandName(Number(req.product_brand_id))) : ''], ['카테고리', esc(p?.category || req.product_category || '')],
        ['촬영 컬러', join(req.shoot_colors)], ['촬영 제품 옵션', join(req.shoot_options)],
        ['촬영 목적', etc(req.purpose, req.purpose_etc)], ['촬영 유형', etc(req.shoot_types, req.shoot_types_etc)],
        ['촬영 장소', etc(req.location, req.location_etc)], ['촬영 최소 수량(컷)', esc(req.quantity ?? '')],
        ['촬영 희망일', req.desired_shoot_date ? fmtDate(req.desired_shoot_date) : ''],
        ['우선순위', esc(req.priority || '')], ['희망 완료일', req.due_date ? fmtDate(req.due_date) : ''],
        ['촬영 유의사항', req.caution ? nl(req.caution) : '', true], ['촬영 레퍼런스 URL', req.reference_url ? linkify(req.reference_url) : '', true],
        ['추가 요청사항', req.request_note ? nl(req.request_note) : '', true],
      ])) + attached('촬영 제품 이미지', files.prodimg) + attached('첨부파일', files.req);
  },
  collab(r) {
    return section('', fields([
      ['협업 목적', etc(r.purpose, r.purpose_etc)], ['요청 일자', r.req_date ? fmtDate(r.req_date) : ''],
      ['요청 시간', r.time_start || r.time_end ? esc(`${time(r.time_start) || '?'} ~ ${time(r.time_end) || '?'}`) : ''], ['장소', esc(r.location || '')],
      ['요청 받는 자', esc((r.assignee_ids || []).map(profileName).join(', ') || '물류/발주팀 전체'), true],
      ['협업 이유', r.reason ? nl(r.reason) : '', true],
    ]));
  },
  dev(r) {
    return section('', fields([
      ['요청 유형', esc(r.req_type || '')], ['관련 화면', esc(r.area || '')], ['우선순위', esc(r.priority || '')],
      ['제목', esc(r.title || ''), true], ['요청 내용', r.body ? nl(r.body) : '', true],
    ]));
  },
};

export function draftView(d) {
  return `${(VIEWS[d.kind] || (() => '<p class="empty">미리볼 수 없는 글입니다.</p>'))(d.payload || {})}
    <p class="muted small">저장 ${fmtDateTime(d.updated_at)} · 나만 볼 수 있습니다.${['collab', 'dev'].includes(d.kind) ? ' 첨부파일은 임시저장되지 않아 여기에 나오지 않습니다.' : ''}</p>`;
}
