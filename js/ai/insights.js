// 누적 기록 분석과 운동 추천(규칙 기반).
// 저장된 기록에서 계산한 값만 문장으로 만들고, 기록이 모자라면 모자라다고 말한다.
import { today, addDays, dayRange, dow, diffDays, mean, fmtDur, josa } from '../core/util.js';
import { EXERCISES, exerciseById, isFlexion, sideLabel, ISSUE_KO } from './exercises.js';
import { JOINT_KO } from './geometry.js';
import { CATEGORIES } from '../config.js';

/** 각도가 측정된 기록만 (직접 입력한 기록은 각도가 없다) */
export const measured = (records) => records.filter((r) => Number.isFinite(r.peakAngle));

export const planOn = (p, day) =>
  p.plan.filter((i) => i.startDate <= day && (!i.endDate || day < i.endDate) && i.days.includes(dow(day)));

/** 하루치 계획 대비 수행 상태 */
export function dayStatus(p, records, day) {
  const recs = records.filter((r) => r.date === day);
  const items = planOn(p, day).map((item) => {
    const mine = recs.filter((r) => r.exerciseId === item.exerciseId && (!r.side || r.side === item.side));
    const reps = mine.reduce((s, r) => s + r.reps, 0), target = item.reps * item.sets;
    return { item, ex: exerciseById(item.exerciseId), reps, target, done: reps >= target, partial: reps > 0 && reps < target };
  });
  return { day, items, planned: items.length, done: items.filter((i) => i.done).length, reps: recs.reduce((s, r) => s + r.reps, 0), sec: recs.reduce((s, r) => s + r.durationSec, 0), count: recs.length };
}

export function weekStats(p, records, end = today(), n = 7) {
  const days = dayRange(end, n).map((d) => dayStatus(p, records, d));
  const sum = (k) => days.reduce((s, d) => s + d[k], 0);
  // 오늘 아직 하지 않은 운동은 '안 한 것'이 아니라 '남은 것'이므로 수행률 계산에서 뺀다.
  const planned = days.reduce((s, d) => s + (d.day === today() ? d.done : d.planned), 0), done = sum('done');
  return { days, planned, done, rate: planned ? Math.round((done / planned) * 100) : null, reps: sum('reps'), sec: sum('sec'), sessions: sum('count') };
}

/** 운동별 최대 도달 각도 변화. 하루에 여러 번 했으면 그날의 가장 좋은 값을 쓴다. */
export function romSeries(records, exerciseId, side) {
  const ex = exerciseById(exerciseId), best = new Map();
  for (const r of measured(records)) {
    if (r.exerciseId !== exerciseId || (ex.sided && r.side !== side)) continue;
    const cur = best.get(r.date);
    if (!cur || (isFlexion(ex) ? r.peakAngle < cur.value : r.peakAngle > cur.value)) best.set(r.date, { date: r.date, value: r.peakAngle });
  }
  return [...best.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}
/** 기록이 있는 운동·방향 조합 */
export function romOptions(records, plan = []) {
  const seen = new Map();
  for (const r of measured(records)) {
    const ex = exerciseById(r.exerciseId);
    seen.set(`${r.exerciseId}:${ex.sided ? r.side : ''}`, { exerciseId: r.exerciseId, side: r.side, label: `${ex.name}${ex.sided ? ` (${sideLabel(ex, r.side)})` : ''}` });
  }
  const rank = (o) => { const i = plan.findIndex((x) => !x.endDate && x.exerciseId === o.exerciseId); return i < 0 ? 99 : i; };
  return [...seen.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => rank(a) - rank(b));
}

/** 쉬운 문장으로 된 분석 결과: [{ tone, text }] */
export function analyze(p, records) {
  const out = [], recs = records;
  if (!recs.length) return [{ tone: 'info', text: '아직 운동 기록이 없습니다. 운동을 마치면 이곳에 분석 결과가 나타납니다.' }];
  const cur = weekStats(p, records), prev = weekStats(p, records, addDays(today(), -7));

  if (cur.planned) out.push({ tone: cur.rate >= 70 ? 'good' : cur.rate >= 40 ? 'info' : 'warn', text: `최근 7일 동안 계획한 운동 ${cur.planned}개 가운데 ${cur.done}개를 마쳤습니다. 수행률은 ${cur.rate}%입니다.` });
  if (cur.planned && prev.sessions && prev.planned) {
    const d = cur.rate - prev.rate;
    out.push({ tone: d >= 5 ? 'good' : d <= -5 ? 'warn' : 'info', text: Math.abs(d) < 5 ? `그 전 7일(${prev.rate}%)과 수행률이 비슷합니다.` : `그 전 7일(${prev.rate}%)보다 수행률이 ${Math.abs(d)}%p ${d > 0 ? '높아졌습니다' : '낮아졌습니다'}.` });
  }
  if (cur.sec && prev.sec) out.push({ tone: 'info', text: `운동 시간은 최근 7일 ${fmtDur(cur.sec)}, 그 전 7일 ${fmtDur(prev.sec)}입니다.` });

  for (const o of romOptions(records, p.plan)) {
    const s = romSeries(records, o.exerciseId, o.side), ex = exerciseById(o.exerciseId), joint = JOINT_KO[ex.metric];
    if (s.length < 4) { out.push({ tone: 'info', text: `${o.label}: 각도 기록이 ${s.length}일치뿐이라 아직 변화를 비교하기 어렵습니다.` }); continue; }
    const n = Math.min(3, Math.floor(s.length / 2));
    const a = Math.round(mean(s.slice(0, n).map((x) => x.value))), b = Math.round(mean(s.slice(-n).map((x) => x.value)));
    const gain = isFlexion(ex) ? a - b : b - a;
    out.push(Math.abs(gain) < 5
      ? { tone: 'info', text: `${o.label}: ${joint} 각도가 처음 ${n}일 평균 ${a}도, 최근 ${n}일 평균 ${b}도로 큰 차이가 없습니다.` }
      : { tone: gain > 0 ? 'good' : 'warn', text: `${o.label}: ${joint} 각도가 처음 ${n}일 평균 ${a}도에서 최근 ${n}일 평균 ${b}도로 ${gain > 0 ? '목표 방향으로 ' : '목표와 반대 방향으로 '}${Math.abs(gain)}도 달라졌습니다.` });
  }

  const tally = {};
  recs.filter((r) => r.date > addDays(today(), -7)).forEach((r) => Object.entries(r.issues || {}).forEach(([c, n]) => { tally[c] = (tally[c] || 0) + n; }));
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  if (top) out.push({ tone: 'info', text: `최근 7일 동안 가장 많이 나온 자세 안내는 '${ISSUE_KO[top[0]]}'이며 ${top[1]}회입니다.` });
  return out;
}

/** 보호자·치료사가 확인할 일: [{ tone, text }] */
export function alertsFor(p, records, visit) {
  const out = [], recs = records, y = addDays(today(), -1);
  const pain = recs.filter((r) => r.pain >= 7 && diffDays(today(), r.date) <= 2).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0];
  if (pain) out.push({ tone: 'bad', text: `${exerciseById(pain.exerciseId).name} 후 심한 통증(${pain.pain}/10)을 표시했습니다.` });
  const lastDay = recs.map((r) => r.date).sort().at(-1);
  if (p.plan.some((i) => !i.endDate)) {
    if (lastDay && diffDays(today(), lastDay) >= 3) out.push({ tone: 'bad', text: `${diffDays(today(), lastDay)}일 동안 운동 기록이 없습니다.` });
    else {
      const s = dayStatus(p, records, y);
      if (s.planned && !s.count) out.push({ tone: 'warn', text: `어제 계획한 운동 ${s.planned}개를 하지 않았습니다.` });
    }
    const t = dayStatus(p, records, today());
    if (new Date().getHours() >= 18 && t.planned && t.done < t.planned) out.push({ tone: 'warn', text: `오늘 운동 ${t.planned - t.done}개가 남았습니다.` });
  }
  if (visit && ['requested', 'pending'].includes(visit.status) && diffDays(visit.date, today()) <= 2) out.push({ tone: 'warn', text: '방문일이 다가오는데 예약이 아직 확정되지 않았습니다.' });
  return out;
}

/** 환자용 추천: 치료사가 승인한 계획 안에서만 순서와 이유를 정한다. */
export function recommendToday(p, records) {
  const t = dayStatus(p, records, today());
  const recs = records;
  const list = t.items.filter((i) => !i.done).map((i) => {
    const goal = p.goals.find((g) => g.category === i.ex.category);
    const mine = recs.filter((r) => r.exerciseId === i.item.exerciseId).sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
    const missed = dayRange(addDays(today(), -1), 6).filter((d) => dayStatus(p, records, d).items.some((x) => x.item.exerciseId === i.item.exerciseId && !x.reps)).length;
    let score = goal ? 3 : 0; let reason;
    if (mine[0]?.pain >= 7) { score -= 10; reason = '지난번에 통증이 심했어요. 물리치료사와 상의한 뒤 하세요.'; }
    else if (i.partial) { score += 4; reason = `${i.reps}회까지 하셨어요. ${i.target - i.reps}회만 더 하면 됩니다.`; }
    else if (missed >= 2) { score += 2 + missed; reason = `지난 6일 중 ${missed}일을 쉬어서 먼저 권해 드려요.`; }
    else if (goal) reason = `'${CATEGORIES[goal.category]}' 목표에 맞는 운동이에요.`;
    else reason = '물리치료사가 계획한 운동이에요.';
    return { ...i, score, reason, caution: mine[0]?.pain >= 7 };
  });
  return list.sort((a, b) => b.score - a.score);
}

/** 치료사용 제안: 계획에 없는 후보를 보여 줄 뿐, 치료사가 승인해야 계획에 들어간다. */
export function suggestForTherapist(p, records) {
  const active = new Set(p.plan.filter((i) => !i.endDate).map((i) => i.exerciseId)), out = [];
  for (const g of p.goals) for (const ex of EXERCISES) {
    if (ex.category === g.category && !active.has(ex.id) && !out.some((o) => o.ex === ex)) out.push({ ex, reason: `목표 '${g.text}'${josa(g.text, '과', '와').slice(g.text.length)} 같은 영역(${CATEGORIES[g.category]})의 운동입니다.` });
  }
  for (const i of p.plan.filter((x) => !x.endDate)) {
    const ex = exerciseById(i.exerciseId), last = romSeries(records, i.exerciseId, i.side).slice(-3);
    if (last.length === 3 && last.every((x) => (isFlexion(ex) ? x.value <= i.targetAngle : x.value >= i.targetAngle)))
      out.push({ ex, item: i, reason: `최근 3일 모두 목표 각도(${i.targetAngle}도)에 도달했습니다. 목표를 조정할지 검토해 보세요.` });
  }
  return out;
}
