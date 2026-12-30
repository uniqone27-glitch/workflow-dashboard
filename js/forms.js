import { S, can, byUploaded, isDone, categoryList, productColors, product, pname, launchOf, requests, requestType, brandName, loadTable, productImages, ensureUrls, attachmentsOf, shootOnlyProducts, shootProductImages } from './store.js?v=202612301519';
import { KINDS, PRIORITIES, CATEGORIES, PRODUCT_KINDS, CATEGORY_SPECS, PACKAGE_TYPES, SHOOT_PURPOSES,
  SHOOT_TYPES, SHOOT_LOCATIONS, CHANNELS, USAGES, usageOf, optionNames, designLegacy } from './constants.js?v=202612301519';
import { $, $$, esc, openModal, toast, errMsg, readForm, options, checks, statusPill, fmtDate, fmtDateTime, timeAgo, confirmBox, keepUploadable } from './ui.js?v=202612301519';
import { openDetail, openProduct, uploadFiles, storeFile, productGallery, specSummary, specFields, careEditor, readCare, bindCare } from './detail.js?v=202612301519';
import { draftView, draftTitle, draftSub } from './draftview.js?v=202612301519';

// ---------------------------------------------------------------- 제품 입력 섹션
// same: 다중 옵션의 2번째 옵션부터 — '전 옵션 동일'로 지정된 항목 키 집합 (null 이면 선택 없음)
function specInputs(list, specs = {}, same = null) {
  return list.map((s) => {
    const isSame = same?.has(s.key);
    const dis = isSame ? 'disabled' : '';
    return `
    <label class="field ${s.wide ? 'wide' : ''}"><span class="spec-label">${esc(s.label)}
      ${same ? `<select class="same-sel" data-same="${s.key}">${options([['direct', '직접 입력'], ['same', '전 옵션 동일']], isSame ? 'same' : 'direct')}</select>` : ''}</span>
      ${s.options ? `<select class="input" data-spec="${s.key}" ${dis}>${options(s.options, specs[s.key] || '', { empty: '선택' })}</select>`
        : s.type === 'textarea' ? `<textarea class="input" rows="2" data-spec="${s.key}" ${dis}>${esc(specs[s.key] || '')}</textarea>`
        : `<input class="input" data-spec="${s.key}" value="${esc(specs[s.key] || '')}" ${dis}>`}
    </label>`;
  }).join('');
}
// '전 옵션 동일' 항목을 바로 앞 옵션의 값으로 채운 결과
function resolveVariants(variants) {
  const out = [];
  variants.forEach((v, n) => {
    const r = { ...v };
    (v._same || []).forEach((k) => { r[k] = n ? out[n - 1][k] ?? '' : ''; });
    out.push(r);
  });
  return out;
}
const chgRow = (c = {}) => `<div class="chg-row">
  <input class="input" data-k="field" value="${esc(c.field || '')}" placeholder="변경 항목 (예: 프레임 두께)">
  <input class="input" data-k="before" value="${esc(c.before || '')}" placeholder="기존">
  <span>→</span>
  <input class="input" data-k="after" value="${esc(c.after || '')}" placeholder="변경">
  <button type="button" class="icon-btn" data-rm>✕</button></div>`;

function productSection(p = {}, { withImages = true } = {}) {
  const brands = S.data.brands.filter((b) => b.active || String(b.id) === String(p.brand_id));
  return `<div class="prod-fields">
    <fieldset><legend>기본 정보</legend><div class="form-grid prod-basic">
      <label class="field"><span>브랜드 <b class="req">*</b></span><select class="input" name="brand_id" required>${options(brands.map((b) => [String(b.id), b.name]), String(p.brand_id ?? ''), { empty: '선택' })}</select></label>
      <label class="field"><span>제품 카테고리 <b class="req">*</b></span><select class="input" name="category" required>${options(categoryList(p.category), p.category, { empty: '선택' })}</select></label>
      <label class="field"><span>유통 제품명(한글) <b class="req">*</b></span><input class="input" name="retail_name" required value="${esc(p.retail_name || '')}" placeholder="예: 본스 1인 소파"></label>
      <label class="field"><span>유통 제품명(영문)</span><input class="input" name="retail_name_en" value="${esc(p.retail_name_en || '')}" placeholder="예: BONS 1-Seater Sofa"></label>
      <label class="field wide"><span>요청 구분 <b class="req">*</b></span><select class="input" name="product_kind" required>${options(PRODUCT_KINDS, p.product_kind || '신제품')}</select></label>
      <label class="field"><span>입고 예정일</span><input class="input" type="date" name="arrival_date" value="${esc(p.arrival_date || '')}"></label>
      <label class="field"><span>입고 예정 수량(옵션 총 수량 합계)</span><input class="input" type="number" min="0" step="1" name="arrival_qty" value="${esc(p.arrival_qty ?? '')}" placeholder="예: 300"></label>
    </div></fieldset>
    <fieldset><legend>카테고리별 세부 사양</legend>
      <div class="cat-specs"></div>
      <div class="chg-box">
        <h4>사양 변경사항 <small class="muted">리뉴얼 제품의 기존 → 변경 내용</small></h4>
        <div class="chg-rows">${(p.spec_changes || []).map(chgRow).join('')}</div>
        <button type="button" class="btn btn-sm" data-add-chg>+ 변경 항목 추가</button>
      </div>
      <label class="field wide"><span>추가 설명 (예외적인 제품 특징)</span><textarea class="input" rows="2" data-pnote>${esc(p.spec_notes || '')}</textarea></label>
    </fieldset>
    ${withImages ? `<fieldset><legend>제품 이미지</legend>
      ${fileDrop('pimg', { accept: 'image/*', text: '이미지 파일을 선택하세요 (여러 장 가능)' })}</fieldset>` : ''}
  </div>`;
}

function bindProductSection(root, p = {}) {
  const sec = $('.prod-fields', root);
  if (!sec) return;
  const sp0 = p.specs || {};
  const multi0 = sp0.option_mode === 'multi';
  const st = sec._spec || (sec._spec = {
    mode: multi0 ? 'multi' : 'single',
    single: multi0 ? {} : { ...sp0 },
    variants: multi0 ? structuredClone(sp0.variants || []) : [],
  });
  const catSel = $('[name=category]', sec);
  const box = $('.cat-specs', sec);
  // 현재 화면의 입력값을 상태에 반영
  const capture = () => {
    if (st.mode === 'single') $$('[data-spec]', box).forEach((i) => { st.single[i.dataset.spec] = i.value; });
    else $$('[data-variant]', box).forEach((card, n) => {
      const v = st.variants[n] || (st.variants[n] = {});
      v.name = $('[data-vname]', card).value;
      const same = new Set();
      $$('[data-spec]', card).forEach((i) => {
        const k = i.dataset.spec;
        if ($(`[data-same="${k}"]`, card)?.value === 'same') same.add(k);
        else v[k] = i.value;
      });
      v._same = [...same];
    });
  };
  sec._captureSpecs = capture;
  const drawCat = () => {
    const list = CATEGORY_SPECS[catSel.value] || [];
    if (!list.length) { box.innerHTML = '<p class="muted small">제품 카테고리를 선택하면 세부 사양 입력란이 나타납니다.</p>'; return; }
    box.innerHTML = `<div class="cat-head"><h4>${esc(catSel.value)} 세부 사양</h4>
        <div class="seg-ctl"><button type="button" data-optmode="single" class="${st.mode === 'single' ? 'on' : ''}">단일 옵션</button>
          <button type="button" data-optmode="multi" class="${st.mode === 'multi' ? 'on' : ''}">다중 옵션</button></div></div>
      ${st.mode === 'single' ? `<div class="form-grid">${specInputs(list, st.single)}</div>`
        : `<p class="muted small">옵션마다 사양을 입력합니다. 두 번째 옵션부터는 항목별로 「전 옵션 동일」을 고르면 바로 앞 옵션의 값이 그대로 들어갑니다.</p>${resolveVariants(st.variants).map((v, n) => `
          <div class="variant-card" data-variant>
            <div class="variant-head"><b>옵션 ${n + 1}</b><input class="input" data-vname value="${esc(v.name || '')}" placeholder="옵션명 (예: 오크 1200)">
              <button type="button" class="icon-btn" data-rm-variant="${n}" title="옵션 삭제">✕</button></div>
            <div class="form-grid">${specInputs(list, v, n ? new Set(v._same || []) : null)}</div>
          </div>`).join('')}
          <button type="button" class="btn btn-sm" data-add-variant>+ 옵션 추가</button>`}`;
  };
  catSel.addEventListener('change', () => { capture(); drawCat(); });
  // '전 옵션 동일' 항목은 앞 옵션 값을 따라가도록 즉시 반영
  const refreshSame = () => {
    const cards = $$('[data-variant]', box);
    cards.forEach((card, n) => {
      if (!n) return;
      $$('[data-same]', card).forEach((sel) => {
        const k = sel.dataset.same;
        const inp = $(`[data-spec="${k}"]`, card);
        const same = sel.value === 'same';
        inp.disabled = same;
        if (same) inp.value = $(`[data-spec="${k}"]`, cards[n - 1])?.value ?? '';
      });
    });
  };
  box.addEventListener('input', refreshSame);
  box.addEventListener('change', refreshSame);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.optmode && b.dataset.optmode !== st.mode) {
      capture();
      st.mode = b.dataset.optmode;
      if (st.mode === 'multi' && !st.variants.length) st.variants = [{ ...st.single, name: '' }, {}];
      drawCat();
    } else if (b.matches('[data-add-variant]')) { capture(); st.variants.push({}); drawCat(); }
    else if (b.dataset.rmVariant !== undefined) { capture(); st.variants.splice(Number(b.dataset.rmVariant), 1); drawCat(); }
  });
  drawCat();
  const kindSel = $('[name=product_kind]', sec);
  const chg = () => { $('.chg-box', sec).hidden = kindSel.value === '신제품' && !$$('.chg-row', sec).length; };
  kindSel.addEventListener('change', chg);
  chg();
  sec.addEventListener('click', (e) => {
    if (e.target.matches('[data-add-chg]')) $('.chg-rows', sec).insertAdjacentHTML('beforeend', chgRow());
    if (e.target.matches('[data-rm]')) e.target.parentElement.remove();
  });
}

function readProductSection(root) {
  const sec = $('.prod-fields', root);
  const basic = readForm($('.prod-basic', sec));
  sec._captureSpecs?.();
  const st = sec._spec || { mode: 'single', single: {}, variants: [] };
  const trimObj = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v));
  const specs = st.mode === 'multi'
    ? { option_mode: 'multi', variants: resolveVariants(st.variants).map((v) => {
        const { _same, ...rest } = v;
        const o = trimObj(rest);
        if (_same?.length) o._same = _same;
        return o;
      }).filter((v) => Object.keys(v).some((k) => k !== '_same')) }
    : trimObj(st.single);
  const rows = (sel, keys) => $$(sel, sec).map((r) => Object.fromEntries(keys.map((k) => [k, $(`[data-k=${k}]`, r).value.trim()])))
    .filter((o) => Object.values(o).some(Boolean));
  return {
    ...basic,
    brand_id: basic.brand_id ? Number(basic.brand_id) : null,
    arrival_qty: basic.arrival_qty != null && basic.arrival_qty !== '' ? Number(basic.arrival_qty) : null,
    specs,
    spec_changes: rows('.chg-row', ['field', 'before', 'after']),
    spec_notes: $('[data-pnote]', sec).value.trim() || null,
  };
}

// ---------------------------------------------------------------- 제품 선택 / 자동 표시
// fromShoot: 04 촬영 요청에만 있는 제품도 함께 보여 줄 때 고른 촬영 요청 id (없으면 null, 안 보여 줄 때는 undefined) (v1.85)
function productPicker(selected, { required = true, brandFilter = null, manual = false, flat = false, fromShoot } = {}) {
  // 이미 연결된 제품은 브랜드가 달라도 목록에 남김: 수정 저장할 때 연결이 끊기지 않게 (v1.81)
  const list = S.data.products.filter((p) => !brandFilter || String(p.brand_id) === String(brandFilter) || p.id === selected);
  const byBrand = {};
  list.forEach((p) => { (byBrand[brandName(p.brand_id)] ||= []).push(p); });
  return `<select class="input" name="product_id" ${required ? 'required' : ''}>
    <option value="">${required ? '제품을 선택하세요' : '선택'}</option>
    ${flat ? list.map((p) => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(pname(p))} · ${esc(p.category)} · ${esc(p.product_kind)}</option>`).join('')
      : Object.entries(byBrand).map(([b, ps]) => `<optgroup label="${esc(b)}">${ps.map((p) => `
      <option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${esc(pname(p))} · ${esc(p.category)} · ${esc(p.product_kind)}</option>`).join('')}</optgroup>`).join('')}
    ${fromShoot === undefined ? '' : shootOnlyProducts(fromShoot).filter((r) => !brandFilter || String(r.product_brand_id) === String(brandFilter) || r.id === fromShoot)
      .map((r) => `<option value="shoot:${r.id}" ${r.id === fromShoot ? 'selected' : ''}>${esc([r.product_retail_name, r.product_category, '촬영 요청'].filter(Boolean).join(' · '))}</option>`).join('')}
    ${manual ? `<option value="__manual" ${selected === '__manual' ? 'selected' : ''}>직접 입력</option>` : ''}
  </select>`;
}

// 디자인 작업 요청 새 양식 (v1.67): 「직접 입력」 제품 — 온라인명·유통명(한글/영문) + 카테고리 스펙을 직접 적음
// 저장: design_requests.manual_product (jsonb). 이 칸이 데이터베이스에 생기기 전에는 「직접 입력」을 보여 주지 않음
const manualReady = () => /[?&]demo=1/.test(location.search) || (S.data.design_requests || []).some((r) => 'manual_product' in r);
// 마케팅 소구 포인트(3-CORE) 표 (v1.70): DB에 core_points 칸이 생긴 뒤에만 보임
const coreReady = () => /[?&]demo=1/.test(location.search) || (S.data.design_requests || []).some((r) => 'core_points' in r);
const CORE_COLS = [
  ['kbf', 'KBF', 'Key Buying Factor', '예: 관리 편의성'],
  ['pod', 'POD', 'Point of Difference', '예: 오염에 강한 특수 세라믹 상판'],
  ['usp', 'USP', 'Unique Selling Proposition', '예: 일상의 얼룩 걱정을 덜어주는 식탁'],
];
// v1.71: 촬영 컬러처럼 빈 줄 1개로 시작, 「+ 줄 추가」로 늘림
const coreRows = (v) => (Array.isArray(v) && v.length ? v : [{}]);
function coreSection(rows) {
  return `<fieldset class="core-set"><legend>2. 마케팅 소구 포인트(3-CORE)</legend>
    <div class="core-wrap"><table class="core-table">
      <thead><tr>${CORE_COLS.map(([, a, f]) => `<th>${a}<small>${f}</small></th>`).join('')}<th></th></tr></thead>
      <tbody>${rows.map((row, i) => `<tr>${CORE_COLS.map(([k, , , ph]) => `<td><textarea class="input" rows="2" data-core="${k}" placeholder="${i === 0 ? ph : ''}">${esc(row[k] || '')}</textarea></td>`).join('')}
        <td><button type="button" class="chip-x" data-rm-core="${i}" title="줄 삭제">✕</button></td></tr>`).join('')}</tbody>
    </table></div>
    <button type="button" class="btn btn-sm" data-add-core>+ 줄 추가</button>
  </fieldset>`;
}
const readCore = (root) => $$('.core-table tbody tr', root).map((tr) => Object.fromEntries(CORE_COLS.map(([k]) => [k, $(`[data-core="${k}"]`, tr).value])));
const cleanCore = (rows) => (rows || []).map((x) => Object.fromEntries(CORE_COLS.map(([k]) => [k, String(x[k] || '').trim()]))).filter((x) => x.kbf || x.pod || x.usp);
const MP_NAMES = [['online_name', '온라인명(한글)'], ['online_name_en', '온라인명(영문)'], ['retail_name', '유통명(한글)'], ['retail_name_en', '유통명(영문)']];
export const mpName = (mp) => (mp && (mp.retail_name || mp.online_name || mp.retail_name_en || mp.online_name_en)) || '';
function manualProductBlock(mp = {}, edit = null) {
  const sp = mp.specs || {};
  const list = CATEGORY_SPECS[mp.category] || [];
  const multi = sp.option_mode === 'multi';
  const inp = (s, o) => {
    const v = o[s.key] || '';
    if (s.many) {
      const on = String(v).split(', ').filter((x) => s.options.includes(x));
      const joined = on.join(', ');
      return `<select class="input" data-many data-mspec="${s.key}">${options(s.options, joined, { empty: '선택' })}${on.length > 1 ? `<option value="${esc(joined)}" selected hidden>${esc(joined)}</option>` : ''}</select>`;
    }
    if (s.options) return `<select class="input" data-mspec="${s.key}">${options(s.options, v, { empty: '선택' })}</select>`;
    if (s.type === 'textarea' || s.wide) return `<textarea class="input" rows="2" data-mspec="${s.key}">${esc(v)}</textarea>`;
    return `<input class="input" data-mspec="${s.key}" value="${esc(v)}">`;
  };
  // same: 두 번째 옵션부터 「앞 옵션과 동일」인 항목 (null 이면 선택 없음)
  const grid = (o, same = null) => `<div class="spec-boxes">${list.map((s) => {
    const on = same?.has(s.key);
    return `<label class="spec-box${s.wide || s.type === 'textarea' ? ' wide' : ''}${on ? ' is-same' : ''}"${same ? ` data-msame="${s.key}"` : ''}><span>${esc(s.label)}</span>${inp(s, o)}
      ${same ? `<button type="button" class="same-back" data-mback title="앞 옵션과 같게 되돌리기" aria-label="${esc(s.label)} 앞 옵션과 같게 되돌리기">↺ 앞과 같게</button>` : ''}</label>`;
  }).join('')}</div>`;
  const vars = multi ? followVariants(sp.variants) : [];
  // 옵션별 스펙 (v1.83)
  const specArea = !list.length ? '' : `
      <div class="mopt-head"><div class="seg-ctl"><button type="button" data-mopt="single" class="${multi ? '' : 'on'}">단일 옵션</button>
        <button type="button" data-mopt="multi" class="${multi ? 'on' : ''}">다중 옵션</button></div>
        <small class="muted">${multi ? '두 번째 옵션부터는 앞 옵션 값이 흐린 글씨로 들어옵니다. 다른 항목만 눌러서 고쳐 주세요.' : '사이즈나 색상이 여러 개면 「다중 옵션」을 눌러 옵션별로 적어 주세요.'}</small></div>
      ${multi ? `${vars.map((v, n) => `<div class="variant-card" data-mvariant>
        <div class="variant-head"><b>옵션 ${n + 1}</b><input class="input" data-mvname value="${esc(v.name || '')}" placeholder="옵션명 (예: 화이트 1200)" aria-label="옵션 ${n + 1} 이름">
          ${vars.length > 1 ? `<button type="button" class="icon-btn" data-mvrm="${n}" title="옵션 삭제" aria-label="옵션 ${n + 1} 삭제">✕</button>` : ''}</div>
        ${grid(v, n ? new Set(v._same || []) : null)}</div>`).join('')}
      <button type="button" class="btn btn-sm" data-mvadd>+ 옵션 추가</button>` : grid(sp)}`;
  return `
    <div class="product-info spec-form manual-prod"><div class="grow">
      <div class="mimg-box"><span class="care-label">제품 이미지</span>
        ${edit ? '<div class="file-list existing" data-existing="product_image"></div>' : ''}
        ${fileDrop('prodimg', { accept: 'image/*', text: edit ? '이미지 추가 (저장 시 업로드)' : '이미지 파일 선택 (여러 장 가능)' })}</div>
      <div class="spec-boxes name-boxes">
        ${MP_NAMES.map(([k, l]) => `<label class="spec-box"><span>${l}</span><input class="input" data-mp="${k}" value="${esc(mp[k] || '')}"></label>`).join('')}
      </div>
      <div class="spec-boxes">
        <label class="spec-box"><span>카테고리 <small class="muted">고르면 스펙 칸이 나옵니다</small></span><select class="input" data-mp="category">${options(categoryList(mp.category), mp.category || '', { empty: '선택' })}</select></label>
      </div>
      ${specArea}
      <div class="spec-boxes"><label class="spec-box wide"><span>특이사항</span><textarea class="input" rows="2" data-mp="spec_notes">${esc(mp.spec_notes || '')}</textarea></label></div>
      ${careEditor(mp.care_guide)}
      <p class="muted small">등록되지 않은 제품입니다. 온라인명·유통명 중 하나 이상과 아는 스펙을 적어 주세요.</p>
    </div></div>`;
}
// 직접 입력 제품의 옵션별 스펙 (v1.83). 저장 모양은 등록 제품과 같음: specs = { option_mode: 'multi', variants: [{ name, 항목: 값, _same: [항목] }] }
const mpKeys = (mp) => (CATEGORY_SPECS[mp?.category] || []).map((s) => s.key);
// 「앞 옵션과 동일」 항목을 바로 앞 옵션 값으로 채움 (첫 옵션은 가진 값 그대로)
function followVariants(variants) {
  const out = [];
  (variants || []).forEach((v, n) => {
    const r = { ...v };
    if (n) (v._same || []).forEach((k) => { r[k] = out[n - 1][k] ?? ''; });
    else delete r._same;
    out.push(r);
  });
  return out;
}
// 단일 ↔ 다중: 단일 값과 옵션 1은 같은 값이고, 나머지 옵션은 되돌릴 수 있게 남겨 둠
function switchOptionMode(mp, mode) {
  const sp = mp.specs || {};
  const keys = mpKeys(mp);
  const vs = followVariants(sp.variants);
  const vals = (o = {}) => Object.fromEntries(keys.map((k) => [k, o[k] || '']));
  if (mode === 'single') return { ...mp, specs: { ...sp, ...vals(vs[0]), variants: vs, option_mode: 'single' } };
  const first = { name: '', ...vs[0], ...vals(sp) };
  return { ...mp, specs: { ...sp, option_mode: 'multi', variants: [first, ...(vs.length > 1 ? vs.slice(1) : [{ _same: keys }])] } };
}
// 카테고리가 바뀌어 새로 생긴 항목은 두 번째 옵션부터 「앞 옵션과 동일」로 시작
function followNewKeys(mp, prevKeys) {
  const vs = mp.specs?.variants;
  if (!vs?.length) return mp;
  const added = mpKeys(mp).filter((k) => !prevKeys.includes(k));
  return { ...mp, specs: { ...mp.specs, variants: vs.map((v, n) => (n ? { ...v, _same: [...new Set([...(v._same || []), ...added.filter((k) => !(k in v))])] } : v)) } };
}
// 04 촬영 요청에만 있는 제품을 고르면 그 요청의 이름·카테고리·컬러로 채움 (v1.85). 같은 제품을 적던 중이면 적은 값이 우선
function manualFromShoot(r, cur = {}) {
  const same = !cur.retail_name || cur.retail_name === r.product_retail_name;
  const typed = same ? Object.fromEntries(Object.entries(cur).filter(([k, v]) => k !== 'specs' && v && v.length)) : {};
  const mp = { retail_name: r.product_retail_name, online_name: r.product_online_name || '', category: r.product_category || '', ...typed };
  const old = same && Object.keys(cleanManualProduct({ ...cur, category: mp.category }).specs || {}).length ? cur.specs : null;
  if (old) return { ...mp, specs: old };
  const colors = (r.shoot_colors || []).filter(Boolean);
  const colorKey = mpKeys(mp).find((k) => /color$/.test(k));
  if (!colors.length) return mp;
  if (!colorKey) return { ...mp, spec_notes: mp.spec_notes || `컬러: ${colors.join(', ')}` };
  if (colors.length === 1) return { ...mp, specs: { [colorKey]: colors[0] } };
  const rest = mpKeys(mp).filter((k) => k !== colorKey);
  return { ...mp, specs: { option_mode: 'multi', variants: colors.map((c, n) => ({ name: c, [colorKey]: c, ...(n ? { _same: rest } : {}) })) } };
}
function readManualProduct(root, prev = {}) {
  const mp = { ...prev, specs: { ...(prev.specs || {}) } };
  $$('[data-mp]', root).forEach((i) => { mp[i.dataset.mp] = i.value.trim(); });
  const cards = $$('[data-mvariant]', root);
  if (cards.length) {
    mp.specs.variants = cards.map((card, n) => {
      const v = { ...(prev.specs?.variants?.[n] || {}), name: $('[data-mvname]', card).value.trim() };
      $$('[data-mspec]', card).forEach((i) => { v[i.dataset.mspec] = i.value.trim(); });
      // 지금 화면에 없는(다른 카테고리) 항목의 표시는 남겨 둠
      const shown = $$('[data-msame]', card).map((b) => b.dataset.msame);
      v._same = [...(v._same || []).filter((k) => !shown.includes(k)), ...$$('.is-same[data-msame]', card).map((b) => b.dataset.msame)];
      return v;
    });
  } else $$('[data-mspec]', root).forEach((i) => { mp.specs[i.dataset.mspec] = i.value.trim(); });
  if ($('[data-care]', root)) mp.care_guide = readCare(root);
  return mp;
}
function cleanManualProduct(mp = {}) {
  const list = mpKeys(mp);
  const pick = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => list.includes(k) && v));
  let specs = pick(mp.specs);
  if (list.length && mp.specs?.option_mode === 'multi') {
    // 이름이 없고 앞 옵션과 모두 같은(또는 빈) 옵션은 저장하지 않음
    const variants = followVariants(mp.specs.variants).map((v, n) => {
      const same = n ? (v._same || []).filter((k) => list.includes(k)) : [];
      const own = v.name || (n ? same.length < list.length : Object.keys(pick(v)).length);
      return own ? { ...(v.name ? { name: v.name } : {}), ...pick(v), ...(same.length ? { _same: same } : {}) } : null;
    }).filter(Boolean);
    if (variants.length) delete variants[0]._same;
    specs = variants.length ? { option_mode: 'multi', variants } : {};
  }
  const care = (mp.care_guide || []).filter(Boolean);
  const out = Object.fromEntries(Object.entries({ ...mp, care_guide: care.length ? care : null }).filter(([k, v]) => k !== 'specs' && v));
  if (Object.keys(specs).length) out.specs = specs;
  return out;
}

// 등록 제품을 고른 새 양식 (v1.68): 스펙 위에 온라인명(요청자가 적음) · 유통명(물류/발주팀 등록 값 자동)
function productNameBoxes(p, mp = {}) {
  const ro = (l, v) => `<div class="spec-box"><span>${l} <small class="muted">자동</small></span><div class="spec-val" title="${esc(v || '')}">${v ? esc(v) : '<span class="muted">-</span>'}</div></div>`;
  const online = manualReady() ? `
    <label class="spec-box"><span>온라인명(한글)</span><input class="input" data-mp="online_name" value="${esc(mp.online_name ?? p.online_name ?? '')}"></label>
    <label class="spec-box"><span>온라인명(영문)</span><input class="input" data-mp="online_name_en" value="${esc(mp.online_name_en || '')}"></label>` : '';
  // v1.69: 윗줄 온라인명 두 칸, 아랫줄 유통명 두 칸
  return `<div class="spec-boxes name-boxes">${online}${ro('유통명(한글)', p.retail_name)}${ro('유통명(영문)', p.retail_name_en)}</div>`;
}

function productInfo(pid, kind, { compact = false, mp = {} } = {}) {
  const p = product(pid);
  if (!p) return '';
  // 디자인 작업 요청 새 양식 (v1.65): 제품 이미지와 스펙 정보만
  // v1.66: 스펙은 항목마다 칸으로 자동 입력
  if (compact) return `
    <div class="product-info spec-form">
      ${productGallery(pid)}
      <div class="grow">${kind === 'design' ? productNameBoxes(p, mp) : ''}<div style="margin-top:10px">${specFields(p)}</div>${kind === 'design' && manualReady() ? careEditor(mp.care_guide) : ''}</div>
    </div>`;
  const open = requests(kind).filter((r) => r.product_id === pid && !r.cancelled && !isDone(r));
  return `
    ${open.length ? `<div class="dup-warn"><strong>이 제품에 진행 중인 ${KINDS[kind].short} 업무가 ${open.length}건 있습니다.</strong>
      <span>중복 요청인지 확인하세요. 추가 작업이 필요하면 그대로 진행해도 됩니다.</span>
      ${open.map((r) => `<button type="button" class="mini-row" data-open-req="${kind}:${r.id}"><span class="grow"><strong>${esc(r.code)}</strong> <small>${esc(requestType({ ...r, _kind: kind }))} · 희망 ${fmtDate(r.due_date)}</small></span>${statusPill(r.status)}</button>`).join('')}
    </div>` : ''}
    <div class="product-info">
      ${productGallery(pid)}
      <div class="grow">
        <div class="muted small">${esc(brandName(p.brand_id))} · ${esc(p.category)} · ${esc(p.product_kind)} · 입고 예정 ${fmtDate(p.arrival_date)}${p.arrival_qty != null ? ` · ${esc(p.arrival_qty)}개` : ''}</div>
        <strong>${esc(pname(p))}</strong>
        ${specSummary(p)}
        ${p.spec_changes?.length ? `<div class="small"><b>변경사항</b> ${p.spec_changes.map((c) => `${esc(c.field)}: ${esc(c.before)} → ${esc(c.after)}`).join(' · ')}</div>` : ''}
        ${p.spec_notes ? `<div class="small"><b>특이사항</b> ${esc(p.spec_notes)}</div>` : ''}
        <div class="row gap-sm"><span class="muted small">제품 사양은 물류/발주팀 등록 정보로 고정됩니다.</span>
          <button type="button" class="btn-link small" data-correction="${p.id}">정보 오류 수정 요청</button></div>
      </div>
    </div>`;
}

async function requestCorrection(pid) {
  const text = await confirmBox('제품 정보의 어떤 부분이 잘못되었나요? 물류/발주팀에 알림이 전달됩니다.', { ok: '수정 요청 보내기', input: '예: 상판 두께가 25mm가 아니라 30mm입니다' });
  if (!text || text === true) return;
  try {
    await S.db.insert('comments', { entity_type: 'product', entity_id: pid, kind: 'correction', body: text });
    await loadTable('comments');
    toast('수정 요청을 남겼습니다.');
  } catch (e) { toast(errMsg(e), 'error'); }
}

// ---------------------------------------------------------------- 촬영 참고 이미지: 기존 이미지 선택 / 새 업로드
const isImgAtt = (a) => /^image\//.test(a.mime_type || '') || /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(a.file_name || '');
// 물류/발주팀이 올린 이미지: 제품 이미지 + 해당 제품 패키지 요청에 첨부된 이미지
function logisticsImages(pid) {
  if (!pid) return [];
  const pkgIds = new Set(S.data.package_requests.filter((r) => r.product_id === pid).map((r) => r.id));
  const seen = new Set();
  return S.data.attachments.filter((a) => isImgAtt(a) && (
    (a.entity_type === 'product' && a.entity_id === pid) || (a.entity_type === 'package' && pkgIds.has(a.entity_id))
  )).filter((a) => !seen.has(a.storage_path) && seen.add(a.storage_path));
}
// 촬영 제품 이미지: 물류/발주팀 등록 이미지 선택 + 촬영 제품 이미지 추가 업로드
function shootProductImgField(r) {
  const imgs = logisticsImages(r.product_id);
  const picked = new Set(r.ref_existing || []);
  return `<div class="field wide ref-field"><span>촬영 제품 이미지</span>
    <div class="ref-sec">
      <h5>물류/발주팀 등록 이미지에서 선택</h5>
      ${!r.product_id ? `<p class="muted small">${r._manual ? '직접 입력한 제품은 물류/발주팀 등록 이미지가 없습니다. 아래에서 촬영 제품 이미지를 추가하세요.' : '먼저 제품을 선택하세요.'}</p>`
        : imgs.length ? `<div class="ref-pick">${imgs.map((a) => `
          <label class="ref-item"><input type="checkbox" data-multi name="ref_existing" value="${a.id}" ${picked.has(a.id) ? 'checked' : ''}>
            <img data-src-path="${esc(a.storage_path)}" src="${esc(S.urls[a.storage_path] || '')}" alt=""><span>${esc(a.file_name)}</span></label>`).join('')}</div>
          <p class="muted small">선택한 이미지는 다시 업로드하지 않고 원본 파일을 그대로 연결합니다.</p>`
        : '<p class="muted small">이 제품에 물류/발주팀이 등록한 이미지가 없습니다.</p>'}
    </div>
    <div class="ref-sec">
      <h5>촬영 제품 이미지 추가 <small class="muted">물류/발주팀 이미지 외에 촬영할 제품 이미지가 더 있으면 첨부하세요</small></h5>
      ${fileDrop('prodimg', { accept: 'image/*', text: '이미지 파일 선택 (여러 장 가능)' })}
    </div>
  </div>`;
}
// 참고 이미지: 레퍼런스 이미지 업로드
function shootRefField() {
  return `<div class="field wide ref-field"><span>참고 이미지 첨부</span>
    <div class="ref-sec">
      <h5>레퍼런스 이미지 업로드 <small class="muted">원하는 촬영 분위기·구도 등 참고 이미지</small></h5>
      ${fileDrop('req', { accept: 'image/*', text: '이미지 파일 선택 (여러 장 가능)' })}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- 파일 선택 (선택한 파일 개별 삭제·추가 가능)
function fileDrop(key, { accept = '', text = '파일 선택 (여러 개 가능)' } = {}) {
  return `<label class="dropzone"><input type="file" multiple ${accept ? `accept="${accept}"` : ''} data-pick="${key}"><span>${esc(text)}</span></label>
    <div class="file-list" data-picked="${key}"></div>`;
}
const isImgFile = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(f.name);
const isImgAtt0 = (a) => /^image\//.test(a.mime_type || '') || /\.(png|jpe?g|gif|webp|svg|heic)$/i.test(a.file_name || '');

// ---------------------------------------------------------------- 패키지 규격: 단일 / 다중 패키지
// 다중 패키지는 한 줄에 하나씩 "[패키지명] 규격" 형식으로 저장
function parsePkgSpec(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length && lines.every((l) => /^\[[^\]]*\]/.test(l))) {
    return { mode: 'multi', rows: lines.map((l) => { const m = l.match(/^\[([^\]]*)\]\s*(.*)$/); return { name: m[1], spec: m[2] }; }) };
  }
  return { mode: 'single', single: String(text || ''), rows: [] };
}
const pkgRow = (r = {}, n = 0) => `<div class="pkg-row">
  <input class="input" data-pk="name" value="${esc(r.name || '')}" placeholder="패키지명 (예: 패키지 ${n + 1} · 상판)">
  <input class="input" data-pk="spec" value="${esc(r.spec || '')}" placeholder="가로 × 세로 × 높이(mm), 재질 (예: 1250 × 1250 × 120, 골판지 5겹)">
  <button type="button" class="icon-btn" data-rm-pkg>✕</button></div>`;
function pkgSpecField(r) {
  const cur = r.pkg_mode ? { mode: r.pkg_mode, single: r.pkg_single ?? '', rows: r.pkg_rows || [] } : parsePkgSpec(r.package_spec);
  if (cur.mode === 'multi' && !cur.rows.length) cur.rows = [{}, {}];
  return `<div class="field wide pkg-spec"><span>패키지 규격(mm)</span>
    <div class="seg-ctl sm"><button type="button" data-pkgmode="single" class="${cur.mode === 'single' ? 'on' : ''}">단일 패키지</button>
      <button type="button" data-pkgmode="multi" class="${cur.mode === 'multi' ? 'on' : ''}">다중 패키지</button></div>
    <input type="hidden" name="pkg_mode" value="${cur.mode}">
    <input type="hidden" name="package_spec" value="">
    <div data-pkg-pane="single" ${cur.mode === 'single' ? '' : 'hidden'}><input class="input" data-pkg-single value="${esc(cur.single || '')}" placeholder="예: 1250 × 1250 × 120, 골판지 5겹"></div>
    <div data-pkg-pane="multi" ${cur.mode === 'multi' ? '' : 'hidden'}>
      <div class="pkg-rows">${cur.rows.map(pkgRow).join('')}</div>
      <button type="button" class="btn btn-sm" data-add-pkg>+ 패키지 추가</button>
    </div>
  </div>`;
}
function bindPkgSpec(root) {
  const box = $('.pkg-spec', root);
  if (!box) return;
  const sync = () => {
    const mode = $('[name=pkg_mode]', box).value;
    const rows = $$('.pkg-row', box).map((r, n) => ({ name: $('[data-pk=name]', r).value.trim() || `패키지 ${n + 1}`, spec: $('[data-pk=spec]', r).value.trim() }))
      .filter((r) => r.spec);
    $('[name=package_spec]', box).value = mode === 'multi' ? rows.map((r) => `[${r.name}] ${r.spec}`).join('\n') : $('[data-pkg-single]', box).value.trim();
  };
  box.addEventListener('input', sync);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pkgmode) {
      $('[name=pkg_mode]', box).value = b.dataset.pkgmode;
      $$('[data-pkgmode]', box).forEach((x) => x.classList.toggle('on', x === b));
      $$('[data-pkg-pane]', box).forEach((x) => { x.hidden = x.dataset.pkgPane !== b.dataset.pkgmode; });
      if (b.dataset.pkgmode === 'multi' && !$$('.pkg-row', box).length) $('.pkg-rows', box).innerHTML = [pkgRow({ spec: $('[data-pkg-single]', box).value.trim() }, 0), pkgRow({}, 1)].join('');
    } else if (b.matches('[data-add-pkg]')) $('.pkg-rows', box).insertAdjacentHTML('beforeend', pkgRow({}, $$('.pkg-row', box).length));
    else if (b.matches('[data-rm-pkg]')) b.parentElement.remove();
    sync();
  });
  sync();
}
// 다시 그릴 때 입력 중이던 다중 패키지 행을 보존
function readPkgState(root) {
  const box = $('.pkg-spec', root);
  if (!box) return {};
  return {
    pkg_mode: $('[name=pkg_mode]', box).value,
    pkg_single: $('[data-pkg-single]', box).value,
    pkg_rows: $$('.pkg-row', box).map((r) => ({ name: $('[data-pk=name]', r).value, spec: $('[data-pk=spec]', r).value })),
  };
}

// 목록에서 빠진 예전 값이 기존 요청에 있으면 수정 화면에서도 보이도록 유지
const keep = (list, cur) => [...list, ...[].concat(cur || []).filter((v) => v && !list.includes(v))];

// ---------------------------------------------------------------- 요청 폼
const MULTI_TYPE_HINT = '여러 개 선택하면 유형별로 업무가 각각 생성됩니다.';

function requestFields(kind, r, { create, multiType }) {
  const pr = `
    <label class="field"><span>우선순위 <b class="req">*</b></span><select class="input" name="priority" required>${options(PRIORITIES, r.priority || '보통')}</select></label>
    <label class="field"><span>희망 완료일 <b class="req">*</b></span><input class="input" type="date" name="due_date" required value="${esc(r.due_date || '')}"></label>`;
  const files = `<div class="field wide"><span>${kind === 'package' ? '작업 진행에 참고가 필요한 파일 첨부 <small class="muted">이미지는 제품 이미지로 등록되어 브랜드팀 요청서에도 함께 표시됩니다</small>' : '참고 이미지 첨부'}</span>
    ${create ? '' : '<div class="file-list existing" data-existing></div>'}
    ${fileDrop('req', { text: create ? '파일 선택 (여러 개 가능)' : '파일 추가 (저장 시 업로드)' })}</div>`;

  if (kind === 'package') return `
    <fieldset><legend>패키지 디자인 요청 정보</legend><div class="form-grid">
      ${create ? `<div class="field wide"><span>요청 디자인 유형 <b class="req">*</b> <small class="muted">${MULTI_TYPE_HINT}</small></span>${checks('design_types', PACKAGE_TYPES, r.design_types || (r.design_type ? [r.design_type] : []))}</div>`
        : `<label class="field"><span>요청 디자인 유형 <b class="req">*</b></span><select class="input" name="design_type">${options(PACKAGE_TYPES, r.design_type)}</select></label>`}
      <label class="field"><span>직접 입력(기타 선택 시)</span><input class="input" name="design_type_etc" value="${esc(r.design_type_etc || '')}"></label>
      ${pkgSpecField(r)}
      <label class="field wide"><span>필수 기재 문구</span><textarea class="input" rows="2" name="required_text">${esc(r.required_text || '')}</textarea></label>
      <label class="field wide"><span>인쇄 관련 유의사항</span><textarea class="input" rows="2" name="print_notes">${esc(r.print_notes || '')}</textarea></label>
      <label class="field wide"><span>디자인 레퍼런스 URL(카피 제품 URL, ex 비아브 테이블은 피아바 가베 테이블을 카피한 상품으로 가베 테이블 링크 첨부)</span><input class="input" name="reference_url" value="${esc(r.reference_url || '')}" placeholder="https://"></label>
      ${files}
      <label class="field wide"><span>추가 요청사항</span><textarea class="input" rows="2" name="request_note">${esc(r.request_note || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>일정 및 우선순위</legend><div class="form-grid">${pr}</div></fieldset>`;

  if (kind === 'shoot') {
    const p = product(r.product_id);
    const optNames = optionNames(p);
    return `
    <fieldset><legend>촬영 요청 내용</legend><div class="form-grid">
      ${create ? shootProductImgField(r) : ''}
      <label class="field"><span>촬영 목적 <b class="req">*</b></span><select class="input" name="purpose" required>${options(keep(SHOOT_PURPOSES, r.purpose), r.purpose, { empty: '선택' })}</select></label>
      <label class="field"><span>직접 입력(기타 선택 시)</span><input class="input" name="purpose_etc" value="${esc(r.purpose_etc || '')}"></label>
      <div class="field wide"><span>촬영 유형 <b class="req">*</b> <small class="muted">복수 선택</small></span>${checks('shoot_types', keep(SHOOT_TYPES, r.shoot_types), r.shoot_types || [])}</div>
      <label class="field wide"><span>직접 입력(기타 선택 시)</span><input class="input" name="shoot_types_etc" value="${esc(r.shoot_types_etc || '')}"></label>
      <label class="field"><span>촬영 장소</span><select class="input" name="location">${options(SHOOT_LOCATIONS, r.location, { empty: '선택' })}</select></label>
      <label class="field"><span>직접 입력(기타 선택 시)</span><input class="input" name="location_etc" value="${esc(r.location_etc || '')}"></label>
      <div class="field wide shoot-opts"><span>촬영 제품 옵션</span>${optNames.length ? checks('shoot_options', optNames, r.shoot_options || []) : '<small class="muted">등록된 옵션이 없습니다.</small>'}</div>
      <label class="field"><span>촬영 최소 수량(컷)</span><input class="input" type="number" min="0" name="quantity" value="${esc(r.quantity ?? '')}"></label>
      <label class="field"><span>촬영 희망일</span><input class="input" type="date" name="desired_shoot_date" value="${esc(r.desired_shoot_date || '')}"></label>
      <label class="field wide"><span>촬영 유의사항</span><textarea class="input" rows="2" name="caution">${esc(r.caution || '')}</textarea></label>
      <label class="field wide"><span>촬영 레퍼런스 URL</span><input class="input" name="reference_url" value="${esc(r.reference_url || '')}" placeholder="https://"></label>
      ${create ? shootRefField() : files}
      <label class="field wide"><span>추가 요청사항</span><textarea class="input" rows="2" name="request_note">${esc(r.request_note || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>일정 및 우선순위</legend><div class="form-grid">${pr}</div></fieldset>`;
  }

  // design
  const types = S.data.design_work_types.map((w) => w.name);
  const shoots = requests('shoot').filter((x) => (r.product_id && x.product_id === r.product_id && !x.cancelled) || (!r.product_id && r._fromShoot === x.id));
  // 기존 요청(새 양식 전 등록) 수정: 예전 양식 그대로
  if (!create && designLegacy(r)) return designFieldsLegacy(r, types, shoots, files, pr);
  const typeField = create ? `<div class="field wide"><span>작업 유형 <b class="req">*</b> <small class="muted">${MULTI_TYPE_HINT}</small></span>${checks('work_types', types, multiType || r.work_types || (r.work_type ? [r.work_type] : []))}
          ${['admin', 'brand'].includes(S.me.role) ? '<div class="row gap-sm"><input class="input input-sm" data-new-type placeholder="새 작업 유형"><button type="button" class="btn btn-sm" data-add-type>유형 추가</button></div>' : ''}</div>`
    : `<label class="field"><span>작업 유형 <b class="req">*</b></span><select class="input" name="work_type">${options(types.includes(r.work_type) ? types : [r.work_type, ...types], r.work_type)}</select></label>`;
  // 새 양식 (v1.64): 작업명 → 작업 유형 → 노출 플랫폼 → 사용처. 기타 노출 플랫폼 · 기획안 URL · 레퍼런스 URL 없음
  // (혹시 값이 들어 있는 요청이면 지워지지 않게 그 칸만 보여 줌)
  const keepIf = (k, html) => (r[k] ? html : '');
  return `${coreReady() ? coreSection(coreRows(r.core_points)) : ''}
    <fieldset><legend>3. 작업 요청 내용</legend><div class="form-grid">
      <label class="field wide"><span>작업명 <b class="req">*</b></span><input class="input" name="title" required value="${esc(r.title || '')}" placeholder="예: X프레임 책장 상세페이지"></label>
      ${typeField}
      <div class="field wide"><span>노출 플랫폼 <small class="muted">복수 선택</small></span>${checks('channels', CHANNELS, r.channels || [])}</div>
      ${keepIf('channels_etc', `<label class="field wide"><span>기타 노출 플랫폼</span><input class="input" name="channels_etc" value="${esc(r.channels_etc || '')}"></label>`)}
      <div class="field wide"><span>사용처 <b class="req">*</b> <small class="muted">복수 선택</small></span>${checks('usage', USAGES, r.usage || usageOf(r.purpose))}</div>
      ${shoots.length ? `<label class="field wide"><span>연결 촬영 요청</span><select class="input" name="shoot_request_id">${options(shoots.map((x) => [x.id, `${x.code} · ${(x.shoot_types || []).join(', ')} · ${x.status}`]), r.shoot_request_id, { empty: '연결 안 함' })}</select></label>` : ''}
      ${keepIf('plan_url', `<label class="field wide"><span>기획안 URL</span><input class="input" name="plan_url" value="${esc(r.plan_url || '')}"></label>`)}
      ${keepIf('reference_url', `<label class="field wide"><span>레퍼런스 URL</span><input class="input" name="reference_url" value="${esc(r.reference_url || '')}"></label>`)}
      ${files}
      <label class="field wide"><span>디자인 유의사항</span><textarea class="input" rows="2" name="caution">${esc(r.caution || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>일정 및 우선순위</legend><div class="form-grid">${pr}</div></fieldset>`;
}

// 기존 디자인 작업 요청(새 양식 전 등록)의 수정 창 — v1.63 양식 그대로
function designFieldsLegacy(r, types, shoots, files, pr) {
  const create = false, multiType = null;
  return `
    <fieldset><legend>디자인 작업 요청 내용</legend><div class="form-grid">
      ${create ? `<div class="field wide"><span>작업 유형 <b class="req">*</b> <small class="muted">${MULTI_TYPE_HINT}</small></span>${checks('work_types', types, multiType || r.work_types || (r.work_type ? [r.work_type] : []))}
          ${['admin', 'brand'].includes(S.me.role) ? '<div class="row gap-sm"><input class="input input-sm" data-new-type placeholder="새 작업 유형"><button type="button" class="btn btn-sm" data-add-type>유형 추가</button></div>' : ''}</div>`
        : `<label class="field"><span>작업 유형 <b class="req">*</b></span><select class="input" name="work_type">${options(types.includes(r.work_type) ? types : [r.work_type, ...types], r.work_type)}</select></label>`}
      <label class="field wide"><span>작업명 <b class="req">*</b></span><input class="input" name="title" required value="${esc(r.title || '')}" placeholder="예: X프레임 책장 상세페이지"></label>
      ${shoots.length ? `<label class="field wide"><span>연결 촬영 요청</span><select class="input" name="shoot_request_id">${options(shoots.map((x) => [x.id, `${x.code} · ${(x.shoot_types || []).join(', ')} · ${x.status}`]), r.shoot_request_id, { empty: '연결 안 함' })}</select></label>` : ''}
      <div class="field wide"><span>사용처 ${create || usageOf(r.purpose).length ? '<b class="req">*</b> ' : ''}<small class="muted">복수 선택</small></span>${checks('usage', USAGES, r.usage || usageOf(r.purpose))}
        ${r.purpose && !usageOf(r.purpose).length ? `<small class="muted">기존 제작 목적: ${esc(r.purpose)} (사용처를 고르면 사용처로 바뀝니다)</small>` : ''}</div>
      <div class="field wide"><span>노출 플랫폼 <small class="muted">복수 선택</small></span>${checks('channels', CHANNELS, r.channels || [])}</div>
      <label class="field wide"><span>기타 노출 플랫폼</span><input class="input" name="channels_etc" value="${esc(r.channels_etc || '')}"></label>
      <label class="field wide"><span>기획안 URL</span><input class="input" name="plan_url" value="${esc(r.plan_url || '')}" placeholder="Figma, Notion, Google Docs 등"></label>
      <label class="field wide"><span>레퍼런스 URL</span><input class="input" name="reference_url" value="${esc(r.reference_url || '')}" placeholder="https://"></label>
      ${files}
      <label class="field wide"><span>디자인 유의사항</span><textarea class="input" rows="2" name="caution">${esc(r.caution || '')}</textarea></label>
    </div></fieldset>
    <fieldset><legend>일정 및 우선순위</legend><div class="form-grid">${pr}</div></fieldset>`;
}

/**
 * 업무 요청 등록/수정 폼
 * opts: { edit: 기존 행, productId, shootId, multiType, draft: drafts 행 }
 */
export function openRequestForm(kind, opts = {}) {
  if (!can.createRequest(kind) && !opts.edit) return toast('이 요청을 등록할 권한이 없습니다.', 'error');
  const edit = opts.edit;
  const create = !edit;
  const draftPayload = opts.draft?.payload || {};
  let state = {
    productMode: draftPayload.productMode || (opts.productId || kind !== 'package' ? 'existing' : 'new'),
    productId: draftPayload.productId || opts.productId || edit?.product_id || null,
    newProduct: draftPayload.newProduct || {},
    req: draftPayload.req || { ...(edit || {}), product_id: opts.productId || edit?.product_id || null, shoot_request_id: opts.shootId || edit?.shoot_request_id || null },
  };
  // 임시저장한 첨부파일 (v1.85): 저장소에 올려 둔 파일의 { path, name, type, size }
  const df = draftPayload.files || {};
  // 촬영 요청에서 가져온 이미지는 그사이 촬영 요청에서 지워졌으면 뺌
  const alive = (f) => !f.from || S.data.attachments.some((a) => a.storage_path === f.path);
  state.files = Object.fromEntries(['req', 'pimg', 'prodimg'].map((k) => [k, (df[k] || []).filter(alive)]));
  state.dropped = new Set();   // 창에서 뺀 임시저장 파일: 다시 저장하거나 제출할 때 저장소에서도 지움
  const storedPaths = () => Object.values(state.files).flat().map((x) => x.path).filter(Boolean);
  state.removeAtt = new Set();
  // 수정 화면: 이 요청의 기존 첨부 (패키지는 제품 이미지 포함)
  const existingAtts = () => (edit ? [...attachmentsOf(kind, edit.id), ...(kind === 'package' ? productImages(edit.product_id) : [])] : [])
    .filter((a) => !state.removeAtt.has(a.id));
  if (kind === 'design') {
    // 등록 제품도 온라인명을 적으면 manual_product 가 있으므로, 제품 연결이 없을 때만 「직접 입력」 (v1.81)
    state.manual = draftPayload.manual ?? (!!edit?.manual_product && !edit.product_id);
    state.mp = draftPayload.mp || edit?.manual_product || {};
    // 04 촬영 요청에만 있는 제품을 고른 경우 (v1.85)
    const shootId = edit ? edit.shoot_request_id : draftPayload.fromShoot;
    const linked = state.manual && shootId && S.data.shoot_requests.find((x) => x.id === shootId && !x.product_id && x.product_retail_name);
    state.fromShoot = linked && (!edit || linked.product_retail_name === state.mp.retail_name) ? linked.id : null;   // 지워졌거나 등록 제품이 됐으면 「직접 입력」으로
    if (draftPayload.fromShoot && !linked && state.req.shoot_request_id === draftPayload.fromShoot) state.req.shoot_request_id = null;
  }
  if (kind === 'design' && create && !state.req.brand_id && state.productId) state.req.brand_id = product(state.productId)?.brand_id;
  if (kind === 'design' && create && !state.req.title && state.productId && opts.multiType) state.req.title = pname(product(state.productId));
  if (kind === 'shoot') {
    state.manual = draftPayload.manual ?? (!!edit && !edit.product_id);
    state._wasLinked = !!state.productId;
    // 등록 제품: 유통 제품명은 항상 물류/발주팀의 최신 제품 정보로 (패키지 요청 등에서 수정된 이름 반영)
    if (state.productId) {
      const p0 = product(state.productId);
      if (p0?.retail_name) state.req.product_retail_name = p0.retail_name;
      state.req.product_online_name ??= p0?.online_name || '';
    }
    // 촬영 컬러: 저장된 값이 없으면 등록 제품의 컬러를 자동 입력, 직접 입력은 빈 칸 1개
    if (!(state.req.shoot_colors || []).length) state.req.shoot_colors = state.productId ? productColors(product(state.productId)) : [];
    if (!state.req.shoot_colors.length) state.req.shoot_colors = [''];
  }
  if (kind === 'shoot' && create && !state.req.purpose && state.productId) {
    const pk = product(state.productId)?.product_kind;
    state.req.purpose = pk === '리뉴얼' ? '제품 리뉴얼' : pk === '신제품' ? '신제품 론칭' : '';
  }

  const m = openModal(`<form class="req-form" novalidate>
    <div class="modal-head"><h2>${KINDS[kind].label} ${create ? '등록' : `수정 <span class="muted mono small">${esc(edit.code)}</span>`}</h2><button type="button" class="icon-btn" data-close>✕</button></div>
    <div class="modal-body"><div class="form-body"></div></div>
    <div class="modal-foot">
      <span class="muted small"><b class="req">*</b> 필수 입력</span><div class="grow"></div>
      ${create ? '<button type="button" class="btn" data-draft>임시저장</button>' : ''}
      <button type="button" class="btn" data-close>닫기</button>
      <button type="submit" class="btn btn-primary">${create ? '요청 제출' : '수정 저장'}</button>
    </div></form>`, { wide: true });
  const form = $('form', m.el);
  const body = $('.form-body', m.el);

  const snapshot = () => {
    if ($('.prod-fields', body)) state.newProduct = readProductSection(body);
    const rf = $('.req-fields', body);
    if (rf) state.req = { ...state.req, ...readForm(rf), ...readPkgState(rf) };
    const pSel = $('.pick [name=product_id]', body);
    if (pSel) {
      state.fromShoot = pSel.value.startsWith('shoot:') ? pSel.value.slice(6) : null;
      state.manual = (kind === 'shoot' || kind === 'design') && (pSel.value === '__manual' || !!state.fromShoot);
      state.productId = state.manual ? null : pSel.value || null;
    }
    $$('.prod-names [name]', body).forEach((i) => { state.req[i.name] = i.value.trim(); });
    if ($('.color-rows', body)) state.req.shoot_colors = $$('[data-color]', body).map((i) => i.value.trim());
    const bSel = $('.pick [name=brand_id]', body);
    if (bSel) state.req.brand_id = bSel.value ? Number(bSel.value) : null;
    if (kind === 'design' && $('.pick [data-mp]', body)) state.mp = readManualProduct(body, state.mp);
    if (kind === 'design' && $('.core-table', body)) state.req.core_points = readCore(body);
  };

  // 직접 입력 제품 칸 (v1.67, 옵션별 스펙 v1.83): 옵션을 바꿀 때는 이 묶음만 다시 그림
  const bindManualProduct = () => {
    const box = $('.manual-prod', body);
    if (!box) return;
    const redraw = (focusSel) => {
      box.outerHTML = manualProductBlock(state.mp, edit);
      const next = $('.manual-prod', body);
      drawFiles();
      bindCare(next);
      bindManualProduct();
      if (focusSel) $$(focusSel, next).pop()?.focus();
      next.dispatchEvent(new Event('input', { bubbles: true }));   // 고친 내용이 있다고 창에 알림
    };
    const setVariants = (fn) => { state.mp = { ...state.mp, specs: { ...state.mp.specs, variants: fn(followVariants(state.mp.specs.variants)) } }; };
    $('[data-mp=category]', box).addEventListener('change', () => {
      const prevKeys = mpKeys(state.mp);
      snapshot();
      state.mp = followNewKeys(state.mp, prevKeys);
      draw();
    });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.mopt) {
        if (b.classList.contains('on')) return;
        snapshot();
        state.mp = switchOptionMode(state.mp, b.dataset.mopt);
        redraw();
      } else if (b.matches('[data-mvadd]')) {
        snapshot();
        setVariants((vs) => [...vs, { _same: mpKeys(state.mp) }]);
        redraw('[data-mvname]');
      } else if (b.dataset.mvrm !== undefined) {
        snapshot();
        setVariants((vs) => vs.filter((_, n) => n !== Number(b.dataset.mvrm)));
        redraw();
      } else if (b.matches('[data-mback]')) {
        const cell = b.closest('[data-msame]');
        cell.classList.add('is-same');
        follow();
        $('[data-mspec]', cell).focus();
        cell.dispatchEvent(new Event('input', { bubbles: true }));   // 고친 내용이 있다고 창에 알림
      }
    });
    // 흐린 칸(is-same)은 앞 옵션 값을 바로 따라가고, 칸을 고치면 그 항목만 따로 적힘
    const follow = () => {
      const cards = $$('[data-mvariant]', box);
      cards.forEach((c, n) => $$('.is-same[data-msame]', c).forEach((cell) => {
        $('[data-mspec]', cell).value = $(`[data-mspec="${cell.dataset.msame}"]`, cards[n - 1]).value;
      }));
    };
    const edited = (e) => {
      if (!e.target.matches('[data-mvariant] [data-mspec]')) return;
      e.target.closest('[data-msame]')?.classList.remove('is-same');
      follow();
    };
    box.addEventListener('input', edited);
    box.addEventListener('change', edited);
  };

  const draw = () => {
    if (kind === 'design') { state.req.product_id = state.productId; state.req._fromShoot = state.fromShoot; }
    if (kind === 'shoot') { state.req.product_id = state.productId; state.req._manual = !!state.manual; }
    let top = '';
    if (kind === 'package' && create) {
      top = `<div class="seg-ctl mode">
          <button type="button" data-mode="new" class="${state.productMode === 'new' ? 'on' : ''}">신규 제품 등록 + 요청</button>
          <button type="button" data-mode="existing" class="${state.productMode === 'existing' ? 'on' : ''}">등록된 제품 선택</button></div>
        ${state.productMode === 'new' ? productSection(state.newProduct) : `<fieldset class="pick"><legend>제품 선택</legend>${productPicker(state.productId)}${state.productId ? productInfo(state.productId, 'package') : ''}</fieldset>`}`;
    } else if (kind === 'package') {
      top = `<fieldset><legend>제품</legend>${productInfo(state.productId, 'package').replace(/<div class="dup-warn">[\s\S]*?<\/div>\s*<div class="product-info">/, '<div class="product-info">')}<p class="muted small">제품 정보는 제품 통합 관리에서 수정합니다.</p></fieldset>`;
    } else if (kind === 'shoot') {
      const chosen = state.manual || !!state.productId;
      top = `<fieldset class="pick"><legend>제품 선택 <b class="req">*</b></legend>${productPicker(state.manual ? '__manual' : state.productId, { manual: true })}
        <div class="form-grid prod-names">
          <label class="field"><span>유통 제품명 <b class="req">*</b>${state.productId ? ' <small class="muted">물류/발주팀 등록 정보</small>' : ''}</span>
            <input class="input" name="product_retail_name" value="${esc(state.req.product_retail_name || '')}" ${state.productId ? 'readonly' : ''} ${chosen ? '' : 'disabled'}
              placeholder="${chosen ? '유통 제품명' : '제품을 선택하거나 「직접 입력」을 고르세요'}"></label>
          <label class="field"><span>온라인 제품명</span>
            <input class="input" name="product_online_name" value="${esc(state.req.product_online_name || '')}" ${chosen ? '' : 'disabled'} placeholder="온라인 제품명"></label>
          ${state.manual ? `<label class="field"><span>브랜드 <b class="req">*</b></span>
            <select class="input" name="product_brand_id">${options(S.data.brands.filter((b) => b.active || String(b.id) === String(state.req.product_brand_id)).map((b) => [String(b.id), b.name]), state.req.product_brand_id != null ? String(state.req.product_brand_id) : '', { empty: '선택' })}</select></label>
          <label class="field"><span>카테고리 <b class="req">*</b></span>
            <select class="input" name="product_category">${options(categoryList(state.req.product_category), state.req.product_category || '', { empty: '선택' })}</select></label>` : ''}
          ${chosen ? `<div class="field color-field"><span>컬러 <small class="muted">${state.productId ? '물류/발주팀 등록 컬러 자동 입력 · 촬영하지 않을 컬러는 ✕로 삭제' : '촬영할 컬러 옵션별로 하나씩 입력'}</small></span>
            <div class="color-rows">${(state.req.shoot_colors || ['']).map((c, i) => `<div class="color-row"><input class="input" data-color value="${esc(c)}" placeholder="예: 화이트">
              <button type="button" class="icon-btn" data-rm-color="${i}" title="이 컬러 삭제">✕</button></div>`).join('')}</div>
            <button type="button" class="btn btn-sm color-add" data-add-color>+ 컬러 추가</button></div>` : ''}
        </div>
        ${state.productId ? productInfo(state.productId, 'shoot')
          : state.manual ? '<p class="muted small">등록되지 않은 제품입니다. 유통 제품명·온라인 제품명, 브랜드·카테고리와 촬영할 컬러를 직접 입력하세요.</p>'
          : '<p class="muted small">물류/발주팀이 등록한 제품을 선택하면 사양과 유통 제품명이 자동으로 표시됩니다. 목록에 없으면 「직접 입력」을 고르세요.</p>'}</fieldset>`;
    } else {
      const brands = S.data.brands.filter((b) => b.active || String(b.id) === String(state.req.brand_id));
      const legacy = !!(edit && designLegacy(edit));
      // 새 양식: 제품 목록에 브랜드 묶음 이름 없음 + 「직접 입력」 (v1.67)
      const canManual = !legacy && (manualReady() || state.manual);
      const picked = state.manual && canManual ? (state.fromShoot ? null : '__manual') : state.productId;
      top = `<fieldset class="pick"><legend>1. 브랜드·제품</legend><div class="form-grid">
        <label class="field"><span>브랜드 <b class="req">*</b></span><select class="input" name="brand_id" required>${options(brands.map((b) => [String(b.id), b.name]), String(state.req.brand_id ?? ''), { empty: '선택' })}</select></label>
        <label class="field"><span>제품(선택사항)</span>${productPicker(picked, { required: false, brandFilter: state.req.brand_id, flat: !legacy, manual: canManual, fromShoot: canManual ? state.fromShoot : undefined })}</label>
        </div>${state.productId ? productInfo(state.productId, 'design', { compact: !legacy, mp: state.mp }) : state.manual && canManual ? manualProductBlock(state.mp, edit) : ''}</fieldset>`;
    }
    body.innerHTML = `${top}<div class="req-fields">${requestFields(kind, state.req, { create, multiType: create ? opts.multiType : null })}</div>`;
    opts.multiType = null;
    bindProductSection(body, state.newProduct);
    $$('[data-mode]', body).forEach((b) => b.addEventListener('click', () => { snapshot(); state.productMode = b.dataset.mode; draw(); }));
    $('.pick [name=product_id]', body)?.addEventListener('change', () => {
      const prevPid = state.productId;
      const prevShoot = state.fromShoot;
      snapshot();
      if (kind === 'design' && prevShoot && prevShoot !== state.fromShoot) {
        // 앞에서 고른 촬영 요청 제품의 이미지·연결은 뺌
        state.files.prodimg = state.files.prodimg.filter((x) => x.from !== prevShoot);
        if (state.req.shoot_request_id === prevShoot) state.req.shoot_request_id = null;
        if (!state.productId) state.mp = {};
      }
      const sr = kind === 'design' && state.fromShoot && S.data.shoot_requests.find((x) => x.id === state.fromShoot);
      if (sr) {
        state.mp = manualFromShoot(sr, prevPid ? {} : state.mp);
        if (sr.product_brand_id) state.req.brand_id = sr.product_brand_id;
        state.req.shoot_request_id = sr.id;
        const have = new Set([...storedPaths(), ...existingAtts().map((a) => a.storage_path)]);
        state.files.prodimg.push(...shootProductImages(sr.id).filter((a) => !have.has(a.storage_path))
          .map((a) => ({ path: a.storage_path, name: a.file_name, type: a.mime_type, size: a.size_bytes, from: sr.id })));
        ensureUrls(storedPaths()).then(() => drawFiles());
      } else if (kind === 'design' && state.productId) { state.req.brand_id = product(state.productId)?.brand_id; state.mp = {}; }   // 제품이 바뀌면 그 제품 이름으로 다시 채움
      else if (kind === 'design' && prevPid) state.mp = {};   // 등록 제품 → 직접 입력: 앞 제품 이름이 남지 않게
      if (kind === 'shoot') {
        // 제품이 바뀌면 물류/발주팀 이미지 선택만 초기화 (추가 업로드한 이미지는 유지)
        delete state.req.ref_existing;
        if (state.productId) {
          const p1 = product(state.productId);
          state.req.product_retail_name = p1?.retail_name || '';
          state.req.product_category = null;   // 등록 제품은 제품 정보의 카테고리·브랜드 사용
          state.req.product_brand_id = null;
          state.req.product_online_name = p1?.online_name || '';
          state.req.shoot_colors = productColors(p1);
          if (!state.req.shoot_colors.length) state.req.shoot_colors = [''];
        } else if (state.manual && state._wasLinked) {
          state.req.product_retail_name = '';
          state.req.product_online_name = '';
          state.req.shoot_colors = [''];
        }
        state._wasLinked = !!state.productId;
        const pk = product(state.productId)?.product_kind;
        if (!state.req.purpose && pk) state.req.purpose = pk === '리뉴얼' ? '제품 리뉴얼' : '신제품 론칭';
      }
      draw();
    });
    bindManualProduct();
    $('.pick [name=brand_id]', body)?.addEventListener('change', () => {
      snapshot();
      if (state.productId && String(product(state.productId)?.brand_id) !== String(state.req.brand_id)) state.productId = null;
      const sr = state.fromShoot && S.data.shoot_requests.find((x) => x.id === state.fromShoot);
      if (sr && String(sr.product_brand_id) !== String(state.req.brand_id)) {   // 다른 브랜드로 바꾸면 고른 제품은 풀림 (등록 제품과 같음)
        state.files.prodimg = state.files.prodimg.filter((x) => x.from !== sr.id);
        if (state.req.shoot_request_id === sr.id) state.req.shoot_request_id = null;
        Object.assign(state, { fromShoot: null, manual: false, mp: {} });
      }
      draw();
    });
    $$('[data-open-req]', body).forEach((b) => b.addEventListener('click', () => { const [k, id] = b.dataset.openReq.split(':'); openDetail(k, id); }));
    $$('[data-correction]', body).forEach((b) => b.addEventListener('click', () => requestCorrection(b.dataset.correction)));
    const missing = $$('img[data-src-path]', body).filter((im) => !im.getAttribute('src')).map((im) => im.dataset.srcPath);
    if (missing.length) ensureUrls(missing).then(() => $$('img[data-src-path]', body).forEach((im) => { if (S.urls[im.dataset.srcPath]) im.src = S.urls[im.dataset.srcPath]; }));
    bindPkgSpec(body);
    bindCare(body);
    // 촬영 컬러: 옵션별 행 추가·삭제
    $('[data-add-color]', body)?.addEventListener('click', () => {
      snapshot();
      state.req.shoot_colors = [...(state.req.shoot_colors || []), ''];
      draw();
      const rows = $$('[data-color]', body);
      rows[rows.length - 1]?.focus();
    });
    $$('[data-rm-color]', body).forEach((b) => b.addEventListener('click', () => {
      snapshot();
      const list = [...(state.req.shoot_colors || [])];
      list.splice(Number(b.dataset.rmColor), 1);
      state.req.shoot_colors = list.length ? list : [''];
      draw();
    }));
    // 마케팅 소구 포인트: 줄 추가·삭제
    $('[data-add-core]', body)?.addEventListener('click', () => {
      snapshot();
      state.req.core_points = [...coreRows(state.req.core_points), {}];
      draw();
      $$('.core-table tbody tr', body).pop()?.querySelector('textarea')?.focus();
    });
    $$('[data-rm-core]', body).forEach((b) => b.addEventListener('click', () => {
      snapshot();
      const list = [...coreRows(state.req.core_points)];
      list.splice(Number(b.dataset.rmCore), 1);
      state.req.core_points = list.length ? list : [{}];
      draw();
    }));
    drawFiles();
    $('[data-add-type]', body)?.addEventListener('click', async () => {
      const name = $('[data-new-type]', body).value.trim();
      if (!name) return;
      try {
        if (!S.data.design_work_types.some((w) => w.name === name)) await S.db.insert('design_work_types', { name, sort: 50 });
        await loadTable('design_work_types');
        snapshot();
        state.req.work_types = [...(state.req.work_types || []), name];
        draw();
      } catch (e) { toast(errMsg(e), 'error'); }
    });
  };
  // 선택한 파일 목록 (개별 삭제) + 수정 화면의 기존 첨부 (삭제 표시 → 저장 시 반영)
  function drawFiles() {
    $$('[data-picked]', body).forEach((list) => {
      const arr = state.files[list.dataset.picked] || [];
      const src = (f) => (f.path ? S.urls[f.path] : f._url || (f._url = URL.createObjectURL(f)));
      list.innerHTML = arr.map((f, i) => `<span class="file-chip">${isImgFile(f) && src(f) ? `<img src="${esc(src(f))}" alt="">` : ''}${esc(f.name)}
        <button type="button" class="chip-x" data-unpick="${list.dataset.picked}:${i}" title="선택 취소">✕</button></span>`).join('');
    });
    // 직접 입력 제품의 이미지(v1.84)는 제품 칸에, 나머지는 「참고 이미지 첨부」 칸에
    const imgBox = $('[data-existing=product_image]', body);
    $$('[data-existing]', body).forEach((ex) => {
      const mine = (a) => !imgBox || (a.kind === 'product_image') === (ex === imgBox);
      const list = existingAtts().filter(mine);
      if (ex === imgBox) list.sort(byUploaded);
      const removed = [...state.removeAtt].filter((id) => { const a = S.data.attachments.find((x) => x.id === id); return a && mine(a); }).length;
      ex.innerHTML = list.length ? list.map((a) => `<span class="file-chip">${isImgAtt0(a) && S.urls[a.storage_path] ? `<img src="${esc(S.urls[a.storage_path])}" alt="">` : ''}${esc(a.file_name)}
        ${a.uploaded_by === S.me.id || can.admin() ? `<button type="button" class="chip-x" data-unatt="${a.id}" title="삭제">✕</button>` : ''}</span>`).join('')
        : `<span class="muted small">첨부된 ${ex === imgBox ? '이미지가' : '파일이'} 없습니다.</span>`;
      if (removed) ex.insertAdjacentHTML('beforeend', `<span class="muted small">삭제 ${removed}건은 저장 시 반영됩니다.</span>`);
    });
  }
  body.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-pick]');
    if (!inp) return;
    state.files[inp.dataset.pick].push(...keepUploadable(inp.files));
    inp.value = '';
    drawFiles();
    form.classList.add('dirty');
  });
  body.addEventListener('click', (e) => {
    const un = e.target.closest('[data-unpick]');
    if (un) { e.preventDefault(); const [k, i] = un.dataset.unpick.split(':'); const [x] = state.files[k].splice(Number(i), 1); if (x?.path) state.dropped.add(x.path); drawFiles(); form.classList.add('dirty'); return; }
    const ua = e.target.closest('[data-unatt]');
    if (ua) { e.preventDefault(); state.removeAtt.add(ua.dataset.unatt); drawFiles(); form.classList.add('dirty'); }
  });
  draw();
  if (edit) ensureUrls(existingAtts().filter(isImgAtt0).map((a) => a.storage_path)).then(drawFiles);
  if (storedPaths().length) ensureUrls(storedPaths()).then(drawFiles);
  form.addEventListener('input', () => form.classList.add('dirty'));

  // 임시저장 (서버에 본인 전용으로 저장)
  $('[data-draft]', m.el)?.addEventListener('click', async () => {
    const btns = $$('[data-draft], button[type=submit]', m.el);
    btns.forEach((b) => { b.disabled = true; });
    try {
      // 새로 고른 파일은 저장소에 올려 두고 경로만 저장 (v1.85)
      const failed = [];
      const fresh = Object.values(state.files).flat().filter((f) => !f.path);
      if (fresh.length) toast('첨부파일을 저장하는 중입니다…');
      for (const f of fresh) {
        const arr = Object.values(state.files).find((x) => x.includes(f));
        if (!arr) continue;
        try {
          const path = await storeFile(`drafts/${S.me.id}`, f);
          const at = arr.indexOf(f);
          if (at < 0) state.dropped.add(path);   // 저장하는 사이에 뺀 파일
          else arr[at] = { path, name: f.name, type: f.type, size: f.size };
        } catch (e) { failed.push(`${f.name} (${errMsg(e)})`); }
      }
      await ensureUrls(storedPaths());
      drawFiles();
      snapshot();   // 파일을 올리는 동안 적은 글까지 저장
      const title = state.newProduct?.retail_name || state.newProduct?.online_name || (state.productId && pname(product(state.productId))) || state.req.title || (state.manual && mpName(state.mp)) || '(제목 없음)';
      const files = Object.fromEntries(Object.entries(state.files).map(([k, arr]) => [k, arr.filter((f) => f.path)]).filter(([, arr]) => arr.length));
      const payload = { productMode: state.productMode, productId: state.productId, manual: state.manual, fromShoot: state.fromShoot, newProduct: state.newProduct, req: state.req, mp: state.mp, files };
      if (opts.draft) await S.db.update('drafts', { id: opts.draft.id }, { payload, title, updated_at: new Date().toISOString() });
      else opts.draft = (await S.db.insert('drafts', { kind, title, payload }))[0];
      await loadTable('drafts');
      const kept = new Set(storedPaths());
      await removeDraftFiles([...state.dropped].filter((p) => !kept.has(p)));
      state.dropped.clear();
      if (failed.length) toast(`글은 임시저장했지만 파일 ${failed.length}개는 저장하지 못했습니다: ${failed.join(', ')}`, 'error');
      else { form.classList.remove('dirty'); toast(storedPaths().length ? '첨부파일까지 임시저장했습니다.' : '임시저장했습니다.'); }
      S.hooks.rerender();
    } catch (e) { toast(errMsg(e), 'error'); } finally { btns.forEach((b) => { b.disabled = false; }); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    snapshot();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const req = { ...state.req };
    if (kind === 'shoot') req.shoot_colors = [...new Set((req.shoot_colors || []).map((c) => String(c).trim()).filter(Boolean))];
    // 사용처: 고른 값이 있으면 저장, 모두 해제하면 비움. 예전 「제작 목적」 글은 사용처를 고르기 전까지 그대로 둠 (v1.60)
    if (kind === 'design' && Array.isArray(req.usage)) {
      if (req.usage.length) req.purpose = req.usage.join(', ');
      else if (usageOf(req.purpose).length) req.purpose = null;
    }
    const files = [...state.files.req];
    const linkIds = kind === 'shoot' && create ? (state.req.ref_existing || []) : [];
    const missing = [];
    if (kind === 'shoot') {
      if (!state.productId && !state.manual) missing.push('제품');
      else if (!state.req.product_retail_name) missing.push('유통 제품명');
      if (state.manual && !state.req.product_brand_id) missing.push('브랜드');
      if (state.manual && !state.req.product_category) missing.push('카테고리');
    } else if (kind !== 'design' && !state.productId && state.productMode !== 'new') missing.push('제품');
    if (create && kind === 'package' && !(req.design_types || []).length) missing.push('요청 디자인 유형');
    if (kind === 'shoot' && !(req.shoot_types || []).length) missing.push('촬영 유형');
    if (create && kind === 'design' && !(req.work_types || []).length) missing.push('작업 유형');
    // 사용처 필수 (v1.61): 사용처가 없던 예전 요청을 수정할 때는 비워 둬도 저장됨 (기존 제작 목적 글 보존)
    if (kind === 'design' && !(req.usage || []).length && (create || usageOf(edit.purpose).length)) missing.push('사용처');
    // 직접 입력 제품 (v1.67)
    if (kind === 'design') {
      if (state.manual) {
        const mp = cleanManualProduct(state.mp);
        if (!mpName(mp)) missing.push('제품명(온라인명 또는 유통명)');
        req.manual_product = mp;
      } else if (state.productId && manualReady() && !(edit && designLegacy(edit))) {
        // 등록 제품: 요청자가 적은 케어 가이드(v1.82) · 온라인명(한글/영문)만 저장 (v1.68)
        const care = (state.mp.care_guide || []).filter(Boolean);
        const nm = { ...(care.length ? { care_guide: care } : {}), ...Object.fromEntries(['online_name', 'online_name_en'].map((k) => [k, (state.mp[k] || '').trim()]).filter(([, v]) => v)) };
        if (Object.keys(nm).length) req.manual_product = nm;
        else if (edit?.manual_product) req.manual_product = null;
      } else if (edit?.manual_product) req.manual_product = null;
      // 마케팅 소구 포인트 (v1.70): 내용 있는 줄만 저장, 기존 요청 · 칸 없음이면 보내지 않음
      if (coreReady() && !(edit && designLegacy(edit))) {
        const core = cleanCore(req.core_points);
        req.core_points = core.length ? core : null;
      } else delete req.core_points;
    }
    if (missing.length) return toast(`필수 항목을 입력하세요: ${missing.join(', ')}`, 'error');

    const btn = $('button[type=submit]', m.el);
    btn.disabled = true;
    try {
      const table = KINDS[kind].table;
      const cols = requestColumns(kind);
      const clean = (o) => Object.fromEntries(cols.filter((c) => c in o).map((c) => [c, o[c] === '' ? null : o[c]]));
      if (req.quantity !== undefined && req.quantity !== null) req.quantity = Number(req.quantity);
      if (req.product_brand_id != null && req.product_brand_id !== '') req.product_brand_id = Number(req.product_brand_id);

      if (edit) {
        const patch = clean(req);
        delete patch.product_id;
        if (kind === 'design') { patch.product_id = state.productId; patch.brand_id = req.brand_id ? Number(req.brand_id) : null; }
        if (kind === 'shoot') patch.product_id = state.productId;
        Object.keys(patch).forEach((k) => { if (JSON.stringify(patch[k] ?? null) === JSON.stringify(edit[k] ?? null)) delete patch[k]; });
        if (Object.keys(patch).length) await S.db.update(table, { id: edit.id }, patch);
        // 첨부 삭제 (다른 곳에서 같은 파일을 쓰면 저장소 파일은 유지)
        for (const id of state.removeAtt) {
          const a = S.data.attachments.find((x) => x.id === id);
          if (!a) continue;
          await S.db.remove('attachments', { id });
          const shared = S.data.attachments.some((x) => x.id !== id && x.storage_path === a.storage_path);
          if (!shared) await S.db.removeFile(a.storage_path).catch(() => {});
        }
        // 첨부 추가 (패키지 요청의 이미지는 제품 이미지로 등록)
        if (files.length) {
          const toProduct = kind === 'package' && edit.product_id ? files.filter(isImgFile) : [];
          if (toProduct.length) await uploadFiles('product', edit.product_id, 'product_image', toProduct);
          const rest = files.filter((x) => !toProduct.includes(x));
          if (rest.length) await uploadFiles(kind, edit.id, 'reference', rest);
        }
        // 직접 입력 제품의 이미지 (v1.84)
        if (kind === 'design' && state.manual && state.files.prodimg.length) await uploadFiles(kind, edit.id, 'product_image', state.files.prodimg);
        await Promise.all([table, 'attachments'].map(loadTable));
        toast('수정했습니다.');
        form.classList.remove('dirty');
        m.close();
        S.hooks.rerender();
        return;
      }

      // 1) 신규 제품 등록 (패키지 요청)
      let pid = state.productId;
      if (kind === 'package' && state.productMode === 'new') {
        const np = state.newProduct;
        const [row] = await S.db.insert('products', productColumns(np));
        pid = row.id;
        const imgs = [...state.files.pimg];
        if (imgs.length) await uploadFiles('product', pid, 'product_image', imgs);
      }
      // 2) 유형별 업무 생성
      const typeList = kind === 'package' ? req.design_types : kind === 'design' ? req.work_types : [null];
      const rows = typeList.map((t) => {
        const r = clean({ ...req, product_id: pid || null });
        if (kind === 'package') r.design_type = t;
        if (kind === 'design') {
          r.work_type = t;
          r.brand_id = req.brand_id ? Number(req.brand_id) : null;
          r.title = typeList.length > 1 ? `${req.title} - ${t}` : req.title;
        }
        return r;
      });
      const created = await S.db.insert(table, rows);
      // 패키지 요청: 이미지는 제품 이미지(모든 팀 공유)로, 그 외 파일은 각 요청의 첨부파일로 저장
      const isImg = isImgFile;
      const reqFiles = kind === 'package' && pid ? files.filter((f) => !isImg(f)) : files;
      // 요청은 이미 등록됐으므로 파일 업로드 실패는 모아서 안내 (폼을 열어 두면 중복 등록 위험)
      const upErr = [];
      const up = (...a) => uploadFiles(...a).catch((e) => { upErr.push(e.message); });
      if (kind === 'package' && pid && files.some(isImg)) await up('product', pid, 'product_image', files.filter(isImg));
      for (const c of created) if (reqFiles.length) await up(kind, c.id, 'reference', reqFiles);
      // 촬영 요청: 촬영 제품 이미지 추가 업로드 · 디자인 요청: 직접 입력 제품의 이미지 (v1.84)
      if ((kind === 'shoot' || (kind === 'design' && state.manual)) && state.files.prodimg.length) for (const c of created) await up(kind, c.id, 'product_image', state.files.prodimg);
      // 촬영 요청: 물류/발주팀 이미지를 다시 올리지 않고 같은 파일로 연결
      if (linkIds.length) {
        const src = S.data.attachments.filter((a) => linkIds.includes(a.id));
        const rows = created.flatMap((c) => src.map((a) => ({ entity_type: kind, entity_id: c.id, kind: 'product_image', storage_path: a.storage_path, file_name: a.file_name, mime_type: a.mime_type, size_bytes: a.size_bytes })));
        if (rows.length) await S.db.insert('attachments', rows);
      }
      if (opts.draft) await S.db.remove('drafts', { id: opts.draft.id }).catch(() => {});
      // 브랜드팀이 후속 업무를 만들면 '후속 진행'으로 표시
      if (pid && kind !== 'package' && can.launch() && launchOf(pid).followup === '미확인') {
        await S.db.update('launch_readiness', { product_id: pid }, { followup: '후속 진행' }).catch(() => {});
      }
      await Promise.all(['products', 'launch_readiness', table, 'drafts', 'attachments'].map(loadTable));
      // 요청에 쓰지 않은 임시저장 파일 정리 (연결에 실패한 파일이 있거나 임시저장 글이 남아 있으면 그대로 둠)
      if (opts.draft && !upErr.length && !draftsOf().some((d) => d.id === opts.draft.id)) await removeDraftFiles([...storedPaths(), ...state.dropped]);
      if (kind === 'shoot') await ensureUrls(S.data.attachments.filter((a) => a.entity_type === 'shoot' && created.some((c) => c.id === a.entity_id)).map((a) => a.storage_path));
      form.classList.remove('dirty');
      m.close();
      toast(`${created.length}건의 ${KINDS[kind].short} 요청을 등록했습니다. 관련 팀에 바로 공유됩니다.`);
      if (upErr.length) toast(`요청은 등록됐지만 일부 파일을 올리지 못했습니다. 상세 화면에서 다시 첨부해 주세요. ${[...new Set(upErr)].join(' / ')}`, 'error');
      S.hooks.rerender();
      if (created.length === 1) openDetail(kind, created[0].id);
      else if (pid) openProduct(pid);
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally { btn.disabled = false; }
  });
}

function requestColumns(kind) {
  const common = ['product_id', 'priority', 'due_date', 'reference_url', 'request_note'];
  return {
    package: [...common, 'design_type', 'design_type_etc', 'package_spec', 'required_text', 'print_notes'],
    shoot: [...common, 'product_retail_name', 'product_online_name', 'product_brand_id', 'product_category', 'shoot_colors', 'purpose', 'purpose_etc', 'shoot_types', 'shoot_types_etc', 'location', 'location_etc', 'shoot_options', 'quantity', 'caution', 'desired_shoot_date'],
    design: [...common, 'brand_id', 'shoot_request_id', 'work_type', 'title', 'purpose', 'channels', 'channels_etc', 'plan_url', 'caution', 'manual_product', 'core_points'],
  }[kind];
}
function productColumns(p) {
  const cols = ['brand_id', 'online_name', 'retail_name', 'retail_name_en', 'category', 'product_kind', 'arrival_date', 'arrival_qty', 'specs', 'options', 'spec_changes', 'spec_notes'];
  return Object.fromEntries(cols.map((c) => [c, p[c] === '' || p[c] === undefined ? null : p[c]]).filter(([c, v]) => v !== null || !['specs', 'options', 'spec_changes'].includes(c)));
}

// ---------------------------------------------------------------- 제품 등록/수정 (단독)
export function openProductForm(p = null) {
  if (!can.editProduct()) return toast('제품 정보는 물류/발주팀만 등록·수정할 수 있습니다.', 'error');
  const m = openModal(`<form novalidate>
    <div class="modal-head"><h2>${p ? `제품 정보 수정 <span class="muted mono small">${esc(p.code)}</span>` : '제품 등록'}</h2><button type="button" class="icon-btn" data-close>✕</button></div>
    <div class="modal-body">${productSection(p || {}, { withImages: !p })}
      ${p ? '<p class="muted small">이미지는 제품 상세 화면에서 추가·삭제할 수 있습니다. 수정 내용은 변경 이력에 기록됩니다.</p>' : ''}</div>
    <div class="modal-foot"><div class="grow"></div><button type="button" class="btn" data-close>닫기</button><button class="btn btn-primary">${p ? '저장' : '등록'}</button></div></form>`, { wide: true });
  const form = $('form', m.el);
  bindProductSection(m.el, p || {});
  const picked = [];
  const drawPicked = () => {
    const list = $('[data-picked=pimg]', m.el);
    if (list) list.innerHTML = picked.map((f, i) => `<span class="file-chip"><img src="${esc(f._url || (f._url = URL.createObjectURL(f)))}" alt="">${esc(f.name)}<button type="button" class="chip-x" data-unpick="${i}">✕</button></span>`).join('');
  };
  $('[data-pick=pimg]', m.el)?.addEventListener('change', (e) => { picked.push(...keepUploadable(e.target.files)); e.target.value = ''; drawPicked(); });
  m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-unpick]'); if (b) { e.preventDefault(); picked.splice(Number(b.dataset.unpick), 1); drawPicked(); } });
  form.addEventListener('input', () => form.classList.add('dirty'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const data = productColumns(readProductSection(m.el));
    try {
      if (p) {
        Object.keys(data).forEach((k) => { if (JSON.stringify(data[k] ?? null) === JSON.stringify(p[k] ?? null)) delete data[k]; });
        if (Object.keys(data).length) await S.db.update('products', { id: p.id }, data);
      } else {
        const [row] = await S.db.insert('products', data);
        if (picked.length) await uploadFiles('product', row.id, 'product_image', picked);
        p = row;
      }
      await Promise.all(['products', 'launch_readiness'].map(loadTable));
      form.classList.remove('dirty');
      m.close();
      toast('저장했습니다.');
      S.hooks.rerender();
      openProduct(p.id);
    } catch (err) { toast(errMsg(err), 'error'); }
  });
}

// ---------------------------------------------------------------- 임시저장 목록
// 모든 요청 탭(02 협업 · 03 패키지 · 04 촬영 · 05 디자인 · 08 개발)에서 씀. 목록에는 본인이 저장한 글만 보임.
// 02 협업 · 08 개발 요청은 각 화면이 「이어서 작성」할 함수를 S.draftOpeners 에 등록함.
const DRAFT_LABELS = { collab: '협업 요청', dev: '개발 요청' };
const draftLabel = (k) => KINDS[k]?.label || DRAFT_LABELS[k] || k;
export const draftsOf = (kind) => (S.data.drafts || []).filter((d) => !kind || d.kind === kind);
export const draftButton = (kind) => `<button type="button" class="btn" data-drafts title="내가 임시저장한 요청을 보고 이어서 작성합니다">임시저장 ${draftsOf(kind).length}</button>`;
// 같은 탭에서 다시 그릴 때는 표만 바뀌므로 단추 숫자도 함께 맞춤
export const syncDraftButton = (el, kind) => { const b = el && $('[data-drafts]', el); if (b) b.textContent = `임시저장 ${draftsOf(kind).length}`; };
export function openDraftList(kind) {
  const list = draftsOf(kind);
  const m = openModal(`
    <div class="modal-head"><h2>임시저장한 요청</h2><button class="icon-btn" data-close>✕</button></div>
    <div class="modal-body">${list.length ? list.map((d) => `
      <div class="mini-row draft-row"><span class="grow"><strong>${esc(draftTitle(d))}</strong><small>${[draftLabel(d.kind), draftSub(d)].filter(Boolean).map(esc).join(' · ')} · <span title="${timeAgo(d.updated_at)}">${fmtDateTime(d.updated_at)} 저장</span></small></span>
        <button class="btn btn-sm" data-view="${d.id}">미리보기</button><button class="btn btn-sm" data-open="${d.id}">이어서 작성</button><button class="btn-link danger small" data-del="${d.id}">삭제</button></div>`).join('') : '<p class="empty">임시저장한 요청이 없습니다. 요청서를 쓰다가 「임시저장」을 누르면 여기에 모입니다.</p>'}
    </div>`, { wide: true });
  const resume = (d) => {
    m.close();
    const open = S.draftOpeners?.[d.kind];
    if (open) open(d);
    else if (KINDS[d.kind]) openRequestForm(d.kind, { draft: d });
    else toast('이 임시저장 글을 열 수 없습니다.', 'error');
  };
  const find = (id) => list.find((x) => x.id === id);
  $$('[data-open]', m.el).forEach((b) => b.addEventListener('click', () => resume(find(b.dataset.open))));
  $$('[data-view]', m.el).forEach((b) => b.addEventListener('click', () => openDraftView(find(b.dataset.view), resume)));
  $$('[data-del]', m.el).forEach((b) => b.addEventListener('click', async () => {
    try {
      const paths = Object.values(find(b.dataset.del)?.payload?.files || {}).flat().map((f) => f.path);
      await S.db.remove('drafts', { id: b.dataset.del });
      await Promise.all(['drafts', 'attachments'].map(loadTable));
      await removeDraftFiles(paths);
      m.close();
      S.hooks.rerender();
    } catch (e) { toast(errMsg(e), 'error'); }
  }));
}
// 임시저장으로 올린 파일만 저장소에서 지움: 요청에 연결된 파일과 촬영 요청에서 가져온 파일은 지우지 않음 (v1.85)
async function removeDraftFiles(paths) {
  const used = new Set(S.data.attachments.map((a) => a.storage_path));
  for (const p of new Set(paths)) if (p?.startsWith('drafts/') && !used.has(p)) await S.db.removeFile(p).catch(() => {});
}
// 미리보기 (v1.73): 읽기 전용. 닫으면 목록으로 돌아감
async function openDraftView(d, resume) {
  await ensureUrls(Object.values(d.payload?.files || {}).flat().map((f) => f.path));
  const v = openModal(`
    <div class="modal-head"><div><div class="muted small">${esc(draftLabel(d.kind))} · 임시저장 미리보기</div><h2>${esc(draftTitle(d))}</h2></div><button class="icon-btn" data-close>✕</button></div>
    <div class="modal-body draft-view">${draftView(d)}</div>
    <div class="modal-foot"><div class="grow"></div><button class="btn" data-close>닫기</button><button class="btn btn-primary" data-resume>이어서 작성</button></div>`, { wide: true });
  $('[data-resume]', v.el).addEventListener('click', () => { v.close(); resume(d); });
  $$('[data-open-product]', v.el).forEach((b) => b.remove());   // 읽기 전용: 다른 창으로 가는 단추는 뺌
}
