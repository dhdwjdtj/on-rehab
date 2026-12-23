// 운동 분석 엔진: 관절 좌표를 프레임마다 받아 횟수·자세 피드백·동작 종류를 계산한다.
// 화면(DOM)과 카메라에 의존하지 않으므로 tests/에서 그대로 검증할 수 있다.
import { features, AngleFilter, JOINT_KO } from './geometry.js';
import { clamp } from '../core/util.js';

const LOW = 0.2;        // 시작 자세로 돌아왔다고 보는 진행률
const MOVE = 0.35;      // 움직이기 시작했다고 보는 진행률
const CONFIRM_MS = 100; // 목표 각도를 이만큼 유지해야 도달로 인정(순간 오인식 방지)
const MIN_REP_MS = 700; // 이보다 빠른 왕복은 오인식으로 보고 세지 않음
const READY_MS = 1000;  // 시작 자세를 유지해야 하는 시간

/** 시작 자세 → 목표 도달 → 시작 자세 복귀를 1회로 세는 상태 기계 */
export class RepCounter {
  constructor({ rest, target, holdMs = 0, strictGate = false }) {
    Object.assign(this, { rest, target, holdMs, strictGate });
    this.reset();
  }
  reset() { this.state = 'idle'; this.begin(); }
  begin() { this.start = null; this.maxP = 0; this.peak = null; this.topSince = null; this.reached = false; this.hold = 0; this.bad = {}; this.gateFail = 0; }
  progress(angle) { return (angle - this.rest) / (this.target - this.rest); }

  /** violations: 이번 프레임에서 기준을 벗어난 항목 코드 목록 */
  push(angle, t, { gateOk = true, violations = [] } = {}) {
    const p = this.progress(angle);
    const dt = this.t ? Math.min(200, t - this.t) : 0;
    this.t = t; this.p = p;
    if (this.state === 'idle') { if (p <= LOW) this.state = 'armed'; return null; }
    if (this.state === 'armed') {
      if (p <= MOVE) return null;
      this.begin(); this.state = 'moving'; this.start = t; this.peak = angle;
    }
    // moving
    if (p > this.maxP) { this.maxP = p; this.peak = angle; }
    violations.forEach((c) => { this.bad[c] = (this.bad[c] || 0) + dt; });
    let event = null;
    if (p >= 1) {
      this.topSince ??= t;
      if (!gateOk) this.gateFail += dt;
      if (!this.reached && gateOk && t - this.topSince >= CONFIRM_MS) { this.reached = true; event = { type: 'reached' }; }
    } else this.topSince = null;
    if (p >= 0.92 && this.reached) {
      const before = this.hold; this.hold += dt;
      if (this.holdMs && before < this.holdMs && this.hold >= this.holdMs) event = { type: 'held' };
    }
    if (p <= LOW) {
      const dur = t - this.start;
      this.state = 'armed';
      const base = { peak: Math.round(this.peak), dur };
      const blocked = this.strictGate && this.gateFail > 200; // 예: 앉아서 하는 운동 중에 일어섬
      if (this.reached && dur >= MIN_REP_MS && !blocked) {
        const flags = Object.keys(this.bad).filter((c) => this.bad[c] > Math.min(600, dur * 0.3));
        if (this.holdMs && this.hold < this.holdMs * 0.8) flags.push('hold');
        else if (dur < 1500) flags.push('fast');
        event = { type: 'rep', ...base, flags };
      } else if (blocked) event = { type: 'partial', why: 'gate', ...base };
      else if (this.reached) event = { type: 'partial', why: 'fast', ...base };
      else if (this.maxP >= 0.5) event = { type: 'partial', why: this.gateFail ? 'gate' : 'range', ...base };
    }
    return event;
  }
}

/**
 * 동작 구분기: 최근 4초간 어느 관절이 얼마나 움직였는지로 6가지 운동 중 무엇인지 판별한다.
 * 학습된 분류 모델이 아니라 규칙 기반이다.
 */
export class MotionClassifier {
  constructor(windowMs = 4000) { this.windowMs = windowMs; this.buf = []; }
  push(f, t) {
    this.buf.push({ t, f });
    while (this.buf.length && t - this.buf[0].t > this.windowMs) this.buf.shift();
  }
  detect() {
    if (this.buf.length < 8 || this.buf.at(-1).t - this.buf[0].t < 1200) return null;
    const stat = (get) => {
      const v = this.buf.map(({ f }) => get(f)).filter(Number.isFinite).sort((a, b) => a - b);
      if (v.length < this.buf.length * 0.5) return { range: 0, max: NaN, min: NaN, med: NaN };
      const lo = v[Math.floor(v.length * 0.05)], hi = v[Math.ceil(v.length * 0.95) - 1];
      return { range: hi - lo, max: hi, min: lo, med: v[v.length >> 1] };
    };
    const S = {};
    for (const s of ['L', 'R']) { S[s] = {}; for (const j of ['knee', 'hip', 'shoulder', 'elbow']) S[s][j] = stat((f) => f[s][j]); }
    const top = (j) => (S.L[j].range > S.R[j].range ? S.L[j] : S.R[j]);
    const knee = top('knee'), hip = top('hip'), shoulder = top('shoulder'), elbow = top('elbow');
    const torso = stat((f) => f.torso).med;
    const drop = stat((f) => f.hipY).range / torso; // 골반 높이 변화(몸통 길이 대비)
    if (drop > 0.3 && knee.range > 30 && hip.range > 25) return 'sit-stand';
    const leg = Math.max(knee.range, hip.range), arm = Math.max(shoulder.range, elbow.range);
    if (Math.max(leg, arm) < 28) return 'idle';
    if (arm > leg) {
      if (elbow.range > 45 && shoulder.range < 35) return 'elbow-flex';
      if (shoulder.range >= 28) return stat((f) => f.widthRatio).med > 0.42 ? 'shoulder-abd' : 'shoulder-flex';
      return null;
    }
    if (hip.range >= 20 && hip.max > 150) return 'march';
    if (knee.range >= 28 && !(hip.max > 150)) return 'knee-ext';
    return null;
  }
}

/** 한 번의 운동 세션 전체를 관리한다. push()에 관절 좌표를 넣으면 화면에 필요한 상태를 돌려준다. */
export class SessionAnalyzer {
  constructor(ex, { side = 'R', targetReps = 10, targetAngle = ex.target, holdSec = 0 } = {}) {
    Object.assign(this, { ex, side, targetReps, targetAngle });
    this.keys = ex.sideMode === 'alternate' ? ['L', 'R'] : ex.sideMode === 'visible' ? ['A'] : [side];
    this.tracks = Object.fromEntries(this.keys.map((k) => [k, {
      filter: new AngleFilter(),
      counter: new RepCounter({ rest: ex.rest, target: targetAngle, holdMs: holdSec * 1000, strictGate: ex.gateMode === 'always' }),
    }]));
    this.classifier = new MotionClassifier();
    this.phase = 'ready'; // ready → counting
    this.activeSide = side; this.reps = 0; this.partials = 0; this.cleanReps = 0;
    this.repLog = []; this.trace = []; this.issues = {}; this.since = {};
    this.readySince = null; this.activeMs = 0; this.lastT = null; this.sticky = null; this.lostSince = null; this.detected = null;
  }
  /** 조건이 ms 이상 이어질 때만 true (한두 프레임의 흔들림 무시) */
  sustained(key, cond, t, ms) {
    if (!cond) { delete this.since[key]; return false; }
    this.since[key] ??= t;
    return t - this.since[key] >= ms;
  }
  pause() { this.lastT = null; this.since = {}; Object.values(this.tracks).forEach((k) => { k.counter.t = null; }); }

  push(landmarks, t, aspect) {
    const { ex } = this; const events = [];
    const dt = this.lastT ? Math.min(250, t - this.lastT) : 0; this.lastT = t;
    const f = landmarks ? features(landmarks, aspect) : null;

    if (f && ex.sideMode === 'visible') {
      const other = this.activeSide === 'L' ? 'R' : 'L';
      if (f[other].score > f[this.activeSide].score + 0.15) this.activeSide = other;
    }
    const sideOf = (k) => (k === 'A' ? this.activeSide : k);
    const seen = f && this.keys.some((k) => f[sideOf(k)].vis[ex.metric]);
    if (!seen) {
      this.lostSince ??= t;
      if (t - this.lostSince > 1000) Object.values(this.tracks).forEach((k) => { k.counter.reset(); k.filter.reset(); });
      this.readySince = null;
      const part = ex.metric === 'knee' || ex.metric === 'hip' ? '어깨부터 발목까지' : '골반부터 손까지';
      return this.state({ t, events, visible: false, feedback: { code: 'lost', level: 'warn', text: f ? `${part} 화면에 보이게 조금 뒤로 가 주세요.` : '화면 안으로 들어와 주세요.' } });
    }
    this.lostSince = null;
    if (this.phase === 'counting') this.activeMs += dt;
    this.classifier.push(f, t);
    this.detected = this.classifier.detect();

    // 관절 각도와 횟수
    let shown = null, violated = null;
    for (const k of this.keys) {
      const s = sideOf(k), body = f[s], tr = this.tracks[k];
      if (!body.vis[ex.metric]) continue;
      const angle = tr.filter.push(body[ex.metric], t);
      const bad = ex.checks.filter((c) => c.test(body, f));
      const gateOk = ex.gate ? ex.gate(body, f) : true;
      if (this.phase === 'counting') {
        const ev = tr.counter.push(angle, t, { gateOk, violations: bad.map((c) => c.code) });
        if (ev) events.push({ ...ev, side: s });
      }
      const p = tr.counter.progress(angle);
      if (!shown || p > shown.progress) shown = { side: s, angle, progress: p, reached: tr.counter.reached && tr.counter.state === 'moving', moving: tr.counter.state === 'moving' };
      if (!violated) violated = bad.find((c) => this.sustained(`c:${s}:${c.code}`, true, t, 500)) || null;
      ex.checks.forEach((c) => { if (!bad.includes(c)) delete this.since[`c:${s}:${c.code}`]; });
    }

    if (this.phase === 'ready') {
      if (shown.progress <= LOW + 0.05) this.readySince ??= t; else this.readySince = null;
      if (this.readySince !== null && t - this.readySince >= READY_MS) { this.phase = 'counting'; events.push({ type: 'start' }); }
    } else {
      const last = this.trace.at(-1);
      if (!last || t - last.t >= 150) this.trace.push({ t, a: Math.round(shown.angle), ms: this.activeMs });
    }
    for (const ev of events) this.record(ev, t);

    // 안내 문구: 중요한 것 하나만 보여 준다
    const wrongView = ex.view === 'side' ? f.widthRatio > 0.55 : f.widthRatio < 0.3;
    const mismatch = this.phase === 'counting' && this.detected && this.detected !== 'idle' && this.detected !== ex.id;
    let feedback;
    if (this.sustained('view', wrongView, t, 1500)) feedback = { code: 'view', level: 'warn', text: ex.view === 'side' ? '옆모습이 보이도록 몸을 돌려 주세요.' : '카메라를 정면으로 바라봐 주세요.' };
    else if (this.sustained('mismatch', mismatch, t, 1500)) feedback = { code: 'mismatch', level: 'warn', text: `지금은 '${ex.name}' 운동이에요. 동작을 다시 확인해 주세요.` };
    else if (violated) feedback = { code: violated.code, level: 'warn', text: violated.msg };
    else if (this.sticky && t < this.sticky.until) feedback = this.sticky.fb;
    else if (this.phase === 'ready') feedback = { code: 'ready', level: 'info', text: ex.startMsg };
    else if (shown.reached) feedback = { code: 'down', level: 'good', text: this.holding(shown.side) ? '좋아요. 그대로 멈춰 주세요.' : ex.downMsg };
    else feedback = { code: 'up', level: 'info', text: ex.upMsg };

    return this.state({ t, events, visible: true, feedback, ...shown });
  }
  holding(side) {
    const c = (this.tracks[side] ?? this.tracks.A).counter;
    return c.holdMs > 0 && c.hold < c.holdMs;
  }
  record(ev, t) {
    const say = (level, text) => { this.sticky = { until: t + 2200, fb: { code: ev.type, level, text } }; };
    if (ev.type === 'rep') {
      this.reps++;
      if (!ev.flags.length) this.cleanReps++;
      ev.flags.forEach((c) => { this.issues[c] = (this.issues[c] || 0) + 1; });
      this.repLog.push({ n: this.reps, side: ev.side, peak: ev.peak, dur: Math.round(ev.dur / 100) / 10, flags: ev.flags, ms: this.activeMs });
      if (ev.flags.includes('hold')) say('info', '다음에는 끝에서 조금 더 멈춰 볼까요?');
      else if (ev.flags.includes('fast')) say('info', '조금 더 천천히 해 볼까요?');
    } else if (ev.type === 'partial') {
      this.partials++;
      say('warn', ev.why === 'gate' ? this.ex.gateMsg : ev.why === 'fast' ? '너무 빨라요. 천천히 움직여 주세요.' : this.ex.partialMsg);
    }
  }
  state(extra) {
    return { phase: this.phase, reps: this.reps, partials: this.partials, targetReps: this.targetReps, detected: this.detected, activeSec: this.activeMs / 1000, jointName: JOINT_KO[this.ex.metric], ...extra };
  }
  /** 저장용 결과. 실제로 측정된 값만 담고, 측정되지 않은 값은 null로 둔다. */
  result() {
    const peaks = this.repLog.map((r) => r.peak), flex = this.ex.target < this.ex.rest;
    const angles = this.trace.map((x) => x.a);
    let tr = this.trace.map((x) => [Math.round(x.ms / 100) / 10, x.a]);
    while (tr.length > 300) tr = tr.filter((_, i) => i % 2 === 0);
    return {
      exerciseId: this.ex.id, side: this.ex.sided ? this.side : null,
      durationSec: Math.round(this.activeMs / 1000), reps: this.reps, partialReps: this.partials, cleanReps: this.cleanReps,
      targetReps: this.targetReps, targetAngle: this.targetAngle,
      peakAngle: peaks.length ? (flex ? Math.min(...peaks) : Math.max(...peaks)) : null,
      restAngle: peaks.length ? (flex ? Math.max(...angles) : Math.min(...angles)) : null,
      issues: this.issues, repLog: this.repLog.map(({ ms, ...r }) => ({ ...r, at: Math.round(ms / 100) / 10 })), trace: tr,
    };
  }
}
export const progressPct = (p) => clamp(Math.round((p || 0) * 100), 0, 100);
