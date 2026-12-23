// 관절 좌표 → 관절 각도. MediaPipe Pose의 33개 관절 번호를 사용한다.
export const LM = {
  nose: 0,
  L: { ear: 7, shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27, heel: 29, toe: 31 },
  R: { ear: 8, shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28, heel: 30, toe: 32 },
};
export const BONES = [
  [11, 12], [23, 24], [11, 23], [12, 24],
  [11, 13], [13, 15], [12, 14], [14, 16],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32],
];
export const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
// 각 관절 각도를 만드는 세 점 (가운데가 꼭짓점)
export const ANGLE_POINTS = {
  knee: ['hip', 'knee', 'ankle'],
  hip: ['shoulder', 'hip', 'knee'],
  shoulder: ['hip', 'shoulder', 'elbow'],
  elbow: ['shoulder', 'elbow', 'wrist'],
};
export const JOINT_KO = { knee: '무릎', hip: '엉덩관절', shoulder: '어깨', elbow: '팔꿈치' };

const MIN_VIS = 0.5;
const deg = (r) => (r * 180) / Math.PI;

/** 점 b를 꼭짓점으로 하는 a-b-c 사이 각도(0~180도) */
export function angleAt(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!n) return NaN;
  return deg(Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n))));
}
export const visible = (p) => !!p && (p.visibility ?? 1) >= MIN_VIS && p.x > -0.05 && p.x < 1.05 && p.y > -0.05 && p.y < 1.05;

/**
 * 한 프레임의 특징값 계산.
 * 정규화 좌표(0~1)를 그대로 쓰면 가로·세로 비율 때문에 각도가 왜곡되므로 화면비를 곱해 보정한다.
 */
export function features(landmarks, aspect) {
  const p = landmarks.map((l) => ({ x: l.x * aspect, y: l.y, ok: visible(l), v: l.visibility ?? 1 }));
  const side = (s) => {
    const idx = LM[s]; const out = { vis: {} };
    for (const [name, pts] of Object.entries(ANGLE_POINTS)) {
      const [a, b, c] = pts.map((k) => p[idx[k]]);
      out.vis[name] = a.ok && b.ok && c.ok;
      out[name] = out.vis[name] ? angleAt(a, b, c) : NaN;
    }
    out.score = (p[idx.hip].v + p[idx.knee].v + p[idx.ankle].v + p[idx.shoulder].v) / 4;
    const sh = p[idx.shoulder], hip = p[idx.hip];
    // 몸통 기울기: 골반→어깨 선이 수직선과 이루는 각도
    out.trunk = sh.ok && hip.ok ? deg(Math.atan2(Math.abs(sh.x - hip.x), hip.y - sh.y)) : NaN;
    return out;
  };
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const sh = mid(p[11], p[12]), hip = mid(p[23], p[24]);
  const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y) || NaN;
  return {
    L: side('L'), R: side('R'), torso,
    hipY: hip.y,
    // 어깨너비/몸통길이: 정면이면 크고 옆모습이면 작다
    widthRatio: Math.abs(p[11].x - p[12].x) / torso,
  };
}

/** 튀는 값 제거(중앙값 3개) 후 지수평활. 프레임 속도가 달라도 같은 정도로 부드럽게 동작한다. */
export class AngleFilter {
  constructor(tau = 90) { this.tau = tau; this.reset(); }
  reset() { this.buf = []; this.y = null; this.t = null; }
  push(v, t) {
    if (!Number.isFinite(v)) return this.y ?? NaN;
    this.buf.push(v); if (this.buf.length > 3) this.buf.shift();
    const med = [...this.buf].sort((a, b) => a - b)[this.buf.length >> 1];
    this.y = this.y === null ? med : this.y + (med - this.y) * (1 - Math.exp(-Math.max(1, t - this.t) / this.tau));
    this.t = t;
    return this.y;
  }
}
