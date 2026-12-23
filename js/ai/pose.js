// MediaPipe Pose Landmarker 로딩과 카메라 연결.
// 영상은 이 브라우저 안에서만 처리하며, 앱은 영상을 저장하거나 전송하지 않는다.
import { CONFIG, ART, WEB } from '../config.js';

let loading = null;

async function pickSource() {
  const { local, cdn } = CONFIG.mediapipe;
  if (WEB) return { ...cdn, name: '인터넷(CDN)' };
  try { if ((await fetch(local.marker)).ok) return { ...local, name: '오프라인 파일' }; } catch { /* 로컬 파일 없음 */ }
  return { ...cdn, name: '인터넷(CDN)' };
}

/** 아티팩트는 외부 파일을 읽을 수 없어 함께 올린 ai 폴더를 쓴다. */
async function artifactPose() {
  const own = (n) => new URL(`ai/${n}`, document.baseURI).href;
  const [{ PoseLandmarker }, model] = await Promise.all([import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm'), import(own('pose_model.js'))]);
  const bytes = Uint8Array.from(atob(model.default), (c) => c.charCodeAt(0));
  return { PoseLandmarker, name: '함께 올린 파일', fileset: { wasmLoaderPath: own('vision_wasm_internal.js'), wasmBinaryPath: own('vision_wasm_internal.wasm') }, model: () => ({ modelAssetBuffer: bytes.slice() }) };
}
async function normalPose() {
  const src = await pickSource(), abs = (u) => new URL(u, document.baseURI).href;
  const { PoseLandmarker, FilesetResolver } = await import(abs(src.bundle));
  return { PoseLandmarker, name: src.name, fileset: await FilesetResolver.forVisionTasks(abs(src.wasm)), model: () => ({ modelAssetPath: abs(src.model) }) };
}

/** 한 번만 불러와 재사용한다. 실패하면 다음 호출에서 다시 시도한다. */
export function loadPose() {
  loading ??= (async () => {
    const src = await (ART ? artifactPose() : normalPose());
    const make = (delegate) => src.PoseLandmarker.createFromOptions(src.fileset, {
      baseOptions: { ...src.model(), delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    let marker, delegate = 'GPU';
    try { marker = await make('GPU'); } catch { delegate = 'CPU'; marker = await make('CPU'); }
    // 첫 추론은 준비 작업 때문에 느리므로 빈 화면으로 미리 한 번 돌려 둔다.
    const blank = document.createElement('canvas'); blank.width = 320; blank.height = 240;
    blank.getContext('2d').fillRect(0, 0, 320, 240);
    let last = performance.now();
    marker.detectForVideo(blank, last);
    const run = (video) => { last = Math.max(last + 1, performance.now()); return marker.detectForVideo(video, last); }; // 시각은 항상 증가해야 한다
    return {
      info: { source: src.name, delegate },
      detect: (video) => run(video).landmarks[0] ?? null,
      /** 영상 좌표와 3차원 좌표(m)를 함께 준다. */
      detectBoth(video) { const r = run(video); return r.landmarks[0] && r.worldLandmarks[0] ? { image: r.landmarks[0], world: r.worldLandmarks[0] } : null; },
    };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

const CAMERA_ERRORS = {
  NotAllowedError: ART ? '카메라를 쓸 수 없습니다. 허용을 눌렀다면 화면이 새로 열린 뒤 다시 시작해 주세요. Claude 모바일 앱에서는 카메라가 안 되니 휴대폰의 Chrome이나 Safari에서 열어 주세요.' : '카메라 사용이 허용되지 않았습니다. 주소창의 카메라 표시를 눌러 허용한 뒤 다시 시도해 주세요.',
  NotFoundError: '연결된 카메라를 찾지 못했습니다.',
  NotReadableError: '다른 프로그램이 카메라를 쓰고 있습니다. 화상회의 앱을 끄고 다시 시도해 주세요.',
  OverconstrainedError: '선택한 카메라를 사용할 수 없습니다.',
};
// 메신저나 SNS 앱 안에서 열린 창은 카메라를 막는 일이 많다.
const IN_APP = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(inapp|Line\//i.test(navigator.userAgent);
const OPEN_OUTSIDE = '이 앱 안에서는 카메라를 쓸 수 없습니다. 메뉴에서 다른 브라우저로 열기를 눌러 Chrome이나 Safari에서 다시 시도해 주세요.';
export async function openCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(IN_APP ? OPEN_OUTSIDE : '이 주소에서는 카메라를 쓸 수 없습니다. localhost 또는 HTTPS 주소로 접속해 주세요.');
  const ask = (video) => navigator.mediaDevices.getUserMedia({ audio: false, video });
  try {
    try {
      return await ask({ width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }) });
    } catch (e) {
      if (['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(e.name)) throw e;
      return await ask(true); // 원하는 화질을 지원하지 않는 카메라는 기본 설정으로 다시 켠다
    }
  } catch (e) { throw new Error((IN_APP && e.name === 'NotAllowedError' && OPEN_OUTSIDE) || CAMERA_ERRORS[e.name] || `카메라를 열지 못했습니다. (${e.name})`); }
}
export const listCameras = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
