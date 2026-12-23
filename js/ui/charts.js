// 그래프. 외부 라이브러리 없이 HTML/SVG로 그리며 화면 폭에 맞춰 늘어난다.
import { html, raw, fmtDay, fmtShort, fmtDur, DOW, dow, today } from '../core/util.js';

/** 하루 = 한 칸, 계획한 운동 1개 = 블록 1개 */
export const planBlocks = (days) => html`
  <div class="units">${days.map((d) => html`
    <div tabindex="0" data-tip="${fmtDay(d.day)}: 계획 ${d.planned}개 중 ${d.done}개 완료" class="${d.day === today() ? 'today-c' : ''}">
      ${d.items.map((i) => html`<i class="${i.done ? 'done' : i.partial ? 'part' : ''}"></i>`)}
      <span class="num">${d.planned ? `${d.done}/${d.planned}` : '쉼'}</span><span>${d.day === today() ? '오늘' : DOW[dow(d.day)]}</span>
    </div>`)}
  </div>
  <p class="legend" style="margin-top:.7rem"><span><i class="f sq"></i>완료</span><span><i class="sq" style="background:linear-gradient(90deg,var(--teal) 50%,#fff 50%)"></i>일부 수행</span><span><i class="sq" style="border-color:#9db9bd"></i>하지 않음</span></p>`;

export function minuteBars(days) {
  const max = Math.max(60, ...days.map((d) => d.sec)), top = days.findIndex((d) => d.sec === Math.max(...days.map((x) => x.sec)));
  return html`<div class="bars">${days.map((d, i) => html`
      <div tabindex="0" data-tip="${fmtDay(d.day)}: ${d.sec ? fmtDur(d.sec) : '기록 없음'}">
        ${d.sec > 0 && (i === top || i === days.length - 1) ? html`<span class="num">${(d.sec / 60).toFixed(1)}분</span>` : ''}
        <i class="${d.sec ? '' : 'zero'}" style="height:${((d.sec / max) * 84).toFixed(1)}%"></i>
      </div>`)}</div>
    <div class="xl">${days.map((d) => html`<span>${d.day === today() ? '오늘' : DOW[dow(d.day)]}</span>`)}</div>`;
}

function frame({ xs, ys, lo, hi, goal, body, xLabels, end }) {
  const Y = (v) => 100 - ((v - lo) / (hi - lo)) * 100;
  const step = (hi - lo) / 3, ticks = [0, 1, 2, 3].map((i) => Math.round(lo + i * step));
  const path = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${Y(ys[i]).toFixed(2)}`).join('');
  return html`<div class="lc">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      ${ticks.map((t) => raw(`<line class="grid" x1="0" x2="100" y1="${Y(t)}" y2="${Y(t)}"/>`))}
      ${goal ? raw(`<line class="goal" x1="0" x2="100" y1="${Y(goal)}" y2="${Y(goal)}"/>`) : ''}
      ${raw(`<path class="path" d="${path}"/>`)}
    </svg>
    ${ticks.map((t) => html`<span class="yl num" style="top:${Y(t)}%">${t}°</span>`)}
    ${xLabels.map((l) => html`<span class="xl1 num" style="left:${l.x}%">${l.text}</span>`)}
    ${body(Y)}
    ${end ? html`<span class="end num" style="left:100%;top:${Y(ys.at(-1))}%">${ys.at(-1)}°</span>` : ''}
  </div>`;
}
const bounds = (vals) => { const a = Math.min(...vals), b = Math.max(...vals), pad = Math.max(5, (b - a) * 0.2); const lo = Math.floor((a - pad) / 5) * 5; return { lo, hi: lo + Math.ceil((Math.ceil((b + pad) / 5) * 5 - lo) / 15) * 15 }; };

/** 날짜별 최대 도달 각도 */
export function romChart(points, goal) {
  if (points.length < 2) return html`<p class="empty">각도 기록이 이틀 이상 쌓이면 변화 그래프가 나타납니다.</p>`;
  const time = points.map((p) => new Date(p.date).getTime()), t0 = time[0], span = time.at(-1) - t0;
  const xs = time.map((t) => ((t - t0) / span) * 100), ys = points.map((p) => p.value);
  const idx = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  return html`${frame({
    xs, ys, goal, end: true, ...bounds(goal ? [...ys, goal] : ys), xLabels: idx.map((i) => ({ x: xs[i], text: fmtShort(points[i].date) })),
    body: (Y) => points.map((p, i) => html`<button type="button" class="pt" style="left:${xs[i]}%;top:${Y(p.value)}%" data-tip="${fmtDay(p.date)}: ${p.value}도" aria-label="${fmtDay(p.date)} ${p.value}도"></button>`),
  })}
  <p class="legend">${goal ? html`<span><i class="dash"></i>목표 ${goal}도</span>` : ''}<span><i class="f"></i>측정한 각도</span></p>
  <details data-key="romtable"><summary>표로 보기</summary><table><thead><tr><th>날짜</th><th>최대 도달 각도</th></tr></thead><tbody>${[...points].reverse().map((p) => html`<tr><td>${fmtDay(p.date)}</td><td class="num">${p.value}도</td></tr>`)}</tbody></table></details>`;
}

/** 한 번의 운동 동안 관절 각도가 어떻게 변했는지 */
export function traceChart(rec) {
  if (!rec.trace?.length || rec.trace.length < 4) return '';
  const end = rec.trace.at(-1)[0] || 1, xs = rec.trace.map(([t]) => (t / end) * 100), ys = rec.trace.map(([, a]) => a);
  return html`${frame({
    xs, ys, goal: rec.targetAngle, ...bounds([...ys, rec.targetAngle]), xLabels: [0, 50, 100].map((x) => ({ x, text: `${Math.round((x / 100) * end)}초` })),
    body: (Y) => rec.repLog.map((r) => html`<button type="button" class="pt tick ${r.flags.length ? 'flag' : ''}" style="left:${Math.min(100, (r.at / end) * 100)}%;top:${Y(ys[xs.findLastIndex((x) => x <= (r.at / end) * 100)] ?? ys[0])}%" data-tip="${r.n}회째: ${r.peak}도, ${r.dur}초" aria-label="${r.n}회째 ${r.peak}도"></button>`),
  })}<p class="legend"><span><i class="dash"></i>목표 ${rec.targetAngle}도</span><span><i class="f" style="background:var(--good);border-color:var(--good)"></i>1회 완료 지점</span>${rec.repLog.some((r) => r.flags.length) ? html`<span><i class="f" style="background:var(--warn);border-color:var(--warn)"></i>자세 안내가 있었던 회차</span>` : ''}</p>`;
}
