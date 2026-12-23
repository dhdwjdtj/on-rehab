// 물리치료사 화면: 오늘 업무 / 환자 / 예약 신청 / 일정
import { html, today, addDays, dayRange, fmtDay, fmtShort, fmtTime, relDay, dow, DOW, ageText } from '../core/util.js';
import * as repo from '../core/repo.js';
import { CATEGORIES, MOBILITY, SIDO } from '../config.js';
import { EXERCISES, exerciseById, sideLabel } from '../ai/exercises.js';
import { JOINT_KO } from '../ai/geometry.js';
import { weekStats, alertsFor, suggestForTherapist } from '../ai/insights.js';
import { planBlocks } from '../ui/charts.js';
import { figure } from '../ui/figure.js';
import { icon, badge, note, bookingCard, recordRows, analysis, evaluationCard, options, pick, openDialog, closeDialog, confirmDialog, toast } from '../ui/components.js';

const isNew = (b) => ['requested', 'pending'].includes(b.status);
const TIMES = ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00'];

function patientTable(user) {
  if (!repo.patientsFor(user).length) return html`<p class="empty">담당 환자가 없습니다. 환자를 추가하거나 방문 신청을 승인하면 이곳에 나타납니다.</p>`;
  const rows = repo.patientsFor(user).map((p) => { const recs = repo.records(user, p.id), visit = repo.nextVisit(user, p.id); return { p, w: weekStats(p, recs), last: recs[0], visit, alerts: alertsFor(p, recs, visit) }; });
  return html`<div class="scroll"><table><thead><tr><th>환자</th><th>7일 수행률</th><th>마지막 운동</th><th>다음 방문</th><th>확인할 일</th></tr></thead><tbody>${rows.map(({ p, w, last, visit, alerts }) => html`<tr>
    <td style="min-width:10rem"><a class="plain" href="#/t/patient/${p.id}/summary">${p.name}</a><br><span class="muted small">${[ageText(p), p.condition].filter(Boolean).join(', ') || '기본 정보 없음'}</span></td>
    <td class="num" style="min-width:7rem">${w.rate == null ? '계획 없음' : html`${w.rate}%<div class="meter"><i style="width:${w.rate}%"></i></div>`}</td>
    <td style="white-space:nowrap">${last ? relDay(last.date) : '없음'}</td><td style="white-space:nowrap">${visit ? `${relDay(visit.date)} ${fmtTime(visit.time)}` : '없음'}</td>
    <td>${alerts.length ? alerts.map((a) => html`<span class="badge ${a.tone}" style="white-space:normal">${a.text}</span> `) : html`<span class="muted">없음</span>`}</td></tr>`)}</tbody></table></div>`;
}

export function home({ user }) {
  const bs = repo.bookings(user), fresh = bs.filter(isNew), now = bs.filter((b) => b.date === today() && ['confirmed', 'completed'].includes(b.status));
  const up = bs.filter((b) => b.date > today() && b.status === 'confirmed').slice(0, 4);
  return html`<div class="stack"><header><p class="muted">${fmtDay(today())}</p><h1>${now.filter((b) => b.status === 'confirmed').length ? `오늘 방문 ${now.filter((b) => b.status === 'confirmed').length}건이 있습니다` : '오늘 남은 방문이 없습니다'}</h1></header>
    <div class="cols"><div class="stack">
      <section class="stack-s"><h2>오늘의 방문</h2>${now.length ? now.map((b) => bookingCard(b, { user, patient: repo.patientById(b.patientId) })) : html`<p class="card empty">오늘 확정된 방문이 없습니다.</p>`}</section>
      <section class="card"><div class="row between head"><h2>담당 환자</h2><a class="btn quiet sm" href="#/t/patients">모두 보기</a></div>${patientTable(user)}</section>
    </div><div class="stack">
      <section class="card"><div class="row between head"><h2>새 방문 신청</h2><b class="num">${fresh.length}건</b></div>${fresh.length ? html`<ul class="list">${fresh.slice(0, 4).map((b) => html`<li class="stack-s"><div class="row between"><b>${repo.patientById(b.patientId).name}</b><span>${relDay(b.date)} ${fmtTime(b.time)}</span></div><span class="muted">${b.purpose}</span><div class="row"><button class="btn sm" data-act="booking" data-id="${b.id}" data-to="confirmed">예약 승인</button><a class="btn line sm" href="#/t/requests">자세히</a></div></li>`)}</ul>` : html`<p class="empty">새로 들어온 신청이 없습니다.</p>`}</section>
      <section class="card"><h2>다가오는 방문</h2>${up.length ? html`<ul class="list">${up.map((b) => html`<li class="row between"><b>${repo.patientById(b.patientId).name}</b><span>${relDay(b.date)} ${fmtTime(b.time)}</span></li>`)}</ul>` : html`<p class="empty">확정된 방문이 없습니다.</p>`}</section>
    </div></div></div>`;
}

export const patients = ({ user }) => html`<div class="stack"><header class="row between"><h1>담당 환자</h1><button class="btn" data-act="patient-add">${icon('plus')}환자 추가</button></header><section class="card">${patientTable(user)}</section></div>`;

export function requests({ user }) {
  const bs = repo.bookings(user), fresh = bs.filter(isNew), rest = bs.filter((b) => !isNew(b)).reverse();
  const cards = (l) => html`<div class="cols even">${l.map((b) => bookingCard(b, { user, patient: repo.patientById(b.patientId) }))}</div>`;
  return html`<div class="stack"><h1>방문 신청과 예약</h1><h2>승인이 필요한 신청 ${fresh.length}건</h2>${fresh.length ? cards(fresh) : html`<p class="card empty">승인할 신청이 없습니다.</p>`}<h2>처리한 예약</h2>${rest.length ? cards(rest) : html`<p class="card empty">아직 없습니다.</p>`}</div>`;
}

export function schedule({ user }) {
  const open = new Set(repo.availability(user).map((a) => `${a.date} ${a.time}`)), bs = repo.bookings(user).filter((b) => ['requested', 'pending', 'confirmed'].includes(b.status));
  return html`<div class="stack"><header><h1>방문 가능 시간</h1><p class="muted">칸을 누르면 방문 가능 시간으로 열리거나 닫힙니다. 환자는 열린 시간 중에서 고릅니다.</p></header>
    <form class="card fgrid" style="align-items:end" data-form="area"><label class="f">담당 시·도<select name="sido" required><option value="">고르기</option>${options(SIDO.map((s) => [s, s]), user.sido)}</select></label><label class="f">담당 시·군·구 (쉼표로 구분)<input name="areas" value="${(user.areas || []).join(', ')}" placeholder="예: 강남구, 서초구" maxlength="200"></label><button class="btn">담당 지역 저장</button></form>
    <section class="card scroll"><div class="slots"><span></span>${TIMES.map((t) => html`<b style="text-align:center">${fmtTime(t)}</b>`)}
      ${dayRange(addDays(today(), 14), 14).map((d) => html`<span class="${dow(d) % 6 === 0 ? 'muted' : ''}">${fmtShort(d)} (${DOW[dow(d)]})</span>${TIMES.map((t) => { const b = bs.find((x) => x.date === d && x.time === t), on = open.has(`${d} ${t}`); return b ? html`<span class="slot booked" style="display:grid;place-items:center">${repo.patientById(b.patientId).name}${isNew(b) ? ' (신청)' : ''}</span>` : html`<button class="slot ${on ? 'open' : ''}" data-act="slot" data-date="${d}" data-time="${t}" aria-pressed="${String(on)}" aria-label="${fmtDay(d)} ${fmtTime(t)} 방문 가능">${on ? '가능' : '닫힘'}</button>`; })}`)}</div></section></div>`;
}

export function region() {
  const rows = repo.regionStats();
  return html`<div class="stack"><header><h1>지역별 재활서비스 현황</h1><p class="muted">ON:REHAB에 등록된 데이터만 이름 없이 센 값입니다. 지역 전체의 통계가 아닙니다.</p></header><section class="card">${rows.length ? html`<div class="scroll"><table><thead><tr><th>지역</th><th>환자</th><th>방문 신청</th><th>승인 대기</th><th>방문 완료</th><th>담당 치료사</th><th>확인할 일</th></tr></thead><tbody>${rows.map((r) => html`<tr class="num"><td><b>${r.name}</b></td><td>${r.patients}명</td><td>${r.requests}건</td><td>${r.waiting}건</td><td>${r.done}건</td><td>${r.therapists}명</td><td>${r.name !== '지역 미입력' && r.patients && !r.therapists ? html`<span class="badge warn">담당 치료사 없음</span>` : ''}</td></tr>`)}</tbody></table></div>` : html`<p class="empty">아직 등록된 데이터가 없습니다.</p>`}</section></div>`;
}

/* ---------- 환자 상세 ---------- */
const TABS = { summary: '요약', plan: '운동 계획', records: '기록과 분석', eval: '평가' };
export function patient({ user, params }) {
  const [id, tab = 'summary'] = params, p = repo.access(user, id), recs = repo.records(user, id);
  return html`<div class="stack"><header class="row between"><div><h1>${p.name} <span class="muted" style="font-size:1rem;font-weight:500">${ageText(p)}</span></h1><p>${p.condition}</p></div><button class="btn" data-act="eval-new" data-pid="${id}">${icon('edit')}평가 작성</button></header>
    <nav class="tabs" aria-label="환자 정보">${Object.entries(TABS).map(([k, l]) => html`<a href="#/t/patient/${id}/${k}" ${k === tab ? html`aria-current="page"` : ''}>${l}</a>`)}</nav>
    ${{ summary, plan, records: () => html`${analysis(p, recs)}<section class="card"><h2>운동 기록</h2>${recordRows(recs, 40)}</section>`, eval: evals }[tab]?.(user, p, recs) ?? ''}</div>`;
}
function summary(user, p, recs) {
  const visit = repo.nextVisit(user, p.id), alerts = alertsFor(p, recs, visit), w = weekStats(p, recs), g = repo.users('guardian').filter((u) => u.patientId === p.id), ev = repo.evaluations(user, p.id)[0];
  return html`${alerts.length ? html`<div class="stack-s">${alerts.map((a) => note(a.tone, a.text))}</div>` : ''}<div class="cols"><div class="stack">
    <section class="card"><div class="row between head"><h2>재활 목표</h2><button class="btn line sm" data-act="goal-edit" data-pid="${p.id}">${icon('plus')}목표 추가</button></div>${p.goals.length ? html`<ul class="list">${p.goals.map((x) => html`<li class="stack-s"><div class="row between" style="flex-wrap:nowrap"><span><b>${x.text}</b><br><span class="muted small">${CATEGORIES[x.category]}</span></span><button class="btn quiet sm" data-act="goal-edit" data-pid="${p.id}" data-id="${x.id}">수정</button></div><div class="row" style="flex-wrap:nowrap"><div class="meter" style="flex:1"><i style="width:${x.progress}%"></i></div><span class="num small">${x.progress}%</span></div></li>`)}</ul><p class="muted small" style="margin-top:.6rem">진행도는 치료사가 직접 판단해 입력한 값입니다.</p>` : html`<p class="empty">목표를 추가하면 운동 제안에 쓰입니다.</p>`}</section>
    <section class="card"><div class="row between head"><h2>일주일 운동 현황</h2><b class="num">${w.rate == null ? '' : `${w.rate}%`}</b></div>${planBlocks(w.days)}</section>
    <section class="card"><h2>최근 평가</h2>${ev ? evaluationCard(ev, repo.userById(ev.therapistId)?.name) : html`<p class="empty">아직 평가가 없습니다.</p>`}</section></div>
    <div class="stack"><section class="card"><div class="row between head"><h2>기본 정보</h2><button class="btn quiet sm" data-act="profile-edit" data-pid="${p.id}">고치기</button></div><dl class="kv"><dt>불편한 쪽</dt><dd>${p.affectedSide === 'L' ? '왼쪽' : '오른쪽'}</dd><dt>지역</dt><dd>${[p.sido, p.sigungu].filter(Boolean).join(' ') || '없음'}</dd><dt>주소</dt><dd>${p.address || '없음'}</dd><dt>연락처</dt><dd class="num">${p.phone || '없음'}</dd><dt>보호자</dt><dd>${g.map((u) => `${u.name} (${u.relation})`).join(', ') || '없음'}</dd><dt>다음 방문</dt><dd>${visit ? `${relDay(visit.date)} ${fmtTime(visit.time)}` : '없음'}</dd></dl></section>
    <section class="card"><form class="stack-s" data-form="notice" data-pid="${p.id}"><label class="f">환자에게 보이는 안내<textarea name="text" maxlength="300">${p.notice?.text ?? ''}</textarea></label><button class="btn line">안내 저장</button></form></section></div></div>`;
}
function plan(user, p, recs) {
  const items = repo.activePlan(p), tips = suggestForTherapist(p, recs);
  return html`<section class="card"><div class="row between head"><h2>승인된 운동 계획</h2><button class="btn sm" data-act="plan-edit" data-pid="${p.id}">${icon('plus')}운동 추가</button></div>
    ${items.length ? html`<div class="scroll"><table><thead><tr><th>운동</th><th>횟수</th><th>목표 각도</th><th>멈추기</th><th>요일</th><th></th></tr></thead><tbody>${items.map((i) => { const ex = exerciseById(i.exerciseId); return html`<tr><td><b>${ex.name}</b>${ex.sided ? ` (${sideLabel(ex, i.side)})` : ''}<br><span class="muted small">${CATEGORIES[ex.category]}</span></td><td class="num">${i.reps}회 × ${i.sets}세트</td><td class="num">${JOINT_KO[ex.metric]} ${i.targetAngle}도</td><td class="num">${i.holdSec}초</td><td>${i.days.length === 7 ? '매일' : [...i.days].sort().map((d) => DOW[d]).join(' ')}</td><td style="white-space:nowrap"><button class="btn quiet sm" data-act="plan-edit" data-pid="${p.id}" data-id="${i.id}">수정</button><button class="btn quiet sm" data-act="plan-remove" data-pid="${p.id}" data-id="${i.id}">종료</button></td></tr>`; })}</tbody></table></div>` : html`<p class="empty">운동을 추가하면 환자의 오늘 화면에 나타납니다.</p>`}</section>
    <section class="card"><h2>검토할 제안</h2><p class="muted small" style="margin-bottom:.8rem">목표와 기록을 규칙에 따라 비교한 참고용 제안입니다. 치료사가 승인해야 환자에게 보입니다.</p>${tips.length ? html`<ul class="list">${tips.map((t) => html`<li class="row between"><div class="row" style="flex:1;min-width:14rem;flex-wrap:nowrap"><div style="width:5rem;flex:none">${figure(t.ex.id, p.affectedSide)}</div><div><b>${t.ex.name}</b><br><span class="muted">${t.reason}</span></div></div><button class="btn line sm" data-act="plan-edit" data-pid="${p.id}" ${t.item ? html`data-id="${t.item.id}"` : html`data-ex="${t.ex.id}"`}>${t.item ? '목표 조정' : '검토하고 추가'}</button></li>`)}</ul>` : html`<p class="empty">지금은 제안할 내용이 없습니다.</p>`}</section>`;
}
function evals(user, p) {
  const ev = repo.evaluations(user, p.id);
  return html`<section class="card"><h2>평가 기록</h2>${ev.length ? html`<ul class="list">${ev.map((e) => html`<li>${evaluationCard(e, repo.userById(e.therapistId)?.name, e.therapistId === user.id)}</li>`)}</ul>` : html`<p class="empty">방문 후 평가를 작성하면 환자와 보호자도 볼 수 있습니다.</p>`}</section>`;
}

/* ---------- 입력 대화상자 ---------- */
function evalDialog(user, pid, bookingId = '', e = null) {
  const p = repo.access(user, pid);
  openDialog(`${p.name} 님 재활 평가`, html`<form class="stack" data-form="eval" data-pid="${pid}" data-booking="${bookingId}" data-id="${e?.id ?? ''}">
    <label class="f">재활 상태와 평가<textarea name="summary" required maxlength="800">${e?.summary ?? ''}</textarea></label>
    <div class="fgrid"><label class="f">통증 (0~10)<input type="number" name="pain" min="0" max="10" value="${e?.pain ?? ''}" required></label><label class="f">이동 능력<select name="mobility">${options(MOBILITY.map((m) => [m, m]), e?.mobility)}</select></label></div>
    <label class="f">직접 측정한 관절 각도 (선택)<input name="rom" value="${e?.rom ?? ''}" maxlength="80" placeholder="예: 오른쪽 무릎 폄 145도"></label>
    <label class="f">다음 재활 계획 (선택)<input name="nextPlan" value="${e?.nextPlan ?? ''}" maxlength="200"></label>
    <label class="f">치료사 전용 메모 (선택, 환자와 보호자에게 보이지 않음)<input name="privateNote" value="${e?.privateNote ?? ''}" maxlength="300"></label>
    <button class="btn">평가 저장</button></form>`);
}
function planDialog(user, pid, itemId, exId) {
  const p = repo.access(user, pid), it = p.plan.find((i) => i.id === itemId), ex = exerciseById(it?.exerciseId ?? exId ?? EXERCISES[0].id);
  const [lo, hi] = ex.range;
  openDialog(it ? '운동 수정' : '운동 추가', html`<form class="stack" data-form="plan" data-pid="${pid}" data-id="${it?.id ?? ''}">
    ${it ? html`<input type="hidden" name="exerciseId" value="${ex.id}"><p class="bigline">${ex.name}</p>` : html`<label class="f">운동<select name="exerciseId" data-change="plan-ex" data-pid="${pid}">${options(EXERCISES.map((e) => [e.id, `${e.name} (${CATEGORIES[e.category]})`]), ex.id)}</select></label>`}
    <div class="row" style="flex-wrap:nowrap"><div style="width:8rem;flex:none">${figure(ex.id, it?.side ?? p.affectedSide)}</div><p class="muted">${ex.summary} ${ex.safety ?? ''}</p></div>
    ${ex.sided ? html`<fieldset class="f"><legend>운동하는 쪽</legend><div class="picks">${pick('side', 'L', '왼쪽', { checked: (it?.side ?? p.affectedSide) === 'L' })}${pick('side', 'R', '오른쪽', { checked: (it?.side ?? p.affectedSide) === 'R' })}</div></fieldset>` : html`<input type="hidden" name="side" value="${p.affectedSide}">`}
    <div class="fgrid"><label class="f">횟수<input type="number" name="reps" min="1" max="50" value="${it?.reps ?? 10}" required></label><label class="f">세트<input type="number" name="sets" min="1" max="5" value="${it?.sets ?? 1}" required></label><label class="f">멈추는 시간(초)<input type="number" name="holdSec" min="0" max="10" value="${it?.holdSec ?? 0}" required></label></div>
    <label class="f"><span>목표 각도 (${JOINT_KO[ex.metric]}) <output class="num" id="ta">${it?.targetAngle ?? ex.target}</output>도</span><input type="range" name="targetAngle" min="${lo}" max="${hi}" step="5" value="${it?.targetAngle ?? ex.target}" data-input="ta"></label>
    <fieldset class="f"><legend>요일</legend><div class="picks">${DOW.map((d, i) => pick('days', i, d, { type: 'checkbox', checked: it ? it.days.includes(i) : true }))}</div></fieldset>
    <button class="btn">${it ? '수정 내용 저장' : '승인하고 계획에 추가'}</button></form>`);
}

export const actions = {
  slot: (el, { user }) => repo.toggleSlot(user, el.dataset.date, el.dataset.time),
  'eval-edit': (el, { user }) => evalDialog(user, el.dataset.pid, '', repo.evaluations(user, el.dataset.pid).find((e) => e.id === el.dataset.id)),
  'eval-delete': (el, { user }) => { const { id } = el.dataset; confirmDialog('평가 삭제', '이 평가를 삭제합니다. 환자와 보호자 화면에서도 사라지고 되돌릴 수 없습니다.', '삭제하기', () => { repo.deleteEvaluation(user, id); toast('평가를 삭제했습니다.'); }, { danger: true }); },
  'patient-take': (el, { user }) => { const id = repo.takePatient(user, el.dataset.id, el.dataset.name); closeDialog(); toast('담당 환자로 추가했습니다.'); location.hash = `#/t/patient/${id}/summary`; },
  'eval-new': (el, { user }) => evalDialog(user, el.dataset.pid),
  'plan-edit': (el, { user }) => planDialog(user, el.dataset.pid, el.dataset.id, el.dataset.ex),
  'plan-remove': (el, { user }) => { const { pid, id } = el.dataset; confirmDialog('운동 종료', '이 운동을 계획에서 뺍니다. 지금까지의 기록은 그대로 남습니다.', '계획에서 빼기', () => { repo.removePlanItem(user, pid, id); toast('계획에서 뺐습니다.'); }, { danger: true }); },
  'goal-edit': (el, { user }) => {
    const { pid, id = '' } = el.dataset, g = repo.access(user, pid).goals.find((x) => x.id === id);
    openDialog(g ? '목표 수정' : '목표 추가', html`<form class="stack" data-form="goal" data-pid="${pid}" data-id="${id}"><label class="f">목표<input name="text" value="${g?.text ?? ''}" required maxlength="100"></label><label class="f">영역<select name="category">${options(Object.entries(CATEGORIES), g?.category)}</select></label>
      <label class="f"><span>진행도 <output class="num" id="gp">${g?.progress ?? 0}</output>%</span><input type="range" name="progress" min="0" max="100" step="5" value="${g?.progress ?? 0}" data-input="gp"></label><div class="row"><button class="btn">저장</button>${g ? html`<button type="button" class="btn danger" data-act="goal-remove" data-pid="${pid}" data-id="${id}">삭제</button>` : ''}</div></form>`);
  },
  'goal-remove': (el, { user }) => { repo.removeGoal(user, el.dataset.pid, el.dataset.id); closeDialog(); toast('목표를 삭제했습니다.'); },
  'patient-add': () => openDialog('환자 추가', html`<form class="stack" data-form="patient"><label class="f">환자 이름<input name="name" required maxlength="20" autocomplete="off"></label><button class="btn">찾기</button></form>`),
  'booking-complete': (el, { user }) => {
    const b = repo.bookings(user).find((x) => x.id === el.dataset.id);
    if (b.date > today()) throw new Error(`방문일(${fmtDay(b.date)})이 되어야 완료로 바꿀 수 있습니다.`);
    confirmDialog('방문 완료', '방문을 마쳤나요? 완료로 바꾸면 평가 작성 화면이 열립니다.', '방문 완료로 바꾸기', () => { repo.setBookingStatus(user, b.id, 'completed'); evalDialog(user, b.patientId, b.id); });
  },
};
export const changes = { 'plan-ex': (el, { user }) => planDialog(user, el.dataset.pid, null, el.value) };
export const forms = {
  notice: (f, el, { user }) => { repo.saveNotice(user, el.dataset.pid, f.text.trim()); toast('안내를 저장했습니다.'); },
  eval: (f, el, { user }) => { repo.saveEvaluation(user, el.dataset.pid, { ...f, pain: Number(f.pain), ...(el.dataset.id ? {} : { bookingId: el.dataset.booking || null }) }, el.dataset.id); closeDialog(); toast('평가를 저장했습니다. 환자와 보호자도 볼 수 있습니다.'); },
  plan: (f, el, { user }) => {
    const days = [].concat(f.days ?? []).map(Number);
    if (!days.length) throw new Error('요일을 하나 이상 골라 주세요.');
    if (!el.dataset.id && repo.activePlan(repo.access(user, el.dataset.pid)).some((i) => i.exerciseId === f.exerciseId && i.side === f.side)) throw new Error('이미 계획에 있는 운동입니다. 기존 항목을 수정해 주세요.');
    repo.savePlanItem(user, el.dataset.pid, { id: el.dataset.id, exerciseId: f.exerciseId, side: f.side, reps: Number(f.reps), sets: Number(f.sets), holdSec: Number(f.holdSec), targetAngle: Number(f.targetAngle), days });
    closeDialog(); toast('운동 계획을 저장했습니다. 환자 화면에 바로 반영됩니다.');
  },
  goal: (f, el, { user }) => { repo.saveGoal(user, el.dataset.pid, { id: el.dataset.id, text: f.text.trim(), category: f.category, progress: Number(f.progress) }); closeDialog(); toast('목표를 저장했습니다.'); },
  area: (f, el, ctx) => { repo.saveTherapistArea(ctx.user, f.sido, f.areas); toast('담당 지역을 저장했습니다.'); ctx.rerender(); },
  patient: (f) => {
    const same = repo.patientsNamed(f.name);
    openDialog(same.length ? '어느 분인가요?' : `${f.name} 님은 등록되어 있지 않습니다`, html`<ul class="stack-s">${same.map((p) => html`<li><button class="btn line wide" data-act="patient-take" data-id="${p.id}">${[p.name, ageText(p), p.sigungu].filter(Boolean).join(', ')} 담당하기</button></li>`)}<li><button class="btn ${same.length ? 'quiet' : ''} wide" data-act="patient-take" data-id="" data-name="${f.name}">${same.length ? '다른 사람입니다. 새로 등록' : '새로 등록하기'}</button></li></ul>`);
  },
};
