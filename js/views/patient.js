// 환자 화면: 오늘 / 방문 신청 / 내 기록
import { html, today, fmtDay, fmtTime, relDay, fmtStamp, addDays } from '../core/util.js';
import * as repo from '../core/repo.js';
import { CATEGORIES, REFERRAL, SIDO } from '../config.js';
import { dayStatus, recommendToday } from '../ai/insights.js';
import { sideLabel } from '../ai/exercises.js';
import { figure } from '../ui/figure.js';
import { icon, badge, note, bookingCard, recordRows, analysis, evaluationCard, options, pick, toast, openDialog, closeDialog } from '../ui/components.js';
import { BOOKING_STATUS } from '../config.js';

const itemName = (ex, item) => `${ex.name}${ex.sided ? ` (${sideLabel(ex, item.side)})` : ''}`;

export function home({ user }) {
  const p = repo.access(user, user.patientId), recs = repo.records(user, p.id);
  const t = dayStatus(p, recs, today()), recos = recommendToday(p, recs), next = recos[0];
  const visit = repo.nextVisit(user, p.id), msgs = repo.messages(user, p.id), msg = msgs.find((m) => m.fromRole === 'guardian');
  const replied = msg && msgs.some((m) => m.fromRole === 'patient' && m.at > msg.at);
  return html`<div class="stack">
    <header><p class="muted">${fmtDay(today())}</p><h1>${user.name} 님, 안녕하세요</h1></header>
    ${next ? html`<section class="card today"><div class="stack-s"><p class="muted">지금 할 운동 추천</p><h2>${itemName(next.ex, next.item)}</h2><p>${next.reason}</p>
        <p class="muted num">${next.target}회 · 목표 ${next.item.targetAngle}도</p>
        <a class="btn big" href="#/p/session/${next.item.id}">${icon('camera')}AI 자세 분석 시작</a></div>${figure(next.ex.id, next.item.side, { live: true })}</section>`
    : html`<section class="card">${t.planned ? note('good', '오늘 계획한 운동을 모두 마치셨어요. 수고하셨습니다!') : repo.activePlan(p).length ? html`<p class="empty">오늘은 계획된 운동이 없습니다. 편히 쉬세요.</p>` : html`<div class="stack-s"><h2>${p.therapistId ? '운동 계획을 기다리고 있어요' : '물리치료사와 먼저 연결해 주세요'}</h2><p>${p.therapistId ? '담당 물리치료사가 운동을 정하면 이곳에서 바로 시작할 수 있습니다.' : '방문재활을 신청하면 물리치료사가 상태를 보고 알맞은 운동을 정해 줍니다. 그다음부터 카메라로 운동할 수 있습니다.'}</p><div class="row"><a class="btn big" href="#/p/book">방문재활 신청하기</a><button class="btn line big" data-act="profile-edit" data-pid="${p.id}">내 정보 적기</button></div></div>`}</section>`}
    <div class="cols"><div class="stack">
      ${repo.activePlan(p).length ? html`<section class="card"><div class="row between head"><h2>오늘의 재활운동</h2><b class="num">${t.done}/${t.planned} 완료</b></div>
        ${t.items.length ? html`<ul class="list">${t.items.map((i) => html`<li class="task ${i.done ? 'done' : ''}"><span class="mark num">${i.done ? icon('check') : i.reps || ''}</span><div><b>${itemName(i.ex, i.item)}</b><br><span class="muted num">${i.done ? `${i.reps}회 완료` : `${i.target}회 중 ${i.reps}회`}</span></div><a class="btn line" href="#/p/session/${i.item.id}">${i.done ? '한 번 더' : '시작'}</a></li>`)}</ul>` : html`<p class="empty">오늘은 계획된 운동이 없습니다.</p>`}</section>` : ''}
      <section class="card"><div class="row between head"><h2>최근 운동 기록</h2><a class="btn quiet sm" href="#/p/records">모두 보기</a></div>${recordRows(recs, 3)}</section>
    </div><div class="stack">
      <section class="card"><h2>다음 방문재활</h2>${visit ? html`<p class="bigline">${relDay(visit.date)} ${fmtTime(visit.time)}</p><p class="row" style="margin-top:.4rem">${badge(BOOKING_STATUS[visit.status])}<span class="muted">${visit.purpose}</span></p>` : html`<p class="empty">예정된 방문이 없습니다.</p>`}
        <a class="btn ${visit ? 'line' : ''} wide" style="margin-top:.8rem" href="${visit ? '#/p/visits' : '#/p/book'}">${visit ? '예약 자세히 보기' : '방문재활 신청하기'}</a></section>
      ${p.notice ? html`<section class="card"><h2>물리치료사 안내</h2><p class="quote">${p.notice.text}</p></section>` : ''}
      ${msg ? html`<section class="card"><div class="row between head"><h2>가족의 응원</h2><button class="iconbtn" data-act="speak" data-text="${msg.text}" aria-label="메시지 소리로 듣기">${icon('sound')}</button></div><p class="quote">${msg.text}</p><p class="muted small" style="margin:.4rem 0 .8rem">${msg.fromName}, ${fmtStamp(msg.at)}</p>
        ${replied ? html`<p class="muted">답장을 보냈습니다.</p>` : html`<div class="picks">${['고마워', '오늘도 운동했어', '전화해 줘'].map((x) => html`<button class="btn line" data-act="reply" data-text="${x}">${x}</button>`)}</div>`}</section>` : ''}
    </div></div></div>`;
}

export function visits({ user }) {
  const list = repo.bookings(user), up = list.filter((b) => ['requested', 'pending', 'confirmed'].includes(b.status)), past = list.filter((b) => !up.includes(b)).reverse();
  const base = user.role === 'guardian' ? 'g' : 'p';
  return html`<div class="stack"><header class="row between"><h1>방문재활</h1><a class="btn" href="#/${base}/book">${icon('plus')}방문재활 신청</a></header>
    <h2>예정된 방문</h2>${up.length ? html`<div class="cols even">${up.map((b) => bookingCard(b, { user, therapist: repo.userById(b.therapistId) }))}</div>` : html`<p class="card empty">예정된 방문이 없습니다. 위의 버튼으로 신청할 수 있습니다.</p>`}
    ${past.length ? html`<h2>지난 내역</h2><div class="cols even">${past.map((b) => bookingCard(b, { user, therapist: repo.userById(b.therapistId) }))}</div>` : ''}</div>`;
}

const form = { custom: false, therapistId: null, date: null, draft: {} }; // 신청 화면에서 고르는 중인 값
const HOURS = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const keepDraft = () => { const el = document.querySelector('[data-form=book]'); if (el) form.draft = Object.fromEntries(['address', 'purpose', 'referral', 'request'].map((k) => [k, el.elements[k]?.value])); };
export function book({ user }) {
  const p = repo.access(user, user.patientId), list = repo.matchTherapists(user), d = form.draft;
  const head = html`<header><h1>방문재활 신청</h1><p class="muted">${user.role === 'guardian' ? `${p.name} 님의 방문을 대신 신청합니다. ` : ''}물리치료사가 확인하고 승인하면 예약이 확정됩니다.</p></header>`;
  if (!list.length) return html`<div class="stack" style="max-width:44rem">${head}<p class="card empty">아직 등록된 물리치료사가 없어 신청할 수 없습니다. 물리치료사가 첫 화면에서 이름을 적고 시작하면 이곳에 나타납니다.</p></div>`;
  const cur = list.find((x) => x.t.id === form.therapistId) ?? list[0]; form.therapistId = cur.t.id;
  const days = [...new Set(cur.slots.map((s) => s.date))];
  if (!days.includes(form.date)) form.date = days[0] ?? null;
  const custom = form.custom || !days.length;
  return html`<div class="stack" style="max-width:44rem">${head}
    ${p.sido ? '' : html`<div class="card row between"><span>사는 지역을 적으면 가까운 물리치료사를 먼저 보여 드립니다.</span><button class="btn line" data-act="profile-edit" data-pid="${p.id}">지역 적기</button></div>`}
    <form class="card stack" data-form="book">
      <fieldset class="f"><legend>물리치료사</legend><div class="picks">${list.map((x) => pick('therapistId', x.t.id, html`${x.t.name}<br><span class="small">${x.mine ? '담당 치료사' : x.inArea ? '우리 지역 담당' : p.sido && x.t.sido ? `다른 지역 (${x.t.sido})` : '지역 확인 필요'}${x.slots.length ? '' : ', 열린 시간 없음'}</span>`, { checked: x === cur, change: 'book-therapist' }))}</div></fieldset>
      ${custom ? html`${days.length ? '' : note('info', '이 물리치료사가 열어 둔 시간이 없습니다. 원하는 날짜와 시간을 적으면 물리치료사가 확인합니다.')}
        <div class="fgrid"><label class="f">희망 날짜<input type="date" name="date" min="${addDays(today(), 1)}" required></label><label class="f">희망 시간<select name="time" required>${options(HOURS.map((h) => [h, fmtTime(h)]))}</select></label></div>`
      : html`<fieldset class="f"><legend>날짜</legend><div class="picks">${days.slice(0, 8).map((x) => pick('date', x, fmtDay(x), { checked: x === form.date, change: 'book-date' }))}</div></fieldset>
        <fieldset class="f"><legend>시간</legend><div class="picks">${cur.slots.filter((s) => s.date === form.date).map((s) => pick('time', s.time, fmtTime(s.time), { required: true }))}</div></fieldset>`}
      ${days.length ? html`<button type="button" class="btn quiet" style="justify-self:start" data-act="book-mode">${custom ? '가능한 시간에서 고르기' : '원하는 시간이 없어요'}</button>` : ''}
      <label class="f">방문할 주소<input name="address" value="${d.address ?? p.address}" required maxlength="100" autocomplete="off"></label>
      <label class="f">재활 목적<select name="purpose">${options(Object.values(CATEGORIES).map((c) => [c, c]), d.purpose ?? CATEGORIES[p.goals[0]?.category])}</select></label>
      <label class="f">의사에게 재활 지시나 처방을 받으셨나요?<select name="referral">${options(Object.entries(REFERRAL), d.referral ?? 'unknown')}</select></label>
      <label class="f">요청사항 (선택)<textarea name="request" maxlength="300" placeholder="예: 무릎이 아침에 많이 뻣뻣해요.">${d.request ?? ''}</textarea></label>
      <button class="btn big">방문재활 신청하기</button></form></div>`;
}

export function records({ user }) {
  const p = repo.access(user, user.patientId), recs = repo.records(user, p.id), ev = repo.evaluations(user, p.id);
  return html`<div class="stack"><h1>내 기록</h1>${analysis(p, recs)}
    <section class="card"><h2>물리치료사 평가</h2>${ev.length ? evaluationCard(ev[0], repo.userById(ev[0].therapistId)?.name) : html`<p class="empty">아직 등록된 평가가 없습니다.</p>`}</section>
    <section class="card"><h2>운동 기록</h2>${recordRows(recs)}</section></div>`;
}

export const actions = {
  reply: (el, { user }) => { repo.sendMessage(user, user.patientId, el.dataset.text); toast('가족에게 보냈습니다.'); },
  'book-mode': (el, ctx) => { keepDraft(); form.custom = !form.custom; ctx.rerender(); },
  'profile-edit': (el, { user }) => {
    const p = repo.access(user, el.dataset.pid);
    openDialog('기본 정보', html`<form class="stack" data-form="profile" data-pid="${p.id}"><p class="muted">모두 선택 사항입니다. 지역은 가까운 물리치료사를 찾는 데 씁니다.</p>
      <div class="fgrid"><label class="f">태어난 해<input type="number" name="birthYear" min="1900" max="${new Date().getFullYear()}" value="${p.birthYear ?? ''}"></label><label class="f">불편한 쪽<select name="affectedSide">${options([['R', '오른쪽'], ['L', '왼쪽']], p.affectedSide)}</select></label></div>
      <label class="f">상태 설명<input name="condition" maxlength="80" value="${p.condition}" placeholder="예: 뇌졸중 후 왼쪽 편마비"></label>
      <div class="fgrid"><label class="f">시·도<select name="sido"><option value="">고르기</option>${options(SIDO.map((s) => [s, s]), p.sido)}</select></label><label class="f">시·군·구<input name="sigungu" maxlength="20" value="${p.sigungu}" placeholder="예: 강남구"></label></div>
      <label class="f">주소<input name="address" maxlength="100" value="${p.address}" autocomplete="off"></label><label class="f">연락처<input name="phone" type="tel" maxlength="20" value="${p.phone}" autocomplete="off"></label><button class="btn">저장</button></form>`);
  },
};
export const changes = {
  'book-date': (el, ctx) => { keepDraft(); form.date = el.value; ctx.rerender(); },
  'book-therapist': (el, ctx) => { keepDraft(); form.therapistId = el.value; form.date = null; form.custom = false; ctx.rerender(); },
};
export const forms = {
  profile: (f, el, ctx) => { repo.saveProfile(ctx.user, el.dataset.pid, f); closeDialog(); toast('저장했습니다.'); keepDraft(); if (f.address) form.draft.address = f.address; ctx.rerender(); },
  book: (f, el, ctx) => { repo.requestBooking(ctx.user, f); Object.assign(form, { custom: false, date: null, draft: {} }); toast('방문재활을 신청했습니다.'); location.hash = `#/${ctx.user.role === 'guardian' ? 'g' : 'p'}/visits`; },
};
