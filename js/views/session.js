// AI 자세 분석 화면: 준비 → 측정 → 결과
import { html, fmtDur } from '../core/util.js';
import { store } from '../core/store.js';
import * as repo from '../core/repo.js';
import { PAIN_LEVELS } from '../config.js';
import { exerciseById, sideLabel } from '../ai/exercises.js';
import { SessionAnalyzer, progressPct } from '../ai/analyzer.js';
import { loadPose, openCamera, listCameras } from '../ai/pose.js';
import { figure, animateFigures, drawSkeleton } from '../ui/figure.js';
import { Speaker, countKo } from '../ui/speech.js';
import { icon, note, openDialog, closeDialog, recordDetail, toast, options, pick } from '../ui/components.js';

let S = null; // 진행 중인 세션 상태
const $ = (q) => S.root.querySelector(q);

export const render = () => html`<div id="sess"></div>`;

export function mount(root, ctx) {
  const p = repo.access(ctx.user, ctx.user.patientId), item = repo.activePlan(p).find((i) => i.id === ctx.params[0]);
  S = { root: root.querySelector('#sess'), ctx, item, stop: () => {}, stage: 'setup' };
  if (!item) { S.root.innerHTML = String(html`<div class="card stack"><p>이 운동은 지금 계획에 없습니다. 물리치료사가 계획을 바꾸었을 수 있습니다.</p><a class="btn" href="#/p/home">오늘 화면으로</a></div>`); return; }
  Object.assign(S, { ex: exerciseById(item.exerciseId), total: item.reps * item.sets, speaker: new Speaker(repo.settings(ctx.user).voice) });
  setup();
}
export function unmount() { S?.stop(); S?.speaker?.stop(); S = null; }

/* ---------- 1. 준비 ---------- */
function setup() {
  const { ex, item, total } = S; S.stage = 'setup';
  S.root.innerHTML = String(html`<div class="stack">
    <header class="row between"><h1>${ex.name}${ex.sided ? ` (${sideLabel(ex, item.side)})` : ''}</h1><a class="btn quiet" href="#/p/home">그만두기</a></header>
    <div class="cols even"><section class="card" style="display:grid;place-items:center">${figure(ex.id, item.side, { live: true })}</section>
      <section class="card stack"><p class="bigline num">${total}회 · 목표 ${item.targetAngle}도${item.holdSec ? ` · ${item.holdSec}초 멈추기` : ''}</p>
        <ol class="steps">${ex.steps.map((s) => html`<li><span>${s}</span></li>`)}</ol>
        ${note('warn', ex.safety || '어지럽거나 아프면 바로 멈추고 쉬세요.')}
        <button class="btn big wide" data-act="s-start" data-src="camera">${icon('camera')}카메라로 시작</button>
        <p class="muted small" id="model">AI 모델을 준비하고 있습니다.</p>
        <p class="muted small">영상은 이 기기 안에서만 분석하고 저장하지 않습니다.</p></section></div>
    <details class="card" data-key="other"><summary>카메라 없이 하는 다른 방법</summary><div class="stack-s" style="margin-top:.6rem">
      <div class="row"><label class="btn line">${icon('film')}영상 파일로 분석<input type="file" accept="video/*" data-change="s-file" style="position:absolute;opacity:0;width:1px"></label><span class="muted small">미리 찍은 영상을 같은 AI로 분석합니다.</span></div>
      <div class="row"><button class="btn line" data-act="s-manual">${icon('edit')}직접 기록하기</button><span class="muted small">횟수만 적습니다. 각도는 기록되지 않습니다.</span></div></div></details></div>`);
  S.stop = animateFigures(S.root);
  const cur = S;
  loadPose().then((m) => { if (S === cur && $('#model')) $('#model').textContent = `AI 모델 준비 완료 (${m.info.source}, ${m.info.delegate})`; })
    .catch(() => { if (S === cur && $('#model')) $('#model').textContent = navigator.onLine ? 'AI 모델을 불러오지 못했습니다. 잠시 뒤 다시 들어와 주세요.' : '인터넷에 연결되어 있지 않아 AI 모델을 불러오지 못했습니다. 연결한 뒤 다시 들어오거나, 아래의 직접 기록하기를 쓰세요.'; });
}

/* ---------- 2. 측정 ---------- */
async function start(src, file) {
  const cur = S, { ex, item, total } = S;
  if (S.starting) return; S.starting = true;
  let stream = null, pose = null, url = null;
  try {
    {
      toast(src === 'camera' ? '카메라와 AI를 준비하고 있습니다.' : '영상과 AI를 준비하고 있습니다.');
      const results = await Promise.allSettled([src === 'camera' ? openCamera(S.deviceId) : null, loadPose()]);
      if (results[0].status === 'fulfilled') stream = results[0].value;
      if (S !== cur) { stream?.getTracks().forEach((t) => t.stop()); return; }
      if (results[0].status === 'rejected') throw results[0].reason;
      if (results[1].status === 'rejected') { stream?.getTracks().forEach((t) => t.stop()); throw new Error(navigator.onLine ? 'AI 모델을 불러오지 못했습니다. 다시 시도해 주세요.' : '인터넷 연결이 끊겨 AI 모델을 불러오지 못했습니다.'); }
      pose = results[1].value;
    }
  } finally { cur.starting = false; }

  S.stop(); S.stage = 'run'; S.src = src; S.paused = false;
  S.analyzer = new SessionAnalyzer(ex, { side: item.side, targetReps: total, targetAngle: item.targetAngle, holdSec: item.holdSec });
  S.startedAt = new Date().toISOString();
  S.root.innerHTML = String(html`<div class="sess run">
    <div class="stack"><div class="stage"><canvas id="cv" width="960" height="720" role="img" aria-label="카메라 화면 위에 관절 위치와 각도를 표시합니다"></canvas><b class="over num" id="n2" aria-hidden="true">0</b></div>
      <div class="say" id="say" role="status">${icon('info')}<span>준비하고 있습니다.</span></div></div>
    <div class="stack"><section class="card count"><p class="muted">${ex.name}</p><p class="n num" id="n">0</p><p class="muted num">목표 ${total}회</p></section>
      <section class="card stack-s"><div class="row between"><b id="aname">각도</b><b class="num" id="ang">측정 전</b></div><div class="gauge" id="gauge"><i></i></div><p class="muted small num">목표 ${item.targetAngle}도</p>
        <dl class="kv"><dt>동작 단계</dt><dd id="stagename">준비</dd><dt>인식된 동작</dt><dd id="det">확인 중</dd><dt>운동 시간</dt><dd class="num" id="time">0초</dd><dt>덜 움직인 횟수</dt><dd class="num" id="part">0회</dd></dl></section>
      <div class="row"><button class="btn line" style="flex:1" data-act="s-pause" id="pause">${icon('pause')}잠시 멈춤</button><button class="btn" style="flex:1" data-act="s-finish">${icon('stop')}운동 끝내기</button></div>
      <div id="cams"></div></div></div>`);

  const canvas = $('#cv'), g = canvas.getContext('2d'), video = document.createElement('video');
  let raf = 0, alive = true, lastFrame = -1, t0 = 0;
  S.stop = () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); video.pause(); video.srcObject = null; if (url) { video.removeAttribute('src'); URL.revokeObjectURL(url); } document.removeEventListener('visibilitychange', hide); };
  const hide = () => { if (document.hidden && S === cur && !S.paused) togglePause(); };
  document.addEventListener('visibilitychange', hide);
  S.video = src === 'video' ? video : null;

  {
    video.muted = true; video.playsInline = true;
    if (stream) {
      video.srcObject = stream;
      stream.getVideoTracks()[0].addEventListener('ended', () => { if (alive) { toast('카메라 연결이 끊어졌습니다.', 'bad'); finish(); } });
      listCameras().then((cams) => { if (alive && cams.length > 1) $('#cams').innerHTML = String(html`<label class="f small">카메라 바꾸기<select data-change="s-cam">${options(cams.map((c, i) => [c.deviceId, c.label || `카메라 ${i + 1}`]), stream.getVideoTracks()[0].getSettings().deviceId)}</select></label>`); }).catch(() => {});
    } else {
      url = URL.createObjectURL(file); video.src = url;
      video.addEventListener('ended', () => alive && finish());
    }
    try {
      if (!stream) await new Promise((ok, no) => { video.onloadedmetadata = ok; video.onerror = () => no(new Error('이 영상 파일은 재생할 수 없습니다. MP4(H.264) 파일을 사용해 주세요.')); });
      await video.play();
    } catch (e) { if (!alive) return; S.stop(); setup(); throw e; }
    if (!alive) return;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  }
  if (src === 'camera') S.speaker.say(ex.startMsg, { urgent: true });

  const mirror = src === 'camera';
  const loop = (now) => {
    if (!alive) return;
    raf = requestAnimationFrame(loop);
    if (S.paused || video.readyState < 2 || video.currentTime === lastFrame) return;
    const w = canvas.width, h = canvas.height; let lm;
    lastFrame = video.currentTime;
    try { lm = pose.detect(video); } catch (e) { console.error(e); lm = null; }
    g.save(); if (mirror) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(video, 0, 0, w, h); g.restore();
    const t = src === 'video' ? video.currentTime * 1000 : now;
    const st = S.analyzer.push(lm, t + 1, w / h);
    if (lm) drawSkeleton(g, lm, { w, h, mirror, metric: ex.metric, sides: ex.sideMode === 'alternate' ? ['L', 'R'] : [S.analyzer.activeSide], reached: st.reached });
    paint(st);
  };
  raf = requestAnimationFrame(loop);
}

const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function paint(st) {
  const { ex, item, total, speaker } = S;
  put($('#n'), String(st.reps)); put($('#n2'), `${st.reps}/${total}`); put($('#part'), `${st.partials}회`); put($('#time'), fmtDur(st.activeSec));
  put($('#aname'), `${ex.sided || ex.sideMode === 'alternate' ? (st.side === 'L' ? '왼쪽 ' : st.side === 'R' ? '오른쪽 ' : '') : ''}${st.jointName} 각도`);
  put($('#ang'), st.visible ? `${Math.round(st.angle)}도` : '보이지 않음');
  const pct = st.visible ? progressPct(st.progress) : 0;
  $('#gauge i').style.width = `${pct}%`; $('#gauge').classList.toggle('full', pct >= 100);
  put($('#det'), !st.detected ? '확인 중' : st.detected === 'idle' ? '멈춰 있음' : exerciseById(st.detected).name);
  if (st.events.some((e) => e.type === 'rep')) S.doneUntil = performance.now() + 900;
  put($('#stagename'), !st.visible ? '인식 안 됨' : st.phase === 'ready' ? '시작 자세 확인 중' : performance.now() < S.doneUntil ? '1회 완료' : st.reached ? '목표 도달' : st.moving ? '움직이는 중' : '시작 자세');
  const say = $('#say'), { level, text, code } = st.feedback;
  if (say.dataset.code !== code + text) { say.dataset.code = code + text; say.className = `say ${level}`; say.innerHTML = String(html`${icon(level === 'good' ? 'check' : level === 'warn' ? 'alert' : 'info')}<span>${text}</span>`); }

  for (const e of st.events) {
    if (e.type === 'start') speaker.say('시작합니다.', { urgent: true });
    if (e.type === 'rep') {
      const setDone = item.sets > 1 && st.reps % item.reps === 0 && st.reps < total;
      speaker.say(countKo(st.reps) + (setDone ? `. ${st.reps / item.reps}세트를 마쳤어요. 잠시 쉬셔도 됩니다.` : ''), { urgent: true });
      if (setDone) toast(`${st.reps / item.reps}세트 완료! 잠시 쉬셔도 됩니다.`);
      if (st.reps >= total) { const cur = S; speaker.say(`${countKo(st.reps)}. 목표를 모두 마쳤어요. 수고하셨습니다.`, { urgent: true }); setTimeout(() => { if (S === cur && S.stage === 'run') finish(); }, 1200); }
    }
    if (e.type === 'partial') speaker.say(text, { gap: 4000 });
  }
  if (level === 'warn' && !st.events.length) speaker.say(text, { key: code, gap: 7000 });
}

function togglePause() {
  S.paused = !S.paused; S.analyzer.pause();
  if (S.video) { if (S.paused) S.video.pause(); else S.video.play(); }
  $('#pause').innerHTML = String(html`${icon(S.paused ? 'play' : 'pause')}${S.paused ? '다시 시작' : '잠시 멈춤'}`);
  if (S.paused) { const say = $('#say'); say.className = 'say'; say.dataset.code = ''; say.innerHTML = String(html`${icon('pause')}<span>잠시 멈췄습니다. 편히 쉬세요.</span>`); }
}

/* ---------- 3. 결과 ---------- */
function finish() {
  if (S.stage !== 'run') return;
  S.stop(); S.stage = 'done';
  const r = S.analyzer.result();
  if (!r.reps && !r.partialReps) {
    S.root.innerHTML = String(html`<div class="card stack"><h1>인식된 동작이 없습니다</h1><p>몸이 화면에 다 들어오는지, 옆모습이나 정면 방향이 맞는지 확인해 주세요. 이번 운동은 저장하지 않았습니다.</p><div class="row"><button class="btn" data-act="s-again">다시 하기</button><a class="btn line" href="#/p/home">오늘 화면으로</a></div></div>`);
    return;
  }
  showResult(repo.saveRecord(S.ctx.user, { ...r, startedAt: S.startedAt, source: S.src }));
}
function showResult(rec) {
  S.rec = rec;
  const done = rec.reps >= rec.targetReps;
  S.root.innerHTML = String(html`<div class="stack"><header><h1>${done ? '목표를 모두 마치셨어요!' : '수고하셨습니다'}</h1><p class="muted" id="saved" role="status">기록을 저장하고 있습니다.</p></header>
    <section class="card stack" id="pain"><h2>지금 통증은 어떠세요?</h2><div class="picks">${PAIN_LEVELS.map((x) => pick('pain', x.value, x.label, { change: 's-pain' }))}</div><p id="pain-msg" role="status"></p></section>
    <section class="card">${recordDetail(rec)}</section>
    <div class="row"><a class="btn big" href="#/p/home">오늘 화면으로</a><button class="btn line big" data-act="s-again">한 번 더 하기</button></div></div>`);
  scrollTo(0, 0);
  // 서버 저장이 끝난 것을 확인한 뒤에만 '저장했습니다'라고 알린다.
  const cur = S, check = () => {
    if (S !== cur || !$('#saved')) return;
    const saved = !store.pending.length;
    put($('#saved'), saved ? (store.mode === 'local' ? '기록을 이 브라우저에 저장했습니다.' : '기록을 저장했습니다. 보호자와 물리치료사도 볼 수 있습니다.') : store.online ? '기록을 저장하고 있습니다.' : '아직 저장하지 못했습니다. 이 창을 닫지 마세요. 연결되면 자동으로 저장합니다.');
    if (!saved) setTimeout(check, 400);
  };
  setTimeout(check, 100);
}

export const actions = {
  's-start': (el) => start(el.dataset.src),
  's-pause': togglePause,
  's-finish': finish,
  's-again': () => { S.stop(); setup(); },
  's-manual': () => openDialog('직접 기록하기', html`<form class="stack" data-form="s-manual"><p>${S.ex.name}을 몇 번 하셨나요?</p><div class="fgrid"><label class="f">횟수<input type="number" name="reps" min="1" max="200" value="${S.total}" required></label><label class="f">걸린 시간(분)<input type="number" name="min" min="1" max="120" value="3" required></label></div><button class="btn">저장하기</button></form>`),
};
export const changes = {
  's-file': async (el) => { const file = el.files[0]; if (file) await start('video', file); },
  's-cam': async (el) => { S.deviceId = el.value; S.stop(); S.stage = 'setup'; await start('camera'); },
  's-pain': (el) => {
    const v = Number(el.value); repo.setRecordPain(S.ctx.user, S.rec.id, v);
    $('#pain-msg').innerHTML = String(v >= 7 ? note('bad', '오늘은 운동을 멈추고 쉬세요. 보호자와 물리치료사에게 알렸습니다. 통증이 계속되면 병원에 연락하세요.') : note('good', '기록했습니다.'));
  },
};
export const forms = {
  's-manual': (f) => {
    closeDialog(); S.stop(); S.stage = 'done';
    showResult(repo.saveRecord(S.ctx.user, { exerciseId: S.ex.id, side: S.ex.sided ? S.item.side : null, startedAt: new Date().toISOString(), durationSec: Number(f.min) * 60, reps: Number(f.reps), partialReps: 0, targetReps: S.total, targetAngle: S.item.targetAngle, peakAngle: null, restAngle: null, issues: {}, repLog: [], trace: [], source: 'manual' }));
  },
};
