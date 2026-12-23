// 관절 좌표로 사람 그림을 그린다.
// figure(): 운동 방법 안내용 SVG,  drawSkeleton(): 카메라 화면 위 관절 표시
import { raw } from '../core/util.js';
import { LM, BONES, JOINTS, ANGLE_POINTS, angleAt, visible } from '../ai/geometry.js';
import { exerciseById } from '../ai/exercises.js';
import { simulatePose, cycleProgress } from '../ai/simulator.js';

const ASPECT = 4 / 3;
const CHAIR = { 'knee-ext': [[40, 66.5, 68, 66.5], [42, 66.5, 42, 86], [66, 66.5, 66, 86], [41, 66.5, 38, 38]], 'sit-stand': [[36, 70, 58, 70], [38, 70, 38, 91], [56, 70, 56, 91], [37, 70, 34, 42]], march: [[92, 58, 110, 58], [94, 58, 94, 94], [108, 40, 108, 94]] };

function figureInner(id, side, k) {
  const ex = exerciseById(id), lm = simulatePose(id, k, { side, aspect: ASPECT });
  const P = (i) => ({ x: lm[i].x * ASPECT * 100, y: lm[i].y * 100 });
  const near = LM[side], far = LM[side === 'R' ? 'L' : 'R'];
  const line = (a, b, c, w) => { const p = P(a), q = P(b); return `<line class="${c}" stroke-width="${w}" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>`; };
  const body = (s, c) => {
    const mv = (joint) => (c === 'near' && (joint === 'arm' ? /shoulder|elbow/.test(ex.metric) : /knee|hip/.test(ex.metric)) ? 'mv' : c);
    return line(s.hip, s.knee, mv('leg'), 7) + line(s.knee, s.ankle, mv('leg'), 6) + line(s.ankle, s.toe, mv('leg'), 4.5)
      + line(s.shoulder, s.hip, c, 9) + line(s.shoulder, s.elbow, mv('arm'), 5) + line(s.elbow, s.wrist, mv('arm'), 4.5);
  };
  const flip = side === 'L' && ex.view === 'side';
  const chair = (CHAIR[id] || []).map(([a, b, c, d]) => `<line class="chair" stroke-width="2.6" x1="${flip ? 133.3 - a : a}" y1="${b}" x2="${flip ? 133.3 - c : c}" y2="${d}"/>`).join('');
  const [a, b, c] = ANGLE_POINTS[ex.metric].map((j) => P(near[j]));
  const t1 = Math.atan2(a.y - b.y, a.x - b.x); let d = Math.atan2(c.y - b.y, c.x - b.x) - t1;
  while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  const r = 11, e = (t, q) => `${(b.x + Math.cos(t) * q).toFixed(1)} ${(b.y + Math.sin(t) * q).toFixed(1)}`;
  const [tx, ty] = e(t1 + d / 2, 20).split(' ');
  const h = P(LM.L.ear), floor = id === 'knee-ext' ? 87 : id === 'sit-stand' ? 92 : 95;
  return `<line class="floor" stroke-width="1.4" x1="20" x2="113" y1="${floor}" y2="${floor}"/>${body(far, 'far')}${chair}${body(near, 'near')}<circle class="head" cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="6.6"/><path class="arc" d="M${e(t1, r)}A${r} ${r} 0 0 ${d > 0 ? 1 : 0} ${e(t1 + d, r)}"/><text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="middle">${Math.round(angleAt(a, b, c))}°</text>`;
}

export function figure(id, side = 'R', { live = false, k = 0.92 } = {}) {
  const ex = exerciseById(id);
  return raw(`<svg class="fig" viewBox="22 4 90 94" role="img" aria-label="${ex.name} 동작 그림"${live ? ` data-fig="${id}" data-side="${side || 'R'}"` : ''}>${figureInner(id, side || 'R', k)}</svg>`);
}
/** data-fig가 붙은 그림을 천천히 움직인다. 동작 줄이기 설정이면 멈춘 그림을 유지한다. */
export function animateFigures(root) {
  const figs = [...root.querySelectorAll('[data-fig]')];
  if (!figs.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  let id, last = 0; const t0 = performance.now();
  const tick = (t) => {
    id = requestAnimationFrame(tick);
    if (t - last < 33) return; last = t;
    for (const f of figs) f.innerHTML = figureInner(f.dataset.fig, f.dataset.side, cycleProgress(t - t0 + 700));
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

/** 캔버스에 관절·뼈대·측정 각도를 그린다. mirror면 좌우를 뒤집는다. */
export function drawSkeleton(ctx, lm, { w, h, mirror, metric, sides = [], reached }) {
  const X = (p) => (mirror ? 1 - p.x : p.x) * w, Y = (p) => p.y * h, u = Math.min(w, h) / 100;
  const hot = new Set(sides.flatMap((s) => ANGLE_POINTS[metric].map((j) => LM[s][j])));
  const color = reached ? '#7ee2a8' : '#ffc766';
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    if (!visible(lm[a]) || !visible(lm[b])) continue;
    const on = hot.has(a) && hot.has(b);
    for (const [width, style] of [[on ? 2.2 : 1.5, 'rgba(6,30,38,.6)'], [on ? 1.4 : 0.8, on ? color : '#e6f7f5']]) {
      ctx.lineWidth = width * u; ctx.strokeStyle = style; ctx.beginPath(); ctx.moveTo(X(lm[a]), Y(lm[a])); ctx.lineTo(X(lm[b]), Y(lm[b])); ctx.stroke();
    }
  }
  for (const i of JOINTS) {
    if (!visible(lm[i])) continue;
    ctx.beginPath(); ctx.arc(X(lm[i]), Y(lm[i]), (hot.has(i) ? 1.7 : 1.1) * u, 0, 7);
    ctx.fillStyle = hot.has(i) ? color : '#0fa39c'; ctx.fill(); ctx.lineWidth = 0.4 * u; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  for (const s of sides) {
    const [a, b, c] = ANGLE_POINTS[metric].map((j) => lm[LM[s][j]]);
    if (![a, b, c].every(visible)) continue;
    const A = { x: X(a), y: Y(a) }, B = { x: X(b), y: Y(b) }, C = { x: X(c), y: Y(c) };
    const t1 = Math.atan2(A.y - B.y, A.x - B.x); let d = Math.atan2(C.y - B.y, C.x - B.x) - t1;
    while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    ctx.beginPath(); ctx.arc(B.x, B.y, 7 * u, t1, t1 + d, d < 0); ctx.lineWidth = 0.9 * u; ctx.strokeStyle = color; ctx.stroke();
    const tx = B.x + Math.cos(t1 + d / 2) * 14 * u, ty = B.y + Math.sin(t1 + d / 2) * 14 * u;
    ctx.font = `800 ${6 * u}px 'Pretendard Variable', 'Malgun Gothic', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = `${Math.round(angleAt(A, B, C))}°`;
    ctx.lineWidth = 1.4 * u; ctx.strokeStyle = 'rgba(6,30,38,.8)'; ctx.strokeText(label, tx, ty); ctx.fillStyle = '#fff'; ctx.fillText(label, tx, ty);
  }
}
