// 보호자 화면: 현황 / 기록 / 방문 / 메시지
import { html, today, fmtStamp, fmtTime, relDay, ageText } from '../core/util.js';
import * as repo from '../core/repo.js';
import { BOOKING_STATUS } from '../config.js';
import { dayStatus, weekStats, alertsFor } from '../ai/insights.js';
import { planBlocks } from '../ui/charts.js';
import { icon, badge, note, recordRows, analysis, evaluationCard, toast } from '../ui/components.js';

const mine = ({ user }) => { const p = repo.access(user, user.patientId); return { p, recs: repo.records(user, p.id), visit: repo.nextVisit(user, p.id) }; };
const CHEERS = ['오늘도 잘하셨어요!', '무리하지 말고 천천히 하세요.', '이번 주말에 찾아뵐게요.'];
const composer = (p) => html`<form class="stack-s" data-form="cheer"><label class="f">${p.name} 님에게 보낼 메시지<textarea name="text" id="cheer" maxlength="200" required placeholder="응원이나 전할 말을 적어 주세요."></textarea></label>
  <div class="picks">${CHEERS.map((c) => html`<button type="button" class="btn line sm" data-act="cheer-fill" data-text="${c}">${c}</button>`)}</div><button class="btn">보내기</button></form>`;

export function home(ctx) {
  const { p, recs, visit } = mine(ctx), t = dayStatus(p, recs, today()), w = weekStats(p, recs), alerts = alertsFor(p, recs, visit), ev = repo.evaluations(ctx.user, p.id)[0];
  return html`<div class="stack"><header><p class="muted">${[`${p.name} 님`, ageText(p)].filter(Boolean).join(', ')}</p><h1>${!repo.activePlan(p).length ? '아직 운동 계획이 없습니다' : !t.planned ? '오늘은 쉬는 날입니다' : t.done === t.planned ? '오늘 운동을 모두 마쳤습니다' : t.reps ? `오늘 운동 ${t.planned}개 중 ${t.done}개를 마쳤습니다` : '오늘은 아직 운동 전입니다'}</h1></header>
    ${alerts.length ? html`<div class="stack-s">${alerts.map((a) => note(a.tone, a.text))}</div>` : ''}
    <div class="cols"><div class="stack">
      <section class="card"><div class="row between head"><h2>일주일 운동 현황</h2><b class="num">${w.rate == null ? '' : `수행률 ${w.rate}%`}</b></div>${planBlocks(w.days)}</section>
      <section class="card"><div class="row between head"><h2>최근 운동 기록</h2><a class="btn quiet sm" href="#/g/records">분석 보기</a></div>${recordRows(recs, 4)}</section>
      <section class="card"><h2>물리치료사 평가</h2>${ev ? evaluationCard(ev, repo.userById(ev.therapistId)?.name) : html`<p class="empty">아직 등록된 평가가 없습니다.</p>`}</section>
    </div><div class="stack">
      <section class="card"><h2>다음 방문재활</h2>${visit ? html`<p class="bigline">${relDay(visit.date)} ${fmtTime(visit.time)}</p><p class="row" style="margin:.4rem 0 .8rem">${badge(BOOKING_STATUS[visit.status])}<span class="muted">${visit.purpose}</span></p>` : html`<p class="empty">예정된 방문이 없습니다.</p>`}<a class="btn line wide" href="${visit ? '#/g/visits' : '#/g/book'}">${visit ? '일정 자세히 보기' : '방문재활 신청하기'}</a></section>
      <section class="card">${composer(p)}</section>
      ${p.notice ? html`<section class="card"><h2>물리치료사 안내</h2><p class="quote">${p.notice.text}</p></section>` : ''}
    </div></div></div>`;
}
export function records(ctx) {
  const { p, recs } = mine(ctx), ev = repo.evaluations(ctx.user, p.id);
  return html`<div class="stack"><h1>${p.name} 님의 기록</h1>${analysis(p, recs)}<section class="card"><h2>운동 기록</h2>${recordRows(recs)}</section>
    ${ev.length ? html`<section class="card"><h2>물리치료사 평가</h2><ul class="list">${ev.map((e) => html`<li>${evaluationCard(e, repo.userById(e.therapistId)?.name)}</li>`)}</ul></section>` : ''}</div>`;
}
export function messages(ctx) {
  const { p } = mine(ctx), list = repo.messages(ctx.user, p.id);
  return html`<div class="stack" style="max-width:44rem"><h1>메시지</h1><section class="card">${composer(p)}</section>
    <section class="card stack-s"><h2>주고받은 메시지</h2>${list.length ? list.map((m) => html`<div class="msg ${m.fromId === ctx.user.id ? 'me' : ''}"><p>${m.text}</p><p class="muted small">${m.fromName}, ${fmtStamp(m.at)}${m.fromId === ctx.user.id ? (m.read ? ' · 읽음' : ' · 읽기 전') : ''}</p></div>`) : html`<p class="empty">아직 메시지가 없습니다.</p>`}</section></div>`;
}
export const actions = { 'cheer-fill': (el) => { const t = document.querySelector('#cheer'); t.value = el.dataset.text; t.focus(); } };
export const forms = { cheer: (f, el, ctx) => { repo.sendMessage(ctx.user, ctx.user.patientId, f.text); toast('메시지를 보냈습니다.'); ctx.rerender(); } };
