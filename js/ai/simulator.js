// 가상 관절 생성기.
// 용도 1) 운동 방법을 보여 주는 안내 그림  2) 카메라가 없을 때의 시뮬레이션 모드  3) 분석 엔진 자동 검사
const rad = (d) => (d * Math.PI) / 180;
const lerp = (a, b, k) => a + (b - a) * k;
const L = { torso: 0.27, thigh: 0.21, shank: 0.21, upper: 0.15, fore: 0.14 };
/** 0=아래, 90=앞(오른쪽), 180=위 방향으로 len만큼 이동 */
const go = (p, d, len) => ({ x: p.x + Math.sin(rad(d)) * len, y: p.y + Math.cos(rad(d)) * len });

/**
 * @param id 운동, @param k 동작 진행도 0(시작)~1(목표)
 * @param o.side 움직이는 쪽, o.lean 추가 몸통 기울기, o.aspect 화면비
 * @returns MediaPipe와 같은 형식의 33개 관절(정규화 좌표)
 */
export function simulatePose(id, k, { side = 'R', lean = 0, aspect = 4 / 3, noise = 0 } = {}) {
  const front = id === 'shoulder-abd';
  const cx = aspect / 2;
  // 움직이는 쪽(n)과 반대쪽(o)의 팔다리 방향
  let trunk = lean, hip, nT, nS, oT, oS, nA = [6, 8], oA = [4, 6];
  if (id === 'knee-ext') { nT = 86; nS = lerp(-4, 76, k); oT = 86; oS = -2; nA = [22, 55]; oA = [22, 55]; }
  else if (id === 'sit-stand') { nT = oT = lerp(86, 2, k); nS = oS = lerp(-6, -1, k); trunk = lean + (k < 0.5 ? lerp(4, 32, k * 2) : lerp(32, 1, k * 2 - 1)); nA = oA = [lerp(35, 6, k), lerp(70, 8, k)]; }
  else if (id === 'march') { nT = lerp(2, 72, k); nS = lerp(-2, -12, k); oT = 1; oS = -1; oA = nA = [30, 75]; }
  else { nT = oT = 1; nS = oS = -1; }
  if (id === 'shoulder-flex') { const a = lerp(8, 118, k); nA = [a, a + 4]; }
  if (id === 'elbow-flex') nA = [6, lerp(12, 134, k)];

  const pts = {};
  if (id === 'sit-stand') { // 발을 고정하고 위로 쌓는다
    const ankle = { x: cx + 0.06, y: 0.88 }; const kn = go(ankle, nS + 180, L.shank); hip = go(kn, nT + 180, L.thigh);
  } else hip = { x: cx - (id === 'knee-ext' ? 0.14 : 0), y: id === 'knee-ext' ? 0.62 : 0.5 };

  const sh = go(hip, 180 - trunk, L.torso);
  const w = front ? 0.085 : 0.012, hw = front ? 0.05 : 0.01;
  const near = side, far = side === 'R' ? 'L' : 'R';
  const put = (s, m, arm, T, S) => {
    const h = { x: hip.x + m * hw, y: hip.y }, s0 = { x: sh.x + m * w, y: sh.y };
    const kn = go(h, T, L.thigh), an = go(kn, S, L.shank);
    const el = go(s0, arm[0], L.upper), wr = go(el, arm[1], L.fore);
    pts[s] = { hip: h, shoulder: s0, knee: kn, ankle: an, elbow: el, wrist: wr, toe: go(an, front ? 20 * m : 90, 0.05), heel: go(an, -60, 0.02) };
  };
  if (front) {
    const a = lerp(12, 98, k);
    put(near, -1, [-a, -a], -2, -1); put(far, 1, [10, 12], 2, 1);
  } else { put(near, 1, nA, nT, nS); put(far, -1, oA, oT, oS); }

  const head = go(sh, 180 - trunk, 0.1);
  const out = Array.from({ length: 33 }, () => ({ ...head, visibility: 0.9 }));
  if (!front) out[0] = { x: head.x + 0.035, y: head.y, visibility: 0.95 };
  const IDX = { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 };
  for (const s of ['L', 'R']) for (const [j, i] of Object.entries(IDX)) out[i + (s === 'R' ? 1 : 0)] = { ...pts[s][j], visibility: s === near || front ? 0.98 : id === 'march' ? 0.85 : 0.6 };
  // 오른쪽 옆모습은 오른쪽을 보고, 왼쪽 옆모습은 좌우를 뒤집는다
  const flip = !front && side === 'L';
  return out.map((p) => ({
    x: (flip ? aspect - p.x : p.x) / aspect + (Math.random() - 0.5) * noise,
    y: p.y + (Math.random() - 0.5) * noise, z: 0, visibility: p.visibility,
  }));
}

const ease = (x) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, x))) / 2;
const CYCLE = [700, 1500, 1300, 1400]; // 준비, 올리기, 유지, 내리기(ms)
export const CYCLE_MS = CYCLE.reduce((a, b) => a + b);
export function cycleProgress(ms) {
  const [a, b, c, d] = CYCLE; const t = ms % CYCLE_MS;
  if (t < a) return 0;
  if (t < a + b) return ease((t - a) / b);
  if (t < a + b + c) return 1;
  return 1 - ease((t - a - b - c) / d);
}

/** 시간에 따른 연속 동작. script에 회차별 변형(amp: 동작 크기, lean: 기울기)을 줄 수 있다. */
export function simulateAt(id, ms, { side = 'R', aspect, script = {}, noise = 0.003, lead = 1800 } = {}) {
  if (ms < lead) return simulatePose(id, 0, { side, aspect, noise });
  const n = Math.floor((ms - lead) / CYCLE_MS);
  const v = script[n + 1] || {};
  const k = cycleProgress(ms - lead) * (v.amp ?? 1);
  const s = id === 'march' && n % 2 ? (side === 'R' ? 'L' : 'R') : side;
  let lm = simulatePose(id, k, { side: s, aspect, noise, lean: (v.lean || 0) * Math.min(1, k * 2) });
  // 제자리 무릎 들기는 보는 방향은 그대로 두고 드는 다리만 바꾼다
  if (id === 'march' && s !== side) lm = lm.map((p) => ({ ...p, x: 1 - p.x }));
  return lm;
}
