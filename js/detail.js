import { S, can, byUploaded, findRequest, product, pname, productImages, attachmentsOf, profileName, assigneesOf, assigneeNames, shootRetailName, shootOnlineName, shootColors, requestDept, brandName, launchOf, designers,
  requestTitle, requestType, requests, isOverdue, ensureUrls, loadTable, statusChoices, isDone } from './store.js?v=202612301519';
import { KINDS, ROLES, STATUSES, DONE_STATUS, COMMON_SPECS, CATEGORY_SPECS, fieldLabel, usageOf, designLegacy, specLabel, OPTION_FIELDS, optionLabel, thumbPathOf, kindStatuses } from './constants.js?v=202612301519';
import { $, $$, esc, today, fmtDate, fmtDateTime, timeAgo, linkify, bindUrlInputs, nl, statusPill, priorityTag, toast, errMsg, options, confirmBox, fileSize, readForm, keepUploadable, MAX_UPLOAD, MAX_UPLOAD_TEXT } from './ui.js?v=202612301519';
import { makeZip, safeName, uniqueNames } from './zip.js?v=202612301519';
import { openRequestForm, openProductForm } from './forms.js?v=202612301519';
import { launchSummary, progCell, histText } from './views.js?v=202612301519';

const panels = [];   // 열린 상세 패널 목록 (실시간 갱신 대상)

export const findPanel = (key) => panels.find((p) => p.key === key);
export function openDrawer(render, { wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'drawer-backdrop';
  wrap.innerHTML = `<aside class="drawer ${wide ? 'drawer-wide' : ''}"></aside>`;
  document.body.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const el = wrap.firstElementChild;
  const panel = { el, wrap, render, close };
  function close() {
    wrap.remove();
    panels.splice(panels.indexOf(panel), 1);
    if (!document.querySelector('.modal-backdrop, .drawer-backdrop')) document.body.classList.remove('no-scroll');
  }
  wrap.addEventListener('click', (e) => { if (e.target === wrap && !el.querySelector('.dirty')) close(); });
  panels.push(panel);
  render(panel);
  return panel;
}

export function closeAllPanels() {
  [...panels].forEach((p) => p.close());
  document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
  document.body.classList.remove('no-scroll');
}

// 다른 사용자의 변경이 들어오면 열려 있는 상세 화면을 갱신 (작성 중인 입력이 있으면 안내만 표시)
export function refreshOpenPanels() {
  panels.forEach((p) => {
    if (p.el.querySelector('.dirty') || p.el.contains(document.activeElement) && document.activeElement.matches('input,textarea,select')) {
      const note = p.el.querySelector('.stale-note');
      if (note) note.hidden = false;
    } else {
      const top = p.el.scrollTop;
      p.render(p);
      p.el.scrollTop = top;
    }
  });
}

// 진행 상태 선택 (현재 상태가 다른 팀 상태면 아무것도 선택되지 않은 채로 표시)
// 기획 단계(요청 · 보완필요 · 보완완료): 완료일·결과물·작업 메모·완료 파일 숨김 (v1.37~v1.39)
// 「기획안 Figma URL」 칸은 v1.76에서 없앰 (저장돼 있던 값은 DB figma_url에 그대로 있음)
const PLAN_STAGES = ['요청', '보완필요', '보완완료'];
// 보완완료 단계: 요청 부서가 보완 자료를 바로 올릴 수 있도록 「파일 추가」 표시 (v1.40, 이 단계를 쓰는 패키지만)
const SUPPLEMENT_STAGE = '보완완료';
// 작업중 단계: 실제 완료일 · 결과물 URL · 작업 메모 · 완료 파일 숨김 (v1.41)
const WIP_STAGE = '작업중';
// 검수필요 단계: 완료일 · 결과물 URL · 작업 메모 · 완료 파일 숨김, Figma 항목은 「결과물 Figma URL」 (v1.43)
const REVIEW_STAGE = '검수필요';
const FIGMA_RESULT_LABEL = '결과물 Figma URL';
// 수정필요 단계: 검수필요와 같이 항목 숨김 · 「결과물 Figma URL」 · Figma 코멘트 작성 완료 체크 (v1.45, 요청 부서·디자인팀 모두 체크 가능)
const REVISION_STAGE = '수정필요';
// 검수완료 단계: 검수필요와 같이 항목 숨김 · 「결과물 Figma URL」 (v1.46)
const APPROVED_STAGE = '검수완료';
const RESULT_FIGMA_STAGES = [REVIEW_STAGE, REVISION_STAGE, APPROVED_STAGE];
const HIDE_ALL_STAGES = [...PLAN_STAGES, ...RESULT_FIGMA_STAGES];
// 아카이빙완료 단계: 예상 완료일 · 결과물 URL · 작업 메모 · 완료 파일 숨김, Figma 항목은 「공유파일 경로」 (v1.47)
const ARCHIVE_STAGE = DONE_STATUS;
const ARCHIVE_LABEL = '공유파일 경로';
// 단계별 URL 칸 (v1.48): 같은 묶음의 단계에서는 한 번 입력한 주소가 그대로 이어짐
//   결과물 Figma URL(result_figma_url): 검수필요 · 수정필요 · 검수완료
//   공유파일 경로(share_path): 아카이빙완료
const URL_FIELDS = [
  ['result_figma_url', FIGMA_RESULT_LABEL, RESULT_FIGMA_STAGES, true],
  ['share_path', ARCHIVE_LABEL, [ARCHIVE_STAGE], false],
];
const urlFieldOf = (st) => URL_FIELDS.find((f) => f[2].includes(st));
const statusPick = (choices, cur) => `<div class="status-pick">${choices.map((s) => `<label><input type="radio" name="status" value="${s}" ${cur === s ? 'checked' : ''}><span>${s}</span></label>`).join('')}</div>`;

// ---------------------------------------------------------------- 파일 업로드 공통
// 미리보기 사진 만들기 (v1.72): 짧은 쪽 600px JPEG. 목록·상세 칸(최대 약 250px)을 선명하게 채우는 크기.
// 만들 수 없거나(SVG·GIF·HEIC 등) 원본이 이미 작으면 만들지 않음 → 화면은 원본을 그대로 씀
const THUMB_SHORT = 600;
async function makeThumb(file) {
  try {
    if (!/^image\/(jpeg|png|webp|bmp)$/i.test(file.type || '')) return null;
    if (file.size < 150 * 1024) return null;
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, THUMB_SHORT / Math.min(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    if (w * h > 16e6) { bmp.close?.(); return null; }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';   // 투명 배경 PNG는 흰 배경으로 (화면의 사진 칸도 흰색·밝은 회색)
    g.fillRect(0, 0, w, h);
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
    return blob && blob.size < file.size * 0.8 ? blob : null;   // 크게 줄지 않으면 원본으로 충분
  } catch { return null; }
}

// 파일 하나를 저장소에 올리고 경로를 돌려줌
export async function storeFile(prefix, file) {
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await S.db.upload(path, file);
  // 미리보기 사진: 실패해도 원본 업로드는 그대로 (화면은 원본을 씀)
  const th = await makeThumb(file);
  if (th) await S.db.upload(thumbPathOf(path), new File([th], 'thumb.jpg', { type: 'image/jpeg' })).catch(() => {});
  return path;
}
// 한 파일이 실패해도 나머지는 계속 올리고, 실패한 파일은 끝에 모아서 알려 줌
// files: 새로 고른 파일, 또는 이미 저장소에 있는 파일 { path, name, type, size } (임시저장·촬영 요청에서 가져온 것, v1.85) — 다시 올리지 않고 연결만 함
export async function uploadFiles(entity, entityId, kind, files) {
  const out = [];
  const failed = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD) { failed.push(`${file.name} (${MAX_UPLOAD_TEXT} 초과)`); continue; }
    let path = file.path;
    if (!path) {
      try { path = await storeFile(`${entity}/${entityId}`, file); } catch (e) { failed.push(`${file.name} (${errMsg(e)})`); continue; }
    }
    try {
      const [row] = await S.db.insert('attachments', { entity_type: entity, entity_id: entityId, kind, storage_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size });
      out.push(row);
    } catch (e) {
      if (!file.path) await S.db.removeFile(path).catch(() => {});
      failed.push(`${file.name} (${errMsg(e)})`);
    }
  }
  await loadTable('attachments');
  await ensureUrls(out.map((a) => a.storage_path));
  if (failed.length) {
    const err = new Error(`${out.length}개는 올렸지만 ${failed.length}개는 올리지 못했습니다: ${failed.join(', ')}`);
    err.uploaded = out;
    throw err;
  }
  return out;
}

export const zoomImg = (a, cls = '') => `<img class="${cls}" src="${esc(S.urls[a.storage_path])}" alt="" loading="lazy" data-zoom data-path="${esc(a.storage_path)}" data-name="${esc(a.file_name)}">`;

// 제품 이미지 갤러리: 대표 이미지 + 나머지 썸네일, 모두 클릭하면 확대
export function productGallery(pid) {
  const imgs = productImages(pid).filter((a) => S.urls[a.storage_path]);
  if (!imgs.length) return '<span class="thumb empty lg"></span>';
  const rest = imgs.slice(1, 9);
  return `<div class="gallery" data-gallery>${zoomImg(imgs[0], 'g-main')}
    ${rest.length ? `<div class="g-strip">${rest.map((a) => zoomImg(a)).join('')}</div>` : ''}
    ${imgs.length > 1 ? `<span class="g-more">이미지 ${imgs.length}장 · 클릭해 확대</span>` : '<span class="g-more">클릭해 확대</span>'}</div>`;
}

// 제품 사양 요약 (단일 옵션 / 다중 옵션 모두 지원)
export function specSummary(p) {
  const list = [...COMMON_SPECS, ...(CATEGORY_SPECS[p.category] || [])];
  const sp = p.specs || {};
  const dl = (o) => {
    const rows = list.filter((s) => o[s.key]);
    return rows.length ? `<dl class="spec-mini">${rows.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(o[s.key])}</dd></div>`).join('')}</dl>` : '';
  };
  const body = sp.option_mode === 'multi'
    ? (sp.variants || []).map((v, i) => `<div class="variant-view"><b>${esc(v.name || `옵션 ${i + 1}`)}</b>${dl(v)}</div>`).join('')
    : dl(sp);
  const opts = (p.options || []).map(optionLabel).filter(Boolean);
  return `${body}${opts.length ? `<div class="small"><b>옵션</b> ${opts.map(esc).join(' · ')}</div>` : ''}`;
}

// 스펙을 칸 모양으로 (v1.66, 디자인 작업 요청서 새 양식): 제품 등록서와 같은 항목마다 칸 하나, 물류/발주팀 등록 값이 자동으로 들어감(읽기 전용)
export function specFields(p) {
  const cat = CATEGORY_SPECS[p.category] || [];
  const sp = p.specs || {};
  const has = (o, s) => o[s.key] != null && String(o[s.key]).trim() !== '';
  // 카테고리 항목은 모두 칸으로, 예전 공통 항목은 값이 있을 때만
  const listFor = (o) => [...cat, ...COMMON_SPECS.filter((s) => !cat.some((c) => c.key === s.key) && has(o, s))];
  const box = (label, val, cls = '') => `<div class="spec-box${cls}"><span>${esc(label)}</span><div class="spec-val" title="${esc(val || '')}">${val ? esc(val) : '<span class="muted">-</span>'}</div></div>`;
  const vars = sp.option_mode === 'multi' ? sp.variants || [] : [];
  // 옵션마다 값이 다른 항목은 색으로 구분 (v1.83)
  const differs = (s) => new Set(vars.map((v) => String(v[s.key] ?? '').trim())).size > 1;
  const grid = (o) => `<div class="spec-boxes">${listFor(o).map((s) => box(s.label, has(o, s) ? String(o[s.key]) : '', `${s.wide || s.type === 'textarea' ? ' wide' : ''}${differs(s) ? ' differs' : ''}`)).join('')}</div>`;
  const body = sp.option_mode === 'multi'
    ? `${vars.length > 1 ? '<p class="differs-note">색이 있는 칸은 옵션마다 다른 항목입니다.</p>' : ''}${vars.map((v, i) => `<div class="variant-view"><b>옵션 ${i + 1}${v.name ? ` · ${esc(v.name)}` : ''}</b>${grid(v)}</div>`).join('')}`
    : grid(sp);
  const opts = (p.options || []).map(optionLabel).filter(Boolean);
  const extra = [
    opts.length ? box('옵션', opts.join(' · '), ' wide') : '',
    p.spec_changes?.length ? box('변경사항', p.spec_changes.map((c) => `${c.field}: ${c.before} → ${c.after}`).join(' · '), ' wide') : '',
    p.spec_notes ? box('특이사항', p.spec_notes, ' wide') : '',
  ].join('');
  return `${body}${extra ? `<div class="spec-boxes">${extra}</div>` : ''}`;
}

export const isImage = (a) => /^image\//.test(a.mime_type || '') || /\.(png|jpe?g|gif|webp|svg)$/i.test(a.file_name);

// ---------------------------------------------------------------- 첨부 파일 전체 받기 (v1.57): 한 칸의 파일을 ZIP 하나로
const ENTITY_LABEL = { product: '제품', package: '패키지', shoot: '촬영', design: '디자인', dev: '개발요청', collab: '협업' };

function zipFileName(entity, id, title) {
  const code = Object.values(S.data).filter(Array.isArray).flat().find((x) => x && String(x.id) === id && x.code)?.code;
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `${safeName([ENTITY_LABEL[entity] || entity, code, title, day].filter(Boolean).join('_'))}.zip`;
}

async function downloadAll(button, items, zipName) {
  const label = button.textContent;
  button.disabled = true;
  const names = uniqueNames(items.map((x) => x.name));
  const files = [];
  const failed = [];
  try {
    for (let i = 0; i < items.length; i++) {
      button.textContent = `${i + 1}/${items.length} 받는 중…`;
      try {
        const res = await fetch(await S.db.downloadUrl(items[i].path, items[i].name));
        if (!res.ok) throw new Error(res.status);
        files.push({ name: names[i], data: new Uint8Array(await res.arrayBuffer()) });
      } catch (e) { failed.push(items[i].name); }
    }
    if (!files.length) { toast('파일을 받지 못했습니다. 잠시 후 다시 시도해 주세요.', 'error'); return; }
    button.textContent = '압축하는 중…';
    const url = URL.createObjectURL(makeZip(files));
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (failed.length) toast(`${files.length}개는 받았지만 ${failed.length}개는 받지 못했습니다: ${failed.join(', ')}`, 'error');
    else toast(`${files.length}개 파일을 한 번에 받았습니다.`);
  } catch (e) {
    toast(errMsg(e), 'error');
  } finally {
    button.disabled = false;
    button.textContent = label;
  }
}

export function attachmentBlock(entity, id, kinds, { title, uploadKind, empty = '첨부된 파일이 없습니다.', add = '파일 추가', accept = '' }) {
  const list = attachmentsOf(entity, id).filter((a) => kinds.includes(a.kind));
  if (entity === 'design' && kinds.join() === 'product_image') list.sort(byUploaded);
  const canUp = uploadKind && can.attach(entity, uploadKind);
  return `<div class="att-block" data-att="${entity}:${id}:${uploadKind || ''}">
    <div class="sub-head"><h4>${title}</h4><div class="sub-actions">${list.length > 1 ? `<button type="button" class="btn btn-sm" data-dl-all="${esc(title)}">전체 받기 (${list.length})</button>` : ''}${canUp ? `<label class="btn btn-sm">${add}<input type="file" multiple hidden ${accept ? `accept="${accept}"` : ''} data-upload></label>` : ''}</div></div>
    ${list.length ? `<div class="att-grid" data-gallery>${list.map((a) => `
      <div class="att">
        ${isImage(a) && S.urls[a.storage_path] ? zoomImg(a) : `<div class="att-file">${esc((a.file_name.split('.').pop() || '').toUpperCase())}</div>`}
        <div class="att-meta"><button class="btn-link" data-dl="${esc(a.storage_path)}" data-name="${esc(a.file_name)}">${esc(a.file_name)}</button>
          <small>${fileSize(a.size_bytes)} · ${esc(profileName(a.uploaded_by))}</small>
          ${a.uploaded_by === S.me.id || can.admin() ? `<button class="btn-link danger small" data-del-att="${a.id}" data-path="${esc(a.storage_path)}">삭제</button>` : ''}</div>
      </div>`).join('')}</div>` : `<p class="muted small">${empty}</p>`}
  </div>`;
}

export function bindAttachments(el, rerender) {
  $$('.att-block', el).forEach((block) => {
    const [entity, id, kind] = block.dataset.att.split(':');
    $('[data-upload]', block)?.addEventListener('change', async (e) => {
      const files = keepUploadable(e.target.files);
      e.target.value = '';
      if (!files.length) return;
      toast('업로드 중…');
      try { await uploadFiles(entity, id, kind, files); toast('업로드했습니다.'); rerender(); } catch (err) { toast(errMsg(err), 'error'); }
    });
  });
  $$('[data-dl]', el).forEach((b) => b.addEventListener('click', async () => {
    try { window.open(await S.db.downloadUrl(b.dataset.dl, b.dataset.name), '_blank'); } catch (e) { toast(errMsg(e), 'error'); }
  }));
  $$('[data-dl-all]', el).forEach((b) => b.addEventListener('click', () => {
    const block = b.closest('.att-block');
    const [entity, id] = block.dataset.att.split(':');
    const items = $$('[data-dl]', block).map((x) => ({ path: x.dataset.dl, name: x.dataset.name }));
    downloadAll(b, items, zipFileName(entity, id, b.dataset.dlAll));
  }));
  $$('[data-del-att]', el).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmBox('이 파일을 삭제할까요?', { danger: true, ok: '삭제' }))) return;
    try {
      await S.db.remove('attachments', { id: b.dataset.delAtt });
      // 같은 파일을 다른 요청에서도 쓰고 있으면(제품 이미지 공유) 저장소 파일은 남겨 둠
      const shared = S.data.attachments.some((x) => x.id !== b.dataset.delAtt && x.storage_path === b.dataset.path);
      if (!shared) await S.db.removeFile(b.dataset.path).catch(() => {});
      await loadTable('attachments');
      rerender();
    } catch (e) { toast(errMsg(e), 'error'); }
  }));
}

// ---------------------------------------------------------------- 댓글 / 이력
// ---------------------------------------------------------------- 멘션
const MENTION_TEAMS = [['logistics', '물류/발주팀'], ['brand', '브랜드팀'], ['design', '디자인팀']];
function mentionCandidates() {
  const users = S.data.profiles
    .filter((p) => p.active && !p.deleted_at && p.role !== 'pending' && p.id !== S.me.id)
    .map((p) => ({ type: 'user', id: p.id, name: p.name, sub: ROLES[p.role] || '' }));
  const teams = MENTION_TEAMS.map(([role, name]) => ({ type: 'role', id: role, name, sub: '팀 전체' }));
  return [...teams, ...users];
}
// 본문에 들어 있는 @이름 → 멘션 대상 (긴 이름부터 확인해 부분 일치 방지)
function parseMentions(body) {
  const found = { mentions: [], mention_roles: [] };
  let rest = body;
  [...mentionCandidates()].sort((a, b) => b.name.length - a.name.length).forEach((c) => {
    const tok = `@${c.name}`;
    if (!rest.includes(tok)) return;
    rest = rest.split(tok).join(' ');
    if (c.type === 'user') found.mentions.push(c.id);
    else found.mention_roles.push(c.id);
  });
  return found;
}
// 댓글 본문 표시: 멘션된 이름 강조
function commentHtml(c) {
  let html = nl(c.body);
  const names = [
    ...(c.mentions || []).map((id) => ({ name: S.data.profiles.find((p) => p.id === id)?.name, me: id === S.me.id })),
    ...(c.mention_roles || []).map((r) => ({ name: MENTION_TEAMS.find(([k]) => k === r)?.[1], me: r === S.me.role })),
  ].filter((x) => x.name).sort((a, b) => b.name.length - a.name.length);
  const marks = [];
  names.forEach(({ name, me }, i) => {
    const tok = esc(`@${name}`);
    if (!html.includes(tok)) return;
    html = html.split(tok).join(`\u0000${i}\u0000`);
    marks[i] = `<span class="mention${me ? ' mention-self' : ''}">${tok}</span>`;
  });
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => marks[i]);
}
const mentionsMe = (c) => (c.mentions || []).includes(S.me.id) || (c.mention_roles || []).includes(S.me.role);

function bindMentionInput(ta) {
  const box = document.createElement('div');
  box.className = 'mention-menu';
  box.hidden = true;
  ta.parentElement.insertBefore(box, ta.nextSibling);
  let items = [], active = 0, start = -1;
  const close = () => { box.hidden = true; items = []; start = -1; };
  const draw = () => {
    box.innerHTML = items.map((c, i) => `<button type="button" class="${i === active ? 'on' : ''}" data-i="${i}">
      <b>@${esc(c.name)}</b><small>${esc(c.sub)}</small></button>`).join('');
    box.hidden = !items.length;
  };
  const update = () => {
    const pos = ta.selectionStart;
    const m = ta.value.slice(0, pos).match(/(^|\s)@([^\s@]{0,20})$/);
    if (!m) return close();
    start = pos - m[2].length - 1;
    const q = m[2].toLowerCase();
    items = mentionCandidates().filter((c) => c.name.toLowerCase().includes(q)).slice(0, 8);
    active = 0;
    draw();
  };
  const pick = (c) => {
    const pos = ta.selectionStart;
    const ins = `@${c.name} `;
    ta.value = ta.value.slice(0, start) + ins + ta.value.slice(pos);
    const caret = start + ins.length;
    ta.setSelectionRange(caret, caret);
    close();
    ta.focus();
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  };
  ta.addEventListener('input', update);
  ta.addEventListener('click', update);
  ta.addEventListener('blur', () => setTimeout(close, 150));
  ta.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length;
      draw();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (e.isComposing) return;
      e.preventDefault();
      pick(items[active]);
    } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  });
  box.addEventListener('mousedown', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    e.preventDefault();
    pick(items[Number(b.dataset.i)]);
  });
}

export function commentsBlock(entity, id, { allowCorrection = false } = {}) {
  const list = S.data.comments.filter((c) => c.entity_type === entity && c.entity_id === id).sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
  return `<section class="section" data-comments="${entity}:${id}">
    <h3>협업 댓글 <span class="muted small">${list.length}</span></h3>
    <div class="comments">${list.map((c) => `
      <div class="comment ${c.kind === 'correction' ? 'correction' : ''} ${mentionsMe(c) ? 'mentioned' : ''}">
        <div class="c-head"><strong>${esc(profileName(c.author_id))}</strong><span class="muted small">${esc(ROLES[S.data.profiles.find((p) => p.id === c.author_id)?.role] || '')} · ${fmtDateTime(c.created_at)}</span>
          ${c.kind === 'correction' ? '<span class="tag warn">정보 수정 요청</span>' : ''}
          ${c.author_id === S.me.id || can.admin() ? `<button class="btn-link danger small" data-del-c="${c.id}">삭제</button>` : ''}</div>
        <p>${commentHtml(c)}</p>
      </div>`).join('') || '<p class="muted small">아직 댓글이 없습니다.</p>'}</div>
    <form class="comment-form">
      <div class="mention-wrap"><textarea class="input" name="body" rows="2" placeholder="${entity === 'dev' || entity === 'collab' ? '추가 설명이나 질문을 남겨 주세요.' : '요청 부서·디자인팀에 남길 내용을 입력하세요.'} @를 입력하면 사람이나 팀을 멘션할 수 있습니다." required></textarea></div>
      <div class="row gap">
        ${allowCorrection ? '<label class="check"><input type="checkbox" name="correction"><span>제품 정보 수정 요청으로 등록 (물류/발주팀 알림)</span></label>' : ''}
        <div class="grow"></div><button class="btn btn-primary btn-sm">등록</button></div>
    </form>
  </section>`;
}
export function bindComments(el, rerender) {
  $$('[data-comments]', el).forEach((sec) => {
    const [entity, id] = sec.dataset.comments.split(':');
    const form = $('form', sec);
    form.body.addEventListener('input', () => form.classList.toggle('dirty', !!form.body.value.trim()));
    bindMentionInput(form.body);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = form.body.value.trim();
      if (!body) return;
      try {
        const ment = parseMentions(body);
        await S.db.insert('comments', { entity_type: entity, entity_id: id, body, kind: form.correction?.checked ? 'correction' : 'comment', ...ment });
        const cnt = ment.mentions.length + ment.mention_roles.length;
        if (cnt) toast(`댓글을 등록하고 ${cnt}곳에 멘션 알림을 보냈습니다.`);
        form.classList.remove('dirty');
        await loadTable('comments');
        rerender();
      } catch (err) { toast(errMsg(err), 'error'); }
    });
  });
  $$('[data-del-c]', el).forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmBox('댓글을 삭제할까요?', { danger: true, ok: '삭제' }))) return;
    try { await S.db.remove('comments', { id: b.dataset.delC }); await loadTable('comments'); rerender(); } catch (e) { toast(errMsg(e), 'error'); }
  }));
}

function fmtVal(k, v) {
  if (k === 'assignee_ids') return (v || []).map(profileName).join(', ') || '미배정';
  if (v === null || v === undefined || v === '') return '(없음)';
  if (k.endsWith('_id') && typeof v === 'string' && k !== 'product_id' && k !== 'shoot_request_id') return profileName(v);
  if (k === 'brand_id') return brandName(v);
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? Object.values(x).filter(Boolean).join('/') : x)).join(', ') || '(없음)';
  // 옵션별 스펙 (v1.83): 옵션 1(이름) 항목: 값 …
  if (v.option_mode === 'multi') return (v.variants || []).map(({ name, _same, ...o }, i) => `[옵션 ${i + 1}${name ? ` ${name}` : ''}] ${fmtVal('specs', o)}`).join(' ');
  if (typeof v === 'object') return Object.entries(v).filter(([, x]) => x).map(([a, b]) => `${specLabel(a)}: ${Array.isArray(b) ? b.map((x, i) => `${i + 1}. ${x}`).join(' ') : typeof b === 'object' ? fmtVal(a, b) : b}`).join(', ');
  if (typeof v === 'boolean') return v ? '예' : '아니오';
  return String(v);
}

async function loadHistory(container, entity, id) {
  try {
    const rows = await S.db.list('history', { eq: { entity_type: entity, entity_id: id }, limit: 200 });
    container.innerHTML = rows.length ? `<ol class="timeline">${rows.map((h) => `
      <li><div class="t-head"><strong>${esc(histText(h))}</strong><span class="muted small">${esc(profileName(h.actor_id))} · ${fmtDateTime(h.created_at)}</span></div>
        ${h.action !== 'create' && h.action !== 'delete' ? `<ul class="t-changes">${Object.entries(h.changes || {}).filter(([k]) => !(k === 'assignee_id' && 'assignee_ids' in h.changes)).map(([k, c]) => `
          <li><span>${esc(fieldLabel(entity, k))}</span> ${esc(fmtVal(k, c.from))} → <b>${esc(fmtVal(k, c.to))}</b></li>`).join('')}</ul>` : ''}
      </li>`).join('')}</ol>` : '<p class="muted small">이력이 없습니다.</p>';
  } catch (e) { container.innerHTML = `<p class="muted small">${esc(errMsg(e))}</p>`; }
}

export function fields(rows) {
  return `<dl class="fields">${rows.filter(Boolean).map(([k, v, wide]) => `<div class="${wide ? 'wide' : ''}"><dt>${k}</dt><dd>${v === '' || v === null || v === undefined ? '-' : v}</dd></div>`).join('')}</dl>`;
}

// 디자인 작업 요청 등록 제품: 작성 창의 「1. 브랜드·제품」 칸과 같은 모양 (이미지 · 온라인명/유통명 · 등록된 스펙 전체)
// 요청서 상세(v1.81)와 임시저장 미리보기(v1.74)가 함께 씀
export function designProductView(p, mp, care = careView(mp?.care_guide)) {
  const box = ([l, v]) => `<div class="spec-box"><span>${esc(l)}</span><div class="spec-val" title="${esc(v || '')}">${v ? esc(v) : '<span class="muted">-</span>'}</div></div>`;
  const names = [['온라인명(한글)', mp?.online_name ?? p.online_name], ['온라인명(영문)', mp?.online_name_en], ['유통명(한글)', p.retail_name], ['유통명(영문)', p.retail_name_en]];
  return `<p class="muted small">${[brandName(p.brand_id), pname(p), p.category, p.product_kind].filter(Boolean).map((x) => esc(x)).join(' · ')} · <span class="mono">${esc(p.code)}</span></p>
    <div class="product-info spec-form">${productGallery(p.id)}
      <div class="grow"><div class="spec-boxes name-boxes">${names.map(box).join('')}</div><div style="margin-top:10px">${specFields(p)}</div>${care}</div>
    </div>`;
}

// 케어 가이드 (v1.82): 특이사항 아래 번호 붙은 줄. 저장은 design_requests.manual_product.care_guide (글 배열)
export function careView(list) {
  const rows = (list || []).filter(Boolean);
  return `<div class="care-box"><span class="care-label">케어 가이드</span>
    <div class="spec-val care-val">${rows.length ? `<ol class="care-rows view">${rows.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : '<span class="muted">-</span>'}</div></div>`;
}
const careRow = (t = '') => `<li><input class="input" data-care value="${esc(t)}" placeholder="예: 마른 부드러운 천으로 가볍게 닦아 주세요"><button type="button" class="chip-x" data-rm-care title="줄 삭제">✕</button></li>`;
export function careEditor(list, foot = '') {
  return `<div class="care-box"><span class="care-label">케어 가이드</span>
    <ol class="care-rows">${(list?.length ? list : ['']).map(careRow).join('')}</ol>
    <div class="row gap-sm"><button type="button" class="btn btn-sm" data-add-care>+ 줄 추가</button>${foot}</div></div>`;
}
export const readCare = (root) => $$('[data-care]', root).map((i) => i.value.trim());
// 줄 추가 · 삭제 (번호는 CSS 가 자동으로 붙임). Enter = 다음 줄
export function bindCare(root) {
  const ol = $('.care-rows:not(.view)', root);
  if (!ol) return;
  const changed = () => ol.dispatchEvent(new Event('input', { bubbles: true }));
  const add = (after) => {
    if (after) after.insertAdjacentHTML('afterend', careRow()); else ol.insertAdjacentHTML('beforeend', careRow());
    $('input', after ? after.nextElementSibling : ol.lastElementChild).focus();
  };
  $('[data-add-care]', root).addEventListener('click', () => add());
  ol.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm-care]');
    if (!b) return;
    if (ol.children.length > 1) b.closest('li').remove(); else $('input', ol).value = '';
    changed();
  });
  ol.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('[data-care]')) return;
    e.preventDefault();
    if (!e.isComposing && e.target.value.trim()) add(e.target.closest('li'));   // 한글 조합 중 Enter 는 글자 확정만
  });
}

// 디자인 작업 요청 「직접 입력」 제품 (v1.67)
// images: 요청서에 붙인 제품 이미지 묶음 (v1.84)
export function manualProductCard(mp, care = careView(mp.care_guide), images = '') {
  const names = [['온라인명(한글)', mp.online_name], ['온라인명(영문)', mp.online_name_en], ['유통명(한글)', mp.retail_name], ['유통명(영문)', mp.retail_name_en]];
  const box = ([l, v]) => `<div class="spec-box"><span>${esc(l)}</span><div class="spec-val" title="${esc(v || '')}">${v ? esc(v) : '<span class="muted">-</span>'}</div></div>`;
  return `<div class="product-card spec-form"><div class="grow">
    <div class="muted small">등록되지 않은 제품 (직접 입력)</div>
    ${images}
    <div class="spec-boxes name-boxes">${names.map(box).join('')}</div>
    <div class="spec-boxes">${box(['카테고리', mp.category])}</div>
    ${mp.category || mp.spec_notes ? `<div style="margin-top:10px">${specFields({ category: mp.category, specs: mp.specs || {}, spec_notes: mp.spec_notes })}</div>` : ''}
    ${care}
  </div></div>`;
}

// 디자인 작업 요청 마케팅 소구 포인트(3-CORE) (v1.70)
export function coreTable(rows) {
  const cols = [['kbf', 'KBF', 'Key Buying Factor'], ['pod', 'POD', 'Point of Difference'], ['usp', 'USP', 'Unique Selling Proposition']];
  return `<div class="core-wrap"><table class="core-table view">
    <thead><tr>${cols.map(([, a, f]) => `<th>${a}<small>${f}</small></th>`).join('')}</tr></thead>
    <tbody>${rows.map((x) => `<tr>${cols.map(([k]) => `<td>${x[k] ? nl(x[k]) : '<span class="muted">-</span>'}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

export function productCard(p, { specs = false } = {}) {
  if (!p) return '<div class="product-card muted">연결된 제품 없음</div>';
  return `<div class="product-card">
    ${productGallery(p.id)}
    <div class="grow">
      <div class="muted small">${esc(brandName(p.brand_id))} · ${esc(p.category)} · ${esc(p.product_kind)} · <span class="mono">${esc(p.code)}</span></div>
      <strong>${esc(pname(p))}</strong>
      <div class="small">${p.online_name && p.online_name !== p.retail_name ? `온라인: ${esc(p.online_name)} · ` : ''}입고 예정 ${fmtDate(p.arrival_date)}${p.arrival_qty != null ? ` · ${esc(p.arrival_qty)}개` : ''}</div>
      ${specs ? specSummary(p) : ''}
      ${specs && p.spec_notes ? `<div class="small"><b>특이사항</b> ${nl(p.spec_notes)}</div>` : ''}
      <button class="btn-link" data-open-product="${p.id}">제품 상세 · 연관 업무 보기 →</button>
    </div>
  </div>`;
}

// ================================================================= 업무 상세
export function openDetail(kind, id) {
  if (!KINDS[kind]) return;
  const existing = panels.find((p) => p.key === `${kind}:${id}`);
  if (existing) { existing.wrap.parentNode.appendChild(existing.wrap); return; }
  const panel = openDrawer((pn) => renderRequest(pn, kind, id));
  panel.key = `${kind}:${id}`;
}

function renderRequest(panel, kind, id) {
  const el = panel.el;
  const r0 = findRequest(kind, id);
  if (!r0) { el.innerHTML = `<div class="drawer-head"><h2>업무를 찾을 수 없습니다</h2><button class="icon-btn" data-x>✕</button></div><p class="pad muted">삭제되었거나 권한이 없습니다.</p>`; $('[data-x]', el).onclick = panel.close; return; }
  const r = { ...r0, _kind: kind };
  const p = product(r.product_id);
  const meta = KINDS[kind];
  const editable = can.editRequest(kind, r) && !r.cancelled;
  const workable = can.work() && !r.cancelled;
  // 진행 상태: 팀마다 바꿀 수 있는 상태만 보임 (요청 부서: 요청·보완완료·수정필요·검수완료 / 디자인팀: 보완필요·작업중·검수필요·아카이빙완료). 디자인 작업 요청은 보완필요·보완완료 없음 (v1.76)
  const choices = r.cancelled ? [] : statusChoices(kind, r);
  const reqStatusOk = !workable && choices.length > 0;
  // 「요청」 단계에서는 예상·실제 완료일, 결과물, 작업 메모, 완료 파일을 숨김 (v1.37)
  const reqStage = HIDE_ALL_STAGES.includes(r.status);
  const wipStage = r.status === WIP_STAGE;
  const archStage = r.status === ARCHIVE_STAGE;
  // 다시 그릴 때(파일 업로드 등) 화면에서 고른 진행 상태는 저장 전이라도 그대로 유지 (v1.50)
  // 저장하지 않은 케어 가이드도 유지 (v1.82)
  const rerender = () => { const t = el.scrollTop; panel._pick = $('.section.work [name=status]:checked', el)?.value; const cf = $('.care-form.dirty', el); panel._care = cf && readCare(cf); renderRequest(panel, kind, id); el.scrollTop = t; };

  const reqRows = {
    package: [
      ['디자인 유형', esc(r.design_type) + (r.design_type_etc ? ` (${esc(r.design_type_etc)})` : '')],
      ['패키지 규격(mm)', nl(r.package_spec), true], ['필수 기재 문구', nl(r.required_text), true], ['인쇄 유의사항', nl(r.print_notes), true],
      ['디자인 레퍼런스 URL (카피 제품)', linkify(r.reference_url), true], ['추가 요청사항', nl(r.request_note), true],
    ],
    shoot: [
      ['유통 제품명', esc(shootRetailName(r) || '-')],
      ['온라인 제품명', esc(shootOnlineName(r) || '-')],
      ['브랜드', esc(p ? brandName(p.brand_id) : r.product_brand_id ? brandName(r.product_brand_id) : '-')],
      ['카테고리', esc(p?.category || r.product_category || '-')],
      ['촬영 컬러', shootColors(r).length ? shootColors(r).map((c) => `<span class="tag">${esc(c)}</span>`).join(' ') : '-'],
      ['촬영 목적', esc(r.purpose) + (r.purpose_etc ? ` (${esc(r.purpose_etc)})` : '')],
      ['촬영 유형', esc((r.shoot_types || []).join(', ')) + (r.shoot_types_etc ? ` (${esc(r.shoot_types_etc)})` : '')],
      ['촬영 장소', esc(r.location || '-') + (r.location_etc ? ` (${esc(r.location_etc)})` : '')],
      ['촬영 제품 옵션', esc((r.shoot_options || []).join(', ') || '-')], ['촬영 최소 수량(컷)', r.quantity ?? '-'],
      ['촬영 희망일', fmtDate(r.desired_shoot_date)],
      ['촬영 유의사항', nl(r.caution), true], ['레퍼런스 URL', linkify(r.reference_url), true], ['추가 요청사항', nl(r.request_note), true],
    ],
    design: !designLegacy(r) ? [
      // 새 양식 (v1.64): 브랜드 → 작업 유형 → 노출 플랫폼 → 사용처. 기획안 · 레퍼런스 URL은 값이 있을 때만
      ['브랜드', esc(brandName(r.brand_id))], ['작업 유형', esc(r.work_type)],
      ['노출 플랫폼', esc((r.channels || []).join(', ') || '-') + (r.channels_etc ? ` (${esc(r.channels_etc)})` : ''), true],
      ['사용처', nl(r.purpose), true],
      r.plan_url ? ['기획안 URL', linkify(r.plan_url), true] : null, r.reference_url ? ['레퍼런스 URL', linkify(r.reference_url), true] : null,
      ['디자인 유의사항', nl(r.caution), true], r.request_note ? ['추가 요청사항', nl(r.request_note), true] : null,
      r.shoot_request_id ? ['연결 촬영 요청', `<button class="btn-link" data-open-req="shoot:${r.shoot_request_id}">${esc(findRequest('shoot', r.shoot_request_id)?.code || '보기')}</button>`] : null,
    ] : [
      ['작업 유형', esc(r.work_type)], ['브랜드', esc(brandName(r.brand_id))],
      // 예전 요청의 「제작 목적」 · 「추가 요청사항」 글은 내용이 있을 때만 그대로 보여 줌 (v1.60)
      [r.purpose && !usageOf(r.purpose).length ? '제작 목적' : '사용처', nl(r.purpose), true],
      ['노출 플랫폼', esc((r.channels || []).join(', ') || '-') + (r.channels_etc ? ` (${esc(r.channels_etc)})` : ''), true],
      ['기획안 URL', linkify(r.plan_url), true], ['레퍼런스 URL', linkify(r.reference_url), true],
      ['디자인 유의사항', nl(r.caution), true], r.request_note ? ['추가 요청사항', nl(r.request_note), true] : null,
      r.shoot_request_id ? ['연결 촬영 요청', `<button class="btn-link" data-open-req="shoot:${r.shoot_request_id}">${esc(findRequest('shoot', r.shoot_request_id)?.code || '보기')}</button>`] : null,
    ],
  }[kind];

  // 패키지·촬영: 결과물은 공유폴더 경로(URL 아님)
  const resultLabel = kind === 'package' ? '공유폴더 상세 경로' : kind === 'shoot' ? '아카이빙 공유 폴더 경로' : '결과물 URL';
  const pathResult = kind === 'package' || kind === 'shoot';
  // 패키지: 초안 확인 피그마 URL·공유폴더 경로 입력 없음 (v1.15)
  const urlCol = kind === 'design' ? ['figma_url', 'Figma 작업 URL'] : null;
  const showResult = kind !== 'package';
  const linkedDesigns = kind === 'shoot' ? requests('design').filter((d) => d.shoot_request_id === id) : [];
  const manualCard = kind === 'design' && !p && !!r.manual_product;
  // 케어 가이드 (v1.82): 요청 부서는 이 화면에서 바로 적고 저장, 디자인팀은 보기만. 예전 양식 요청에는 없음
  const careKeep = panel._care;
  panel._care = null;
  const care = kind !== 'design' || designLegacy(r) ? '' : editable
    ? `<form class="care-form ${careKeep ? 'dirty' : ''}" novalidate>${careEditor(careKeep || r.manual_product?.care_guide, '<button class="btn btn-sm btn-primary">케어 가이드 저장</button>')}</form>`
    : careView(r.manual_product?.care_guide);

  el.innerHTML = `
    <div class="drawer-head">
      <div><div class="muted small">${meta.label} · <span class="mono">${esc(r.code)}</span></div>
        <h2>${esc(requestTitle(r))}</h2>
        <div class="row gap-sm">${statusPill(r.status, r.cancelled)} ${priorityTag(r.priority)} <span class="muted small">${esc(requestType(r))}</span></div>
      </div>
      <button class="icon-btn" data-x title="닫기">✕</button>
    </div>
    <div class="stale-note" hidden>다른 사용자가 이 업무를 수정했습니다. <button class="btn-link" data-reload>최신 내용 보기</button></div>
    <div class="drawer-actions">
      ${editable ? '<button class="btn btn-sm" data-edit>요청 내용 수정</button>' : ''}
      ${kind === 'shoot' && can.createRequest('design') ? '<button class="btn btn-sm btn-primary" data-follow>후속 디자인 요청 생성</button>' : ''}
      ${editable && !isDone(r) ? '<button class="btn btn-sm" data-cancel>요청 취소</button>' : ''}
      ${r.cancelled && can.editRequest(kind, r) ? '<button class="btn btn-sm" data-uncancel>취소 철회</button>' : ''}
      ${can.admin() ? '<button class="btn btn-sm btn-danger-ghost" data-delete>삭제</button>' : ''}
    </div>
    ${r.cancelled ? `<div class="notice">취소된 요청입니다.${r.cancel_reason ? ` 사유: ${esc(r.cancel_reason)}` : ''}</div>` : ''}

    <section class="section">${kind === 'design' && p ? `${designProductView(p, r.manual_product, care)}<button class="btn-link" style="margin-top:8px" data-open-product="${p.id}">제품 상세 · 연관 업무 보기 →</button>`
      : manualCard ? manualProductCard(r.manual_product, care, attachmentBlock(kind, id, ['product_image'], { title: '제품 이미지', uploadKind: editable ? 'product_image' : null, empty: '첨부된 제품 이미지가 없습니다.', add: '이미지 추가', accept: 'image/*' }))
      : p || kind !== 'shoot' ? productCard(p, { specs: true }) : '<div class="product-card muted">등록되지 않은 제품 (직접 입력)</div>'}</section>
    ${kind === 'design' && Array.isArray(r.core_points) && r.core_points.length ? `<section class="section"><h3>마케팅 소구 포인트(3-CORE)</h3>${coreTable(r.core_points)}</section>` : ''}

    <section class="section">
      <h3>요청 정보</h3>
      ${fields([
        ['요청 부서', esc(requestDept(r))], ['요청자', esc(profileName(r.requester_id))],
        ['요청일', fmtDateTime(r.created_at)], ['희망 완료일', `<span class="${isOverdue(r) ? 'over' : ''}">${fmtDate(r.due_date)}${isOverdue(r) ? ' (기한 초과)' : ''}</span>`],
        ...reqRows,
      ])}
      ${kind === 'shoot' ? attachmentBlock(kind, id, ['product_image'], { title: '촬영 제품 이미지', uploadKind: editable ? 'product_image' : null, empty: '첨부된 촬영 제품 이미지가 없습니다.' }) : ''}
      ${attachmentBlock(kind, id, kind === 'design' && !manualCard ? ['reference', 'file', 'product_image'] : ['reference', 'file'], { title: kind === 'shoot' ? '참고(레퍼런스) 이미지 · 첨부파일' : '참고 이미지 · 첨부파일', uploadKind: editable ? 'reference' : null })}
    </section>

    <section class="section work">
      <h3>작업 현황</h3>
      <div class="row gap-sm status-now"><span class="muted small">현재 상태</span>${statusPill(r.status, r.cancelled)}</div>
      ${workable ? `
      <form class="work-form">
        ${statusPick(choices, r.status)}
        <div class="form-grid">
          <div class="field wide"><span>${kind === 'shoot' ? '담당자' : '담당 디자이너'} <small class="muted">여러 명 선택 가능 · 선택하지 않으면 미배정</small></span>${assigneePick(r, kind)}</div>
          ${kind === 'shoot' ? `<label class="field shoot-hide-wip" ${wipStage ? 'hidden' : ''}><span>촬영 예정일</span><input class="input" type="date" name="scheduled_date" value="${esc(r.scheduled_date || '')}"></label>` : ''}
          <label class="field hide-on-req hide-on-arch ${kind === 'shoot' ? 'hide-on-wip' : ''}" ${reqStage || archStage || (wipStage && kind === 'shoot') ? 'hidden' : ''}><span>예상 완료일</span><input class="input" type="date" name="expected_date" value="${esc(r.expected_date || '')}"></label>
          <label class="field hide-on-req hide-on-wip"><span>실제 완료일</span><input class="input" type="date" name="completed_date" value="${esc(r.completed_date || '')}"><small class="muted">완료 처리 시 자동 입력</small></label>
          ${urlCol ? URL_FIELDS.map(([col, label, stages, isUrl]) => `<label class="field wide" data-url-stages="${stages.join(',')}" ${stages.includes(r.status) ? '' : 'hidden'}><span>${label}</span><input class="input" name="${col}" value="${esc(r[col] || '')}" ${isUrl ? 'placeholder="https://"' : ''}></label>`).join('') : ''}
          ${kind === 'shoot' ? `<label class="field wide" data-url-stages="${ARCHIVE_STAGE}" ${archStage ? '' : 'hidden'}><span>공유폴더 경로</span><input class="input" name="share_path" value="${esc(r.share_path || '')}" placeholder="예) \\\\NAS\\촬영\\2026\\제품명"></label>` : ''}
          ${urlCol ? `<div class="field wide show-on-rev" ${r.status === REVISION_STAGE ? '' : 'hidden'}><label class="check"><input type="checkbox" name="revision_comment_done" ${r.revision_comment_done ? 'checked' : ''}><span>Figma 내 코멘트 작성 완료</span></label></div>` : ''}
          ${showResult ? `<label class="field wide hide-on-req hide-on-wip hide-on-arch"><span>${resultLabel}</span><input class="input" name="result_url" value="${esc(r.result_url || '')}" ${pathResult ? '' : 'placeholder="https://"'}></label>` : ''}
          <label class="field wide hide-on-req hide-on-wip hide-on-arch"><span>${kind === 'shoot' ? '촬영 진행 메모' : '작업 메모'}</span><textarea class="input" name="work_memo" rows="3">${esc(r.work_memo || '')}</textarea></label>
        </div>
        <div class="row"><span class="muted small">${r.status_changed_at ? `상태 변경: ${esc(profileName(r.status_changed_by))} · ${fmtDateTime(r.status_changed_at)}` : ''}</span><div class="grow"></div><button class="btn btn-primary">처리 내용 저장</button></div>
      </form>` : `${reqStatusOk ? `
      <form class="req-status-form">
        ${statusPick(choices, r.status)}
        ${urlCol ? `<div class="field wide show-on-rev" ${r.status === REVISION_STAGE ? '' : 'hidden'}><label class="check"><input type="checkbox" name="revision_comment_done" ${r.revision_comment_done ? 'checked' : ''}><span>Figma 내 코멘트 작성 완료</span></label></div>` : ''}
        <div class="row"><span class="muted small">요청 부서는 ${choices.join(' · ')} 상태로 바꿀 수 있습니다. 바꾸면 담당 디자이너에게 알림이 갑니다.</span><div class="grow"></div><button class="btn btn-primary">상태 저장</button></div>
      </form>` : ''}${fields([
        ['담당자', assigneesOf(r).length ? esc(assigneeNames(r)) : '<span class="muted">미배정</span>'],
        ['진행 상태', statusPill(r.status, r.cancelled)],
        kind === 'shoot' && !wipStage ? ['촬영 예정일', fmtDate(r.scheduled_date)] : null,
        reqStage || archStage || (wipStage && kind === 'shoot') ? null : ['예상 완료일', fmtDate(r.expected_date)], reqStage || wipStage ? null : ['실제 완료일', fmtDate(r.completed_date)],
        urlCol && urlFieldOf(r.status) ? ((f) => [f[1], r[f[0]] && !/^https?:\/\//i.test(r[f[0]]) ? esc(r[f[0]]) : linkify(r[f[0]]), true])(urlFieldOf(r.status)) : null,
        kind === 'shoot' && archStage ? ['공유폴더 경로', r.share_path && !/^https?:\/\//i.test(r.share_path) ? esc(r.share_path) : linkify(r.share_path), true] : null,
        urlCol && r.status === REVISION_STAGE && !reqStatusOk ? ['Figma 내 코멘트 작성 완료', r.revision_comment_done ? '✅ 완료' : '<span class="muted">미완료</span>'] : null,
        !showResult || reqStage || wipStage || archStage ? null : [resultLabel, pathResult && r.result_url && !/^https?:\/\//i.test(r.result_url) ? esc(r.result_url) : linkify(r.result_url), true],
        reqStage || wipStage || archStage ? null : ['작업 메모', nl(r.work_memo), true],
        ['상태 변경', r.status_changed_at ? `${esc(profileName(r.status_changed_by))} · ${fmtDateTime(r.status_changed_at)}` : '-', true],
      ])}`}
      ${can.attach(kind, 'reference') && !r.cancelled && kindStatuses(kind).includes(SUPPLEMENT_STAGE) ? `<div class="show-on-supp" ${r.status === SUPPLEMENT_STAGE ? '' : 'hidden'}>${attachmentBlock(kind, id, [], { title: '보완 자료', uploadKind: 'reference', empty: '「파일 추가」로 보완 자료를 올리세요. 올린 파일은 위 「요청 정보」의 첨부파일에 함께 표시됩니다.' })}</div>` : ''}
      ${/* 패키지 요청은 아카이빙완료에서도 완료 파일을 보여 줌: 물류/발주팀이 여기서 바로 내려받아 씀 (v1.50) */''}
      <div class="hide-on-req hide-on-wip ${kind === 'package' ? '' : 'hide-on-arch'}" ${reqStage || wipStage || (archStage && kind !== 'package') ? 'hidden' : ''}>${attachmentBlock(kind, id, ['result'], { title: '완료 파일', uploadKind: can.work() ? 'result' : null, empty: '등록된 완료 파일이 없습니다.' })}</div>
    </section>

    ${kind === 'shoot' ? `<section class="section"><h3>연결된 디자인 작업</h3>
      ${linkedDesigns.length ? linkedDesigns.map((d) => `<button class="mini-row" data-open-req="design:${d.id}"><span class="grow"><strong>${esc(d.title)}</strong><small>${esc(d.code)} · ${esc(d.work_type)}</small></span>${statusPill(d.status, d.cancelled)}</button>`).join('') : '<p class="muted small">아직 없습니다. 촬영이 끝나면 「후속 디자인 요청 생성」으로 상세페이지·썸네일 작업을 이어서 요청하세요.</p>'}
    </section>` : ''}

    ${commentsBlock(kind, id)}
    <section class="section"><h3>변경 이력</h3><div class="history-box"><p class="muted small">불러오는 중…</p></div></section>`;

  $('[data-x]', el).onclick = panel.close;
  $('[data-reload]', el)?.addEventListener('click', () => { $$('.dirty', el).forEach((d) => d.classList.remove('dirty')); rerender(); });
  $$('[data-open-product]', el).forEach((b) => b.addEventListener('click', () => openProduct(b.dataset.openProduct)));
  $$('[data-open-req]', el).forEach((b) => b.addEventListener('click', () => { const [k, rid] = b.dataset.openReq.split(':'); openDetail(k, rid); }));
  $('[data-edit]', el)?.addEventListener('click', () => openRequestForm(kind, { edit: r0 }));
  $('[data-follow]', el)?.addEventListener('click', () => openRequestForm('design', { productId: r.product_id, shootId: id, multiType: ['상세페이지 신규 제작', '썸네일 신규 제작'] }));
  $('[data-cancel]', el)?.addEventListener('click', async () => {
    const reason = await confirmBox('이 요청을 취소할까요? 취소된 요청은 목록에서 숨겨지며 기록은 유지됩니다.', { danger: true, ok: '요청 취소', input: '취소 사유 (선택)' });
    if (!reason) return;
    try { await S.db.update(meta.table, { id }, { cancelled: true, cancel_reason: reason === true ? null : reason }); await loadTable(meta.table); toast('요청을 취소했습니다.'); rerender(); } catch (e) { toast(errMsg(e), 'error'); }
  });
  $('[data-uncancel]', el)?.addEventListener('click', async () => {
    try { await S.db.update(meta.table, { id }, { cancelled: false, cancel_reason: null }); await loadTable(meta.table); rerender(); } catch (e) { toast(errMsg(e), 'error'); }
  });
  $('[data-delete]', el)?.addEventListener('click', async () => {
    if (!(await confirmBox(`${r.code} 업무를 완전히 삭제합니다. 되돌릴 수 없습니다. (일반적으로는 '요청 취소'를 권장합니다)`, { danger: true, ok: '영구 삭제' }))) return;
    try { await S.db.remove(meta.table, { id }); await loadTable(meta.table); toast('삭제했습니다.'); panel.close(); S.hooks.rerender(); } catch (e) { toast(errMsg(e), 'error'); }
  });

  const cf = $('.care-form', el);
  if (cf) {
    bindCare(cf);
    cf.addEventListener('input', () => cf.classList.add('dirty'));
    cf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const list = readCare(cf).filter(Boolean);
      const cur = findRequest(kind, id)?.manual_product || {};
      if (JSON.stringify(list) === JSON.stringify(cur.care_guide || [])) { cf.classList.remove('dirty'); return toast('변경된 내용이 없습니다.'); }
      const next = { ...cur, care_guide: list };
      if (!list.length) delete next.care_guide;
      try {
        await S.db.update(meta.table, { id }, { manual_product: Object.keys(next).length ? next : null });
        await loadTable(meta.table);
        cf.classList.remove('dirty');
        toast('케어 가이드를 저장했습니다.');
        rerender();
        S.hooks.rerender();
      } catch (err) { toast(errMsg(err), 'error'); }
    });
  }

  const rf = $('.req-status-form', el);
  rf?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fv = readForm(rf);
    const st = fv.status;
    const patch = {};
    if (st && st !== r0.status) patch.status = st;
    if ('revision_comment_done' in fv && !!fv.revision_comment_done !== !!r0.revision_comment_done) patch.revision_comment_done = !!fv.revision_comment_done;
    if (!Object.keys(patch).length) return toast('변경된 내용이 없습니다.');
    try {
      await S.db.update(meta.table, { id }, patch);
      await loadTable(meta.table);
      toast(patch.status ? `상태를 「${st}」(으)로 변경했습니다. 담당 디자이너에게 알림이 갑니다.` : '저장했습니다.');
      rerender();
      S.hooks.rerender();
    } catch (err) { toast(errMsg(err), 'error'); }
  });

  const wf = $('.work-form', el);
  // 작업 현황에서 「요청」을 고르면 해당 항목 숨김, 다른 상태를 고르면 다시 표시
  const syncReqStage = () => {
    const st = $('.section.work [name=status]:checked', el)?.value || r.status;
    $$('.section.work .hide-on-req', el).forEach((x) => { x.hidden = HIDE_ALL_STAGES.includes(st) || (st === WIP_STAGE && x.classList.contains('hide-on-wip')) || (st === ARCHIVE_STAGE && x.classList.contains('hide-on-arch')); });
    $$('.section.work .show-on-supp', el).forEach((x) => { x.hidden = st !== SUPPLEMENT_STAGE; });
    $$('.section.work .show-on-rev', el).forEach((x) => { x.hidden = st !== REVISION_STAGE; });
    $$('.section.work [data-url-stages]', el).forEach((x) => { x.hidden = !x.dataset.urlStages.split(',').includes(st); });
    $$('.section.work .shoot-hide-wip', el).forEach((x) => { x.hidden = st === WIP_STAGE; });   // 촬영: 작업중엔 촬영 예정일 숨김 (v1.54)
  };
  if (panel._pick && panel._pick !== r.status) {
    const rb = $$('.section.work [name=status]', el).find((x) => x.value === panel._pick);
    if (rb) { rb.checked = true; rb.closest('form')?.classList.add('dirty'); }
  }
  panel._pick = null;
  syncReqStage();
  [wf, rf].forEach((f) => f?.addEventListener('change', (e) => { if (e.target.name === 'status') syncReqStage(); }));
  if (wf) {
    wf.addEventListener('input', () => wf.classList.add('dirty'));
    wf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = readForm(wf);
      const patch = {};
      meta.workCols.forEach((c) => {
        if (!(c in v)) return;
        if (c === 'assignee_ids') { if ((v[c] || []).join() !== assigneesOf(r0).join()) patch[c] = v[c] || []; return; }
        if (c === 'figma_comment_done' || c === 'revision_comment_done') { if (!!v[c] !== !!r0[c]) patch[c] = !!v[c]; return; }
        if ((v[c] ?? null) !== (r0[c] ?? null)) patch[c] = v[c];
      });
      if ('assignee_ids' in patch) patch.assignee_id = patch.assignee_ids[0] || null;  // 대표 담당자 (예전 데이터 호환)
      if (patch.status && patch.status !== DONE_STATUS && !('completed_date' in patch)) patch.completed_date = null;
      if (!Object.keys(patch).length) return toast('변경된 내용이 없습니다.');
      try {
        await S.db.update(meta.table, { id }, patch);
        await loadTable(meta.table);
        wf.classList.remove('dirty');
        toast('저장했습니다. 요청 부서 화면에도 바로 반영됩니다.');
        rerender();
        S.hooks.rerender();
      } catch (err) { toast(errMsg(err), 'error'); }
    });
  }
  bindUrlInputs(el, ['figma_url', 'result_figma_url', 'share_path', 'result_url']);
  bindAttachments(el, rerender);
  bindComments(el, rerender);
  ensureUrls(attachmentsOf(kind, id).filter(isImage).map((a) => a.storage_path)).then(() => {
    // 새로 받은 이미지 URL 반영 (최초 1회)
    const missing = $$('.att-file', el).length && attachmentsOf(kind, id).some((a) => isImage(a) && S.urls[a.storage_path]);
    if (missing && !panel._imgOnce) { panel._imgOnce = true; rerender(); }
  });
  loadHistory($('.history-box', el), kind, id);
}

// ================================================================= 제품 상세
export function openProduct(pid) {
  const existing = panels.find((p) => p.key === `product:${pid}`);
  if (existing) { existing.wrap.parentNode.appendChild(existing.wrap); return; }
  const panel = openDrawer((pn) => renderProduct(pn, pid), { wide: true });
  panel.key = `product:${pid}`;
}

function renderProduct(panel, pid) {
  const el = panel.el;
  const p = product(pid);
  if (!p) { el.innerHTML = `<div class="drawer-head"><h2>제품을 찾을 수 없습니다</h2><button class="icon-btn" data-x>✕</button></div>`; $('[data-x]', el).onclick = panel.close; return; }
  const s = launchSummary(pid);
  const l = s.l;
  const rerender = () => { const t = el.scrollTop; renderProduct(panel, pid); el.scrollTop = t; };
  const specList = [...COMMON_SPECS, ...(CATEGORY_SPECS[p.category] || [])];
  const specFields = (o) => {
    const extra = Object.keys(o).filter((k) => !['option_mode', 'variants', 'name', '_same'].includes(k) && !specList.some((x) => x.key === k) && o[k]);
    const rows = [...specList.filter((x) => o[x.key]).map((x) => [esc(x.label), esc(o[x.key]), x.wide]), ...extra.map((k) => [esc(k), esc(o[k])])];
    return rows.length ? fields(rows) : '<p class="muted small">입력된 사양이 없습니다.</p>';
  };
  const sp = p.specs || {};
  const legacyOpt = (p.options || []).some((o) => o.name || o.note);
  const optCols = [...(legacyOpt ? [['name', '옵션명']] : []), ...OPTION_FIELDS, ...(legacyOpt ? [['note', '비고']] : [])];
  const optVal = (o, k) => (k === 'color1' ? o.color1 || o.color : o[k]);
  const reqList = (kind, list) => list.length ? list.map((r) => `
    <button class="mini-row" data-open-req="${kind}:${r.id}"><span class="grow"><strong>${esc(kind === 'design' ? r.title : requestType({ ...r, _kind: kind }))}</strong>
      <small>${esc(r.code)} · ${esc(assigneeNames(r) || '미배정')} · 희망 ${fmtDate(r.due_date)}</small></span>${statusPill(r.status, r.cancelled)}</button>`).join('') : '<p class="muted small">없음</p>';
  const allOf = (kind) => requests(kind).filter((r) => r.product_id === pid);

  el.innerHTML = `
    <div class="drawer-head">
      <div><div class="muted small">제품 통합 관리 · <span class="mono">${esc(p.code)}</span></div>
        <h2>${esc(pname(p))}</h2>
        <div class="row gap-sm"><span class="tag">${esc(p.product_kind)}</span><span class="muted small">${esc(brandName(p.brand_id))} · ${esc(p.category)}</span></div>
      </div>
      <button class="icon-btn" data-x title="닫기">✕</button>
    </div>
    <div class="stale-note" hidden>다른 사용자가 수정했습니다. <button class="btn-link" data-reload>최신 내용 보기</button></div>
    <div class="drawer-actions">
      ${can.editProduct() ? '<button class="btn btn-sm" data-edit>제품 정보 수정</button><button class="btn btn-sm" data-pkg>+ 패키지 디자인 요청</button>' : ''}
      ${can.createRequest('shoot') ? '<button class="btn btn-sm btn-primary" data-shoot>+ 촬영 요청</button>' : ''}
      ${can.createRequest('design') ? '<button class="btn btn-sm btn-primary" data-design>+ 디자인 작업 요청</button>' : ''}
      ${can.launch() && l.followup === '미확인' ? '<button class="btn btn-sm" data-nofollow>후속 작업 불필요</button>' : ''}
      ${can.admin() ? '<button class="btn btn-sm btn-danger-ghost" data-delete>제품 삭제</button>' : ''}
    </div>

    <div class="two-col">
      <div>
        <section class="section">
          ${attachmentBlock('product', pid, ['product_image', 'reference', 'file'], { title: '제품 이미지 · 자료', uploadKind: can.editProduct() ? 'product_image' : null, empty: '등록된 이미지가 없습니다.' })}
        </section>
        <section class="section"><h3>기본 정보</h3>
          ${fields([
            ['브랜드', esc(brandName(p.brand_id))], ['카테고리', esc(p.category)],
            ['유통 제품명(한글)', esc(p.retail_name || '-'), true], ['유통 제품명(영문)', esc(p.retail_name_en || '-'), true], p.online_name ? ['온라인 제품명', esc(p.online_name), true] : null,
            ['요청 구분', esc(p.product_kind)], ['제품 관리번호', `<span class="mono">${esc(p.code)}</span>`],
            ['입고 예정일', fmtDate(p.arrival_date)], ['입고 예정 수량(옵션 총 수량 합계)', p.arrival_qty != null ? `${esc(p.arrival_qty)}개` : '-'],
            ['등록', `${esc(profileName(p.created_by))} · ${fmtDateTime(p.created_at)}`, true],
            ['최종 수정', `${esc(profileName(p.updated_by))} · ${fmtDateTime(p.updated_at)}`, true],
          ])}
        </section>
        <section class="section"><h3>${esc(p.category)} 세부 사양 <span class="muted small">${sp.option_mode === 'multi' ? '다중 옵션' : '단일 옵션'}</span></h3>
          ${sp.option_mode === 'multi'
            ? (sp.variants || []).map((v, i) => `<h4>${esc(v.name || `옵션 ${i + 1}`)}</h4>${specFields(v)}`).join('') || '<p class="muted small">입력된 사양이 없습니다.</p>'
            : specFields(sp)}
          ${p.options?.length ? `<h4>옵션별 사양</h4><div class="table-scroll"><table class="table compact"><thead><tr>${optCols.map(([, l]) => `<th>${esc(l)}</th>`).join('')}</tr></thead>
            <tbody>${p.options.map((o) => `<tr>${optCols.map(([k]) => `<td>${esc(optVal(o, k) || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
          ${p.spec_changes?.length ? `<h4>사양 변경사항 (리뉴얼)</h4><div class="table-scroll"><table class="table compact changes"><thead><tr><th>항목</th><th>기존</th><th></th><th>변경</th></tr></thead>
            <tbody>${p.spec_changes.map((c) => `<tr><td>${esc(c.field)}</td><td class="before">${esc(c.before)}</td><td>→</td><td class="after">${esc(c.after)}</td></tr>`).join('')}</tbody></table></div>
            <p class="muted small">기존 상세페이지·썸네일·영상의 수정 필요 여부를 확인하세요.</p>` : ''}
          ${p.spec_notes ? `<h4>추가 설명</h4><p>${nl(p.spec_notes)}</p>` : ''}
        </section>
      </div>
      <div>
        <section class="section launch-box"><h3>신제품 론칭 현황</h3>
          <div class="launch-grid">
            <div><span>패키지 디자인</span>${progCell(s.package)}</div>
            <div><span>촬영</span>${progCell(s.shoot)}</div>
            <div><span>썸네일&amp;상세페이지</span>${progCell(s.page)}</div>
            <div><span>론칭</span>${progCell(s.launch)}</div>
          </div>
          ${can.launch() ? `
          <form class="launch-form form-grid">
            <label class="field wide"><span>론칭일</span><input class="input" type="date" name="launch_date" value="${esc(l.launch_date || '')}"></label>
            <label class="field wide"><span>론칭 대표 URL</span><input class="input" name="launch_url" value="${esc(l.launch_url || '')}" placeholder="https://"></label>
            <div class="field wide"><div class="row"><small class="muted">론칭일과 대표 URL을 모두 적고 저장하면 모든 팀에 「론칭 완료」 알림(슬랙)이 갑니다.</small><div class="grow"></div><button class="btn btn-primary btn-sm">저장</button></div></div>
          </form>` : fields([
            ['론칭일', fmtDate(l.launch_date), true], ['론칭 대표 URL', linkify(l.launch_url), true],
          ])}
        </section>
        <section class="section"><h3>패키지 디자인 요청</h3>${reqList('package', allOf('package'))}</section>
        <section class="section"><h3>촬영 요청</h3>${reqList('shoot', allOf('shoot'))}</section>
        <section class="section"><h3>디자인 작업 요청</h3>${reqList('design', allOf('design'))}</section>
      </div>
    </div>
    ${commentsBlock('product', pid, { allowCorrection: !can.editProduct() })}
    <section class="section"><h3>최근 변경 이력</h3><div class="history-box"><p class="muted small">불러오는 중…</p></div></section>`;

  $('[data-x]', el).onclick = panel.close;
  $('[data-reload]', el)?.addEventListener('click', () => { $$('.dirty', el).forEach((d) => d.classList.remove('dirty')); rerender(); });
  $$('[data-open-req]', el).forEach((b) => b.addEventListener('click', () => { const [k, rid] = b.dataset.openReq.split(':'); openDetail(k, rid); }));
  $('[data-edit]', el)?.addEventListener('click', () => openProductForm(p));
  $('[data-pkg]', el)?.addEventListener('click', () => openRequestForm('package', { productId: pid }));
  $('[data-shoot]', el)?.addEventListener('click', () => openRequestForm('shoot', { productId: pid }));
  $('[data-design]', el)?.addEventListener('click', () => openRequestForm('design', { productId: pid }));
  $('[data-nofollow]', el)?.addEventListener('click', async () => {
    try { await S.db.update('launch_readiness', { product_id: pid }, { followup: '후속 불필요' }); await loadTable('launch_readiness'); toast('후속 작업 불필요로 표시했습니다.'); rerender(); S.hooks.rerender(); } catch (e) { toast(errMsg(e), 'error'); }
  });
  $('[data-delete]', el)?.addEventListener('click', async () => {
    if (!(await confirmBox(`'${pname(p)}' 제품과 연결된 패키지·촬영 요청이 모두 삭제됩니다. 되돌릴 수 없습니다.`, { danger: true, ok: '영구 삭제' }))) return;
    try { await S.db.remove('products', { id: pid }); await Promise.all(['products', 'package_requests', 'shoot_requests', 'design_requests', 'launch_readiness'].map(loadTable)); panel.close(); S.hooks.rerender(); } catch (e) { toast(errMsg(e), 'error'); }
  });
  const lf = $('.launch-form', el);
  if (lf) {
    lf.addEventListener('input', () => lf.classList.add('dirty'));
    lf.addEventListener('change', () => lf.classList.add('dirty'));
    lf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = readForm(lf);
      try {
        await S.db.update('launch_readiness', { product_id: pid }, v);
        await loadTable('launch_readiness');
        lf.classList.remove('dirty');
        const sent = v.launch_date && v.launch_url && v.launch_date <= today() && (v.launch_date !== l.launch_date || v.launch_url !== l.launch_url);
        toast(`론칭 현황을 저장했습니다.${sent ? ' 모든 팀에 론칭 완료 알림을 보냈습니다.' : ''}`);
        rerender();
        S.hooks.rerender();
      } catch (err) { toast(errMsg(err), 'error'); }
    });
  }
  bindUrlInputs(el, ['launch_url']);
  bindAttachments(el, rerender);
  bindComments(el, rerender);
  const imgs = attachmentsOf('product', pid).filter(isImage).map((a) => a.storage_path);
  if (imgs.some((x) => !S.urls[x])) ensureUrls(imgs).then(() => { if (!panel._imgOnce) { panel._imgOnce = true; rerender(); } });
  loadHistory($('.history-box', el), 'product', pid);
}

// 담당자 다중 선택 (체크 칩). 퇴사 등으로 목록에 없는 기존 담당자도 표시
function assigneePick(r, kind) {
  const cur = assigneesOf(r);
  const list = designers().filter((d) => d.role === 'design').map((d) => [d.id, d.name]);
  // 촬영 요청: 디자인팀 담당자만 (관리자 계정 FBG 등은 기존 배정이어도 표시하지 않음) (v1.52)
  const shoot = kind === 'shoot';
  cur.filter((id) => !list.some(([x]) => x === id))
    .filter((id) => !(shoot && S.data.profiles.find((p) => p.id === id)?.role === 'admin'))
    .forEach((id) => list.push([id, profileName(id)]));
  return `<div class="checks assignee-pick">${list.map(([id, name]) => `
    <label class="check"><input type="checkbox" data-multi name="assignee_ids" value="${esc(id)}" ${cur.includes(id) ? 'checked' : ''}><span>${esc(name)}</span></label>`).join('')}</div>`;
}
