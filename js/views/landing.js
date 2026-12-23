// 첫 화면(이름으로 들어가기)과 세 화면 함께 보기
import { html, raw, ymd, fmtDay } from '../core/util.js';
import * as repo from '../core/repo.js';
import { CONFIG, ROLES, ART, WEB, ART_URL } from '../config.js';
import { store } from '../core/store.js';
import { icon, logo, openDialog, closeDialog, toast } from '../ui/components.js';
import { qrSvg } from '../ui/qr.js';
import { figure } from '../ui/figure.js';

const name = (label, key = 'name') => html`<label class="f">${label}<input name="${key}" required maxlength="20" autocomplete="off"></label>`;
const CARDS = {
  patient: { icon: 'user', text: '오늘 할 운동을 보고, 카메라로 자세 안내를 받습니다.', fields: () => name('환자 이름') },
  guardian: { icon: 'users', text: '가족의 운동 기록과 방문 일정을 확인합니다.', fields: () => html`${name('보호자 이름')}${name('돌보는 환자 이름', 'patientName')}` },
  therapist: { icon: 'stetho', text: '방문 신청을 승인하고 평가와 운동 계획을 기록합니다.', fields: () => name('물리치료사 이름') },
};

/* 이 PC에서 최근에 들어온 사람 */
const recentIds = () => { try { return JSON.parse(localStorage.getItem(CONFIG.recentKey)) || []; } catch { return []; } };
export const remember = (id) => { try { localStorage.setItem(CONFIG.recentKey, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 4))); } catch { /* 저장이 막힌 브라우저 */ } };
const PRIVACY = () => WEB ? '적은 내용은 이 브라우저에만 저장됩니다. 다른 휴대폰이나 PC에서는 보이지 않습니다. 여러 사람이 쓰는 기기에는 민감한 정보를 적지 마세요.' : !ART ? '비밀번호가 없어서 이 PC나 연결된 휴대폰을 쓰는 사람은 이름만 알면 기록을 볼 수 있습니다. 여러 사람이 쓰는 PC에는 민감한 정보를 적지 마세요.'
  : store.mode === 'shared' ? '비밀번호가 없어서 이 페이지에 기록 권한이 있는 사람은 이름만 알면 기록을 볼 수 있습니다. 민감한 정보는 적지 마세요.'
    : '이 페이지에 기록 권한이 없어서, 적은 내용은 이 브라우저에만 저장되고 다른 사람에게 보이지 않습니다.';

const label = (u) => `${u.name} (${ROLES[u.role]}${u.role === 'guardian' ? `, ${repo.patientById(u.patientId)?.name} 님` : ''})`;
function detail(u) {
  const p = u.role === 'therapist' ? null : repo.patientById(u.patientId);
  const bits = u.role === 'patient' ? [p.birthYear && `${p.birthYear}년생`, [p.sido, p.sigungu].filter(Boolean).join(' ')] : u.role === 'guardian' ? [`${p.name} 님의 ${u.relation}`, p.birthYear && `환자 ${p.birthYear}년생`] : [[u.sido, (u.areas || []).join(', ')].filter(Boolean).join(' ')];
  return [...bits, `${fmtDay(ymd(new Date(u.createdAt)))} 등록`].filter(Boolean).join(' · ');
}

export const landing = () => {
  const recent = recentIds().map(repo.userById).filter(Boolean);
  return html`<div class="land">
  <header class="land-top">${logo()}<nav class="row" aria-label="안내"><a class="btn quiet" href="#/about">서비스 소개</a><a class="btn quiet" href="#/knee">무릎 움직임 평가</a><a class="btn quiet" href="${ART ? '#/rom' : WEB ? './rom/' : '/rom/'}">ROM·자세 정렬 측정</a>${ART || WEB || location.hostname === 'localhost' ? html`<button class="btn line" data-act="phone">휴대폰 연결</button>` : ''}<button class="btn line" data-act="together">세 화면 함께 보기</button></nav></header>
  <main id="main" style="max-width:none;padding:0;margin:0">
    <section class="hero"><div class="hero-in">
      <div class="hero-text"><h1>병원 가는 길이<br>재활의 벽이 되지 않게</h1>
        <p>집에서 운동하면 카메라가 관절 각도와 횟수를 재고, 그 기록을 보호자와 물리치료사가 함께 봅니다. 방문재활도 여기서 신청합니다.</p></div>
      ${figure('knee-ext', 'R', { live: true })}
    </div></section>
    <section class="roles">
      ${recent.length ? html`<div class="stack-s"><h2>최근에 들어온 사람</h2><div class="row">${recent.map((u) => html`<button class="btn line" data-act="enter" data-id="${u.id}">${label(u)}</button>`)}</div></div>` : ''}
      <h2 style="font-size:1.5rem">이름을 적고 시작하세요</h2>
      <div class="role-grid">${Object.entries(CARDS).map(([role, c]) => html`<form class="card role" data-form="enter" data-role="${role}"><h3>${icon(c.icon)}${ROLES[role]}</h3><p class="muted">${c.text}</p>
        <div class="stack-s">${c.fields()}<button class="btn"><span>${ROLES[role]}로 시작</span>${icon('arrow')}</button></div></form>`)}</div>
      <p class="muted">${PRIVACY()}</p>
    </section>
  </main></div>`;
};

/* 아티팩트: 작은 창이 열리지 않는 환경이면 빈 화면 대신 까닭을 알린다. */
export const frameSeen = (frame) => { frame.dataset.seen = '1'; };
const checkFrames = () => document.querySelectorAll('.panes iframe:not([data-seen])').forEach((f) => { const p = document.createElement('p'); p.className = 'card'; p.style.cssText = 'color:var(--ink);align-self:start'; p.textContent = '이 화면에서는 작은 창을 열 수 없습니다. 브라우저 창을 따로 열어 각각 들어가 주세요.'; f.replaceWith(p); });

export function together({ params }) {
  if (ART) setTimeout(checkFrames, 20000);
  const p = repo.patientById(params[0]);
  if (!p) return html`<div class="card stack" style="max-width:32rem;margin:3rem auto"><h1>환자를 찾을 수 없습니다</h1><a class="btn" href="#/">첫 화면으로</a></div>`;
  const of = (role) => repo.users(role).find((u) => u.patientId === p.id);
  const pane = (title, u, path, empty) => html`<section><h2>${title}${u ? `: ${u.name}` : ''}</h2>${u ? html`<iframe title="${title} 화면" ${ART ? html`name="onrehab:as=${u.id}&embed=1" src="./index.html${path}"` : html`src="./index.html?as=${u.id}&embed=1${path}"`} allow="camera"></iframe>` : html`<p class="card" style="color:var(--ink);align-self:start">${empty}</p>`}</section>`;
  const t = p.therapistId ? repo.userById(p.therapistId) : null;
  return html`<div class="present"><header>${logo()}<p>세 화면이 같은 ${WEB ? '기록을' : '데이터베이스를'} 봅니다. 한쪽에서 바꾸면 나머지에 나타납니다.</p><a class="btn line sm" href="#/">나가기</a></header>
    <div class="panes">${pane('환자', of('patient'), '#/p/home', '')}${pane('보호자', of('guardian'), '#/g/home', '아직 연결된 보호자가 없습니다. 첫 화면에서 보호자 이름과 환자 이름을 적고 시작하면 연결됩니다.')}${pane('물리치료사', t, '#/t/home', '아직 담당 물리치료사가 없습니다. 물리치료사가 환자를 추가하거나 방문을 승인하면 연결됩니다.')}</div></div>`;
}

const row = (act, data, title, sub) => html`<li><button class="btn line wide" style="justify-content:space-between;text-align:left" data-act="${act}" ${data}><span>${title}<br><span class="muted small" style="font-weight:500">${sub}</span></span>${icon('arrow')}</button></li>`;

const PHONE_HELP = {
  off: '지금은 PC 전용으로 실행 중입니다. 검은 창을 닫고 start-phone.bat으로 다시 실행해 주세요. 처음 한 번은 phone-setup.bat을 먼저 실행해야 합니다.',
  network: 'PC가 Wi-Fi에 연결되어 있지 않습니다. 연결한 뒤 start-phone.bat을 다시 실행해 주세요.',
  start: '휴대폰 연결을 시작하지 못했습니다. 이미 실행 중인 ON:REHAB 창을 모두 닫고 start-phone.bat을 다시 실행해 주세요.',
};
async function phoneDialog() {
  if (WEB) {
    openDialog('휴대폰으로 열기', html`<div class="stack">${raw(qrSvg(location.origin + location.pathname))}
    <ol class="steps"><li><span>휴대폰 카메라로 QR 코드를 찍어 Chrome이나 Safari에서 엽니다. 로그인은 필요 없습니다.</span></li><li><span>운동을 시작할 때 카메라 사용을 허용합니다.</span></li></ol>
    <p class="muted">기록은 기기마다 따로 저장되므로 이 기기의 기록이 휴대폰에 나타나지는 않습니다.</p></div>`);
    return;
  }
  if (ART) {
    openDialog('휴대폰 연결', html`<div class="stack">${raw(qrSvg(ART_URL))}
    <ol class="steps"><li><span>휴대폰 카메라로 QR 코드를 찍어 Chrome이나 Safari에서 엽니다. 같은 Wi-Fi가 아니어도 됩니다.</span></li><li><span>이 페이지를 볼 수 있는 Claude 계정으로 로그인합니다.</span></li><li><span>Claude 모바일 앱에서 열면 카메라를 쓸 수 없습니다.</span></li></ol>
    <p class="muted">다른 사람에게 보여 주려면 먼저 이 페이지의 공유 메뉴에서 그 사람을 초대해야 합니다.</p></div>`);
    return;
  }
  const info = await (await fetch('/api/phone', { cache: 'no-store' })).json();
  openDialog('휴대폰 연결', info.url ? html`<div class="stack">${raw(qrSvg(info.url))}
    <ol class="steps"><li><span>휴대폰을 이 PC와 같은 Wi-Fi에 연결합니다.</span></li><li><span>휴대폰 카메라로 QR 코드를 찍어 엽니다.</span></li><li><span>'안전하지 않음' 경고가 나오면 고급 또는 세부사항을 눌러 계속 진행합니다. 이 PC가 직접 만든 인증서라서 나오는 경고입니다. 주소가 <b>${new URL(info.url).host}</b>인지 확인하세요.</span></li></ol>
    <p class="muted">연결한 휴대폰은 이 PC와 똑같이 모든 사람의 이름으로 들어갈 수 있습니다. QR 코드는 믿는 사람에게만 보여 주세요.</p>
    <button class="btn danger" data-act="phone-reset">연결된 휴대폰 모두 끊기</button></div>` : html`<p>${PHONE_HELP[info.error]}</p>`);
}

export const actions = {
  phone: phoneDialog,
  'phone-reset': async () => {
    const r = await fetch('/api/phone/reset', { method: 'POST' });
    if (!r.ok) throw new Error('끊지 못했습니다. 다시 시도해 주세요.');
    await phoneDialog(); toast('모두 끊었습니다. 새 QR 코드로 다시 연결할 수 있습니다.');
  },
  enter: (el, ctx) => { closeDialog(); ctx.login(el.dataset.id); },
  'enter-new': (el, ctx) => { const { role, name: n, pid } = el.dataset; const id = repo.register(role, n, pid || null); closeDialog(); ctx.login(id); },
  together: () => openDialog('세 화면 함께 보기', html`<form class="stack" data-form="together"><p>환자, 보호자, 물리치료사 화면을 나란히 띄웁니다. 큰 화면에서 쓰세요.</p>${name('환자 이름')}<button class="btn">열기</button></form>`),
  'together-open': (el) => { closeDialog(); location.hash = `#/together/${el.dataset.id}`; },
};
export const forms = {
  enter: (f, el) => {
    const role = el.dataset.role, n = f.name.trim(), people = repo.findPeople(role, n, f.patientName);
    if (!n) throw new Error('이름을 적어 주세요.');
    let targets = [null];
    if (role === 'guardian') {
      targets = repo.patientsNamed(f.patientName);
      if (!targets.length) { openDialog('환자를 찾지 못했습니다', html`<p>'${f.patientName}' 님이 아직 등록되어 있지 않습니다. 이름을 다시 확인하거나, 환자 칸에서 먼저 시작한 뒤 다시 들어와 주세요.</p>`); return; }
    }
    const fresh = targets.filter((p) => !p || !people.some((u) => u.patientId === p.id));
    const make = (p) => row('enter-new', html`data-role="${role}" data-name="${n}" data-pid="${p?.id ?? ''}"`, p ? `${p.name} 님의 보호자로 새로 시작` : people.length ? '이름이 같은 다른 사람입니다. 새로 시작' : '새로 시작하기', p ? [p.birthYear && `환자 ${p.birthYear}년생`, `${fmtDay(ymd(new Date(p.createdAt)))} 등록`].filter(Boolean).join(' · ') : '빈 기록으로 시작합니다.');
    openDialog(people.length ? `${n} 님이 맞으신가요?` : `${n} 님은 처음이시네요`, html`<ul class="stack-s">${people.map((u) => row('enter', html`data-id="${u.id}"`, `${u.name} 님으로 들어가기`, detail(u)))}${(role === 'guardian' ? fresh : [null]).map(make)}</ul>`);
  },
  together: (f) => {
    const ps = repo.patientsNamed(f.name);
    if (!ps.length) throw new Error('그 이름의 환자가 없습니다.');
    if (ps.length === 1) { closeDialog(); location.hash = `#/together/${ps[0].id}`; return; }
    openDialog('어느 분인가요?', html`<ul class="stack-s">${ps.map((p) => row('together-open', html`data-id="${p.id}"`, p.name, [p.birthYear && `${p.birthYear}년생`, `${fmtDay(ymd(new Date(p.createdAt)))} 등록`].filter(Boolean).join(' · ')))}</ul>`);
  },
};
