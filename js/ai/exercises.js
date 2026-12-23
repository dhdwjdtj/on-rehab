// 운동 정의. 새 운동은 여기에 항목 하나를 추가하면 된다.
//
// metric    : 횟수를 세는 기준 관절
// rest      : 시작 자세 각도, target: 목표 각도(치료사가 환자별로 조정)
// sideMode  : single(지정한 한쪽) | alternate(좌우 번갈아 각각 계산) | visible(더 잘 보이는 쪽)
// gate      : 목표 각도에 도달해도 이 조건을 만족해야 횟수로 인정
// gateMode  : 'always'면 동작 내내 gate를 지켜야 인정
// checks    : 기준에서 벗어나면 교정 안내. test(그쪽 관절값, 전체 특징값)
// 기준값은 시제품용 참고 기준이며 임상적으로 검증된 값이 아니다.
const LEAN = (limit, msg) => ({ code: 'trunk', label: '몸통 기울어짐', test: (s) => s.trunk > limit, msg });

export const EXERCISES = [
  {
    id: 'knee-ext', name: '앉아서 무릎 펴기', category: 'knee-rom', metric: 'knee', view: 'side', posture: 'sit', sideMode: 'single',
    rest: 110, target: 155, range: [120, 175], sided: true,
    summary: '의자에 앉아 한쪽 무릎을 천천히 폈다가 내립니다.',
    steps: ['등받이가 있는 의자에 앉아 옆모습이 보이게 합니다.', '한쪽 무릎을 천천히 끝까지 폅니다.', '잠깐 멈춘 뒤 천천히 내립니다.'],
    startMsg: '의자에 앉아 무릎을 굽힌 자세로 기다려 주세요.', upMsg: '무릎을 천천히 펴 주세요.', downMsg: '좋아요. 천천히 내려 주세요.', partialMsg: '조금만 더 펴 볼까요?',
    gate: (s) => !(s.hip > 145), gateMode: 'always', gateMsg: '의자에 앉은 자세에서 해 주세요.',
    checks: [LEAN(25, '허리를 바로 세워 주세요.')],
  },
  {
    id: 'sit-stand', name: '앉았다 일어서기', category: 'leg-strength', metric: 'knee', view: 'side', posture: 'sit', sideMode: 'visible',
    rest: 115, target: 160, range: [145, 175], sided: false,
    summary: '의자에서 천천히 일어섰다가 다시 앉습니다.',
    steps: ['튼튼한 의자를 벽에 붙이고 앉습니다.', '발을 바닥에 붙이고 천천히 일어섭니다.', '무릎과 허리를 편 뒤 천천히 앉습니다.'],
    startMsg: '의자에 앉은 자세로 기다려 주세요.', upMsg: '천천히 일어서 주세요.', downMsg: '좋아요. 천천히 앉아 주세요.', partialMsg: '무릎과 허리를 끝까지 펴 주세요.',
    gate: (s) => !(s.hip < 145), gateMsg: '허리까지 펴고 완전히 일어서 주세요.',
    checks: [LEAN(50, '상체를 너무 많이 숙였어요.')],
  },
  {
    id: 'shoulder-abd', name: '팔 옆으로 들기', category: 'shoulder-rom', metric: 'shoulder', view: 'front', posture: 'any', sideMode: 'single',
    rest: 35, target: 85, range: [50, 160], sided: true,
    summary: '팔을 편 채 옆으로 어깨 높이까지 듭니다.',
    steps: ['카메라를 정면으로 바라봅니다.', '팔꿈치를 편 채 팔을 옆으로 듭니다.', '어깨 높이에서 멈춘 뒤 천천히 내립니다.'],
    startMsg: '정면을 보고 팔을 편하게 내려 주세요.', upMsg: '팔을 옆으로 천천히 들어 주세요.', downMsg: '좋아요. 천천히 내려 주세요.', partialMsg: '할 수 있는 만큼 조금만 더 들어 볼까요?',
    checks: [LEAN(12, '몸을 기울이지 말고 팔만 들어 주세요.'), { code: 'elbow', label: '팔꿈치 굽힘', test: (s) => s.shoulder > 45 && s.elbow < 140, msg: '팔꿈치를 펴 주세요.' }],
  },
  {
    id: 'shoulder-flex', name: '팔 앞으로 들기', category: 'shoulder-rom', metric: 'shoulder', view: 'side', posture: 'any', sideMode: 'single',
    rest: 35, target: 100, range: [50, 165], sided: true,
    summary: '팔을 편 채 앞으로 천천히 듭니다.',
    steps: ['옆모습이 보이게 앉거나 섭니다.', '팔꿈치를 편 채 팔을 앞으로 듭니다.', '목표 높이에서 멈춘 뒤 천천히 내립니다.'],
    startMsg: '옆으로 서서 팔을 편하게 내려 주세요.', upMsg: '팔을 앞으로 천천히 들어 주세요.', downMsg: '좋아요. 천천히 내려 주세요.', partialMsg: '할 수 있는 만큼 조금만 더 들어 볼까요?',
    checks: [LEAN(15, '몸을 뒤로 젖히지 말아 주세요.'), { code: 'elbow', label: '팔꿈치 굽힘', test: (s) => s.shoulder > 45 && s.elbow < 135, msg: '팔꿈치를 펴 주세요.' }],
  },
  {
    id: 'march', name: '제자리 무릎 들기', category: 'balance', metric: 'hip', view: 'side', posture: 'stand', sideMode: 'alternate',
    rest: 158, target: 125, range: [90, 140], sided: false,
    summary: '의자를 잡고 서서 무릎을 번갈아 들어 올립니다.',
    steps: ['튼튼한 의자나 싱크대를 꼭 잡고 섭니다.', '한쪽 무릎을 천천히 들어 올립니다.', '내려놓은 뒤 반대쪽도 똑같이 합니다.'],
    startMsg: '의자를 잡고 바르게 서 주세요.', upMsg: '무릎을 번갈아 들어 주세요.', downMsg: '좋아요. 천천히 내려 주세요.', partialMsg: '무릎을 조금만 더 들어 볼까요?',
    safety: '넘어질 수 있는 운동입니다. 반드시 의자를 잡고, 가족이 옆에 있을 때 하세요.',
    checks: [LEAN(20, '몸을 숙이지 말고 바르게 서 주세요.')],
  },
  {
    id: 'elbow-flex', name: '팔꿈치 굽히기', category: 'light', metric: 'elbow', view: 'side', posture: 'any', sideMode: 'single',
    rest: 145, target: 60, range: [40, 100], sided: true,
    summary: '팔을 내린 채 팔꿈치를 굽혔다가 폅니다.',
    steps: ['옆모습이 보이게 앉거나 섭니다.', '팔꿈치를 몸에 붙이고 손을 어깨 쪽으로 올립니다.', '천천히 끝까지 폅니다.'],
    startMsg: '옆모습이 보이게 하고 팔을 펴서 내려 주세요.', upMsg: '팔꿈치를 천천히 굽혀 주세요.', downMsg: '좋아요. 천천히 펴 주세요.', partialMsg: '조금만 더 굽혀 볼까요?',
    checks: [{ code: 'upperarm', label: '위팔 움직임', test: (s) => s.shoulder > 45, msg: '팔꿈치를 몸 옆에 붙여 주세요.' }],
  },
];
export const exerciseById = (id) => EXERCISES.find((e) => e.id === id);
export const sideLabel = (ex, side) => (ex.sided ? (side === 'L' ? '왼쪽' : '오른쪽') : '');
/** 각도가 작아질수록 목표에 가까운 운동(굽히기 계열)인지 */
export const isFlexion = (ex) => ex.target < ex.rest;

// 화면 안내에 쓰는 문제 코드 이름
export const ISSUE_KO = { trunk: '몸통 기울어짐', elbow: '팔꿈치 굽힘', upperarm: '위팔 움직임', hold: '유지 시간 부족', fast: '너무 빠름' };
