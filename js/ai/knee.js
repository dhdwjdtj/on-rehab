// 무릎 움직임 평가: 딥러닝이 찾은 관절 위치 → 떨림 제거 → 각도 계산 → 점수
//
// 모임·벌어짐: 정면에서 본 엉덩이-발목 선에서 무릎이 안팎으로 벗어난 각도(영상 좌표)
// 굽힘·폄    : 엉덩이-무릎-발목의 3차원 각도. 곧게 편 상태가 0도이고 굽힐수록 커진다.

/* 채점 기준. 연습용으로 정한 값이며 의학적으로 검증된 기준이 아니다. 숫자를 바꾸면 점수와 화면 설명이 함께 바뀐다. */
export const KNEE_RULES = {
  align: { full: 4, zero: 16, judge: 6 }, // 벗어남이 full도 이하면 만점, zero도 이상이면 0점, judge도를 넘으면 모임/벌어짐으로 표시
  extend: { full: 10, zero: 40 },         // 폈을 때 남은 굽힘이 full도 이하면 만점, zero도 이상이면 0점
  bendTarget: 60,                         // 굽힘 목표의 처음 값(화면에서 바꿀 수 있다)
  weight: { align: 50, bend: 25, extend: 25 },
  frontal: 35,                            // 골반이 이보다 많이 돌아가 있으면 모임/벌어짐을 판정하지 않는다
};
const LEG = { L: { hip: 23, knee: 25, ankle: 27 }, R: { hip: 24, knee: 26, ankle: 28 } };
const DEG = 180 / Math.PI, VISIBLE = 0.55, TURN = 12, MIN_REP = 20;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const falloff = (v, { full, zero }) => 100 * clamp((zero - v) / (zero - full), 0, 1);
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** 1유로 필터: 멈춰 있을 때는 떨림을 줄이고 빨리 움직일 때는 늦어지지 않는다. */
class OneEuro {
  constructor(min = 1.5, beta = 0.05) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; }
  push(v, dt) {
    if (this.x === null || dt > 0.5) { this.x = v; this.dx = 0; return v; }
    const a = (c) => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    this.dx += a(1) * ((v - this.x) / dt - this.dx);
    this.x += a(this.min + this.beta * Math.abs(this.dx)) * (v - this.x);
    return this.x;
  }
}

/** 굽힘 각도: 폄 0도 */
export function flexion(h, k, a) {
  const u = [h.x - k.x, h.y - k.y, h.z - k.z], v = [a.x - k.x, a.y - k.y, a.z - k.z];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return 180 - Math.acos(clamp(dot / (Math.hypot(...u) * Math.hypot(...v) || 1), -1, 1)) * DEG;
}

/** 모임(+)·벌어짐(-) 각도. scale은 1m가 영상에서 차지하는 길이로, 쪼그려 앉아 다리가 짧아 보여도 값이 부풀지 않게 한다. */
export function deviation(img, world, side, aspect, scale) {
  const L = LEG[side], other = LEG[side === 'L' ? 'R' : 'L'], P = (i) => ({ x: img[i].x * aspect, y: img[i].y });
  const h = P(L.hip), k = P(L.knee), a = P(L.ankle), inward = Math.sign(P(other.hip).x - h.x);
  const span = a.y - h.y; if (span <= 0) return null; // 발목이 엉덩이보다 위에 있으면 재지 않는다
  const off = (k.x - (h.x + (a.x - h.x) * clamp((k.y - h.y) / span, 0, 1))) * inward / scale;
  const len = (p, q) => Math.hypot(world[p].x - world[q].x, world[p].y - world[q].y, world[p].z - world[q].z) || 1;
  return (Math.asin(clamp(off / len(L.hip, L.knee), -1, 1)) + Math.asin(clamp(off / len(L.knee, L.ankle), -1, 1))) * DEG;
}
function imageScale(img, world, aspect) {
  const ids = Object.values(LEG).flatMap((l) => Object.values(l));
  const spread = (pts) => { const x = avg(pts.map((p) => p.x)), y = avg(pts.map((p) => p.y)); return Math.sqrt(avg(pts.map((p) => (p.x - x) ** 2 + (p.y - y) ** 2))); };
  return spread(ids.map((i) => ({ x: img[i].x * aspect, y: img[i].y }))) / (spread(ids.map((i) => world[i])) || 1);
}

/** 한쪽 다리의 굽힘·폄을 따라가며 한 번 굽혔다 편 것을 센다. */
class Leg {
  constructor() { this.fFlex = new OneEuro(); this.fDev = new OneEuro(1); this.dir = 0; this.low = Infinity; this.high = -Infinity; this.reps = 0; this.bend = null; this.extend = null; this.counted = true; this.base = 0; this.move = 'still'; this.ref = null; }
  push(flex, t, dt) {
    const f = this.flex = this.fFlex.push(flex, dt);
    if (!this.ref || t - this.ref.t > 250) { const v = this.ref ? (f - this.ref.f) / ((t - this.ref.t) / 1000) : 0; this.move = v > 12 ? 'bend' : v < -12 ? 'extend' : 'still'; this.ref = { f, t }; }
    this.low = Math.min(this.low, f); this.high = Math.max(this.high, f);
    if (this.dir <= 0 && f > this.low + TURN) { this.dir = 1; this.base = this.low; this.high = f; }      // 굽히기 시작
    else if (this.dir >= 0 && f < this.high - TURN) { this.dir = -1; this.bend = this.high; this.low = f; this.counted = false; } // 펴기 시작: 굽힌 정도가 정해진다
    if (this.dir === -1) {
      if (!this.counted && this.bend - f >= Math.max(MIN_REP, 0.6 * (this.bend - this.base))) { this.counted = true; this.reps++; this.extend = f; return true; }
      if (this.counted) this.extend = Math.min(this.extend, f);
    }
    return false;
  }
}

export class KneeTracker {
  constructor({ bendTarget = KNEE_RULES.bendTarget } = {}) { this.bendTarget = bendTarget; this.legs = { L: new Leg(), R: new Leg() }; this.last = null; this.front = false; this.alignNow = null; this.sum = { align: 0, time: 0, in: 0, out: 0 }; }

  /** img: 영상 좌표 33개, world: 미터 단위 3차원 좌표 33개, t: ms, aspect: 가로/세로 */
  push(img, world, t, aspect) {
    const dt = this.last === null ? 1 / 30 : clamp((t - this.last) / 1000, 0.001, 1); this.last = t;
    const seen = (s) => !!img && !!world && Object.values(LEG[s]).every((i) => (img[i].visibility ?? 1) >= VISIBLE);
    const sides = ['L', 'R'].filter(seen), out = { visible: sides.length > 0, front: false, legs: { L: null, R: null }, repDone: false };
    if (sides.length === 2) {
      const yaw = Math.atan2(Math.abs(world[23].z - world[24].z), Math.abs(world[23].x - world[24].x)) * DEG;
      this.front = yaw < KNEE_RULES.frontal + (this.front ? 5 : -5); out.front = this.front;
    } else this.front = false;
    const scale = out.front ? imageScale(img, world, aspect) : 0;
    for (const s of sides) {
      const leg = this.legs[s], L = LEG[s];
      if (leg.push(flexion(world[L.hip], world[L.knee], world[L.ankle]), t, dt)) out.repDone = true;
      let dev = out.front ? deviation(img, world, s, aspect, scale) : null;
      if (dev !== null) dev = leg.fDev.push(dev, dt);
      const j = KNEE_RULES.align.judge;
      out.legs[s] = { flex: leg.flex, move: leg.move, dev, state: dev === null ? null : dev > j ? 'in' : dev < -j ? 'out' : 'ok', reps: leg.reps };
    }
    const devs = sides.map((s) => out.legs[s].dev).filter((d) => d !== null);
    if (devs.length) {
      const now = avg(devs.map((d) => falloff(Math.abs(d), KNEE_RULES.align)));
      this.alignNow = this.alignNow === null ? now : this.alignNow + (1 - Math.exp(-dt / 0.4)) * (now - this.alignNow);
      this.sum.align += now * dt; this.sum.time += dt;
      if (devs.some((d) => d > KNEE_RULES.align.judge)) this.sum.in += dt;
      if (devs.some((d) => d < -KNEE_RULES.align.judge)) this.sum.out += dt;
    } else this.alignNow = null;
    return Object.assign(out, this.score(out.visible ? this.alignNow : null), { reps: this.reps, feedback: this.feedback(out) });
  }
  get reps() { return Math.max(this.legs.L.reps, this.legs.R.reps); }

  /** 잰 항목만으로 점수를 낸다. 하나도 재지 못했으면 null이다. */
  score(align) {
    const legs = Object.values(this.legs), part = (k, f) => avg(legs.filter((l) => l[k] !== null).map((l) => f(l[k])));
    const parts = { align, bend: part('bend', (v) => 100 * clamp(v / this.bendTarget, 0, 1)), extend: part('extend', (v) => falloff(v, KNEE_RULES.extend)) };
    const have = Object.entries(parts).filter(([, v]) => v !== null), w = have.reduce((n, [k]) => n + KNEE_RULES.weight[k], 0);
    return { parts, total: w ? have.reduce((n, [k, v]) => n + v * KNEE_RULES.weight[k], 0) / w : null };
  }
  feedback({ visible, front, legs }) {
    if (!visible) return { level: 'info', code: 'lost', text: '엉덩이부터 발목까지 화면에 보이게 서 주세요.' };
    if (!front) return { level: 'info', code: 'turn', text: '무릎의 모임과 벌어짐을 보려면 두 다리가 다 보이게 정면으로 서 주세요.' };
    const which = (st) => { const s = ['L', 'R'].filter((k) => legs[k]?.state === st); return s.length === 2 ? '두 무릎이' : s[0] === 'L' ? '왼쪽 무릎이' : s[0] === 'R' ? '오른쪽 무릎이' : null; };
    const i = which('in'), o = which('out');
    const worst = (st) => Math.max(0, ...Object.values(legs).filter((l) => l?.state === st).map((l) => Math.abs(l.dev)));
    if (i && worst('in') >= worst('out')) return { level: 'warn', code: `in${i}`, text: `${i} 안쪽으로 모였어요. 발끝 방향으로 맞춰 주세요.` };
    if (o) return { level: 'warn', code: `out${o}`, text: `${o} 바깥쪽으로 벌어졌어요. 발끝 방향으로 맞춰 주세요.` };
    const L = Object.values(this.legs), bend = avg(L.filter((l) => l.bend !== null).map((l) => l.bend)), ext = avg(L.filter((l) => l.extend !== null).map((l) => l.extend));
    if (bend === null) return { level: 'good', code: 'start', text: '무릎이 바른 방향이에요. 천천히 굽혔다 펴 보세요.' };
    if (bend < this.bendTarget - 5) return { level: 'info', code: 'deeper', text: '방향은 좋아요. 아프지 않은 만큼만 조금 더 굽혀 보세요.' };
    if (ext !== null && ext > KNEE_RULES.extend.full + 10) return { level: 'info', code: 'straighten', text: '방향은 좋아요. 펼 때 조금 더 펴 보세요.' };
    return { level: 'good', code: 'good', text: '좋아요. 이대로 천천히 이어 가세요.' };
  }
  /** 끝낼 때의 결과. 모임·벌어짐은 측정 시간 전체의 평균으로 낸다. */
  result() {
    const { align, time } = this.sum;
    return { ...this.score(time > 0.5 ? align / time : null), reps: this.reps, time, inPct: time ? 100 * this.sum.in / time : null, outPct: time ? 100 * this.sum.out / time : null, legs: Object.fromEntries(Object.entries(this.legs).map(([s, l]) => [s, { bend: l.bend, extend: l.extend, reps: l.reps }])) };
  }
}
export const KNEE_LM = LEG;
