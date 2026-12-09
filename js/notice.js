// 00 공지사항: 01~08 탭 사용 설명서 (그림으로 쉽게, 그룹별로 펼치고 접기)
import { $$ } from './ui.js?v=202612091108';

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

// 요청 상태 8단계: 누가 바꾸는지 색으로 구분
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
const statusMap = () => `
  <div class="nt-status">
    <div class="nt-legend"><span class="nt-dot req"></span>요청한 팀(브랜드팀 · 물류/발주팀)이 바꿔요 <span class="nt-dot work"></span>디자이너가 바꿔요</div>
    <div class="nt-stages">${STAGES.map(([s, w, d], i) => `
      ${i ? '<span class="nt-arrow" aria-hidden="true">➜</span>' : ''}
      <div class="nt-stage ${w}"><em>${i + 1}</em><b>${s}</b><small>${d}</small></div>`).join('')}</div>
    <div class="nt-loop">🔁 「수정필요」가 되면 디자이너가 다시 고쳐서 「검수필요」로 보내요. 통과할 때까지 반복!</div>
  </div>`;

// 단계마다 보이는 주소 칸
const urlMap = () => `
  <div class="nt-boxes">
    <div class="nt-box c-yellow"><b>기획안 Figma URL</b><small>요청 · 보완필요 · 보완완료 · 작업중</small></div>
    <div class="nt-box c-orange"><b>결과물 Figma URL</b><small>검수필요 · 수정필요 · 검수완료</small></div>
    <div class="nt-box c-teal"><b>공유파일 경로</b><small>아카이빙완료</small></div>
  </div>
  <p class="nt-note">한 번 적은 주소는 같은 묶음의 다음 단계에도 그대로 따라와요. 다시 적지 않아도 돼요.</p>`;

const GROUPS = [
  {
    ic: '🧭', title: '처음이라면 여기부터', sub: '대시보드에서 자주 쓰는 기본 기능',
    body: `
      ${flow([['🔑', '로그인', '내 계정으로'], ['🗂️', '왼쪽 메뉴', '탭 고르기'], ['📋', '목록 보기', '줄을 누르면'], ['🪟', '오른쪽 창', '자세히 보기']])}
      <div class="nt-cards">
        <div class="nt-mini"><div class="nt-ic sm c-orange">🔔</div><div><b>알림 종</b><small>새 요청 · 상태 변경 · @멘션을 알려줘요. 슬랙으로도 와요. 담당자가 없거나 진행 상태를 안 고른 일은 평일 9~18시에 1시간마다 다시 알려줘요.</small></div></div>
        <div class="nt-mini"><div class="nt-ic sm c-teal">💬</div><div><b>협업 댓글</b><small>오른쪽 창 아래에 글을 남겨요. <span style="white-space:nowrap"><b>@이름</b>을</span> 쓰면 그 사람에게 알림이 가요.</small></div></div>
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
  {
    ic: '🎨', title: '작업 요청하기', sub: '03 패키지 디자인 · 04 촬영 · 05 디자인 작업 요청',
    body: `
      <div class="nt-sec-title">요청은 이렇게 흘러가요</div>
      ${flow([['✍️', '요청서 쓰기', '요청한 팀'], ['🧑‍🎨', '디자이너 배정', ''], ['🛠️', '작업', ''], ['🔍', '확인(검수)', '요청한 팀'], ['✅', '완료', '파일 정리']])}
      <div class="nt-sec-title">진행 상태 8단계</div>
      ${statusMap()}
      ${tips(['각 팀은 <b>자기 팀이 바꿀 수 있는 상태</b>만 보여요.', '상태를 바꾸면 상대 팀에게 알림이 자동으로 가요.', '단계마다 꼭 필요한 칸만 보여요. 필요 없는 칸은 숨겨져요.'])}
      ${tab('03', '패키지 디자인 요청', '제품 박스 · 라벨 같은 패키지 디자인이 필요할 때', [TEAM.logi, TEAM.design], `
        ${flow([['📦', '+ 새 작업 요청', '물류/발주팀'], ['📝', '제품 · 규격 · 문구 적기', ''], ['📎', '참고 파일 첨부', ''], ['📨', '등록', '디자인팀에 알림']])}
        ${tips(['「아카이빙완료」가 되면 아래 <b>완료 파일</b>에 디자이너가 올린 최종 파일이 있어요. 눌러서 바로 내려받으세요.'])}`)}
      ${tab('04', '촬영 요청', '제품 사진 · 영상 촬영이 필요할 때', [TEAM.brand, TEAM.design], `
        ${flow([['📸', '+ 새 촬영 요청', '브랜드팀'], ['🎯', '촬영 유형 · 장소 고르기', ''], ['🖼️', '제품 · 참고 사진 첨부', ''], ['📨', '등록', '디자인팀에 알림']])}
        ${tips(['디자인팀도 촬영 요청을 직접 쓸 수 있어요.', '촬영 요청의 진행 상태는 <b>요청 → 작업중 → 아카이빙완료</b> 3단계만 있어요.', '「아카이빙완료」가 되면 <b>공유폴더 경로</b>에 촬영본이 있는 위치가 적혀 있어요.'])}`)}
      ${tab('05', '디자인 작업 요청', '상세페이지 · 배너 · 썸네일 등 디자인이 필요할 때', [TEAM.brand, TEAM.design], `
        ${flow([['🖌️', '+ 새 디자인 요청', '브랜드팀'], ['📝', '작업 유형 · 사용 위치 적기', ''], ['📎', '참고 자료 첨부', ''], ['📨', '등록', '디자인팀에 알림']])}
        <div class="nt-sec-title">단계마다 보이는 주소 칸</div>
        ${urlMap()}
        ${tips(['「보완필요」 · 「수정필요」에서는 <b>Figma 내 코멘트 작성 완료</b>에 체크해 주세요.', '「보완완료」로 바꿀 때 「파일 추가」로 보완 자료를 바로 올릴 수 있어요.'])}`)}`,
  },
  {
    ic: '📦', title: '제품 · 협업', sub: '07 제품 통합 관리 · 02 협업 요청',
    body: `
      ${tab('07', '제품 통합 관리', '제품 정보와 론칭 준비 상황을 한곳에서 보고 싶을 때', [TEAM.logi, TEAM.brand], `
        ${flow([['🏷️', '+ 제품 등록', '물류/발주팀'], ['🔔', '브랜드팀 알림', '신제품 · 리뉴얼'], ['✅', '후속 업무 정하기', '촬영 · 상세 · 썸네일'], ['🚀', '론칭 준비 상태', '브랜드팀']])}
        ${tips(['제품을 누르면 이 제품과 연결된 패키지 · 촬영 · 디자인 요청이 한 번에 보여요.', '패키지가 끝나도 론칭이 끝난 건 아니에요. 필요한 일이 다 끝났는지 보고 상태를 바꿔 주세요.'])}`)}
      ${tab('02', '협업 요청', '촬영 지원 · 제품 이동처럼 물류/발주팀의 손이 필요할 때', [TEAM.all, TEAM.logi], `
        ${flow([['🤝', '+ 협업 요청하기', '날짜 · 시간 · 장소'], ['👀', '물류/발주팀 확인', ''], ['👍', '수락', ''], ['🏁', '완료', '']])}
        ${tips(['어려우면 물류/발주팀이 「반려」할 수 있어요. 댓글로 시간을 다시 맞춰 보세요.'])}`)}`,
  },
  {
    ic: '🛠️', title: '대시보드 고쳐 주세요', sub: '08 개발요청',
    body: `
      ${tab('08', '개발요청', '대시보드에 오류가 있거나 새 기능이 필요할 때', [TEAM.all, TEAM.admin], `
        ${flow([['🐞', '+ 개발 요청하기', '오류 · 수정 · 보완 · 신규'], ['📷', '화면 캡처 첨부', ''], ['🔎', '관리자 검토', ''], ['🔧', '진행중', ''], ['🎉', '완료', '패치노트에 안내']])}
        ${tips(['어느 화면에서 무엇이 이상한지, 캡처와 함께 짧게 적어 주면 가장 빨라요.'])}`)}`,
  },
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
