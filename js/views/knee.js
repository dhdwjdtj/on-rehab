// 무릎 움직임 평가 화면: 카메라나 영상에서 무릎을 찾아 실시간 점수로 보여 준다.
import { html } from '../core/util.js';
import { KneeTracker, KNEE_RULES, KNEE_LM } from '../ai/knee.js';
import { loadPose, openCamera } from '../ai/pose.js';
import { icon, logo, note, options, toast } from '../ui/components.js';

let K = null; // 진행 중인 측정
let target = KNEE_RULES.bendTarget;
const $ = (q) => document.querySelector(`#knee ${q}`);
const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
const STATE = { in: '안쪽으로 모임', out: '바깥쪽으로 벌어짐', ok: '바른 방향' }, MOVE = { bend: '굽히는 중', extend: '펴는 중', still: '멈춤' };
const COLOR = { in: '#ff8f7a', out: '#ffc766', ok: '#7ee2a8' };
const PARTS = [['align', '무릎 방향 (모임·벌어짐)'], ['bend', '굽히기'], ['extend', '펴기']];
const word = (n) => (n >= 85 ? '아주 좋아요' : n >= 65 ? '잘하고 있어요' : '조금 더 맞춰 보세요');
const { align: AL, extend: EX, weight: WT } = KNEE_RULES;

export const render = () => html`<div class="land"><header class="land-top">${logo()}<a class="btn quiet" href="#/">첫 화면으로</a></header>
  <main id="main" style="max-width:72rem;margin:auto;padding:0 1.25rem 3rem"><div id="knee"></div></main></div>`;
export function mount() { K = { stop() {} }; setup(); }
export function unmount() { K?.stop(); K = null; }

const rules = () => html`<details class="card" data-key="rules"><summary>점수는 이렇게 매깁니다</summary><div class="stack-s" style="margin-top:.6rem"><ul class="list">
  <li><b>무릎 방향 ${WT.align}점.</b> 엉덩이와 발목을 이은 선에서 무릎이 벗어난 각도입니다. ${AL.full}도 안쪽이면 만점, ${AL.zero}도 이상이면 0점입니다.</li>
  <li><b>굽히기 ${WT.bend}점.</b> 고른 목표 각도까지 굽히면 만점입니다.</li>
  <li><b>펴기 ${WT.extend}점.</b> 폈을 때 남은 굽힘이 ${EX.full}도 이하면 만점, ${EX.zero}도 이상이면 0점입니다.</li></ul>
  <p class="muted">아직 재지 못한 항목은 빼고 계산합니다. 연습을 돕기 위해 정한 기준이며 의학적으로 검증된 값이나 진단이 아닙니다.</p></div></details>`;

function setup() {
  K.stage = 'setup';
  $('').innerHTML = String(html`<div class="stack"><header><h1>무릎 움직임 평가</h1><p class="muted">카메라가 무릎을 찾아, 안쪽으로 모이는지 바깥으로 벌어지는지, 얼마나 굽히고 펴는지를 실시간 점수로 보여 줍니다.</p></header>
    <div class="cols"><section class="card stack"><ol class="steps"><li><span>카메라에서 2~3걸음 떨어져 <b>정면</b>을 보고 섭니다.</span></li><li><span>엉덩이부터 발목까지 화면에 들어오게 합니다. 무릎이 드러나는 옷이 좋습니다.</span></li><li><span>천천히 무릎을 굽혔다가 폅니다. 의자나 벽을 잡고 해도 됩니다.</span></li></ol>
      ${note('warn', '아프거나 어지러우면 바로 멈추세요. 넘어질 위험이 있으면 옆에 도와줄 사람이 있을 때만 하세요.')}</section>
    <section class="card stack"><label class="f">굽힘 목표<select data-change="k-target">${options([30, 45, 60, 90].map((v) => [v, `${v}도`]), target)}</select></label><p class="muted small">물리치료사가 정해 준 각도가 있으면 그에 맞춰 고르세요.</p>
      <button class="btn big wide" data-act="k-start">${icon('camera')}카메라로 시작</button>
      <div class="row"><label class="btn line">${icon('film')}영상 파일로 분석<input type="file" accept="video/*" data-change="k-file" style="position:absolute;opacity:0;width:1px"></label></div>
      <p class="muted small" id="k-model" role="status">AI 모델을 준비하고 있습니다.</p><p class="muted small">영상은 이 기기 안에서만 분석하고 저장하지 않습니다.</p></section></div>${rules()}</div>`);
  const cur = K;
  loadPose().then(() => K === cur && put($('#k-model'), 'AI 모델 준비 완료')).catch(() => K === cur && put($('#k-model'), 'AI 모델을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 들어와 주세요.'));
}

async function start(file) {
  const cur = K; if (!cur || cur.starting) return; cur.starting = true;
  let stream = null, pose = null;
  try {
    toast(file ? '영상과 AI를 준비하고 있습니다.' : '카메라와 AI를 준비하고 있습니다.');
    const [cam, ai] = await Promise.allSettled([file ? null : openCamera(), loadPose()]);
    stream = cam.value ?? null;
    if (K !== cur || cam.status === 'rejected' || ai.status === 'rejected') {
      stream?.getTracks().forEach((t) => t.stop()); if (K !== cur) return;
      throw cam.status === 'rejected' ? cam.reason : new Error('AI 모델을 불러오지 못했습니다. 다시 시도해 주세요.');
    }
    pose = ai.value;
  } finally { cur.starting = false; }

  const video = document.createElement('video'), url = file ? URL.createObjectURL(file) : null;
  let raf = 0, alive = true, last = -1;
  cur.stop = () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); video.pause(); video.srcObject = null; if (url) { video.removeAttribute('src'); URL.revokeObjectURL(url); } };
  video.muted = true; video.playsInline = true;
  try {
    if (stream) { video.srcObject = stream; stream.getVideoTracks()[0].addEventListener('ended', () => { if (alive) { toast('카메라 연결이 끊어졌습니다.', 'bad'); finish(); } }); }
    else { video.src = url; await new Promise((ok, no) => { video.onloadedmetadata = ok; video.onerror = () => no(new Error('이 영상 파일은 재생할 수 없습니다. MP4(H.264) 파일을 사용해 주세요.')); }); video.addEventListener('ended', () => alive && finish()); }
    await video.play();
  } catch (e) { if (!alive) return; cur.stop(); throw e; }
  if (!alive) return;

  cur.stage = 'run'; cur.tracker = new KneeTracker({ bendTarget: target });
  $('').innerHTML = String(html`<div class="sess run"><div class="stack"><div class="stage"><canvas id="k-cv" role="img" aria-label="카메라 화면 위에 무릎 위치와 각도를 표시합니다"></canvas><b class="over num" id="k-over" aria-hidden="true">측정 전</b></div>
      <div class="say" id="k-say" role="status">${icon('info')}<span>무릎을 찾고 있습니다.</span></div></div>
    <div class="stack"><section class="card count"><p class="muted">실시간 점수</p><p class="n num" id="k-total">–</p><p class="muted" id="k-word">측정 전</p></section>
      <section class="card stack-s">${PARTS.map(([k, l]) => html`<div class="row between"><b>${l}</b><b class="num" id="k-v-${k}">측정 전</b></div><div class="gauge" id="k-g-${k}"><i></i></div>`)}</section>
      <section class="card"><div class="scroll"><table><thead><tr><th></th><th>왼쪽</th><th>오른쪽</th></tr></thead><tbody class="num">${[['state', '방향'], ['flex', '굽힘'], ['move', '움직임']].map(([k, l]) => html`<tr><th scope="row">${l}</th><td id="k-${k}-L">-</td><td id="k-${k}-R">-</td></tr>`)}</tbody></table></div><p class="num" style="margin-top:.6rem">굽혔다 편 횟수 <b id="k-reps">0회</b></p></section>
      <button class="btn wide" data-act="k-finish">${icon('stop')}측정 끝내기</button></div></div>`);
  const canvas = $('#k-cv'), g = canvas.getContext('2d'), mirror = !!stream, w = canvas.width = video.videoWidth, h = canvas.height = video.videoHeight;
  scrollTo(0, 0);
  const loop = (now) => {
    if (!alive) return; raf = requestAnimationFrame(loop);
    if (video.readyState < 2 || video.currentTime === last) return; last = video.currentTime;
    let r = null; try { r = pose.detectBoth(video); } catch (e) { console.error(e); }
    g.save(); if (mirror) { g.translate(w, 0); g.scale(-1, 1); } g.drawImage(video, 0, 0, w, h); g.restore();
    const st = cur.tracker.push(r?.image, r?.world, file ? video.currentTime * 1000 : now, w / h);
    if (r?.image) drawKnees(g, r.image, st, w, h, mirror);
    paint(st);
  };
  raf = requestAnimationFrame(loop);
}

/** 다리 뼈대, 기준선(엉덩이-발목), 무릎 표시, 굽힘 각도 */
function drawKnees(g, lm, st, w, h, mirror) {
  const u = Math.min(w, h) / 100, P = (i) => [(mirror ? 1 - lm[i].x : lm[i].x) * w, lm[i].y * h];
  const line = (a, b, width, style, dash = []) => { g.setLineDash(dash); g.lineWidth = width; g.strokeStyle = style; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.setLineDash([]); };
  g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${5.5 * u}px 'Pretendard Variable', 'Malgun Gothic', sans-serif`;
  for (const s of ['L', 'R']) {
    const leg = st.legs[s]; if (!leg) continue;
    const [H, N, A] = [P(KNEE_LM[s].hip), P(KNEE_LM[s].knee), P(KNEE_LM[s].ankle)], c = COLOR[leg.state] ?? '#e6f7f5';
    if (leg.dev !== null) line(H, A, 0.6 * u, 'rgba(255,255,255,.85)', [2 * u, 2 * u]);
    for (const [a, b] of [[H, N], [N, A]]) { line(a, b, 2.4 * u, 'rgba(6,30,38,.6)'); line(a, b, 1.4 * u, c); }
    for (const p of [H, A]) { g.beginPath(); g.arc(...p, 1.2 * u, 0, 7); g.fillStyle = '#0fa39c'; g.fill(); }
    g.beginPath(); g.arc(...N, 3.4 * u, 0, 7); g.lineWidth = 1.1 * u; g.strokeStyle = c; g.stroke(); g.beginPath(); g.arc(...N, 1.3 * u, 0, 7); g.fillStyle = '#fff'; g.fill();
    const other = P(KNEE_LM[s === 'L' ? 'R' : 'L'].knee), x = Math.min(w - 8 * u, Math.max(8 * u, N[0] + (N[0] >= other[0] ? 1 : -1) * 11 * u)), text = `${Math.round(leg.flex)}°`;
    g.lineWidth = 1.4 * u; g.strokeStyle = 'rgba(6,30,38,.8)'; g.strokeText(text, x, N[1]); g.fillStyle = '#fff'; g.fillText(text, x, N[1]);
  }
}

function paint(st) {
  const total = st.visible && st.total !== null ? Math.round(st.total) : null;
  put($('#k-total'), total === null ? '–' : String(total)); put($('#k-over'), total === null ? '측정 전' : `${total}점`); put($('#k-word'), total === null ? '측정 전' : word(total)); put($('#k-reps'), `${st.reps}회`);
  for (const [k] of PARTS) { const v = st.parts[k]; put($(`#k-v-${k}`), v === null ? '측정 전' : `${Math.round(v)}점`); $(`#k-g-${k} i`).style.width = `${v ?? 0}%`; $(`#k-g-${k}`).classList.toggle('full', v !== null && v >= 85); }
  for (const s of ['L', 'R']) { const l = st.legs[s]; put($(`#k-state-${s}`), !l ? '안 보임' : l.state ? `${STATE[l.state]} ${Math.abs(l.dev) >= 45 ? '45도 이상' : `${Math.abs(l.dev).toFixed(0)}도`}` : '정면 아님'); put($(`#k-flex-${s}`), l ? `${Math.round(l.flex)}도` : '-'); put($(`#k-move-${s}`), l ? MOVE[l.move] : '-'); }
  const say = $('#k-say'), { level, text, code } = st.feedback, now = performance.now();
  if (say.dataset.code !== code && now - (K.saidAt ?? 0) > 700) { K.saidAt = now; say.dataset.code = code; say.className = `say ${level}`; say.innerHTML = String(html`${icon(level === 'good' ? 'check' : level === 'warn' ? 'alert' : 'info')}<span>${text}</span>`); }
}

function finish() {
  if (K?.stage !== 'run') return;
  K.stop(); K.stage = 'done'; const r = K.tracker.result(), deg = (v) => (v === null ? '측정 안 됨' : `${Math.round(v)}도`);
  if (r.total === null) { $('').innerHTML = String(html`<div class="card stack"><h1>무릎을 재지 못했습니다</h1><p>엉덩이부터 발목까지 화면에 들어오게 정면으로 서서 다시 해 주세요.</p><div class="row"><button class="btn" data-act="k-again">다시 하기</button></div></div>`); return; }
  $('').innerHTML = String(html`<div class="stack"><header><h1>평가 결과 ${Math.round(r.total)}점</h1><p class="muted">${word(r.total)}. 굽혔다 편 횟수는 ${r.reps}회입니다.</p></header>
    <section class="card"><div class="stats">${PARTS.map(([k, l]) => html`<div class="stat"><b class="num">${r.parts[k] === null ? '측정 안 됨' : `${Math.round(r.parts[k])}점`}</b><span>${l}</span></div>`)}</div></section>
    <section class="card"><div class="scroll"><table><thead><tr><th></th><th>왼쪽</th><th>오른쪽</th></tr></thead><tbody class="num"><tr><th scope="row">마지막으로 굽힌 각도</th><td>${deg(r.legs.L.bend)}</td><td>${deg(r.legs.R.bend)}</td></tr><tr><th scope="row">폈을 때 남은 굽힘</th><td>${deg(r.legs.L.extend)}</td><td>${deg(r.legs.R.extend)}</td></tr></tbody></table></div>
      ${r.inPct === null ? html`<p style="margin-top:.6rem">정면으로 서지 않아 무릎의 모임과 벌어짐은 재지 못했습니다.</p>` : html`<p class="num" style="margin-top:.6rem">정면으로 잰 시간 중 안쪽으로 모인 시간 ${Math.round(r.inPct)}%, 바깥쪽으로 벌어진 시간 ${Math.round(r.outPct)}%</p>`}</section>
    <p class="muted">이 결과는 저장되지 않습니다. 카메라로 계산한 참고용 값이며 의학적 진단이 아닙니다.</p>
    <div class="row"><button class="btn big" data-act="k-again">다시 하기</button><a class="btn line big" href="#/">첫 화면으로</a></div>${rules()}</div>`);
  scrollTo(0, 0);
}

export const actions = { 'k-start': () => start(), 'k-finish': finish, 'k-again': () => { K.stop(); setup(); } };
export const changes = { 'k-target': (el) => { target = Number(el.value); }, 'k-file': async (el) => { if (el.files[0]) await start(el.files[0]); } };
