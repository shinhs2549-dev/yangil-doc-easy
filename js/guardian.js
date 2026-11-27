// 보호자 확인·서명 화면 (로그인 없이 링크로 접속)
import { SCHOOL, DEMO } from './config.js';
import { store } from './store.js';
import * as Cal from './calendar.js';
import { applicationPageHTML, reportPageHTML, openPreview, pdfName, reportPdfName, absencePages, absPdfName } from './form-pdf.js';
import { chipA, absPeriod } from './absence.js';
import { SignPad } from './sign.js';
import { $, esc, dialog, LEARN, chip, chipR } from './ui.js';

const root = $('#app');
const params = new URLSearchParams(location.search);
const id = params.get('id');
const isReport = params.get('doc') === 'report';
const absId = params.get('abs');
let pad = null;

if (DEMO) document.body.insertAdjacentHTML('afterbegin', '<div class="demo-bar">체험 모드 · 학생이 작성한 기기에서만 열립니다 · <a href="demo.html">시연 안내로</a></div>');

const header = absId ? `<header class="top center"><b>결석 신고서 확인</b></header>`
  : `<header class="top center"><b>교외체험학습 ${isReport ? '결과보고서' : '신청서'} 확인</b></header>`;
const fail = msg => { root.innerHTML = `${header}<main class="wrap"><section class="card center"><div class="big-ico">⚠️</div><p>${msg}</p></section></main>`; };

function periodLine(a) {
  const f = s => { const [y, m, d] = s.split('-').map(Number); return `<span class="nw">${y}. ${m}. ${d}.(${Cal.weekdayKo(s)})</span>`; };
  if (a.type === 'day') return `${f(a.startDate)} ~ ${f(a.endDate)}`;
  return `${f(a.halfDate)} ${a.halfStart} ~ ${a.halfEnd} (${a.hours}시간)`;
}

function view(a) {
  const st = a.student, g = a.guardian || {}, l = a.leader || {};
  const learn = (LEARN.find(x => x[0] === a.learnType) || [, ''])[1];
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
  root.innerHTML = `${header}
  <main class="wrap">
    <section class="card">
      <p class="lead"><b>${esc(st.name)}</b> 학생(${st.grade}학년 ${st.cls}반)이 학교장허가 교외체험학습을 신청했습니다.<br>내용을 확인하시고 아래에 서명해 주세요.</p>
      <dl class="sum">
        ${row('기간', periodLine(a))}
        ${row('출석인정', a.type === 'day' ? `수업일 <b>${a.days}일</b>` : `반일 (${SCHOOL.halfDayCount}일로 계산)`)}
        ${row('학습 형태', esc(learn))}
        ${row('목적지', esc(a.destination))}
        ${row('숙박장소', esc(a.lodging))}
        ${row('인솔자', `${esc(l.name)} (${esc(l.rel)}) ${esc(l.phone)}`)}
        ${row('목적', esc(a.purpose))}
      </dl>
      <details class="plan"><summary>체험학습 계획 보기</summary><pre>${esc(a.plan)}</pre></details>
      <button class="btn block" id="doc">학교 양식(신청서)으로 보기</button>
    </section>

    <section class="card">
      <h2>보호자 확인</h2>
      <ul class="notice-list">
        <li>신청서를 제출했다고 바로 허가된 것이 아닙니다. <b>담임 선생님의 최종 허가 통보를 받은 뒤</b> 체험학습을 시작해 주세요.</li>
        <li>체험학습 중에는 담임 선생님과 연락이 닿도록 해 주시고, 사고가 생기면 바로 알려 주세요.</li>
        ${a.type === 'day' && a.days >= SCHOOL.longTripDays ? `<li class="blue">5일 이상 연속이므로 <b>주 1회 이상 학생이 담임 선생님과 직접 통화</b>해야 합니다. 하지 않으면 <span class="nw">시·군·구</span> 아동복지과 또는 수사기관에 통보될 수 있습니다.</li>` : ''}
        <li>결과보고서는 체험학습이 끝난 뒤 ${SCHOOL.reportDeadlineDays}일 안에 제출해야 합니다.</li>
      </ul>
      <label>보호자 성명<input id="gname" value="${esc(g.name || '')}"></label>
      <label class="check"><input type="checkbox" id="agree"> <span>위 내용을 확인했으며, 자녀의 교외체험학습 신청에 동의합니다.</span></label>
      <p class="sub-h">보호자 서명</p>
      <div class="pad-wrap"><canvas class="pad"></canvas><span class="pad-ph">여기에 서명하세요</span></div>
      <button type="button" class="btn sm ghost" id="clr">지우기</button>
      <p class="err" id="err"></p>
      <button class="btn primary block big" id="submit">서명하고 제출하기</button>
    </section>
  </main>`;
  pad = new SignPad($('.pad'));
  $('.pad').addEventListener('pointerdown', () => $('.pad-ph')?.remove(), { once: true });
  $('#clr').onclick = () => pad.clear();
  $('#doc').onclick = () => openPreview([applicationPageHTML(a)], pdfName(a));
  $('#submit').onclick = async () => {
    const name = $('#gname').value.trim(), err = m => { $('#err').textContent = m; };
    if (!name) return err('보호자 성명을 입력해 주세요.');
    if (!$('#agree').checked) return err('확인·동의에 체크해 주세요.');
    if (pad.isEmpty()) return err('서명해 주세요.');
    const ok = await dialog('서명하고 제출할까요?<br><small class="muted">제출하면 담임 선생님께 전달되며, 이후에는 수정할 수 없습니다.</small>',
      [{ label: '취소', value: false }, { label: '제출', value: true, cls: 'primary' }]);
    if (!ok) return;
    $('#submit').disabled = true; $('#submit').textContent = '제출 중…';
    try {
      await store.guardianSign(id, { sign: pad.toDataURL(), name, applyDate: Cal.todayStr() });
      done(await store.get(id), false);
    } catch (e) {
      $('#submit').disabled = false; $('#submit').textContent = '서명하고 제출하기';
      err('제출하지 못했습니다. 다시 시도해 주세요. (' + e.message + ')');
    }
  };
}

function done(a, already) {
  let ico = '✅', title = already ? '이미 제출된 신청서입니다' : '제출되었습니다', body = '';
  if (a.status === 'approved') {
    ico = '🎉'; title = '최종 허가되었습니다';
    body = `<p class="muted">아래에서 허가 통보서를 확인하실 수 있습니다.<br>체험학습 중에는 담임 선생님과 연락이 닿도록 해 주세요.${a.type === 'day' && a.days >= SCHOOL.longTripDays ? '<br><b>5일 이상이므로 주 1회 이상 학생이 담임 선생님과 직접 통화해야 합니다.</b>' : ''}</p>`;
  } else if (a.status === 'returned') {
    ico = '↩️'; title = '신청서가 반려되었습니다';
    body = `<p class="note red">사유: ${esc(a.returnReason || '')}</p><p class="muted">학생이 수정해서 다시 보내면 이 링크로 다시 확인하실 수 있습니다.</p>`;
  } else if (a.status === 'rejected') {
    ico = '⛔'; title = '허가되지 않았습니다';
    body = `<p class="note red">사유: ${esc(a.rejectReason || '')}</p>`;
  } else {
    body = `<p class="muted">담임 선생님 결재가 끝나면 허가 여부를 알려 드립니다.<br><b>허가 통보를 받기 전에는 체험학습을 시작하지 마세요.</b></p>`;
  }
  root.innerHTML = `${header}
  <main class="wrap"><section class="card center">
    <div class="big-ico">${ico}</div>
    <h2>${title}</h2>
    <p>${chip(a.status)}</p>
    ${body}
    <button class="btn primary block" id="doc">${a.status === 'approved' ? '신청서·허가 통보서 보기 · PDF 저장' : '신청서 보기 · PDF 저장'}</button>
  </section></main>`;
  $('#doc').onclick = () => openPreview([applicationPageHTML(a)], pdfName(a));
}

/* ---------- 결과보고서 ---------- */
function reportView(a) {
  const st = a.student, r = a.report;
  const learn = (LEARN.find(x => x[0] === r.learnType) || [, ''])[1];
  root.innerHTML = `${header}
  <main class="wrap">
    <section class="card">
      <p class="lead"><b>${esc(st.name)}</b> 학생이 교외체험학습 결과보고서를 작성했습니다.<br>내용을 확인하시고 아래에 서명해 주세요.</p>
      <dl class="sum">
        <div><dt>기간</dt><dd>${periodLine(a)}</dd></div>
        <div><dt>목적지</dt><dd>${esc(r.destination)}</dd></div>
        <div><dt>동반자</dt><dd>${esc(r.companion)}</dd></div>
        <div><dt>학습 형태</dt><dd>${esc(learn)}</dd></div>
        <div><dt>제목</dt><dd>${esc(r.title)}</dd></div>
      </dl>
      <div class="report-text">${esc(r.content)}</div>
      <button class="btn block" id="doc">학교 양식(결과보고서)으로 보기</button>
    </section>
    <section class="card">
      <h2>보호자 확인</h2>
      <label>보호자 성명<input id="gname" value="${esc(r.guardianSignName || a.guardian?.name || '')}"></label>
      <label class="check"><input type="checkbox" id="agree"> <span>자녀가 작성한 결과보고서 내용을 확인했습니다.</span></label>
      <p class="sub-h">보호자 서명</p>
      <div class="pad-wrap"><canvas class="pad"></canvas><span class="pad-ph">여기에 서명하세요</span></div>
      <button type="button" class="btn sm ghost" id="clr">지우기</button>
      <p class="err" id="err"></p>
      <button class="btn primary block big" id="submit">서명하고 제출하기</button>
    </section>
  </main>`;
  pad = new SignPad($('.pad'));
  $('.pad').addEventListener('pointerdown', () => $('.pad-ph')?.remove(), { once: true });
  $('#clr').onclick = () => pad.clear();
  $('#doc').onclick = () => openPreview([reportPageHTML(a)], reportPdfName(a));
  $('#submit').onclick = async () => {
    const name = $('#gname').value.trim(), err = m => { $('#err').textContent = m; };
    if (!name) return err('보호자 성명을 입력해 주세요.');
    if (!$('#agree').checked) return err('확인에 체크해 주세요.');
    if (pad.isEmpty()) return err('서명해 주세요.');
    const ok = await dialog('서명하고 제출할까요?<br><small class="muted">제출하면 담임 선생님께 전달됩니다.</small>',
      [{ label: '취소', value: false }, { label: '제출', value: true, cls: 'primary' }]);
    if (!ok) return;
    $('#submit').disabled = true; $('#submit').textContent = '제출 중…';
    try {
      await store.guardianSignReport(id, { sign: pad.toDataURL(), name, submitDate: Cal.todayStr() });
      reportDone(await store.get(id), false);
    } catch (e) {
      $('#submit').disabled = false; $('#submit').textContent = '서명하고 제출하기';
      err('제출하지 못했습니다. 다시 시도해 주세요. (' + e.message + ')');
    }
  };
}

function reportDone(a, already) {
  const r = a.report;
  let ico = '✅', title = already ? '이미 제출된 결과보고서입니다' : '결과보고서가 제출되었습니다', body = '<p class="muted">담임 선생님께 전달되었습니다. 감사합니다.</p>';
  if (r.status === 'approved') { ico = '🎉'; title = '결과보고서 결재가 끝났습니다'; body = '<p class="muted">교외체험학습 절차가 모두 마무리되었습니다.</p>'; }
  if (r.status === 'returned') { ico = '↩️'; title = '결과보고서가 반려되었습니다'; body = `<p class="note red">사유: ${esc(r.returnReason || '')}</p><p class="muted">학생이 고쳐서 다시 보내면 이 링크로 다시 확인하실 수 있습니다.</p>`; }
  root.innerHTML = `${header}
  <main class="wrap"><section class="card center">
    <div class="big-ico">${ico}</div><h2>${title}</h2><p>${chipR(r.status)}</p>${body}
    <button class="btn primary block" id="doc">결과보고서 보기 · PDF 저장</button>
  </section></main>`;
  $('#doc').onclick = () => openPreview([reportPageHTML(a)], reportPdfName(a));
}

/* ---------- 결석계 ---------- */
function absView(a) {
  const st = a.student, opinion = (a.evidence || []).includes('학부모의견서');
  const ev = (a.evidence || []).map(k => k === '기타' ? `기타(${a.evidenceEtc || ''})` : k).join(', ') || '없음';
  root.innerHTML = `${header}
  <main class="wrap">
    <section class="card">
      <p class="lead"><b>${esc(st.name)}</b> 학생(${st.grade}학년 ${st.cls}반)의 결석 신고서입니다.<br>내용을 확인하시고 아래에 서명해 주세요.</p>
      <dl class="sum">
        <div><dt>기간</dt><dd>${esc(absPeriod(a))}</dd></div>
        <div><dt>결석 유형</dt><dd>${esc(a.absType)}</dd></div>
        <div><dt>증빙자료</dt><dd>${esc(ev)}</dd></div>
        <div><dt>사유</dt><dd>${esc(a.reason)}</dd></div>
      </dl>
      <button class="btn block" id="doc">학교 양식으로 보기</button>
    </section>
    ${opinion ? `<section class="card">
      <h2>학부모 의견서</h2>
      <p class="muted sm">학부모 의견서는 상습적이지 않은 2일 이내 결석에만 사용할 수 있습니다. 사유를 구체적으로 적어 주세요.</p>
      <label>사유 (구체적으로)<textarea id="opinion" rows="4" placeholder="예) 11월 22일 밤부터 고열이 있어 23일 오전 진료를 받고 집에서 쉬었습니다.">${esc(a.parentOpinion || '')}</textarea></label>
    </section>` : ''}
    <section class="card">
      <h2>보호자 서명</h2>
      <div class="grid2">
        <label>보호자 성명<input id="gname" value="${esc(a.guardian?.name || '')}"></label>
        <label>학생과의 관계<input id="grel" value="${esc(a.guardian?.rel || '')}"></label>
      </div>
      <label class="check"><input type="checkbox" id="agree"> <span>위와 같이 결석하였음을 학부모 연서로 신고합니다.</span></label>
      <div class="pad-wrap"><canvas class="pad"></canvas><span class="pad-ph">여기에 서명하세요</span></div>
      <button type="button" class="btn sm ghost" id="clr">지우기</button>
      <p class="err" id="err"></p>
      <button class="btn primary block big" id="submit">서명하고 제출하기</button>
    </section>
  </main>`;
  pad = new SignPad($('.pad'));
  $('.pad').addEventListener('pointerdown', () => $('.pad-ph')?.remove(), { once: true });
  $('#clr').onclick = () => pad.clear();
  $('#doc').onclick = () => openPreview(absencePages({ ...a, parentOpinion: $('#opinion')?.value || a.parentOpinion }), absPdfName(a));
  $('#submit').onclick = async () => {
    const name = $('#gname').value.trim(), rel = $('#grel').value.trim(), op = $('#opinion')?.value.trim() || '';
    const err = m => { $('#err').textContent = m; };
    if (opinion && op.length < 10) return err('학부모 의견서 사유를 구체적으로 적어 주세요.');
    if (!name) return err('보호자 성명을 입력해 주세요.');
    if (!rel) return err('학생과의 관계를 입력해 주세요.');
    if (!$('#agree').checked) return err('신고 내용 확인에 체크해 주세요.');
    if (pad.isEmpty()) return err('서명해 주세요.');
    const ok = await dialog('서명하고 제출할까요?<br><small class="muted">제출하면 담임 선생님께 전달됩니다.</small>',
      [{ label: '취소', value: false }, { label: '제출', value: true, cls: 'primary' }]);
    if (!ok) return;
    $('#submit').disabled = true; $('#submit').textContent = '제출 중…';
    try {
      await store.absGuardianSign(absId, { sign: pad.toDataURL(), name, relation: rel, opinion: opinion ? op : '', submitDate: Cal.todayStr() });
      absDone(await store.absGet(absId), false);
    } catch (e) {
      $('#submit').disabled = false; $('#submit').textContent = '서명하고 제출하기';
      err('제출하지 못했습니다. 다시 시도해 주세요. (' + e.message + ')');
    }
  };
}

function absDone(a, already) {
  let ico = '✅', title = already ? '이미 제출된 결석 신고서입니다' : '제출되었습니다', body = '<p class="muted">담임 선생님께 전달되었습니다. 증빙서류가 있다면 학생 편으로 보내 주세요.</p>';
  if (a.status === 'confirmed') { ico = '✅'; title = '담임 선생님 확인이 끝났습니다'; body = ''; }
  if (a.status === 'returned') { ico = '↩️'; title = '결석 신고서가 반려되었습니다'; body = `<p class="note red">사유: ${esc(a.returnReason || '')}</p><p class="muted">학생이 고쳐서 다시 보내면 이 링크로 다시 확인하실 수 있습니다.</p>`; }
  root.innerHTML = `${header}
  <main class="wrap"><section class="card center">
    <div class="big-ico">${ico}</div><h2>${title}</h2><p>${chipA(a.status)}</p>${body}
    <button class="btn primary block" id="doc">결석 신고서 보기 · PDF 저장</button>
  </section></main>`;
  $('#doc').onclick = () => openPreview(absencePages(a), absPdfName(a));
}

(async () => {
  if (absId) {
    let a;
    try { a = await store.absGet(absId); } catch (e) { return fail('결석 신고서를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'); }
    if (!a) return fail('결석 신고서를 찾을 수 없습니다. 학생이 삭제했거나 링크가 잘못되었을 수 있어요.');
    if (a.status === 'draft') return fail('학생이 아직 작성 중인 결석 신고서입니다.');
    if (a.status === 'guardian_pending') absView(a); else absDone(a, true);
    return;
  }
  if (!id) return fail('링크가 올바르지 않습니다. 학생에게 다시 보내 달라고 해 주세요.');
  let a;
  try { a = await store.get(id); } catch (e) { return fail('신청서를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'); }
  if (!a) return fail('신청서를 찾을 수 없습니다. 학생이 삭제했거나 링크가 잘못되었을 수 있어요.');
  if (isReport) {
    const r = a.report;
    if (!r || r.status === 'draft') return fail('학생이 아직 작성 중인 결과보고서입니다.');
    if (r.status === 'guardian_pending') reportView(a); else reportDone(a, true);
    return;
  }
  if (a.status === 'draft') return fail('학생이 아직 작성 중인 신청서입니다.');
  if (a.status === 'guardian_pending') view(a); else done(a, true);
})();
