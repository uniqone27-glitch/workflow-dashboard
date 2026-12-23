// 00 공지사항: 기본 사용법 + 탭별(02·03·04·05·07·08) 사용 설명서 (그림으로 쉽게, 그룹별로 펼치고 접기)
import { $$ } from './ui.js?v=202612231042';
import { kindStatuses } from './constants.js?v=202612231042';

// 동그라미 그림 + 화살표로 이어지는 순서도
const C = ['teal', 'orange', 'yellow', 'blue', 'green', 'pink'];
const flow = (steps) => `<div class="nt-flow">${steps.map(([ic, t, s], i) => `
  ${i ? '<span class="nt-arrow" aria-hidden="true">➜</span>' : ''}
  <div class="nt-step"><div class="nt-ic c-${C[i % C.length]}">${ic}</div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>`;

const who = (list) => `<div class="nt-who">${list.map(([t, cls]) => `<span class="nt-badge ${cls}">${t}</span>`).join('')}</div>`;
const tips = (list) => `<ul class="nt-tips">${list.map((t) => `<li>${t}</li>`).join('')}</ul>`;

const TEAM = { logi: ['물류/발주팀', 'b-logi'], brand: ['브랜드팀', 'b-brand'], design: ['디자인팀', 'b-design'], admin: ['관리자', 'b-admin'], all: ['모든 사람', 'b-all'] };

// 탭 하나 설명 카드
const tab = (no, name, when, whoList, body) => `
  <div class="nt-tab">
    <div class="nt-tab-head"><span class="nt-no">${no}</span><h4>${name}</h4>${who(whoList)}</div>
    <p class="nt-when">💡 ${when}</p>
    ${body}
  </div>`;

// 요청 상태: 누가 바꾸는지 색으로 구분 (패키지 8단계, 디자인 작업 요청은 보완필요 · 보완완료 없이 6단계 v1.76)
const STAGES = [
  ['요청', 'req', '요청서를 올려요'],
  ['보완필요', 'work', '자료가 더 필요해요'],
  ['보완완료', 'req', '자료를 보냈어요'],
  ['작업중', 'work', '만들고 있어요'],
  ['검수필요', 'work', '확인해 주세요'],
  ['수정필요', 'req', '고쳐 주세요'],
  ['검수완료', 'req', '좋아요, 통과!'],
  ['아카이빙완료', 'work', '파일 정리 끝'],
];
const statusMap = (kind) => `
  <div class="nt-status">
    <div class="nt-legend"><span class="nt-dot req"></span>요청한 팀(브랜드팀 · 물류/발주팀)이 바꿔요 <span class="nt-dot work"></span>디자이너가 바꿔요</div>
    <div class="nt-stages">${STAGES.filter(([s]) => kindStatuses(kind).includes(s)).map(([s, w, d], i) => `
      ${i ? '<span class="nt-arrow" aria-hidden="true">➜</span>' : ''}
      <div class="nt-stage ${w}"><em>${i + 1}</em><b>${s}</b><small>${d}</small></div>`).join('')}</div>
    <div class="nt-loop">🔁 「수정필요」가 되면 디자이너가 다시 고쳐서 「검수필요」로 보내요. 통과할 때까지 반복!</div>
  </div>`;

// 단계마다 보이는 주소 칸
const urlMap = () => `
  <div class="nt-boxes">
    <div class="nt-box c-orange"><b>결과물 Figma URL</b><small>검수필요 · 수정필요 · 검수완료</small></div>
    <div class="nt-box c-teal"><b>공유파일 경로</b><small>아카이빙완료</small></div>
  </div>
  <p class="nt-note">한 번 적은 주소는 같은 묶음의 다음 단계에도 그대로 따라와요. 다시 적지 않아도 돼요.</p>`;

// 05 디자인 작업 요청의 3-CORE 설명 (v1.75)
const CORE_HELP = [
  ['yellow', 'KBF', 'Key Buying Factor · 고객이 고를 때 보는 것', '「고객은 무엇을 보고 고를까?」', '고객이 중요하게 따지는 기준을 적어요. 우리 제품의 특장점이 어느 기준에 해당하는지 드러나게 써요. 예: 관리 편의성, 편안함, 수납력'],
  ['orange', 'POD', 'Point of Difference · 다른 제품과 다른 점', '「경쟁 제품에는 없고 우리에게만 있는 것은?」', '비교해서 실제로 다른 점과 그 근거를 적어요. 근거가 없으면 지어내지 말고 빈 칸으로 둬요.'],
  ['teal', 'USP', 'Unique Selling Proposition · 한 문장 약속', '「그래서 고객에게 뭐가 좋아지나?」', 'KBF와 POD를 합쳐 고객이 얻는 것을 한 문장으로 적어요. 상세페이지의 첫 문구가 되는 핵심이에요.'],
];
const coreHelp = () => `
  <p class="nt-note">제품을 <b>왜 사야 하는지</b>를 세 칸으로 정리하는 표예요. 디자이너는 이 표를 보고 상세페이지에서 무엇을 크게 보여 줄지 정해요. <b>KBF → POD → USP</b> 순서로 적어요.</p>
  <div class="nt-boxes">${CORE_HELP.map(([c, k, en, q, how]) => `<div class="nt-box c-${c}"><b>${k}</b><small>${en}</small><b>${q}</b><small>${how}</small></div>`).join('')}</div>
  <p class="nt-note">작성 예시 (식탁)</p>
  <div class="core-wrap"><table class="core-table view" style="min-width:0">
    <thead><tr><th>KBF</th><th>POD</th><th>USP</th></tr></thead>
    <tbody><tr><td>관리 편의성</td><td>오염에 강한 특수 세라믹 상판</td><td>일상의 얼룩 걱정을 덜어주는 식탁</td></tr></tbody>
  </table></div>
  ${tips(['한 줄에는 <b>하나의 이야기</b>만 적어요. KBF와 그 옆의 POD · USP가 서로 이어져야 해요.', '강점이 여러 개면 「+ 줄 추가」로 늘려요. 중요한 것을 윗줄에 적어요.', '「좋은 품질」 「예쁜 디자인」처럼 어느 제품에나 맞는 말은 피하고, 소재 · 치수 · 기능처럼 <b>확인되는 사실</b>로 적어요.'])}`;

// ---------------------------------------------------------------- 탭별 메뉴얼 (v1.56)
// 두 줄 그림: 위 = 요청하는 사람이 할 일, 아래 = 처리하는 사람이 할 일
const lanes = (list) => `<div class="nt-lanes">${list.map(([team, steps]) => `
  <div class="nt-lane"><div class="nt-lane-head"><span class="nt-badge ${team[1]}">${team[0]}</span> 할 일</div>${flow(steps)}</div>`).join('')}</div>`;

// 요청서 모양 그림: [칸 이름, 꼭 적기?, 짧은 설명]
const formMock = (title, fields) => `
  <div class="nt-form">
    <div class="nt-form-head">📝 ${title} <small><b class="req">*</b> 표시는 꼭 적어야 해요</small></div>
    <div class="nt-form-grid">${fields.map(([n, req, hint]) => `
      <div class="nt-field${req ? ' must' : ''}"><b>${n}${req ? ' <i class="req">*</i>' : ''}</b>${hint ? `<small>${hint}</small>` : ''}</div>`).join('')}</div>
  </div>`;

// 진행 상태 줄: [상태, 'req' | 'work', 설명], legend: [주황 설명, 초록 설명(없으면 생략)]
const chain = (stages, legend, extra = '') => `
  <div class="nt-status">
    <div class="nt-legend"><span class="nt-dot req"></span>${legend[0]}${legend[1] ? ` <span class="nt-dot work"></span>${legend[1]}` : ''}</div>
    <div class="nt-stages">${stages.map(([s, w, d], i) => `
      ${i ? '<span class="nt-arrow" aria-hidden="true">➜</span>' : ''}
      <div class="nt-stage ${w}"><em>${i + 1}</em><b>${s}</b><small>${d}</small></div>`).join('')}</div>
    ${extra}
  </div>`;

// 단계별로 오른쪽 창에 보이는 칸
const screens = (list) => `<div class="nt-boxes">${list.map(([c, t, s]) => `<div class="nt-box c-${c}"><b>${t}</b><small>${s}</small></div>`).join('')}</div>`;

const sec = (t) => `<div class="nt-sec-title">${t}</div>`;
const whoRow = (list, when) => `<div class="nt-top">${who(list)}<p class="nt-when">💡 ${when}</p></div>`;

const TAB_MANUALS = [
  {
    ic: '🤝', title: '02 협업 요청', sub: '물류/발주팀의 손이 필요할 때',
    body: `
      ${whoRow([['누구나 요청', 'b-all'], ['물류/발주팀이 처리', 'b-logi']], '촬영 지원 · 제품 세팅/이동 · 입고/검수 지원 · 샘플 확인처럼 물류/발주팀의 도움이 필요할 때 써요.')}
      ${sec('이렇게 해요')}
      ${lanes([
        [['요청하는 사람', 'b-all'], [['➕', '협업 요청하기', '오른쪽 위 버튼'], ['✍️', '목적 · 이유 적기', ''], ['📅', '날짜 · 시간 · 장소', ''], ['📨', '요청 등록', '알림이 가요']]],
        [['물류/발주팀', 'b-logi'], [['🔔', '알림 받기', ''], ['👍', '수락 / 반려', ''], ['💬', '처리 메모 · 답변', '요청자에게 알림'], ['🏁', '완료', '']]],
      ])}
      ${sec('요청서에 적는 칸')}
      ${formMock('협업 요청하기', [['협업 목적', true, '촬영 지원 · 제품 세팅/이동 등'], ['협업 이유', true, '어떤 도움이 왜 필요한지'], ['요청 일자', true, ''], ['요청 시간', false, '시작 ~ 끝'], ['장소', false, '쇼룸 · 물류창고 등'], ['요청 받는 자', false, '안 고르면 물류/발주팀 전체'], ['첨부 파일', false, '촬영 제품 리스트 등']])}
      ${sec('진행 상태')}
      ${chain([['요청', 'req', '도와주세요'], ['수락', 'work', '도와줄게요'], ['완료', 'work', '끝났어요']], ['요청한 사람이 바꿔요', '물류/발주팀이 바꿔요'],
        '<div class="nt-loop">✋ 도와주기 어려우면 「반려」가 돼요. 처리 메모에서 이유를 보고 날짜를 바꿔 다시 요청하세요.</div>')}
      ${tips(['다 쓰지 못했으면 <b>임시저장</b>해 두세요. 위쪽 「임시저장」 단추에서 내가 저장한 글을 보고 이어서 쓸 수 있어요. (첨부파일은 다시 골라야 해요)', '<b>요청 받는 자</b>를 고르면 그 사람에게만, 안 고르면 물류/발주팀 모두에게 알림이 가요.', '내 요청은 <b>수락되기 전까지만</b> 고칠 수 있어요. 그 뒤에는 댓글로 알려 주세요.', '「내 요청만」 · 「내 담당만」을 누르면 내 일만 골라 볼 수 있어요.'])}`,
  },
  {
    ic: '📦', title: '03 패키지 디자인 요청', sub: '제품 박스 · 라벨 · 스티커 · 설명서가 필요할 때',
    body: `
      ${whoRow([['물류/발주팀이 요청', 'b-logi'], ['디자인팀이 작업', 'b-design']], '제품 박스 · 라벨 · 스티커 · 설명서 같은 패키지 디자인이 필요할 때 써요.')}
      ${sec('이렇게 해요')}
      ${lanes([
        [['물류/발주팀', 'b-logi'], [['➕', '새 작업 요청', ''], ['🏷️', '제품 고르기', '없으면 「신규 제품 등록 + 요청」'], ['✍️', '유형 · 규격 · 문구', ''], ['🔍', '시안 확인', '수정필요 / 검수완료'], ['📥', '완료 파일 받기', '']]],
        [['디자인팀', 'b-design'], [['🙋', '담당자 · 예상 완료일', ''], ['🛠️', '작업중', ''], ['📤', '검수필요', '시안 보여주기'], ['🗄️', '아카이빙완료', '완료 파일 올리기']]],
      ])}
      ${sec('요청서에 적는 칸')}
      ${formMock('패키지 디자인 요청', [['제품', true, '등록된 제품 고르기'], ['요청 디자인 유형', true, '여러 개 고르면 유형마다 따로 생겨요'], ['패키지 규격(mm)', false, ''], ['필수 기재 문구', false, '꼭 들어갈 글자'], ['인쇄 관련 유의사항', false, ''], ['디자인 레퍼런스 URL', false, '참고할 제품 링크'], ['참고 파일', false, '이미지는 제품 이미지로도 등록'], ['우선순위', true, ''], ['희망 완료일', true, '']])}
      ${sec('진행 상태 8단계')}
      ${statusMap('package')}
      ${sec('완료되면')}
      <div class="nt-boxes"><div class="nt-box c-green"><b>📥 완료 파일</b><small>「아카이빙완료」가 되면 요청을 눌러 연 창 맨 아래에 디자이너가 올린 최종 파일이 생겨요. 눌러서 바로 내려받으세요.</small></div></div>
      ${tips(['자료가 부족하면 디자이너가 「보완필요」로 바꿔요. 자료를 보내고 「보완완료」로 바꿔 주세요. 이때 「파일 추가」로 바로 올릴 수 있어요.', '다 쓰지 못했으면 <b>임시저장</b>해 두세요. 위쪽 「임시저장」 단추에서 내가 저장한 글을 보고 이어서 쓸 수 있어요. (첨부파일은 다시 골라야 해요)'])}`,
  },
  {
    ic: '📸', title: '04 촬영 요청', sub: '제품 사진 · 영상 촬영이 필요할 때',
    body: `
      ${whoRow([['브랜드팀 · 디자인팀이 요청', 'b-brand'], ['디자인팀이 촬영', 'b-design']], '제품 사진이나 영상 촬영이 필요할 때 써요.')}
      ${sec('이렇게 해요')}
      ${lanes([
        [['요청하는 사람', 'b-brand'], [['➕', '새 촬영 요청', ''], ['🏷️', '제품 고르기', '없으면 「직접 입력」'], ['🎯', '목적 · 유형 · 장소', ''], ['📅', '촬영 희망일', ''], ['📨', '등록', '디자인팀에 알림']]],
        [['디자인팀', 'b-design'], [['🙋', '담당자 · 촬영 예정일', ''], ['🎬', '작업중', '촬영해요'], ['🗄️', '아카이빙완료', '공유폴더 경로 적기']]],
      ])}
      ${sec('요청서에 적는 칸')}
      ${formMock('촬영 요청', [['제품 · 컬러', false, '제품을 고르면 컬러가 자동으로 들어가요'], ['촬영 목적', true, '신제품 론칭 · 리뉴얼 등'], ['촬영 유형', true, '여러 개 고를 수 있어요'], ['촬영 장소', false, ''], ['촬영 제품 옵션', false, ''], ['촬영 최소 수량(컷)', false, ''], ['촬영 희망일', false, ''], ['촬영 유의사항', false, ''], ['우선순위', true, ''], ['희망 완료일', true, '']])}
      ${sec('진행 상태 3단계')}
      ${chain([['요청', 'req', '촬영해 주세요'], ['작업중', 'work', '촬영하고 있어요'], ['아카이빙완료', 'work', '촬영본 정리 끝']], ['요청한 사람이 바꿔요', '디자인팀이 바꿔요'])}
      ${sec('단계마다 보이는 칸')}
      ${screens([['yellow', '요청', '담당자 · 촬영 예정일'], ['orange', '작업중', '담당자'], ['teal', '아카이빙완료', '실제 완료일 · 공유폴더 경로']])}
      ${tips(['다 쓰지 못했으면 <b>임시저장</b>해 두세요. 위쪽 「임시저장」 단추에서 내가 저장한 글을 보고 이어서 쓸 수 있어요. (첨부파일은 다시 골라야 해요)', '디자이너가 적은 <b>촬영 예정일</b>은 06 업무 캘린더에 나와요.', '끝나면 <b>공유폴더 경로</b>에서 촬영본이 어디 있는지 볼 수 있어요.', '상세페이지가 필요하면 05 디자인 작업 요청에서 이 촬영을 「연결 촬영 요청」으로 이어 주세요.'])}`,
  },
  {
    ic: '🖌️', title: '05 디자인 작업 요청', sub: '상세페이지 · 배너 · 썸네일이 필요할 때',
    body: `
      ${whoRow([['브랜드팀이 요청', 'b-brand'], ['디자인팀이 작업', 'b-design']], '상세페이지 · 프로모션 배너 · 썸네일처럼 디자인 작업이 필요할 때 써요.')}
      ${sec('🆕 바뀐 점 (2026.12.23)')}
      ${screens([['orange', '진행 상태가 6단계로 줄었어요', '「보완필요」 · 「보완완료」가 없어졌어요.'], ['teal', '「기획안 Figma URL」 칸이 없어졌어요', '「작업중」까지는 적을 주소가 없어요. 결과물 주소는 「검수필요」부터 적어요.'], ['yellow', '자료가 더 필요하면 댓글로', '상태를 바꾸는 대신 요청 창 아래 댓글로 물어보고 답해요. @이름을 쓰면 그 사람에게 알림이 가요.']])}
      ${sec('이렇게 해요')}
      ${lanes([
        [['브랜드팀', 'b-brand'], [['➕', '새 디자인 요청', ''], ['🏷️', '브랜드 · 제품', '스펙 자동'], ['🎯', '3-CORE', 'KBF · POD · USP'], ['✍️', '작업 요청 내용', '작업명 · 유형 · 사용처'], ['📨', '요청 제출', ''], ['🔍', '결과물 확인', '수정필요 / 검수완료']]],
        [['디자인팀', 'b-design'], [['👀', '요청서 확인', '궁금하면 댓글로'], ['🛠️', '작업중', ''], ['📤', '검수필요', '결과물 Figma URL'], ['🗄️', '아카이빙완료', '공유파일 경로']]],
      ])}
      ${sec('요청서는 3부분으로 적어요')}
      ${formMock('1. 브랜드 · 제품', [['브랜드', true, ''], ['제품', false, '고르면 이미지와 스펙이 자동으로 나와요. 목록에 없으면 「직접 입력」'], ['온라인명(한글 / 영문)', false, '판매 화면에 쓸 이름'], ['유통명', false, '제품을 고르면 자동']])}
      ${sec('2. 마케팅 소구 포인트(3-CORE) · 가장 중요해요')}
      ${coreHelp()}
      ${sec('3. 작업 요청 내용 · 일정')}
      ${formMock('작업 요청 내용', [['작업명', true, '예: X프레임 책장 상세페이지'], ['작업 유형', true, '여러 개 고르면 유형마다 따로 생겨요'], ['노출 플랫폼', false, '자사몰 · 쿠팡 등 여러 개'], ['사용처', true, '이커머스팀 · 유통'], ['연결 촬영 요청', false, '같은 제품 촬영이 있으면'], ['참고 이미지', false, ''], ['디자인 유의사항', false, ''], ['우선순위', true, ''], ['희망 완료일', true, '']])}
      ${sec('진행 상태 6단계')}
      ${statusMap('design')}
      ${sec('단계마다 보이는 주소 칸')}
      ${urlMap()}
      ${tips(['다 쓰지 못했으면 <b>임시저장</b>해 두세요. 위쪽 「임시저장」 단추에서 내가 저장한 글을 보고 이어서 쓸 수 있어요. (첨부파일은 다시 골라야 해요)', '임시저장 목록의 <b>「미리보기」</b>를 누르면 작성 창을 열지 않고 적은 내용과 제품 스펙을 확인할 수 있어요.', '「수정필요」일 때는 Figma에 코멘트를 남기고 <b>Figma 내 코멘트 작성 완료</b>에 체크해 주세요.', '새로운 작업 유형이 필요하면 요청서에서 「유형 추가」로 만들 수 있어요.'])}`,
  },
  {
    ic: '🗂️', title: '07 제품 통합 관리', sub: '제품 정보와 론칭 준비를 한곳에서',
    body: `
      ${whoRow([['물류/발주팀이 제품 등록', 'b-logi'], ['브랜드팀이 론칭 준비', 'b-brand']], '새 제품의 정보를 적고, 론칭까지 필요한 일(촬영 · 상세페이지 · 썸네일)을 챙길 때 써요.')}
      ${sec('이렇게 해요')}
      ${lanes([
        [['물류/발주팀', 'b-logi'], [['➕', '제품 등록', ''], ['✍️', '이름 · 브랜드 · 카테고리', ''], ['📐', '옵션 · 세부 사양', ''], ['🚚', '입고 예정일 · 수량', ''], ['🔔', '저장', '신제품 · 리뉴얼은 브랜드팀에 알림']]],
        [['브랜드팀', 'b-brand'], [['👀', '「확인 필요」 보기', ''], ['✅', '후속 업무 고르기', '촬영 · 상세 · 썸네일'], ['➕', '요청 바로 만들기', '제품 창의 버튼'], ['🚀', '론칭 준비 상태', '']]],
      ])}
      ${sec('제품 창에서 바로 요청하기')}
      <div class="nt-form"><div class="nt-form-head">🗂️ 제품을 누르면 열리는 창</div>
        <div class="nt-btns"><span class="nt-btn">제품 정보 수정</span><span class="nt-btn">+ 패키지 디자인 요청</span><span class="nt-btn pri">+ 촬영 요청</span><span class="nt-btn pri">+ 디자인 작업 요청</span><span class="nt-btn">후속 작업 불필요</span></div>
        <small class="nt-note">제품 정보가 자동으로 들어간 요청서가 열려요. 이 제품과 연결된 요청도 아래에 한 번에 보여요.</small></div>
      ${sec('론칭 준비 상태')}
      ${chain([['준비 전', 'req', '아직 시작 전'], ['준비중', 'req', '촬영 · 디자인 진행'], ['론칭 준비 완료', 'req', '다 준비됐어요'], ['론칭 완료', 'req', '판매 시작!']], ['브랜드팀이 바꿔요'], '<div class="nt-loop">⚠️ 패키지가 끝나도 론칭이 끝난 건 아니에요. 필요한 일이 다 끝났는지 보고 바꿔 주세요.</div>')}
      ${tips(['신제품 · 리뉴얼이 등록되면 위쪽에 <b>브랜드팀 확인 필요</b>가 떠요. 촬영 · 상세페이지 · 썸네일이 필요한지 골라 주세요.', '필요한 일이 없으면 「후속 작업 불필요」를 누르면 돼요.', '제품 정보(이름 · 사양 · 입고)는 물류/발주팀이 고쳐요.'])}`,
  },
  {
    ic: '🛠️', title: '08 개발요청', sub: '대시보드에 오류가 있거나 새 기능이 필요할 때',
    body: `
      ${whoRow([['누구나 요청', 'b-all'], ['관리자가 처리', 'b-admin']], '대시보드가 이상하게 움직이거나, 바뀌었으면 하는 점 · 새로 필요한 기능이 있을 때 써요.')}
      ${sec('이렇게 해요')}
      ${lanes([
        [['요청하는 사람', 'b-all'], [['➕', '개발 요청하기', ''], ['🏷️', '유형 · 관련 화면', ''], ['✍️', '제목 · 내용', '어디서 무엇이'], ['📷', '화면 캡처', ''], ['📨', '등록', '관리자에게 알림']]],
        [['관리자', 'b-admin'], [['📥', '접수', ''], ['🔎', '검토중', ''], ['🔧', '진행중', ''], ['🎉', '완료', '답변 · 패치노트']]],
      ])}
      ${sec('요청서에 적는 칸')}
      ${formMock('개발 요청하기', [['요청 유형', true, '오류 · 수정 · 보완 · 신규 기능'], ['관련 화면', true, '어느 탭인지'], ['우선순위', false, '긴급 · 보통 · 낮음'], ['제목', true, '한 줄로 짧게'], ['요청 내용', true, '어디서 · 무엇을 · 어떻게'], ['화면 캡처 · 참고 파일', false, '있으면 훨씬 빨라요']])}
      ${sec('진행 상태')}
      ${chain([['접수', 'req', '요청이 들어왔어요'], ['검토중', 'work', '살펴보고 있어요'], ['진행중', 'work', '고치고 있어요'], ['완료', 'work', '다 됐어요']], ['요청한 사람이 바꿔요', '관리자가 바꿔요'], '<div class="nt-loop">⏸️ 지금 바로 하기 어려우면 「보류」가 돼요. 관리자 답변에서 이유를 볼 수 있어요.</div>')}
      ${tips(['다 쓰지 못했으면 <b>임시저장</b>해 두세요. 위쪽 「임시저장」 단추에서 내가 저장한 글을 보고 이어서 쓸 수 있어요. (첨부파일은 다시 골라야 해요)', '오류라면 <b>어떤 순서로 눌렀을 때</b> 문제가 생겼는지 적어 주세요.', '관리자가 확인을 시작하면(검토중) 요청을 고칠 수 없어요. 더 할 말은 댓글로 남겨 주세요.', '완료되면 <b>관리자 답변</b>과 09 패치노트에서 바뀐 내용을 볼 수 있어요.'])}`,
  },
];

const GROUPS = [
  {
    ic: '🧭', title: '처음이라면 여기부터', sub: '대시보드에서 자주 쓰는 기본 기능',
    body: `
      ${flow([['🔑', '로그인', '내 계정으로'], ['🗂️', '왼쪽 메뉴', '탭 고르기'], ['📋', '목록 보기', '줄을 누르면'], ['🪟', '가운데 창', '자세히 보기']])}
      <div class="nt-cards">
        <div class="nt-mini"><div class="nt-ic sm c-orange">🔔</div><div><b>알림 종</b><small>새 요청 · 상태 변경 · @멘션을 알려줘요. 슬랙으로도 와요. 담당자가 없거나 진행 상태를 안 고른 일은 평일 9~18시에 1시간마다 다시 알려줘요.</small></div></div>
        <div class="nt-mini"><div class="nt-ic sm c-teal">💬</div><div><b>협업 댓글</b><small>요청 창 아래에 글을 남겨요. <span style="white-space:nowrap"><b>@이름</b>을</span> 쓰면 그 사람에게 알림이 가요.</small></div></div>
        <div class="nt-mini"><div class="nt-ic sm c-yellow">🕘</div><div><b>변경 이력</b><small>누가 언제 무엇을 바꿨는지 자동으로 남아요.</small></div></div>
        <div class="nt-mini"><div class="nt-ic sm c-blue">📥</div><div><b>엑셀 다운로드</b><small>요청 목록을 사진과 함께 엑셀로 받아요.</small></div></div>
      </div>`,
  },
  {
    ic: '📊', title: '한눈에 보기', sub: '01 통합 대시보드 · 06 업무 캘린더',
    body: `
      ${tab('01', '통합 대시보드', '지금 일이 얼마나 쌓였는지 한 번에 보고 싶을 때', [TEAM.all], `
        ${flow([['🔢', '숫자 카드', '요청 · 진행중 · 완료'], ['👆', '카드 누르기', ''], ['📋', '해당 업무 목록', '바로 열려요']])}
        ${tips(['<b>기한 초과</b> 카드가 빨간색이면 늦어진 일이 있다는 뜻이에요.', '막대그래프로 팀별 · 디자이너별로 일이 얼마나 있는지 볼 수 있어요.', '브랜드팀은 「확인 필요」 알림이 뜨면 새 제품의 후속 업무(촬영 · 디자인)를 정해 주세요.'])}`)}
      ${tab('06', '업무 캘린더', '디자이너가 언제까지 끝낼지 달력으로 보고 싶을 때', [TEAM.all], `
        ${flow([['🗓️', '달력 열기', ''], ['📌', '예상 완료일', '그 날짜에 표시'], ['👆', '일정 누르기', '요청 상세가 열려요']])}
        ${tips(['디자이너가 적은 <b>예상 완료일</b>을 기준으로 달력에 나와요. 촬영 요청은 <b>촬영 예정일</b> 날짜에 나와요.', '위쪽에서 구분 · 담당자를 고르거나 「완료 건 숨기기」로 필요한 것만 볼 수 있어요.'])}`)}`,
  },
  ...TAB_MANUALS,
];

export function noticeView(route, el) {
  el.innerHTML = `
    <div class="nt">
      <div class="card nt-hero">
        <div><h2>대시보드 사용 설명서</h2><p class="muted">궁금한 묶음을 눌러서 펼쳐 보세요.</p></div>
        <div class="row gap-sm"><button class="btn btn-sm" data-nt-all="1">모두 펼치기</button><button class="btn btn-sm" data-nt-all="0">모두 접기</button></div>
      </div>
      <div class="card nt-big">
        <div class="nt-sec-title">우리 팀 업무 흐름 한눈에 보기</div>
        ${flow([['🏷️', '제품 등록', '물류/발주팀'], ['📝', '작업 요청', '브랜드 · 물류/발주팀'], ['🧑‍🎨', '디자인 작업', '디자인팀'], ['🔍', '검수', '요청한 팀'], ['🗄️', '아카이빙', '디자인팀'], ['🚀', '론칭', '브랜드팀']])}
      </div>
      ${GROUPS.map((g, i) => `
        <details class="card nt-group" ${i === 0 ? 'open' : ''}>
          <summary><span class="nt-gic">${g.ic}</span><span class="grow"><b>${g.title}</b><small>${g.sub}</small></span><span class="nt-chev" aria-hidden="true">⌄</span></summary>
          <div class="nt-body">${g.body}</div>
        </details>`).join('')}
    </div>`;
  $$('[data-nt-all]', el).forEach((b) => b.addEventListener('click', () => {
    $$('.nt-group', el).forEach((d) => { d.open = b.dataset.ntAll === '1'; });
  }));
}
