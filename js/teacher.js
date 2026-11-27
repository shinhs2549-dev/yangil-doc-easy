// 교사용 화면: 담임 → 학년부장 → 교감 → 교장 결재, 통보서 자동 작성, 날짜 수기 수정
import { SCHOOL, DEMO } from './config.js';
import { store, DEMO_JOIN_CODE, DEMO_ADMIN_CODE } from './store.js';
import * as Cal from './calendar.js';
import { applicationPageHTML, reportPageHTML, previewPages, printPages, savePdf, pdfName, reportPdfName, bothPdfName } from './form-pdf.js';
import { passwordModal } from './account.js';
import { absTeacherHome, absTeacherDetail, absTodoCount } from './absence-teacher.js';
import { scoreTeacherHome } from './score-teacher.js';
import { SignPad } from './sign.js';
import { $, $$, esc, toast, dialog, prompt, chip, chipR, LEARN, periodText } from './ui.js';

const root = $('#app');
const CLASSES = 8; // 학년당 학급 수
const T = { me: null, apps: [], abs: [], mode: 'trip', tab: 'todo', atab: 'todo', q: '', sel: new Set(), busy: false, resize: null };

// 결재 순서
const FLOW = [
  { status: 'submitted', key: 'homeroom', label: '담임', next: 'hr_ok',
    can: (d, a) => d.homeroom && +d.homeroom.grade === a.student.grade && +d.homeroom.cls === a.student.cls },
  { status: 'hr_ok', key: 'head', label: '부장', next: 'head_ok', can: (d, a) => d.head && +d.head.grade === a.student.grade },
  { status: 'head_ok', key: 'vice', label: '교감', next: 'vice_ok', can: d => !!d.vice },
  { status: 'vice_ok', key: 'principal', label: '교장', next: 'approved', can: d => !!d.principal }
];
const D = e => e.kind === 'report' ? e.a.report : e.a; // 결재 대상 문서
const stageOf = doc => doc && FLOW.find(f => f.status === doc.status);
const myTurn = e => { if (e.kind === 'track') return false; const f = stageOf(D(e)); return !!(f && f.can(T.me.duties || {}, e.a)); };
const IN_PROGRESS = ['guardian_pending', 'submitted', 'hr_ok', 'head_ok', 'vice_ok'];
const fmtN = n => Number.isInteger(n) ? n : +n.toFixed(1);

if (DEMO) document.body.insertAdjacentHTML('afterbegin', `<div class="demo-bar">체험 모드 · 가입 코드 담임 <b>${DEMO_JOIN_CODE}</b> / 부장·교감·교장 <b>${DEMO_ADMIN_CODE}</b> · <a href="demo.html">시연 안내로</a></div>`);

store.onAuth(async u => {
  if (T.busy) return;
  if (!u) return login();
  if (u.role !== 'teacher') return notTeacher();
  T.me = u; startMode(); await load(); home();
});
// 담임·부장·교감·교장이 아닌 교과 선생님은 성적 확인 화면부터
function startMode() {
  const d = T.me?.duties || {};
  if (!d.homeroom && !d.head && !d.vice && !d.principal) T.mode = 'score';
}

function dutyText(d = {}) {
  const t = [];
  if (d.homeroom) t.push(`${d.homeroom.grade}학년 ${d.homeroom.cls}반 담임`);
  if (d.head) t.push(`${d.head.grade}학년부장`);
  if (d.vice) t.push('교감');
  if (d.principal) t.push('교장');
  return t.join(' · ') || '교과 담당';
}

async function load() {
  const by = (a, b) => (b.requestedAt || b.createdAt || 0) - (a.requestedAt || a.createdAt || 0);
  const [apps, abs] = await Promise.all([store.listForStaff(T.me), store.absForStaff(T.me)]);
  T.apps = apps.sort(by); T.abs = abs.sort(by);
}

// 공통 상단: 이름·버튼 + 교외체험학습/결석계 전환
function chromeTop() {
  const me = T.me, tripN = T.apps.flatMap(entriesOf).filter(myTurn).length, absN = absTodoCount(tctx());
  return `
  <header class="top"><div><b>${esc(me.name)}</b> 선생님 <span class="muted">${esc(dutyText(me.duties))}</span></div>
    <div class="hdr-btns"><button class="btn sm ghost" id="sign">내 서명</button><button class="btn sm ghost" id="pw">비밀번호</button><button class="btn sm ghost" id="out">로그아웃</button></div></header>
  <main class="wrap wide">
    ${me.sign ? '' : `<p class="note amber row">결재란·확인서에 들어갈 서명(또는 도장)을 먼저 등록해 주세요. <button class="btn sm" id="sign2">서명 등록</button></p>`}
    <div class="seg main-seg">
      <label><input type="radio" name="mode" value="trip" ${T.mode === 'trip' ? 'checked' : ''}><span>교외체험학습${tripN ? ` <b class="badge">${tripN}</b>` : ''}</span></label>
      <label><input type="radio" name="mode" value="abs" ${T.mode === 'abs' ? 'checked' : ''}><span>결석계${absN ? ` <b class="badge">${absN}</b>` : ''}</span></label>
      <label><input type="radio" name="mode" value="score" ${T.mode === 'score' ? 'checked' : ''}><span>성적 확인</span></label>
    </div>`;
}
function bindChrome() {
  $('#out').onclick = async () => { await store.logout(); T.me = null; login(); };
  $('#pw').onclick = () => passwordModal(T.me);
  $('#sign').onclick = () => signModal(); $('#sign2') && ($('#sign2').onclick = () => signModal());
  $$('[name=mode]').forEach(r => r.onchange = () => { T.mode = r.value; T.q = ''; home(); });
}
// 결석계 모듈에 넘겨주는 공용 도구
function tctx() {
  return { T, root, store, home, load, chromeTop, bindChrome, toast, dialog, prompt, smsHref,
    detail: a => absTeacherDetail(tctx(), a) };
}

function notTeacher() {
  root.innerHTML = `<div class="auth"><div class="card center"><p>학생 계정으로 로그인되어 있습니다.</p>
    <a class="btn primary block" href="index.html">학생 화면으로</a><button class="btn block" id="out">로그아웃</button></div></div>`;
  $('#out').onclick = async () => { await store.logout(); login(); };
}

/* ---------------- 로그인 · 가입 ---------------- */
function login() {
  const opt = (n, sel) => Array.from({ length: n }, (_, i) => `<option ${sel === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('');
  root.innerHTML = `
  <div class="auth">
    <div class="brand"><div class="logo">✓</div><h1>체험학습 · 결석계</h1><p>${SCHOOL.name} 교사용</p></div>
    <div class="card">
      <div class="tabs"><button class="on" data-t="fLogin">로그인</button><button data-t="fReg">교사 등록</button></div>
      <form id="fLogin" class="stack">
        <label>아이디<input name="tid" autocomplete="username" autocapitalize="off" required></label>
        <label>비밀번호<input name="pw" type="password" autocomplete="current-password" required></label>
        <button class="btn primary block">로그인</button>
      </form>
      <form id="fReg" class="stack" hidden>
        <label>아이디 <small>영문·숫자 4자 이상</small><input name="tid" autocapitalize="off" required></label>
        <label>비밀번호 <small>6자 이상</small><input name="pw" type="password" autocomplete="new-password" required></label>
        <label>이름<input name="name" required></label>
        <div class="duty-box">
          <p class="sub-h" style="margin-top:0">맡은 업무 <small>해당하는 것 모두 · 교과만 담당하면 고르지 않아도 됩니다</small></p>
          <label class="check"><input type="checkbox" name="isHr"> <span>담임</span>
            <select name="hrGrade">${opt(3, 2)}</select>학년 <select name="hrCls">${opt(CLASSES, 1)}</select>반</label>
          <label class="check"><input type="checkbox" name="isHead"> <span>학년부장</span>
            <select name="headGrade">${opt(3, 2)}</select>학년</label>
          <p class="hint">담임은 자기 반, 학년부장은 자기 학년 신청서만 보고 결재합니다. 등록 후에는 바꿀 수 없으니 정확히 골라 주세요.</p>
          <label class="check"><input type="checkbox" name="isVice"> <span>교감</span></label>
          <label class="check"><input type="checkbox" name="isPrin"> <span>교장</span></label>
        </div>
        <label>가입 코드 <small>부장·교감·교장은 관리자 코드</small><input name="code" required></label>
        <button class="btn primary block">등록하기</button>
      </form>
      <p class="err" id="authErr"></p>
    </div>
    <p class="center sm"><a href="index.html">학생 화면으로 →</a></p>
  </div>`;
  $$('.tabs button').forEach(b => b.onclick = () => {
    $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#fLogin').hidden = b.dataset.t !== 'fLogin'; $('#fReg').hidden = b.dataset.t !== 'fReg';
    $('#authErr').textContent = '';
  });
  const err = m => { $('#authErr').textContent = m; };
  $('#fLogin').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    T.busy = true;
    try { T.me = await store.loginTeacher(fd.get('tid').trim(), fd.get('pw')); if (T.me.role !== 'teacher') throw new Error('교사 계정이 아닙니다.'); startMode(); await load(); home(); }
    catch (x) { err(x.message); }
    finally { T.busy = false; }
  };
  $('#fReg').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), tid = fd.get('tid').trim(), pw = fd.get('pw');
    if (!/^[A-Za-z0-9]{4,20}$/.test(tid)) return err('아이디는 영문·숫자 4~20자로 해 주세요.');
    if (pw.length < 6) return err('비밀번호는 6자 이상이어야 합니다.');
    const duties = {
      homeroom: fd.get('isHr') ? { grade: +fd.get('hrGrade'), cls: +fd.get('hrCls') } : null,
      head: fd.get('isHead') ? { grade: +fd.get('headGrade') } : null,
      vice: !!fd.get('isVice'), principal: !!fd.get('isPrin')
    };
    T.busy = true;
    try {
      T.me = await store.registerTeacher({ tid, pw, name: fd.get('name').trim(), duties, joinCode: fd.get('code').trim() });
      T.apps = []; startMode(); await load(); home(); signModal(true);
    } catch (x) { err(x.message); }
    finally { T.busy = false; }
  };
}

/* ---------------- 목록 ---------------- */
// 결재 대상 하나 = 신청서(kind:'app') 또는 결과보고서(kind:'report')
const entriesOf = a => [{ a, kind: 'app' }, ...(a.report && a.report.status !== 'draft' ? [{ a, kind: 'report' }] : [])];
const allEntries = () => T.apps.flatMap(entriesOf);
const reportDue = a => Cal.addDays(Cal.endOf(a), SCHOOL.reportDeadlineDays);
const reportOverdue = a => a.status === 'approved' && (!a.report || ['draft', 'returned'].includes(a.report.status)) && Cal.todayStr() > reportDue(a);

const TABS = [
  ['todo', '결재할 문서', () => allEntries().filter(myTurn)],
  ['progress', '진행 중', () => allEntries().filter(e => IN_PROGRESS.includes(D(e).status) && !myTurn(e))],
  ['report', '결과보고서', () => T.apps.filter(a => a.status === 'approved').map(a => ({ a, kind: 'track' }))
    .sort((x, y) => rank(x.a) - rank(y.a) || reportDue(x.a).localeCompare(reportDue(y.a)))],
  ['done', '허가 완료', () => T.apps.filter(a => a.status === 'approved').map(a => ({ a, kind: 'app' }))],
  ['closed', '반려·불허', () => allEntries().filter(e => ['returned', 'rejected'].includes(D(e).status))],
  ['all', '전체', () => T.apps.map(a => ({ a, kind: 'app' }))]
];
// 보고서 현황 정렬: 기한 지남 → 미제출 → 진행 중 → 완료
function rank(a) {
  const r = a.report;
  if (reportOverdue(a)) return 0;
  if (!r || ['draft', 'returned'].includes(r.status)) return 1;
  if (r.status !== 'approved') return 2;
  return 3;
}

function home() {
  if (T.resize) { window.removeEventListener('resize', T.resize); T.resize = null; }
  if (T.mode === 'abs') return absTeacherHome(tctx());
  if (T.mode === 'score') return scoreTeacherHome(tctx());
  const me = T.me, q = T.q.trim();
  const list = TABS.find(t => t[0] === T.tab)[2]()
    .filter(e => !q || `${e.a.student.sid} ${e.a.student.name} ${e.a.destination || ''}`.includes(q));
  const todoN = allEntries().filter(myTurn).length;
  const overN = T.apps.filter(reportOverdue).length;
  const key = e => `${e.a.id}:${e.kind}`;
  T.sel = new Set([...T.sel].filter(k => list.some(e => key(e) === k && myTurn(e))));
  root.innerHTML = `${chromeTop()}
    <div class="tabs2">${TABS.map(([k, t]) => `<button data-tab="${k}" class="${T.tab === k ? 'on' : ''}">${t}${k === 'todo' && todoN ? ` <span class="badge">${todoN}</span>` : ''}${k === 'report' && overN ? ` <span class="badge">${overN}</span>` : ''}</button>`).join('')}</div>
    <div class="toolbar">
      <input id="q" placeholder="이름·학번·목적지 검색" value="${esc(T.q)}">
      <button class="btn sm" id="reload">새로고침</button>
      ${T.tab === 'todo' && list.length ? `<button class="btn sm" id="selAll">전체 선택</button><button class="btn sm primary" id="bulk" ${T.sel.size ? '' : 'disabled'}>선택 결재 (${T.sel.size})</button>` : ''}
    </div>
    ${list.length ? list.map(row).join('') : `<p class="empty">${T.tab === 'todo' ? '지금 결재할 문서가 없습니다.' : '해당하는 문서가 없습니다.'}</p>`}
  </main>`;
  bindChrome();
  $$('.tabs2 button').forEach(b => b.onclick = () => { T.tab = b.dataset.tab; home(); });
  $('#q').oninput = e => { T.q = e.target.value; const pos = e.target.selectionStart; home(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#reload').onclick = async () => { await load(); home(); toast('새로 불러왔습니다.'); };
  $$('.row-app').forEach(el => el.onclick = e => {
    const k = el.dataset.key;
    if (e.target.closest('.selbox')) {
      if (e.target.tagName === 'INPUT') { e.target.checked ? T.sel.add(k) : T.sel.delete(k); const b = $('#bulk'); b.disabled = !T.sel.size; b.textContent = `선택 결재 (${T.sel.size})`; }
      return;
    }
    const [id, kind] = k.split(':');
    detail(T.apps.find(a => a.id === id), kind === 'report' ? 'report' : 'app');
  });
  if ($('#selAll')) $('#selAll').onclick = () => { const all = list.every(e => T.sel.has(key(e))); list.forEach(e => all ? T.sel.delete(key(e)) : T.sel.add(key(e))); home(); };
  if ($('#bulk')) $('#bulk').onclick = () => bulkApprove(list.filter(e => T.sel.has(key(e)) && myTurn(e)));
}

function row(e) {
  const a = e.a, st = a.student, md = x => x.slice(5).replace('-', '/');
  const long = a.type === 'day' && a.days >= SCHOOL.longTripDays;
  let chips, sub;
  if (e.kind === 'track') {
    const r = a.report, due = reportDue(a);
    chips = chipR(r?.status) + (reportOverdue(a) ? '<span class="chip red">마감 지남</span>' : '') + (r?.late ? '<span class="chip red">기한 경과 제출</span>' : '');
    sub = `${periodText(a)} · 보고서 마감 ${md(due)}`;
  } else if (e.kind === 'report') {
    chips = '<span class="kind">결과보고서</span>' + chipR(a.report.status) + (a.report.late ? '<span class="chip red">기한 경과 제출</span>' : '');
    sub = `${periodText(a)}${a.report.submitDate ? ` · 제출 ${md(a.report.submitDate)}` : ''}`;
  } else {
    chips = '<span class="kind">신청서</span>' + chip(a.status) + (a.late ? '<span class="chip red">기한 경과</span>' : '') + (long ? '<span class="chip amber">5일 이상 · 주1회 통화</span>' : '')
      + (a.status === 'approved' ? chipR(a.report?.status) : '');
    sub = `${periodText(a)}${a.applyDate ? ` · 신청 ${md(a.applyDate)}` : ''}`;
  }
  const k = `${a.id}:${e.kind}`;
  return `<article class="card row-app" data-key="${k}">
    ${T.tab === 'todo' && myTurn(e) ? `<label class="selbox"><input type="checkbox" ${T.sel.has(k) ? 'checked' : ''}></label>` : ''}
    <div class="ra-main">
      <div class="chips">${chips}</div>
      <div class="ra-who"><b>${st.grade}-${st.cls} ${st.num}번 ${esc(st.name)}</b> <span class="muted">· ${esc(a.destination || '')}</span></div>
      <div class="muted sm">${sub}</div>
    </div>
    <span class="ra-go">›</span>
  </article>`;
}

async function bulkApprove(items) {
  if (!items.length) return;
  const ok = await dialog(`<b>${items.length}건</b>을 결재할까요?<br><small class="muted">${items.map(e => `${esc(e.a.student.name)}(${e.kind === 'report' ? '보고서' : '신청서'})`).join(', ')}</small>`,
    [{ label: '취소', value: false }, { label: '결재', value: true, cls: 'primary' }]);
  if (!ok) return;
  let n = 0;
  for (const e of items) { try { await approve(e); n++; } catch (x) { console.error(x); } }
  T.sel.clear(); await load(); home();
  toast(`${n}건 결재했습니다.`);
}

/* ---------------- 결재 처리 ---------------- */
async function approve(e) {
  const a = e.a, doc = D(e), f = stageOf(doc), today = Cal.todayStr();
  if (!myTurn(e)) throw new Error('결재 권한이 없습니다.');
  const rec = { name: T.me.name, sign: T.me.sign || '', date: today, at: Date.now(), uid: T.me.uid };
  const approvals = { ...(doc.approvals || {}), [f.key]: rec };
  if (e.kind === 'report') {
    await store.update(a.id, { 'report.status': f.next, 'report.approvals': approvals });
    Object.assign(a.report, { status: f.next, approvals });
    return;
  }
  const patch = { status: f.next, approvals };
  if (f.next === 'approved') {
    const hr = approvals.homeroom || {};
    const mine = await store.listByStudent(a.studentUid);
    const prev = mine.filter(x => x.id !== a.id && x.status === 'approved' && x.schoolYear === a.schoolYear)
      .reduce((s, x) => s + (Number(x.days) || 0), 0);
    patch.notice = { date: today, teacherName: hr.name || '', teacherSign: hr.sign || '', cumulative: fmtN(prev + (Number(a.days) || 0)) };
  }
  await store.update(a.id, patch);
  Object.assign(a, patch);
}

async function returnDoc(e) {
  const a = e.a, f = stageOf(D(e)), rep = e.kind === 'report';
  const reason = await prompt(`<b>${esc(a.student.name)}</b> 학생 ${rep ? '결과보고서' : '신청서'}를 <b>반려</b>합니다.<br><small class="muted">학생이 고친 뒤 보호자 확인부터 다시 받습니다. 지금까지의 결재는 지워집니다.</small>`,
    { placeholder: '반려 사유 (학생·보호자에게 보입니다)', okLabel: '반려', okCls: 'danger' });
  if (reason == null) return false;
  const by = `${T.me.name}(${f ? f.label : ''})`;
  if (rep) await store.update(a.id, { 'report.status': 'returned', 'report.returnReason': reason, 'report.returnedBy': by,
    'report.approvals': {}, 'report.guardianSign': null, 'report.guardianSignName': null, 'report.guardianSignedAt': null });
  else await store.update(a.id, { status: 'returned', returnReason: reason, returnedBy: by, approvals: {}, notice: null,
    guardianSign: null, guardianSignName: null, guardianSignedAt: null });
  return true;
}

async function rejectApp(a) {
  const f = stageOf(a);
  const reason = await prompt(`<b>${esc(a.student.name)}</b> 학생 체험학습을 <b>불허</b>합니다.<br><small class="muted">불허하면 이 신청서는 다시 고칠 수 없습니다.</small>`,
    { placeholder: '불허 사유 (학생·보호자에게 보입니다)', okLabel: '불허', okCls: 'danger' });
  if (reason == null) return false;
  await store.update(a.id, { status: 'rejected', rejectReason: reason, rejectedBy: `${T.me.name}(${f ? f.label : ''})` });
  return true;
}

/* ---------------- 상세 ---------------- */
function detail(a, kind = 'app') {
  if (T.resize) { window.removeEventListener('resize', T.resize); T.resize = null; }
  const hasReport = a.report && a.report.status !== 'draft';
  if (kind === 'report' && !hasReport) kind = 'app';
  const e = { a, kind }, doc = D(e), rep = kind === 'report';
  const st = a.student, g = a.guardian || {}, l = a.leader || {};
  const learn = (LEARN.find(x => x[0] === (rep ? doc.learnType : a.learnType)) || [, ''])[1];
  const ap = doc.approvals || {}, mine = myTurn(e), f = stageOf(doc);
  const step = (k, label) => {
    const v = ap[k], cur = f?.key === k && !['returned', 'rejected'].includes(doc.status);
    return `<li class="${v ? 'ok' : cur ? 'cur' : ''}"><b>${label}</b><span>${v ? `${esc(v.name)} · ${v.date.slice(5).replace('-', '/')}` : cur ? '결재 대기' : '-'}</span></li>`;
  };
  const gUrl = new URL('guardian.html?id=' + encodeURIComponent(a.id) + (rep ? '&doc=report' : ''), location.href).href;
  const msg = smsText(a, kind, gUrl);
  const dateRow = (name, label, val) => `<label>${label}<input type="date" name="${name}" value="${esc(val || '')}"></label>`;
  const md = x => x.slice(5).replace('-', '/');

  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>${st.grade}-${st.cls} ${st.num}번 ${esc(st.name)}</b><span style="width:60px"></span></header>
  <main class="wrap wide">
    <div class="tabs2 doc-tabs"><button data-k="app" class="${!rep ? 'on' : ''}">신청서 · 통보서</button>
      <button data-k="report" class="${rep ? 'on' : ''}" ${hasReport ? '' : 'disabled'}>결과보고서${hasReport ? '' : ' (미제출)'}</button></div>
    <div class="detail">
    <div class="doc-pane"><div id="doc"></div></div>
    <div class="side">
      <section class="card">
        <div class="chips">${rep ? chipR(doc.status) + (doc.late ? '<span class="chip red">기한 경과 제출</span>' : '')
                                 : chip(a.status) + (a.late ? '<span class="chip red">기한 경과 신청</span>' : '')}</div>
        <dl class="sum" style="margin-top:10px">
          <div><dt>기간</dt><dd>${esc(periodText(a))}</dd></div>
          ${rep ? `<div><dt>제목</dt><dd>${esc(doc.title || '')}</dd></div>
                   <div><dt>동반자</dt><dd>${esc(doc.companion || '')}</dd></div>
                   <div><dt>마감</dt><dd>${md(reportDue(a))}${doc.submitDate ? ` · 제출 ${md(doc.submitDate)}` : ''}</dd></div>`
                : `<div><dt>학습 형태</dt><dd>${esc(learn)}</dd></div>
                   <div><dt>목적지</dt><dd>${esc(a.destination || '')}${a.lodging ? `<br><small>숙박: ${esc(a.lodging)}</small>` : ''}</dd></div>
                   <div><dt>인솔자</dt><dd>${esc(l.name || '')} (${esc(l.rel || '')}) ${esc(l.phone || '')}</dd></div>`}
          <div><dt>보호자</dt><dd>${esc(g.name || '')} (${esc(g.rel || '')}) <a href="tel:${esc((g.phone || '').replace(/\D/g, ''))}">${esc(g.phone || '')}</a></dd></div>
          <div><dt>학생</dt><dd><a href="tel:${esc((a.studentPhone || '').replace(/\D/g, ''))}">${esc(a.studentPhone || '')}</a></dd></div>
        </dl>
        ${doc.status === 'returned' ? `<p class="note red">반려 사유: ${esc(doc.returnReason || '')} <small>(${esc(doc.returnedBy || '')})</small></p>` : ''}
        ${!rep && a.status === 'rejected' ? `<p class="note red">불허 사유: ${esc(a.rejectReason || '')} <small>(${esc(a.rejectedBy || '')})</small></p>` : ''}
        ${!rep && a.status === 'approved' && !hasReport ? `<p class="note ${reportOverdue(a) ? 'red' : ''}">결과보고서 ${a.report?.status === 'draft' ? '작성 중' : '미제출'} · 마감 ${md(reportDue(a))}${reportOverdue(a) ? ' (지남)' : ''}</p>` : ''}
        <ol class="flow">${step('homeroom', '담임')}${step('head', '부장')}${step('vice', '교감')}${step('principal', '교장')}</ol>
      </section>

      ${mine ? `<section class="card act-card">
        <h2>${rep ? '결과보고서' : '신청서'} ${f.label} 결재</h2>
        ${T.me.sign ? '' : '<p class="note amber">서명이 등록되지 않아 결재란에 이름이 들어갑니다.</p>'}
        <button class="btn primary block big" id="ok">결재(승인)</button>
        ${rep ? '<button class="btn block" id="ret">반려</button>'
              : '<div class="grid2" style="margin-top:8px"><button class="btn" id="ret">반려</button><button class="btn" id="rej">불허</button></div>'}
      </section>` : ''}

      <section class="card">
        <h2>날짜 수정</h2>
        <p class="muted sm">서류에 찍히는 날짜를 직접 바꿀 수 있습니다.</p>
        <form id="dates" class="grid2">
          ${rep ? dateRow('submitDate', '보고서 제출일', doc.submitDate) : dateRow('applyDate', '신청일', a.applyDate)}
          ${ap.homeroom ? dateRow('d_homeroom', '담임 결재일', ap.homeroom.date) : ''}
          ${ap.head ? dateRow('d_head', '부장 결재일', ap.head.date) : ''}
          ${ap.vice ? dateRow('d_vice', '교감 결재일', ap.vice.date) : ''}
          ${ap.principal ? dateRow('d_principal', '교장 결재일', ap.principal.date) : ''}
          ${!rep && a.notice ? dateRow('n_date', '통보서 날짜', a.notice.date) : ''}
        </form>
        <button class="btn sm block" id="saveDates">날짜 저장</button>
      </section>

      <section class="card">
        <h2>서류 · 알림</h2>
        <div class="grid2"><button class="btn" id="pdf">PDF 저장</button><button class="btn" id="print">인쇄</button></div>
        ${hasReport ? '<button class="btn block" id="pdfBoth">신청서+보고서 한 파일로 저장</button>' : ''}
        ${msg ? `<a class="btn block" href="${esc(smsHref(g.phone, msg.guardian))}">보호자에게 문자 (${esc(g.phone || '')})</a>
                 <a class="btn block" href="${esc(smsHref(a.studentPhone, msg.student))}">학생에게 문자</a>` : ''}
        <button class="btn ghost block" id="copyLink">보호자 확인 링크 복사</button>
      </section>
    </div></div>
  </main>`;

  const pages = () => [rep ? reportPageHTML(a) : applicationPageHTML(a)];
  T.resize = previewPages($('#doc'), pages());
  window.addEventListener('resize', T.resize);
  $$('.doc-tabs button').forEach(b => b.onclick = () => { if (!b.disabled) detail(a, b.dataset.k); });
  $('#back').onclick = async () => { await load(); home(); };
  $('#pdf').onclick = async ev => { ev.target.disabled = true; try { await savePdf(pages(), rep ? reportPdfName(a) : pdfName(a)); } catch (x) { toast(x.message); } ev.target.disabled = false; };
  if ($('#pdfBoth')) $('#pdfBoth').onclick = async ev => { ev.target.disabled = true; try { await savePdf([applicationPageHTML(a), reportPageHTML(a)], bothPdfName(a)); } catch (x) { toast(x.message); } ev.target.disabled = false; };
  $('#print').onclick = () => printPages(pages());
  $('#copyLink').onclick = async () => { try { await navigator.clipboard.writeText(gUrl); toast('링크를 복사했습니다.'); } catch { toast(gUrl); } };
  $('#saveDates').onclick = async () => {
    const fd = new FormData($('#dates'));
    const approvals = structuredClone(doc.approvals || {});
    for (const k of ['homeroom', 'head', 'vice', 'principal']) if (approvals[k] && fd.get('d_' + k)) approvals[k].date = fd.get('d_' + k);
    if (rep) {
      const sd = fd.get('submitDate') || doc.submitDate || null;
      await store.update(a.id, { 'report.submitDate': sd, 'report.approvals': approvals });
      Object.assign(a.report, { submitDate: sd, approvals });
    } else {
      const patch = { applyDate: fd.get('applyDate') || a.applyDate, approvals };
      if (a.notice && fd.get('n_date')) patch.notice = { ...a.notice, date: fd.get('n_date') };
      await store.update(a.id, patch); Object.assign(a, patch);
    }
    toast('날짜를 저장했습니다.'); detail(a, kind);
  };
  const reopen = async () => { await load(); detail(T.apps.find(x => x.id === a.id) || a, kind); };
  if (mine) {
    $('#ok').onclick = async () => {
      const fin = f.next === 'approved';
      const ok = await dialog(`<b>${esc(st.name)}</b> 학생 ${rep ? '결과보고서' : '신청서'}를<br><b>${f.label}</b>으로 결재할까요?${fin && !rep ? '<br><small class="muted">최종 허가되며 통보서가 자동 작성됩니다.</small>' : ''}`,
        [{ label: '취소', value: false }, { label: '결재', value: true, cls: 'primary' }]);
      if (!ok) return;
      try {
        await approve(e);
        toast(fin ? (rep ? '결과보고서 결재를 마쳤습니다.' : '최종 허가했습니다. 보호자에게 문자로 알려 주세요.') : '결재했습니다.');
        detail(a, kind);
      } catch (x) { dialog('결재하지 못했습니다.<br><small>' + esc(x.message) + '</small>'); }
    };
    $('#ret').onclick = async () => { if (await returnDoc(e)) { toast('반려했습니다.'); await reopen(); } };
    if ($('#rej')) $('#rej').onclick = async () => { if (await rejectApp(a)) { toast('불허 처리했습니다.'); await reopen(); } };
  }
}

function smsText(a, kind, gUrl) {
  const name = a.student.name, period = periodText(a), head = `[${SCHOOL.name}]`;
  if (kind === 'report') {
    const r = a.report;
    if (r?.status === 'returned') return {
      guardian: `${head} ${name} 학생의 교외체험학습 결과보고서가 반려되었습니다. 사유: ${r.returnReason}. 학생이 수정 후 다시 보내면 확인 부탁드립니다.`,
      student: `${head} 결과보고서가 반려되었어요. 사유: ${r.returnReason}. 앱에서 고쳐서 다시 제출하세요.`
    };
    return null;
  }
  if (a.status === 'approved') {
    const r = a.report, due = reportDue(a).slice(5).replace('-', '/');
    if (Cal.todayStr() >= Cal.endOf(a) && (!r || ['draft', 'returned'].includes(r.status))) return {
      guardian: `${head} ${name} 학생의 교외체험학습 결과보고서 제출 기한은 ${due}입니다. 학생이 작성해 보내면 확인·서명 부탁드립니다.`,
      student: `${head} ${name} 학생, 교외체험학습 결과보고서 제출 기한은 ${due}입니다. 앱에서 작성해 제출하세요.`
    };
    return {
      guardian: `${head} ${name} 학생의 학교장허가 교외체험학습(${period})이 최종 허가되었습니다. 허가 통보서: ${gUrl}${a.type === 'day' && a.days >= SCHOOL.longTripDays ? '\n※ 5일 이상이므로 주 1회 이상 학생이 담임교사와 직접 통화해야 합니다.' : ''}\n※ 체험학습 종료 후 ${SCHOOL.reportDeadlineDays}일 이내 결과보고서를 제출해 주세요.`,
      student: `${head} ${name} 학생, 교외체험학습(${period})이 최종 허가되었어요. 안전하게 다녀오고 끝나면 ${SCHOOL.reportDeadlineDays}일 안에 보고서를 제출하세요.`
    };
  }
  if (a.status === 'returned') return {
    guardian: `${head} ${name} 학생의 교외체험학습 신청서가 반려되었습니다. 사유: ${a.returnReason}. 학생이 수정 후 다시 제출하면 확인 부탁드립니다.`,
    student: `${head} 교외체험학습 신청서가 반려되었어요. 사유: ${a.returnReason}. 앱에서 수정해서 다시 제출하세요.`
  };
  if (a.status === 'rejected') return {
    guardian: `${head} ${name} 학생의 교외체험학습(${period})은 허가되지 않았습니다. 사유: ${a.rejectReason}`,
    student: `${head} 교외체험학습(${period})이 허가되지 않았어요. 사유: ${a.rejectReason}`
  };
  return null;
}
function smsHref(phone, body) {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  return `sms:${(phone || '').replace(/\D/g, '')}${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
}

/* ---------------- 내 서명 ---------------- */
function signModal(first) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="modal-box dlg" style="max-width:460px"><div class="dlg-body" style="text-align:left">
    <b>${first ? '등록 완료! 결재에 쓸 서명을 등록해 주세요' : '내 서명(도장) 등록'}</b>
    <p class="muted sm">결재란과 통보서 (인) 자리에 들어갑니다.</p>
    ${T.me.sign ? `<p class="sm">현재 서명: <img src="${T.me.sign}" style="height:40px;vertical-align:middle"></p>` : ''}
    <div class="pad-wrap"><canvas class="pad" style="height:150px"></canvas><span class="pad-ph">손가락이나 마우스로 서명</span></div>
    <div class="row" style="margin-top:6px"><button class="btn sm ghost" data-a="clr">지우기</button>
      <label class="btn sm" style="margin:0">도장 이미지 올리기<input type="file" accept="image/*" hidden></label></div>
    <p class="err"></p></div>
    <div class="dlg-btns"><button class="btn" data-a="no">${first ? '나중에' : '닫기'}</button><button class="btn primary" data-a="ok">저장</button></div></div>`;
  document.body.appendChild(m);
  const pad = new SignPad(m.querySelector('.pad'));
  let uploaded = '';
  m.querySelector('.pad').addEventListener('pointerdown', () => m.querySelector('.pad-ph')?.remove(), { once: true });
  m.querySelector('input[type=file]').onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 300 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      uploaded = c.toDataURL('image/png');
      m.querySelector('.pad-wrap').innerHTML = `<img src="${uploaded}" style="max-height:150px;display:block;margin:auto">`;
    };
    img.src = URL.createObjectURL(file);
  };
  m.addEventListener('click', async e => {
    const a = e.target.dataset.a;
    if (a === 'clr') { pad.clear(); uploaded = ''; }
    if (a === 'no') { m.remove(); }
    if (a === 'ok') {
      const sign = uploaded || (pad.isEmpty() ? '' : pad.toDataURL());
      if (!sign) { m.querySelector('.err').textContent = '서명하거나 도장 이미지를 올려 주세요.'; return; }
      await store.updateProfile(T.me.uid, { sign });
      T.me.sign = sign; m.remove(); toast('서명을 저장했습니다.'); home();
    }
  });
}
