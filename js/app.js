// 학생용 화면: 로그인 → 신청 목록 → 신청서 작성 → 보호자 링크 전송
import { SCHOOL, DEMO } from './config.js';
import { store } from './store.js';
import * as Cal from './calendar.js';
import { CALENDAR_LOADED } from './calendar-data.js';
import { applicationPageHTML, reportPageHTML, openPreview, pdfName, reportPdfName, absencePages, absPdfName } from './form-pdf.js';
import { absHome, absForm } from './absence.js';
import { scoreHome, scoreTodo } from './score-student.js';
import { passwordModal } from './account.js';
import { SignPad } from './sign.js';
import { $, $$, esc, fmtPhone, bindPhone, toast, dialog, chip, chipR, LEARN, periodText } from './ui.js';

const root = $('#app');
const S = { user: null, apps: [], abs: [], scores: null, cur: null, pad: null, busy: false,
  tab: ['trip', 'abs', 'score'].includes(new URLSearchParams(location.search).get('tab')) ? new URLSearchParams(location.search).get('tab') : 'trip' };
const NOT_COUNTED = ['draft', 'returned', 'rejected', 'cancelled'];
const EDITABLE = ['draft', 'guardian_pending', 'returned'];

if (DEMO) document.body.insertAdjacentHTML('afterbegin', '<div class="demo-bar">체험 모드 · 데이터가 이 기기에만 저장됩니다 · <a href="demo.html">시연 안내로</a></div>');

store.onAuth(async u => {
  if (S.busy) return;
  if (u && u.role === 'teacher') { location.href = 'teacher.html'; return; }
  S.user = u;
  if (u && u.sid) { await loadApps(); home(); firstPw(); } else login();
});

async function loadApps() {
  const by = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);
  const [apps, abs, scores] = await Promise.all([store.listMine(S.user.uid), store.absMine(S.user.uid), store.myScores(S.user.sid).catch(() => [])]);
  S.apps = apps.sort(by); S.abs = abs.sort(by); S.scores = scores;
}
function usedDays(year, excludeId) {
  return S.apps.filter(a => a.id !== excludeId && !NOT_COUNTED.includes(a.status) && a.schoolYear === year)
    .reduce((s, a) => s + (Number(a.days) || 0), 0);
}
const fmtDays = n => Number.isInteger(n) ? n : n.toFixed(1);

/* ---------------- 로그인 ---------------- */
function login() {
  root.innerHTML = `
  <div class="auth">
    <div class="brand"><div class="logo">✈</div><h1>체험학습 · 결석계</h1><p>${SCHOOL.name} 교외체험학습 신청 · 결석계 제출</p></div>
    <div class="card">
      <div class="tabs"><button class="on" data-t="fLogin">로그인</button><button data-t="fReg">처음 사용</button></div>
      <form id="fLogin" class="stack">
        <label>학번<input name="sid" inputmode="numeric" maxlength="5" placeholder="예) 20701" autocomplete="username" required></label>
        <label>비밀번호 <small>처음엔 휴대폰 번호 뒤 4자리</small><input name="pw" type="password" autocomplete="current-password" required></label>
        <button class="btn primary block">로그인</button>
      </form>
      <form id="fReg" class="stack" hidden>
        <label>학번 <small>학년 1자리 + 반 2자리 + 번호 2자리</small><input name="sid" inputmode="numeric" maxlength="5" placeholder="예) 20701" required></label>
        <label>이름<input name="name" autocomplete="name" required></label>
        <label>본인 휴대폰<input name="phone" inputmode="tel" placeholder="010-0000-0000" required></label>
        <p class="hint">휴대폰 번호 뒤 4자리가 비밀번호가 됩니다.</p>
        <button class="btn primary block">등록하고 시작하기</button>
      </form>
      <p class="err" id="authErr"></p>
    </div>
    <p class="center sm"><a href="teacher.html">선생님 결재 화면 →</a></p>
  </div>`;
  $$('.tabs button').forEach(b => b.onclick = () => {
    $$('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    $('#fLogin').hidden = b.dataset.t !== 'fLogin'; $('#fReg').hidden = b.dataset.t !== 'fReg';
    $('#authErr').textContent = '';
  });
  bindPhone($('#fReg [name=phone]'));
  const err = m => { $('#authErr').textContent = m; };
  const sidOk = s => /^[1-3](0[1-9]|1[0-9])(0[1-9]|[1-9][0-9])$/.test(s);

  $('#fLogin').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), sid = fd.get('sid').trim(), pw = fd.get('pw').trim();
    if (!sidOk(sid)) return err('학번 5자리를 확인해 주세요. 예) 2학년 7반 1번 → 20701');
    S.busy = true;
    try {
      S.user = await store.login(sid, pw);
      if (S.user.role === 'teacher') { location.href = 'teacher.html'; return; }
      await loadApps(); home(); firstPw();
    }
    catch (x) { err(x.message); }
    finally { S.busy = false; }
  };
  $('#fReg').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const sid = fd.get('sid').trim(), name = fd.get('name').trim(), phone = fmtPhone(fd.get('phone'));
    if (!sidOk(sid)) return err('학번 5자리를 확인해 주세요. 예) 2학년 7반 1번 → 20701');
    if (phone.replace(/\D/g, '').length < 10) return err('휴대폰 번호를 확인해 주세요.');
    const ok = await dialog(`<b>${esc(sid[0])}학년 ${+sid.slice(1, 3)}반 ${+sid.slice(3)}번 ${esc(name)}</b><br>이 정보로 등록할까요?<br><small class="muted">비밀번호: 휴대폰 뒤 4자리 (${phone.slice(-4)})</small>`,
      [{ label: '취소', value: false }, { label: '등록', value: true, cls: 'primary' }]);
    if (!ok) return;
    S.busy = true;
    try { S.user = await store.register({ sid, name, phone }); S.apps = []; S.abs = []; await loadApps(); home(); firstPw(); }
    catch (x) { err(x.message); }
    finally { S.busy = false; }
  };
}

/* ---------------- 목록 ---------------- */
function home() {
  const u = S.user, yr = Cal.schoolYear(Cal.todayStr());
  const used = usedDays(yr), left = SCHOOL.annualLimit - used;
  const absTodo = S.abs.filter(a => ['draft', 'guardian_pending', 'returned'].includes(a.status)).length;
  root.innerHTML = `
  <header class="top"><div><b>${esc(u.name)}</b> <span class="muted">${u.grade}학년 ${u.cls}반 ${u.num}번</span></div>
    <div class="hdr-btns"><button class="btn sm ghost" id="pw">비밀번호</button><button class="btn sm ghost" id="out">로그아웃</button></div></header>
  <main class="wrap">
    <div class="seg main-seg">
      <label><input type="radio" name="mtab" value="trip" ${S.tab === 'trip' ? 'checked' : ''}><span>교외체험학습</span></label>
      <label><input type="radio" name="mtab" value="abs" ${S.tab === 'abs' ? 'checked' : ''}><span>결석계${absTodo ? ` <b class="badge">${absTodo}</b>` : ''}</span></label>
      <label><input type="radio" name="mtab" value="score" ${S.tab === 'score' ? 'checked' : ''}><span>성적 확인${S.scores && scoreTodo(S.scores) ? ` <b class="badge">${scoreTodo(S.scores)}</b>` : ''}</span></label>
    </div>
    <div id="tabBody"></div>
  </main>`;
  $('#out').onclick = async () => { await store.logout(); S.user = null; S.scores = null; login(); };
  $('#pw').onclick = () => passwordModal(S.user);
  $$('[name=mtab]').forEach(r => r.onchange = () => { S.tab = r.value; home(); });
  if (S.tab === 'abs') return absHome(ctx(), $('#tabBody'));
  if (S.tab === 'score') return scoreHome(ctx(), $('#tabBody'));
  $('#tabBody').innerHTML = `
    <section class="card usage">
      <div class="row"><span>${yr}학년도 출석인정 사용</span><b>${fmtDays(used)} / ${SCHOOL.annualLimit}일</b></div>
      <div class="bar"><i style="width:${Math.min(100, used / SCHOOL.annualLimit * 100)}%"></i></div>
      <p class="muted sm">남은 일수 ${fmtDays(left)}일 · 신청은 시작일 ${SCHOOL.applyDeadlineDays}일 전까지</p>
    </section>
    <button class="btn primary block big" id="new">+ 새 체험학습 신청서 쓰기</button>
    <h2 class="sec">내 신청 내역</h2>
    ${S.apps.length ? S.apps.map(card).join('') : '<p class="empty">아직 신청 내역이 없습니다.</p>'}`;
  $('#new').onclick = newApp;
  $$('.app [data-act]').forEach(b => b.onclick = () => act(b.dataset.act, b.closest('.app').dataset.id));
}

function card(a) {
  const btn = (act, label, cls = '') => `<button class="btn sm ${cls}" data-act="${act}">${label}</button>`;
  let acts = '';
  if (a.status === 'draft') acts = btn('edit', '이어서 작성', 'primary') + btn('del', '삭제', 'ghost');
  else if (a.status === 'guardian_pending') acts = btn('share', '보호자에게 다시 보내기', 'primary') + btn('edit', '수정') + btn('view', '신청서 보기') + btn('del', '취소', 'ghost');
  else if (a.status === 'returned') acts = btn('edit', '수정하기', 'primary') + btn('view', '신청서 보기');
  else if (a.status === 'approved') acts = reportActs(a, btn) + btn('view', '신청서 보기');
  else acts = btn('view', '신청서 보기 · PDF', 'primary');
  return `<article class="card app" data-id="${a.id}">
    <div class="row">${chip(a.status)}${a.late ? '<span class="chip red">기한 경과 신청</span>' : ''}</div>
    <h3>${esc(a.destination || '목적지 미입력')}</h3>
    <p class="muted">${periodText(a)}</p>
    ${a.status === 'returned' && a.returnReason ? `<p class="note red">반려 사유: ${esc(a.returnReason)}</p>` : ''}
    ${a.status === 'rejected' && a.rejectReason ? `<p class="note red">불허 사유: ${esc(a.rejectReason)}</p>` : ''}
    ${a.status === 'approved' ? reportNote(a) : ''}
    <div class="acts">${acts}</div></article>`;
}

function reportNote(a) {
  const r = a.report, due = Cal.addDays(Cal.endOf(a), SCHOOL.reportDeadlineDays), today = Cal.todayStr();
  const md = x => x.slice(5).replace('-', '/');
  let html = `<div class="rep-line">${chipR(r?.status)}`;
  if (!r || ['draft', 'returned'].includes(r.status)) {
    if (today < Cal.endOf(a)) html += `<span class="muted sm">체험학습이 끝나면 제출 · 마감 ${md(due)}</span>`;
    else if (today > due) html += `<span class="sm red"><b>마감 ${md(due)} 지남</b></span>`;
    else html += `<span class="sm">마감 <b>${md(due)}</b> (D-${Cal.diffDays(today, due)})</span>`;
  }
  html += '</div>';
  if (r?.status === 'returned' && r.returnReason) html += `<p class="note red">보고서 반려 사유: ${esc(r.returnReason)}</p>`;
  return html;
}
function reportActs(a, btn) {
  const r = a.report;
  if (!r) return btn('report', '결과보고서 쓰기', 'primary');
  if (r.status === 'draft') return btn('report', '보고서 이어서 쓰기', 'primary');
  if (r.status === 'returned') return btn('report', '보고서 수정하기', 'primary') + btn('rview', '보고서 보기');
  if (r.status === 'guardian_pending') return btn('rshare', '보호자에게 다시 보내기', 'primary') + btn('report', '보고서 수정') + btn('rview', '보고서 보기');
  return btn('rview', '보고서 보기 · PDF', 'primary');
}

async function act(kind, id) {
  const a = S.apps.find(x => x.id === id);
  if (!a) return;
  if (kind === 'report') { S.cur = structuredClone(a); reportForm(); }
  if (kind === 'rshare') share(a, 'report');
  if (kind === 'rview') openPreview([reportPageHTML(a)], reportPdfName(a));
  if (kind === 'edit') { S.cur = structuredClone(a); form(); }
  if (kind === 'share') share(a);
  if (kind === 'view') openPreview([applicationPageHTML(a)], pdfName(a));
  if (kind === 'del') {
    const ok = await dialog('이 신청서를 삭제할까요?<br><small class="muted">보호자에게 보낸 링크도 더 이상 열리지 않습니다.</small>',
      [{ label: '아니요', value: false }, { label: '삭제', value: true, cls: 'danger' }]);
    if (!ok) return;
    await store.remove(id); await loadApps(); home(); toast('삭제했습니다.');
  }
}

/* ---------------- 신청서 작성 ---------------- */
function newApp() {
  const u = S.user;
  S.cur = {
    status: 'draft', type: 'day', studentUid: u.uid,
    student: { sid: u.sid, name: u.name, grade: u.grade, cls: u.cls, num: u.num },
    studentPhone: u.phone, guardian: {}, leader: {}, ruleOk: null, safetyAgree: false
  };
  form();
}

function form() {
  const c = S.cur, g = c.guardian || {}, l = c.leader || {}, st = c.student;
  const v = x => esc(x ?? '');
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>체험학습 신청서</b><span style="width:60px"></span></header>
  <main class="wrap">
  <form id="form" autocomplete="off">
    <section class="card">
      <h2><i>1</i>신청 학생</h2>
      <div class="grid2">
        <div class="ro"><small>성명</small>${esc(st.name)}</div>
        <div class="ro"><small>학년 반 번호</small>${st.grade}학년 ${st.cls}반 ${st.num}번</div>
      </div>
      <label>학생 휴대폰<input name="studentPhone" inputmode="tel" value="${v(c.studentPhone)}"></label>
    </section>

    <section class="card">
      <h2><i>2</i>신청 기간</h2>
      <div class="seg">
        <label><input type="radio" name="type" value="day" ${c.type === 'day' ? 'checked' : ''}><span>1일 기준</span></label>
        <label><input type="radio" name="type" value="half" ${c.type === 'half' ? 'checked' : ''}><span>반일 기준 <small>4시간 미만</small></span></label>
      </div>
      <div id="dayBox" class="grid2">
        <label>시작일<input type="date" name="startDate" value="${v(c.startDate)}"></label>
        <label>종료일<input type="date" name="endDate" value="${v(c.endDate)}"></label>
      </div>
      <div id="halfBox" class="grid3">
        <label>날짜<input type="date" name="halfDate" value="${v(c.halfDate)}"></label>
        <label>시작<input type="time" name="halfStart" step="600" value="${v(c.halfStart)}"></label>
        <label>종료<input type="time" name="halfEnd" step="600" value="${v(c.halfEnd)}"></label>
      </div>
      <div id="calc" class="calc"></div>
    </section>

    <section class="card">
      <h2><i>3</i>세부 규칙 및 불허기간 확인</h2>
      <p class="muted sm">시험 기간, 시험 후 성적 확인일 등에는 체험학습이 허가되지 않습니다. 필요하면 담임 선생님과 먼저 상의하세요.</p>
      <div class="seg">
        <label><input type="radio" name="ruleOk" value="yes" ${c.ruleOk === true ? 'checked' : ''}><span>○ 확인했습니다</span></label>
        <label><input type="radio" name="ruleOk" value="no" ${c.ruleOk === false ? 'checked' : ''}><span>× 확인 안 함</span></label>
      </div>
    </section>

    <section class="card">
      <h2><i>4</i>학습 형태 · 목적지</h2>
      <div class="pills">${LEARN.map(([k, t]) => `<label><input type="radio" name="learnType" value="${k}" ${c.learnType === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
      <label>목적지<input name="destination" value="${v(c.destination)}" placeholder="예) 제주특별자치도 서귀포시"></label>
      <label>숙박장소 <small>숙박할 때만</small><input name="lodging" value="${v(c.lodging)}" placeholder="예) ○○호텔 (서귀포시 중문동)"></label>
    </section>

    <section class="card">
      <h2><i>5</i>보호자 · 인솔자</h2>
      <p class="sub-h">보호자 <small>확인 링크를 받을 분</small></p>
      <div class="grid3">
        <label>이름<input name="gName" value="${v(g.name)}"></label>
        <label>관계<input name="gRel" value="${v(g.rel)}" placeholder="부, 모 등" list="rels"></label>
        <label>휴대폰<input name="gPhone" inputmode="tel" value="${v(g.phone)}"></label>
      </div>
      <label class="check"><input type="checkbox" name="sameLeader" ${c.sameLeader ? 'checked' : ''}> 인솔자가 보호자와 같아요</label>
      <div id="leaderBox">
        <p class="sub-h">인솔자</p>
        <div class="grid3">
          <label>이름<input name="lName" value="${v(l.name)}"></label>
          <label>관계<input name="lRel" value="${v(l.rel)}" list="rels"></label>
          <label>휴대폰<input name="lPhone" inputmode="tel" value="${v(l.phone)}"></label>
        </div>
      </div>
      <datalist id="rels"><option value="부"><option value="모"><option value="조부"><option value="조모"><option value="삼촌"><option value="이모"><option value="고모"></datalist>
    </section>

    <section class="card">
      <h2><i>6</i>목적 · 체험학습 계획</h2>
      <label>목적<textarea name="purpose" rows="2" placeholder="예) 제주의 화산 지형을 직접 답사하며 지리 수업 내용을 확인하기">${v(c.purpose)}</textarea></label>
      <label>교외체험학습 계획 <small>날짜별로 적어 주세요</small>
        <textarea name="plan" rows="7" placeholder="12/14(월) 김포공항 → 제주공항, 성산일출봉 답사&#10;12/15(화) 만장굴, 비자림 탐방">${v(c.plan)}</textarea></label>
      <button type="button" class="btn sm" id="planTpl">날짜 틀 자동 넣기</button>
    </section>

    <section class="card" id="safeCard">
      <h2><i>7</i>학생 안전</h2>
      <label class="check"><input type="checkbox" name="safetyAgree" ${c.safetyAgree ? 'checked' : ''}>
        <span>교외체험학습이 <b>5일 이상 연속</b>될 경우 <b>주 1회 이상</b> 담임(담당) 선생님과 <b>직접 통화</b>하겠습니다. (동의함)</span></label>
      <p class="note" id="safeNote" hidden>신청 기간이 ${SCHOOL.longTripDays}일 이상이라 동의가 꼭 필요합니다.</p>
    </section>

    <section class="card">
      <h2><i>8</i>학생 서명</h2>
      <div id="sigBox"></div>
    </section>
  </form>
  <div class="actbar">
    <button class="btn" id="save">임시저장</button>
    <button class="btn" id="prev">미리보기</button>
    <button class="btn primary" id="send">보호자 확인 요청</button>
  </div>
  </main>`;

  ['studentPhone', 'gPhone', 'lPhone'].forEach(n => bindPhone($(`[name=${n}]`)));
  sigBox();
  const f = $('#form');
  f.addEventListener('input', refresh);
  f.addEventListener('change', refresh);
  $('#back').onclick = async () => { collect(); if (c.id || hasContent()) await save(true); await loadApps(); home(); };
  $('#save').onclick = async () => { collect(); await save(); toast('임시저장했습니다.'); };
  $('#prev').onclick = () => { collect(); openPreview([applicationPageHTML(c)], pdfName(c)); };
  $('#send').onclick = send;
  $('#planTpl').onclick = planTemplate;
  refresh();
}

const hasContent = () => { const c = S.cur; return c.startDate || c.halfDate || c.destination || c.purpose || c.plan; };

function sigBox(c = S.cur) {
  const box = $('#sigBox');
  if (c.studentSign) {
    box.innerHTML = `<div class="sig-done"><img src="${c.studentSign}" alt="서명"><button type="button" class="btn sm" id="resign">다시 서명</button></div>`;
    $('#resign').onclick = () => { c.studentSign = ''; sigBox(c); };
    S.pad = null;
  } else {
    box.innerHTML = `<div class="pad-wrap"><canvas class="pad"></canvas><span class="pad-ph">여기에 서명하세요</span></div>
      <button type="button" class="btn sm ghost" id="clr">지우기</button>`;
    S.pad = new SignPad($('.pad'));
    $('.pad').addEventListener('pointerdown', () => $('.pad-ph')?.remove(), { once: true });
    $('#clr').onclick = () => { S.pad.clear(); };
  }
}

function collect(withSign = true) {
  const c = S.cur, fd = new FormData($('#form'));
  const s = k => (fd.get(k) || '').toString().trim();
  Object.assign(c, {
    studentPhone: fmtPhone(s('studentPhone')), type: s('type') || 'day',
    startDate: s('startDate'), endDate: s('endDate'),
    halfDate: s('halfDate'), halfStart: s('halfStart'), halfEnd: s('halfEnd'),
    ruleOk: s('ruleOk') === 'yes' ? true : s('ruleOk') === 'no' ? false : null,
    learnType: s('learnType'), destination: s('destination'), lodging: s('lodging'),
    guardian: { name: s('gName'), rel: s('gRel'), phone: fmtPhone(s('gPhone')) },
    sameLeader: !!fd.get('sameLeader'), purpose: s('purpose'), plan: s('plan'),
    safetyAgree: !!fd.get('safetyAgree')
  });
  c.leader = c.sameLeader ? { ...c.guardian } : { name: s('lName'), rel: s('lRel'), phone: fmtPhone(s('lPhone')) };
  if (withSign && S.pad && !S.pad.isEmpty()) c.studentSign = S.pad.toDataURL();
  compute(c);
}

function compute(c) {
  if (c.type === 'day') {
    const r = Cal.countSchoolDays(c.startDate, c.endDate);
    c.days = r.days; c.hours = null;
    c._cal = r; c._blocked = Cal.blockedIn(c.startDate, c.endDate || c.startDate);
    c._start = c.startDate;
  } else {
    c.days = SCHOOL.halfDayCount;
    const [h1, m1] = (c.halfStart || '').split(':').map(Number), [h2, m2] = (c.halfEnd || '').split(':').map(Number);
    const mins = c.halfStart && c.halfEnd ? (h2 * 60 + m2) - (h1 * 60 + m1) : null;
    c._mins = mins; c.hours = mins > 0 ? Math.round(mins / 6) / 10 : null;
    c._blocked = Cal.blockedIn(c.halfDate, c.halfDate);
    c._half = c.halfDate ? Cal.dayInfo(c.halfDate) : null;
    c._start = c.halfDate;
  }
  c.schoolYear = c._start ? Cal.schoolYear(c._start) : null;
}

function check(c) {
  const errors = [], warns = [];
  const today = Cal.todayStr();
  if (c.type === 'day') {
    if (!c.startDate || !c.endDate) errors.push('시작일과 종료일을 입력해 주세요.');
    else if (c.endDate < c.startDate) errors.push('종료일이 시작일보다 빠릅니다.');
    else if (c.days === 0) errors.push('선택한 기간에 수업일이 없습니다. (주말·공휴일·방학은 신청할 필요가 없어요)');
  } else {
    if (!c.halfDate || !c.halfStart || !c.halfEnd) errors.push('반일 기준 날짜와 시간을 입력해 주세요.');
    else if (!(c._mins > 0)) errors.push('종료 시간이 시작 시간보다 빠릅니다.');
    else if (c._mins >= 240) errors.push('반일 기준은 4시간 미만이어야 합니다. 4시간 이상이면 1일 기준으로 신청하세요.');
    if (c._half && !c._half.school) errors.push(`${c.halfDate}은(는) 수업일이 아닙니다(${c._half.reason}).`);
  }
  if (c._start && c._start < today) errors.push('이미 지난 날짜는 신청할 수 없습니다. 담임 선생님께 문의하세요.');
  c._blocked?.forEach(p => errors.push(`불허 기간과 겹칩니다: ${p.label} (${p.start}${p.end && p.end !== p.start ? ' ~ ' + p.end : ''})`));
  if (c.schoolYear) {
    const used = usedDays(c.schoolYear, c.id);
    if (used + (c.days || 0) > SCHOOL.annualLimit)
      errors.push(`연간 출석인정 ${SCHOOL.annualLimit}일을 넘습니다. (이미 ${fmtDays(used)}일 사용 + 이번 ${fmtDays(c.days)}일)`);
  }
  if (c.ruleOk !== true) errors.push('세부 규칙 및 불허기간 확인에 ○를 선택해 주세요.');
  if (!c.learnType) errors.push('학습 형태를 골라 주세요.');
  if (!c.destination) errors.push('목적지를 입력해 주세요.');
  if (!c.guardian.name || !c.guardian.rel || c.guardian.phone.replace(/\D/g, '').length < 10) errors.push('보호자 이름·관계·휴대폰을 모두 입력해 주세요.');
  if (!c.leader.name || !c.leader.rel || c.leader.phone.replace(/\D/g, '').length < 10) errors.push('인솔자 이름·관계·휴대폰을 모두 입력해 주세요.');
  if (!c.purpose) errors.push('목적을 입력해 주세요.');
  if (!c.plan) errors.push('체험학습 계획을 입력해 주세요.');
  if (c.type === 'day' && c.days >= SCHOOL.longTripDays && !c.safetyAgree) errors.push(`${SCHOOL.longTripDays}일 이상이므로 학생 안전(주 1회 통화)에 동의해야 합니다.`);
  if (!c.studentSign) errors.push('학생 서명을 해 주세요.');
  if (c._start && c._start >= today && Cal.diffDays(today, c._start) < SCHOOL.applyDeadlineDays)
    warns.push(`신청 기한(시작일 ${SCHOOL.applyDeadlineDays}일 전)이 지났습니다. 담임 선생님과 미리 상의했나요?`);
  return { errors, warns };
}

function refresh() {
  collect(false);
  const c = S.cur, isDay = c.type === 'day';
  $('#dayBox').hidden = !isDay; $('#halfBox').hidden = isDay;
  $('#leaderBox').hidden = c.sameLeader;
  const long = isDay && c.days >= SCHOOL.longTripDays;
  $('#safeNote').hidden = !long; $('#safeCard').classList.toggle('need', long && !c.safetyAgree);

  const out = [];
  if (isDay && c.startDate && c.endDate && c.endDate >= c.startDate) {
    const r = c._cal;
    out.push(`<div class="big-num"><b>${c.days}</b>일 <small>수업일 기준 · 달력상 ${r.calendarDays}일</small></div>`);
    if (r.skipped.length) out.push(`<p class="sm muted">빠진 날: ${r.skipped.map(s => `${s.date.slice(5).replace('-', '/')}(${esc(s.reason)})`).join(', ')}</p>`);
  } else if (!isDay && c.hours) {
    out.push(`<div class="big-num"><b>${c.hours}</b>시간 <small>반일 1회 = ${SCHOOL.halfDayCount}일로 계산</small></div>`);
  }
  if (c.schoolYear) {
    const used = usedDays(c.schoolYear, c.id), after = used + (c.days || 0);
    out.push(`<p class="sm ${after > SCHOOL.annualLimit ? 'red' : ''}">${c.schoolYear}학년도: 이미 ${fmtDays(used)}일 + 이번 ${fmtDays(c.days || 0)}일 = <b>${fmtDays(after)} / ${SCHOOL.annualLimit}일</b></p>`);
  }
  c._blocked?.forEach(p => out.push(`<p class="note red">⛔ 불허 기간: ${esc(p.label)}</p>`));
  const today = Cal.todayStr();
  if (c._start && c._start >= today && Cal.diffDays(today, c._start) < SCHOOL.applyDeadlineDays)
    out.push(`<p class="note amber">신청 기한(시작일 ${SCHOOL.applyDeadlineDays}일 전)이 지났습니다.</p>`);
  if (!CALENDAR_LOADED && c._start) out.push(`<p class="sm muted">※ 학사일정 반영 전이라 방학·재량휴업일은 아직 빠지지 않았어요.</p>`);
  $('#calc').innerHTML = out.join('');
}

function planTemplate() {
  collect();
  const c = S.cur;
  if (c.type !== 'day' || !c.startDate || !c.endDate || c.endDate < c.startDate) return toast('먼저 시작일과 종료일을 입력하세요.');
  const lines = Cal.eachDay(c.startDate, c.endDate).map(s => { const [, m, d] = s.split('-').map(Number); return `${m}/${d}(${Cal.weekdayKo(s)}) `; });
  const ta = $('[name=plan]');
  ta.value = (ta.value ? ta.value.trimEnd() + '\n' : '') + lines.join('\n');
  ta.focus(); refresh();
}

async function save(silent) {
  const c = S.cur, data = {};
  for (const [k, v] of Object.entries(c)) if (!k.startsWith('_')) data[k] = v;
  try { c.id = await store.save(data); }
  catch (e) { if (!silent) await dialog('저장하지 못했습니다.<br><small>' + esc(e.message) + '</small>'); throw e; }
}

async function send() {
  collect();
  const c = S.cur, { errors, warns } = check(c);
  if (errors.length) {
    await dialog(`<b>아래 내용을 확인해 주세요</b><ul class="errs">${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`);
    return;
  }
  c.late = false;
  if (warns.length) {
    const go = await dialog(`${warns.map(esc).join('<br>')}<br><br><small class="muted">계속하면 '기한 경과 신청'으로 표시됩니다.</small>`,
      [{ label: '돌아가기', value: false }, { label: '계속 신청', value: true, cls: 'primary' }]);
    if (!go) return;
    c.late = true;
  }
  c.status = 'guardian_pending';
  c.requestedAt = Date.now();
  await save();
  await loadApps();
  share(S.apps.find(a => a.id === c.id) || c);
}

/* ---------------- 보호자 링크 보내기 ---------------- */
function share(a, kind = 'app') {
  const rep = kind === 'report', isAbs = kind === 'abs';
  const url = new URL(isAbs ? 'guardian.html?abs=' + encodeURIComponent(a.id)
    : 'guardian.html?id=' + encodeURIComponent(a.id) + (rep ? '&doc=report' : ''), location.href).href;
  const msg = isAbs
    ? `[${SCHOOL.name}] ${a.student.name} 학생의 결석 신고서(${a.startDate.slice(5).replace('-', '/')}~${a.endDate.slice(5).replace('-', '/')}) 확인과 서명을 부탁드립니다.\n${url}`
    : `[${SCHOOL.name}] ${a.student.name} 학생의 학교장허가 교외체험학습 ${rep ? '결과보고서' : '신청서'}(${periodText(a)}) 확인과 서명을 부탁드립니다.\n${url}`;
  const digits = (a.guardian?.phone || '').replace(/\D/g, '');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const sms = `sms:${digits}${ios ? '&' : '?'}body=${encodeURIComponent(msg)}`;
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>${isAbs ? '결석계 ' : rep ? '보고서 ' : ''}보호자 확인 요청</b><span style="width:60px"></span></header>
  <main class="wrap">
    <section class="card center">
      <div class="big-ico">📨</div>
      <h2>보호자 확인을 받아 주세요</h2>
      <p class="muted">아래 링크를 <b>${esc(a.guardian?.name || '보호자')}</b>님께 보내 주세요.<br>보호자가 ${rep ? '보고서를' : '내용을'} 확인하고 서명하면 <b>담임 선생님께 자동 제출</b>됩니다.</p>
      ${isAbs ? '<p class="note">증빙서류(진료확인서 등)는 실물로 담임 선생님께 내 주세요.</p>' : ''}
      <div class="linkbox"><input readonly value="${esc(url)}"><button class="btn sm" id="copy">복사</button></div>
      <a class="btn primary block" href="${esc(sms)}">문자로 보내기 (${esc(a.guardian?.phone || '')})</a>
      <button class="btn block" id="shareBtn">카카오톡 등 다른 앱으로 보내기</button>
      <button class="btn ghost block" id="home2">목록으로</button>
    </section>
  </main>`;
  const back = async () => { await loadApps(); home(); };
  $('#back').onclick = back; $('#home2').onclick = back;
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(msg); toast('안내 문구와 링크를 복사했습니다.'); }
    catch { $('.linkbox input').select(); toast('링크를 길게 눌러 복사하세요.'); }
  };
  $('#shareBtn').onclick = async () => {
    if (navigator.share) { try { await navigator.share({ title: isAbs ? '결석 신고서 확인' : rep ? '교외체험학습 결과보고서 확인' : '교외체험학습 신청서 확인', text: msg }); } catch {} }
    else $('#copy').click();
  };
}

/* ---------------- 결과보고서 ---------------- */
function reportForm() {
  const a = S.cur, l = a.leader || {};
  const r = a.report || (a.report = {
    status: 'draft', destination: a.destination || '',
    companion: l.name ? `${l.name}(${l.rel || ''})` : '', learnType: a.learnType || '', title: '', content: ''
  });
  const end = Cal.endOf(a), due = Cal.addDays(end, SCHOOL.reportDeadlineDays), today = Cal.todayStr();
  const v = x => esc(x ?? '');
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>결과보고서</b><span style="width:60px"></span></header>
  <main class="wrap">
  <form id="rform" autocomplete="off">
    <section class="card">
      <div class="row"><b>${esc(periodText(a))}</b>${chipR(r.status === 'draft' ? 'draft' : r.status)}</div>
      <p class="sm ${today > due ? 'red' : 'muted'}" style="margin:6px 0 0">제출 마감 ${due.slice(5).replace('-', '/')}(${Cal.weekdayKo(due)}) · 체험학습 종료 후 ${SCHOOL.reportDeadlineDays}일 이내${today > due ? ' · <b>마감이 지났어요</b>' : ''}</p>
      ${today < end ? `<p class="note amber">아직 체험학습 기간이에요. 미리 써 둘 수 있고, 제출은 ${end.slice(5).replace('-', '/')}부터 할 수 있어요.</p>` : ''}
      ${r.status === 'returned' && r.returnReason ? `<p class="note red">반려 사유: ${esc(r.returnReason)}</p>` : ''}
    </section>
    <section class="card">
      <h2><i>1</i>목적지 · 동반자</h2>
      <label>목적지<input name="destination" value="${v(r.destination)}"></label>
      <label>보호자(동반자)<input name="companion" value="${v(r.companion)}" placeholder="예) 홍아빠(부), 홍엄마(모)"></label>
      <p class="sub-h">학습 형태</p>
      <div class="pills">${LEARN.map(([k, t]) => `<label><input type="radio" name="learnType" value="${k}" ${r.learnType === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
    </section>
    <section class="card">
      <h2><i>2</i>제목 · 내용</h2>
      <label>제목<input name="title" value="${v(r.title)}" placeholder="예) 화산섬 제주에서 만난 지리 교과서"></label>
      <label>느낀 점, 배운 점 <small>직접 써 주세요</small>
        <textarea name="content" rows="14" placeholder="어디에서 무엇을 보고 겪었는지, 그 과정에서 새로 알게 된 점과 느낀 점을 자세히 적어 주세요.">${v(r.content)}</textarea></label>
      <p class="sm muted" id="cnt" style="text-align:right;margin:4px 0 0"></p>
    </section>
    <section class="card">
      <h2><i>3</i>학생 서명</h2>
      <div id="sigBox"></div>
    </section>
  </form>
  <div class="actbar">
    <button class="btn" id="save">임시저장</button>
    <button class="btn" id="prev">미리보기</button>
    <button class="btn primary" id="send">보호자 확인 요청</button>
  </div>
  </main>`;
  sigBox(r);
  const count = () => { $('#cnt').textContent = `${$('[name=content]').value.length}자`; };
  $('[name=content]').addEventListener('input', count); count();
  $('#back').onclick = async () => { collectReport(); if (r.title || r.content) await saveReport(true); await loadApps(); home(); };
  $('#save').onclick = async () => { collectReport(); await saveReport(); toast('임시저장했습니다.'); };
  $('#prev').onclick = () => { collectReport(); openPreview([reportPageHTML(a)], reportPdfName(a)); };
  $('#send').onclick = sendReport;
}

function collectReport() {
  const r = S.cur.report, fd = new FormData($('#rform'));
  const s = k => (fd.get(k) || '').toString().trim();
  Object.assign(r, { destination: s('destination'), companion: s('companion'), learnType: s('learnType'), title: s('title'), content: (fd.get('content') || '').toString().replace(/\s+$/, '') });
  if (S.pad && !S.pad.isEmpty()) r.studentSign = S.pad.toDataURL();
}

async function saveReport(silent) {
  const a = S.cur, data = {};
  for (const [k, v] of Object.entries(a.report)) if (!k.startsWith('_')) data[k] = v;
  try { await store.saveReport(a.id, data); }
  catch (e) { if (!silent) await dialog('저장하지 못했습니다.<br><small>' + esc(e.message) + '</small>'); throw e; }
}

async function sendReport() {
  collectReport();
  const a = S.cur, r = a.report, today = Cal.todayStr(), end = Cal.endOf(a);
  const due = Cal.addDays(end, SCHOOL.reportDeadlineDays);
  const errors = [];
  if (today < end) errors.push(`체험학습이 끝나는 날(${end.slice(5).replace('-', '/')})부터 제출할 수 있어요. 지금은 임시저장해 두세요.`);
  if (!r.destination) errors.push('목적지를 입력해 주세요.');
  if (!r.companion) errors.push('보호자(동반자)를 입력해 주세요.');
  if (!r.learnType) errors.push('학습 형태를 골라 주세요.');
  if (!r.title) errors.push('제목을 입력해 주세요.');
  if (r.content.replace(/\s/g, '').length < 100) errors.push('느낀 점, 배운 점을 100자 이상 써 주세요.');
  if (!r.studentSign) errors.push('학생 서명을 해 주세요.');
  if (errors.length) { await dialog(`<b>아래 내용을 확인해 주세요</b><ul class="errs">${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`); return; }
  r.late = today > due;
  if (r.late) {
    const go = await dialog(`보고서 제출 마감(${due.slice(5).replace('-', '/')})이 지났습니다.<br><small class="muted">계속하면 '기한 경과 제출'로 표시됩니다.</small>`,
      [{ label: '돌아가기', value: false }, { label: '계속 제출', value: true, cls: 'primary' }]);
    if (!go) return;
  }
  r.status = 'guardian_pending';
  r.requestedAt = Date.now();
  await saveReport();
  await loadApps();
  share(S.apps.find(x => x.id === a.id) || a, 'report');
}

// 처음 로그인한 학생은 비밀번호를 바꿔야 계속 쓸 수 있음
function firstPw() {
  if (S.user?.role === 'student' && !S.user.pwChanged) passwordModal(S.user, { force: true });
}

// 결석계 모듈에 넘겨주는 공용 도구
function ctx() {
  return { S, root, store, home, loadApps, share, sigBox, toast, dialog,
    preview: a => openPreview(absencePages(a), absPdfName(a)) };
}
