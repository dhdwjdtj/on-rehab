// 여러 화면이 함께 쓰는 UI 조각
import { html, raw, esc, fmtDay, fmtTime, fmtDur, fmtStamp, relDay } from '../core/util.js';
import { store } from '../core/store.js';
import { BOOKING_STATUS, SOURCES, REFERRAL } from '../config.js';
import { exerciseById, sideLabel, ISSUE_KO } from '../ai/exercises.js';
import { JOINT_KO } from '../ai/geometry.js';
import { traceChart, planBlocks, minuteBars, romChart } from './charts.js';
import { analyze, weekStats, romOptions, romSeries } from '../ai/insights.js';

const ICONS = {
  home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', chat: 'M4 5h16v11H10l-5 4v-4H4z',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', camera: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 12h16', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', stop: 'M6 6h12v12H6z',
  check: 'M5 12.5l4.5 4.5L19 7.5', alert: 'M12 4l9 16H3zM12 10v4.5M12 17.4v.1', info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v5M12 7.6v.1', user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c1-5 4-6 8-6s7 1 8 6', users: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M2.5 20c.6-4 3-5.5 6.5-5.5s5.900 1.500 6.500 5.500M16 5.500a3 3 0 0 1 0 6M18 15c2 .6 3.200 2.200 3.500 5', stetho: 'M6 4v6a4 4 0 0 0 8 0V4M10 14v2a4 4 0 0 0 8 0v-2M18 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4', inbox: 'M4 13l3-8h10l3 8v6H4zM4 13h5l1 2.500h4l1-2.500h5',
  arrow: 'M5 12h14M13 6l6 6-6 6', plus: 'M12 5v14M5 12h14', edit: 'M4 20l1-4L16 5l3 3L8 19z', out: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', sound: 'M4 9v6h4l5 4V5L8 9zM16.500 8.500a5 5 0 0 1 0 7', pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11M12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4',
};
export const icon = (n) => raw(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n]}"/></svg>`);
export const logo = (href = '#/') => html`<a class="logo" href="${href}" aria-label="ON:REHAB 첫 화면">${raw('<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0b6e75"/><path d="M9 23V10M9 23h13" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><path d="M9 14a9 9 0 0 1 9 9" fill="none" stroke="#8fe0d6" stroke-width="3"/></svg>')}<span><b>ON</b>:REHAB</span></a>`;
export const badge = ({ label, tone }) => html`<span class="badge ${tone}">${label}</span>`;
export const note = (tone, text) => html`<div class="note ${tone}">${icon(tone === 'good' ? 'check' : tone === 'info' ? 'info' : 'alert')}<span>${text}</span></div>`;
export const options = (list, sel) => list.map(([v, l]) => html`<option value="${v}" ${raw(String(v) === String(sel) ? 'selected' : '')}>${l}</option>`);
export const pick = (name, value, label, { type = 'radio', checked, required, disabled, change } = {}) =>
  html`<label class="pick"><input type="${type}" name="${name}" value="${value}" ${raw([checked && 'checked', required && 'required', disabled && 'disabled', change && `data-change="${esc(change)}"`].filter(Boolean).join(' '))}><span>${label}</span></label>`;

/* ---------- 대화상자 · 알림 ---------- */
const dlg = () => document.querySelector('#dlg');
export function openDialog(title, body) {
  const d = dlg();
  d.innerHTML = String(html`<div class="row between head" style="flex-wrap:nowrap"><h2 id="dlg-title">${title}</h2><button class="btn quiet sm" type="button" data-act="close-dialog">닫기</button></div>${body}`);
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
export const closeDialog = () => dlg().open && dlg().close();
let onConfirm = null;
export function confirmDialog(title, text, label, fn, { danger, reason } = {}) {
  onConfirm = fn;
  openDialog(title, html`<form class="stack" data-form="confirm"><p>${text}</p>${reason ? html`<label class="f">${reason}<input name="reason" maxlength="80"></label>` : ''}
    <div class="row"><button class="btn ${danger ? 'danger' : ''}">${label}</button><button type="button" class="btn quiet" data-act="close-dialog">돌아가기</button></div></form>`);
}
export const runConfirm = (values) => { const fn = onConfirm; onConfirm = null; closeDialog(); fn?.(values); };
export function toast(text, tone = '') {
  if (tone !== 'bad' && !store.online && store.pending.length) text += ' (아직 서버에 저장되지 않음)';
  const el = document.createElement('div'); el.className = `toast ${tone}`; el.textContent = text;
  const box = document.querySelector('#toasts');
  while (box.children.length > 1) box.firstChild.remove(); // 한 번에 두 개까지만
  box.append(el); setTimeout(() => el.remove(), 4500);
}

/* ---------- 예약 ---------- */
export const flow = (b) => {
  if (b.status === 'cancelled') return '';
  const order = ['requested', 'pending', 'confirmed', 'completed'], at = order.indexOf(b.status);
  return html`<ol class="flow" aria-label="예약 진행 상태">${order.map((s, i) => html`<li class="${i <= at ? 'on' : ''}">${BOOKING_STATUS[s].label}</li>`)}</ol>`;
};
export const bookingCard = (b, { user, patient, therapist, showAddress = true } = {}) => {
  const canCancel = ['requested', 'pending', 'confirmed'].includes(b.status);
  return html`<article class="card">
    <div class="row between"><p class="bigline">${relDay(b.date)} ${fmtTime(b.time)}</p>${badge(BOOKING_STATUS[b.status])}</div>
    ${patient ? html`<p><a class="plain" href="#/t/patient/${patient.id}/summary">${patient.name}</a> 님</p>` : ''}
    <p class="muted">${relDay(b.date) !== fmtDay(b.date) ? `${fmtDay(b.date)} · ` : ''}${b.purpose}</p>
    ${showAddress ? html`<p class="row muted" style="flex-wrap:nowrap;gap:.35rem;align-items:flex-start">${icon('pin')}<span>${b.address}${user.role === 'therapist' ? html` <a href="https://map.kakao.com/link/search/${encodeURIComponent(b.address)}" target="_blank" rel="noopener noreferrer">카카오맵에서 보기</a>` : ''}</span></p>` : ''}
    <p class="muted">${therapist ? `${therapist.name} 물리치료사 · ` : ''}의사 지시·처방: ${REFERRAL[b.referral] ?? REFERRAL.unknown}</p>
    ${b.request ? html`<p style="margin-top:.4rem">요청사항: ${b.request}</p>` : ''}
    ${b.reason ? html`<p style="margin-top:.4rem">사유: ${b.reason}</p>` : ''}
    ${flow(b)}
    <div class="row" style="margin-top:.7rem">
      ${user.role === 'therapist' ? html`
        ${['requested', 'pending'].includes(b.status) ? html`<button class="btn" data-act="booking" data-id="${b.id}" data-to="confirmed">예약 승인</button>` : ''}
        ${b.status === 'requested' ? html`<button class="btn line" data-act="booking" data-id="${b.id}" data-to="pending">접수 확인</button>` : ''}
        ${b.status === 'confirmed' ? html`<button class="btn" data-act="booking-complete" data-id="${b.id}">방문 완료</button>` : ''}
        ${canCancel ? html`<button class="btn danger" data-act="booking-cancel" data-id="${b.id}">${b.status === 'confirmed' ? '예약 취소' : '거절'}</button>` : ''}`
      : canCancel ? html`<button class="btn danger" data-act="booking-cancel" data-id="${b.id}">예약 취소</button>` : ''}
    </div>
    <details data-key="log-${b.id}"><summary>처리 내역</summary><ul class="list small">${b.log.map((l) => html`<li>${BOOKING_STATUS[l.status].label} · ${l.by} · ${fmtStamp(l.at)}${l.reason ? ` · ${l.reason}` : ''}</li>`)}</ul></details>
  </article>`;
};

/* ---------- 운동 기록 ---------- */
export const recordRows = (records, limit = 20) => records.length ? html`<ul class="list">${records.slice(0, limit).map((r) => {
  const ex = exerciseById(r.exerciseId);
  return html`<li class="row between"><div style="flex:1;min-width:10rem"><b>${ex.name}${ex.sided && r.side ? ` · ${sideLabel(ex, r.side)}` : ''}</b><br><span class="muted small">${fmtStamp(r.startedAt)}</span></div>
    <span class="num">${r.reps}/${r.targetReps}회${r.peakAngle != null ? ` · ${r.peakAngle}도` : ''}</span>${badge(SOURCES[r.source])}<button class="btn line sm" data-act="record" data-id="${r.id}">자세히</button></li>`;
})}</ul>` : html`<p class="empty">아직 운동 기록이 없습니다.</p>`;

export function recordDetail(r, user) {
  const ex = exerciseById(r.exerciseId), issues = Object.entries(r.issues || {});
  return html`<div class="stack">
    <div class="row">${badge(SOURCES[r.source])}<span class="muted">${fmtStamp(r.startedAt)}</span></div>
    <div class="stats">
      <div class="stat"><b class="num">${r.reps}회</b><span>목표 ${r.targetReps}회</span></div>
      <div class="stat"><b class="num">${fmtDur(r.durationSec)}</b><span>운동 시간</span></div>
      ${r.peakAngle != null ? html`<div class="stat"><b class="num">${r.peakAngle}도</b><span>${JOINT_KO[ex.metric]} 최대 도달 각도 (목표 ${r.targetAngle}도)</span></div>` : ''}
      ${r.pain != null ? html`<div class="stat"><b class="num">${r.pain}/10</b><span>운동 후 통증</span></div>` : ''}
    </div>
    ${r.partialReps ? html`<p>목표까지 닿지 않아 세지 않은 동작이 ${r.partialReps}번 있었습니다.</p>` : ''}
    ${issues.length ? html`<p>자세 안내: ${issues.map(([c, n]) => `${ISSUE_KO[c]} ${n}회`).join(', ')}</p>` : ''}
    ${r.trace?.length > 3 ? html`<div><h3>운동하는 동안의 ${JOINT_KO[ex.metric]} 각도</h3>${traceChart(r)}</div>` : ''}
    ${r.repLog?.length ? html`<details data-key="reps"><summary>회차별 기록</summary><div class="scroll"><table><thead><tr><th>회차</th><th>각도</th><th>걸린 시간</th><th>자세 안내</th></tr></thead><tbody>${r.repLog.map((x) => html`<tr class="num"><td>${x.n}${ex.sideMode === 'alternate' ? ` (${x.side === 'L' ? '왼쪽' : '오른쪽'})` : ''}</td><td>${x.peak}도</td><td>${x.dur}초</td><td>${x.flags.map((c) => ISSUE_KO[c]).join(', ') || '없음'}</td></tr>`)}</tbody></table></div></details>` : ''}
    <p class="muted small">카메라로 계산한 참고용 값이며 의학적 진단이 아닙니다.</p>
    ${user && user.role !== 'guardian' ? html`<button class="btn danger" style="justify-self:start" data-act="record-delete" data-id="${r.id}">이 기록 삭제</button>` : ''}
  </div>`;
}

/* ---------- 분석 화면 (세 사용자 공용) ---------- */
export const ui = { rom: {} }; // 화면에서 고른 그래프 종류
export function analysis(p, records) {
  const w = weekStats(p, records), opts = romOptions(records, p.plan);
  const sel = opts.find((o) => o.key === ui.rom[p.id]) || opts[0];
  const goal = sel && p.plan.find((i) => !i.endDate && i.exerciseId === sel.exerciseId)?.targetAngle;
  return html`<div class="stack">
    <section class="card"><h2>최근 7일</h2><div class="stats" style="margin-bottom:1.1rem">
      <div class="stat"><b class="num">${w.rate == null ? '없음' : `${w.rate}%`}</b><span>수행률 (${w.done}/${w.planned})</span></div>
      <div class="stat"><b class="num">${w.sessions}번</b><span>운동한 횟수</span></div><div class="stat"><b class="num">${w.reps}회</b><span>반복 동작 합계</span></div><div class="stat"><b class="num">${fmtDur(w.sec)}</b><span>운동 시간</span></div></div>
      ${planBlocks(w.days)}<p class="muted small" style="margin-top:.4rem">오늘 남은 운동은 수행률 계산에 넣지 않았습니다.</p></section>
    <section class="card"><h2>AI 기록 분석</h2><div class="stack-s">${analyze(p, records).map((a) => note(a.tone, a.text))}</div><p class="muted small" style="margin-top:.7rem">저장된 기록 ${records.length}건을 정해진 규칙으로 계산했습니다. 치료 효과에 대한 판단은 물리치료사의 평가를 확인하세요.</p></section>
    <div class="cols even">
      <section class="card"><div class="row between head"><h2>관절 각도 변화</h2>${opts.length > 1 ? html`<select data-change="rom" data-pid="${p.id}" aria-label="운동 선택" style="width:auto;max-width:100%">${options(opts.map((o) => [o.key, o.label]), sel.key)}</select>` : ''}</div>${sel ? html`<p class="muted small">${sel.label}, 하루 중 가장 좋은 각도</p>${romChart(romSeries(records, sel.exerciseId, sel.side), goal)}` : html`<p class="empty">카메라로 측정한 각도 기록이 없습니다.</p>`}</section>
      <section class="card"><h2>하루 운동 시간</h2>${minuteBars(w.days)}</section>
    </div></div>`;
}
export const evaluationCard = (e, therapistName, editable) => html`<article class="stack-s">
  <div class="row"><b>${fmtDay(e.date)}</b><span class="muted">${therapistName} 물리치료사</span>${e.editedAt ? html`<span class="muted small">수정됨</span>` : ''}</div>
  <p>${e.summary}</p>
  <dl class="kv"><dt>통증</dt><dd class="num">${e.pain}/10</dd><dt>이동 능력</dt><dd>${e.mobility}</dd>${e.rom ? html`<dt>관절 측정</dt><dd>${e.rom}</dd>` : ''}${e.nextPlan ? html`<dt>다음 계획</dt><dd>${e.nextPlan}</dd>` : ''}</dl>
  ${e.privateNote ? html`<p class="note">${icon('info')}<span>치료사 전용 메모: ${e.privateNote}</span></p>` : ''}
  ${editable ? html`<div class="row"><button class="btn line sm" data-act="eval-edit" data-pid="${e.patientId}" data-id="${e.id}">수정</button><button class="btn danger sm" data-act="eval-delete" data-id="${e.id}">삭제</button></div>` : ''}</article>`;
