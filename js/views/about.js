// 서비스 소개: 도시 문제, 시민, 데이터 → 판단 → 도움, 공공 기여, 실현 단계, 확장
import { html } from '../core/util.js';
import { ART, WEB } from '../config.js';
import { logo, badge } from '../ui/components.js';

const ISSUES = ['출퇴근 시간의 혼잡과 버스, 지하철 환승이 거동이 불편한 노인에게는 큰 부담입니다.', '이동이 힘들어 병원을 거르면 재활이 끊깁니다.', '집에서 운동해도 자세가 맞는지 봐 줄 사람이 없습니다.', '혼자 사는 노인은 며칠 운동을 쉬어도 주변에서 알기 어렵습니다.'];
const FLOWS = [
  { title: '재활운동 자세 분석', data: '카메라 영상 속 관절 33개의 위치, 관절 각도, 운동 시간', judge: '관절 위치는 학습된 AI 모델(MediaPipe)이 찾습니다. 동작 종류, 시작과 완료, 자세 이탈은 각도 규칙으로 판단합니다.', help: '횟수를 자동으로 세고 화면과 음성으로 자세를 안내한 뒤 결과를 저장합니다.' },
  { title: '운동 기록 관리', data: '날짜, 운동 종류, 횟수, 시간, 측정된 각도, 통증 정도', judge: '계획과 비교해 수행률을 계산하고, 지난 기록과의 차이와 3일 이상 끊긴 기록을 찾습니다.', help: '환자에게는 다음 운동을, 보호자와 물리치료사에게는 변화와 확인할 일을 알려 줍니다.' },
  { title: '방문재활 매칭과 예약', data: '환자의 시·군·구, 희망 시간, 재활 목적, 의사 처방 여부, 치료사의 담당 지역과 가능 시간', judge: '담당 치료사와 같은 지역 치료사를 먼저 보여 주고, 이미 찬 시간은 막습니다.', help: '신청부터 방문 완료까지의 상태를 세 사람이 함께 봅니다.' },
];
const PUBLIC = [['의료 접근성', '이동이 어려운 시민도 집에서 재활을 이어 갈 기회를 얻습니다.'], ['돌봄 공백', '떨어져 사는 가족과 치료사가 같은 기록을 보고 끊긴 날을 알아챕니다.'], ['복지 자원 운영', '지역별 신청과 대기 건수를 모아 어느 지역에 인력이 부족한지 볼 수 있습니다.'], ['디지털 접근성', '큰 글씨, 적은 메뉴, 음성 안내로 스마트폰이 낯선 노인도 쓸 수 있게 했습니다.']];
const ok = badge({ label: '지금 작동', tone: 'good' }), later = badge({ label: '아직 없음', tone: 'warn' });
const STEPS = [
  { t: '1단계: 핵심 서비스', s: ok, d: ['카메라 자세 분석과 자동 횟수 측정', WEB ? '이 브라우저에 기록 저장, 세 역할의 화면' : '데이터베이스 저장, 세 역할의 기록 공유', '지역 매칭, 방문 신청과 승인, 평가', '지역별 신청 현황 집계', ART || WEB ? '인터넷 링크로 PC와 휴대폰 접속' : '같은 Wi-Fi의 휴대폰 접속'] },
  { t: '2단계: 여러 기기로 확장', s: later, d: ['본인 확인과 접근 권한', ...(ART ? [] : [WEB ? '여러 기기가 기록을 함께 보는 서버' : '어디서나 접속하는 인터넷 서버']), '카카오맵 지도 표시와 거리 계산', '휴대폰 알림'] },
  { t: '3단계: 도시와 연계', s: later, d: ['공공데이터포털의 의료기관, 복지시설 정보', '보건소와 노인복지관 의뢰 연결', '지자체 고령자 건강관리 사업 연계'] },
];
const EXPAND = [['대도시', '혼잡한 교통과 이동 부담을 겪는 노인'], ['중소도시', '재활서비스 제공 인력과 이용자의 연결'], ['농어촌', '의료시설이 먼 고령자의 집에서의 운동 관리'], ['퇴원 환자', '병원에서 배운 운동을 집에서 이어 가기'], ['장애인', '개인별 목표 각도에 맞춘 운동 관리']];

export const about = () => html`<div class="land"><header class="land-top">${logo()}<a class="btn" href="#/">시작하기</a></header>
  <main id="main" class="about">
    <section class="stack"><h1>의료시설은 가까워졌지만, 병원까지 가는 길은 여전히 멉니다</h1>
      <p class="lead">거동이 불편한 노인에게는 병원까지 이동하는 과정 자체가 의료서비스 이용의 장벽이 될 수 있습니다. ON:REHAB은 노인의 집과 물리치료사, 보호자를 연결해 재활이 끊기지 않게 돕습니다.</p>
      <p class="fact"><b class="num">21.6%</b><span>2026년 우리나라 65세 이상 인구 비중입니다. 2050년에는 40%를 넘을 것으로 전망됩니다. <a href="https://supple.kr/news/cmuoyzchk002g1ver6881shic" target="_blank" rel="noopener">2026 고령자 통계 보도</a></span></p></section>
    <section class="cols even"><div class="stack"><h2>도시에서 생기는 문제</h2><ul class="list">${ISSUES.map((x) => html`<li>${x}</li>`)}</ul></div>
      <article class="card stack-s"><p class="row">${badge({ label: '가상의 시민', tone: 'info' })}</p><h2>김영수 씨, 76세</h2><p>대도시 아파트에서 혼자 삽니다. 뇌졸중 이후 왼쪽 몸에 마비가 남아 집 안에서는 보조기구를 쓰고, 먼 거리는 이동하기 어렵습니다. 스마트폰은 기본 기능만 씁니다.</p><p class="quote">병원에서 배운 대로 하고 있는지, 봐 줄 사람이 없어요.</p>
        <dl class="kv"><dt>병원 이동이 힘듦</dt><dd>방문재활 신청</dd><dt>자세가 맞는지 모름</dt><dd>카메라 자세 안내</dd><dt>자녀가 멀리 삶</dt><dd>보호자 화면과 알림</dd><dt>기기가 낯섦</dt><dd>큰 글씨와 음성</dd></dl></article></section>
    <section class="stack"><h2>어떤 데이터로, 무엇을 판단하고, 어떻게 돕나요</h2><div class="scroll"><table class="flowtable"><thead><tr><th>기능</th><th>모으는 데이터</th><th>판단</th><th>돌려주는 도움</th></tr></thead><tbody>${FLOWS.map((f) => html`<tr><th scope="row">${f.title}</th><td>${f.data}</td><td>${f.judge}</td><td>${f.help}</td></tr>`)}</tbody></table></div>
      <p class="muted">카메라 영상은 기기 안에서만 분석하고 저장하지 않습니다. 저장하는 것은 각도와 횟수 같은 숫자입니다.</p></section>
    <section class="stack"><h2>도시에 주는 도움</h2><dl class="pairs">${PUBLIC.map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl></section>
    <section class="stack"><h2>어디까지 되어 있나요</h2><div class="role-grid">${STEPS.map((s) => html`<article class="card stack-s"><div class="row between"><h3>${s.t}</h3>${s.s}</div><ul class="stack-s">${s.d.map((x) => html`<li>${x}</li>`)}</ul></article>`)}</div></section>
    <section class="stack"><h2>다른 도시와 시민에게</h2><p>지역은 시·도와 시·군·구 데이터로만 다루므로, 새 지역은 그곳의 치료사가 담당 지역을 등록하면 바로 열립니다.</p><dl class="pairs">${EXPAND.map(([a, b]) => html`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl></section>
    <section class="stack"><h2>실제 환자에게 쓰기 전에 필요한 것</h2><ul class="list">
      <li><b>의사의 지도.</b> 현행 의료기사법에서 물리치료사는 의사의 지도 아래 일합니다. 방문재활의 범위를 넓히는 개정안은 2026년 11월 보도 기준 국회에 계류 중입니다. 그래서 예약할 때 의사의 지시나 처방 여부를 함께 받습니다. <a href="https://news.tf.co.kr/read/life/2317511.htm" target="_blank" rel="noopener">관련 보도</a></li>
      <li><b>개인정보 보호.</b> 건강정보는 민감정보입니다. 본인 확인, 동의 절차, 암호화를 갖춘 뒤에 실제 환자 정보를 다루어야 합니다.</li>
      <li><b>임상 검증과 의료기기 해당 여부.</b> 지금의 각도와 안내는 운동을 돕는 참고값입니다. 진단이나 치료 판단에 쓰려면 검증과 식품의약품안전처 확인이 먼저입니다.</li></ul></section>
    <p class="lead">AI 기술로 도시 속 재활의 문턱을 낮추고, 어르신들이 익숙한 집에서 안전하게 건강한 일상을 이어 가도록 돕겠습니다.</p>
  </main></div>`;
