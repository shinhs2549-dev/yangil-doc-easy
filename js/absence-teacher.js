// 교사용 결석계: 목록 · 담임교사 확인서 작성 · 반려 · 날짜 수정
import { SCHOOL } from './config.js';
import * as Cal from './calendar.js';
import { absencePages, absPdfName, previewPages, printPages, savePdf } from './form-pdf.js';
import { $, $$, esc } from './ui.js';
import { chipA, absPeriod } from './absence.js';

const METHODS = ['전화연락', '학생 면담', '학부형내교', '가정방문', '기타'];
const TYPES = ['인정', '질병', '기타', '미인정'];
const KINDS = ['결석', '지각', '조퇴', '결과'];
const md = s => s ? s.slice(5).replace('-', '/') : '';

// 이 결석계의 담임인지 (확인서는 담임만 작성)
const isHomeroom = (T, a) => { const h = T.me.duties?.homeroom; return !!h && +h.grade === a.student.grade && +h.cls === a.student.cls; };
export const absTodoCount = C => C.T.abs.filter(a => a.status === 'submitted' && isHomeroom(C.T, a)).length;

const TABS = [
  ['todo', '확인할 결석계', (T, a) => a.status === 'submitted' && isHomeroom(T, a)],
  ['wait', '서명 대기', (T, a) => a.status === 'guardian_pending'],
  ['sub', '담임 확인 대기', (T, a) => a.status === 'submitted'],
  ['done', '확인 완료', (T, a) => a.status === 'confirmed'],
  ['ret', '반려', (T, a) => a.status === 'returned'],
  ['all', '전체', () => true]
];

export function absTeacherHome(C) {
  const { T, root } = C;
  // 담임이 아니면 '확인할 결석계' 탭은 의미가 없으므로 '담임 확인 대기'부터
  const tabs = T.me.duties?.homeroom ? TABS.filter(t => t[0] !== 'sub') : TABS.filter(t => t[0] !== 'todo');
  if (!tabs.some(t => t[0] === T.atab)) T.atab = tabs[0][0];
  const q = T.q.trim();
  const list = T.abs.filter(a => tabs.find(t => t[0] === T.atab)[2](T, a))
    .filter(a => !q || `${a.student.sid} ${a.student.name} ${a.reason || ''}`.includes(q));
  const todoN = absTodoCount(C);
  root.innerHTML = `${C.chromeTop()}
    <div class="tabs2">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${T.atab === k ? 'on' : ''}">${t}${k === 'todo' && todoN ? ` <span class="badge">${todoN}</span>` : ''}</button>`).join('')}</div>
    <div class="toolbar">
      <input id="q" placeholder="이름·학번·사유 검색" value="${esc(T.q)}">
      <button class="btn sm" id="reload">새로고침</button>
    </div>
    ${list.length ? list.map(row).join('') : `<p class="empty">${T.atab === 'todo' ? '지금 확인할 결석계가 없습니다.' : '해당하는 결석계가 없습니다.'}</p>`}
  </main>`;
  C.bindChrome();
  $$('.tabs2 button').forEach(b => b.onclick = () => { T.atab = b.dataset.tab; absTeacherHome(C); });
  $('#q').oninput = e => { T.q = e.target.value; const pos = e.target.selectionStart; absTeacherHome(C); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#reload').onclick = async () => { await C.load(); absTeacherHome(C); C.toast('새로 불러왔습니다.'); };
  $$('.row-app').forEach(el => el.onclick = () => absTeacherDetail(C, T.abs.find(a => a.id === el.dataset.id)));
}

function row(a) {
  const st = a.student;
  return `<article class="card row-app" data-id="${a.id}">
    <div class="ra-main">
      <div class="chips"><span class="kind">결석계</span>${chipA(a.status)}<span class="chip">${esc(a.absType || '')}</span>${(a.evidence || []).includes('학부모의견서') ? '<span class="chip amber">학부모의견서</span>' : ''}</div>
      <div class="ra-who"><b>${st.grade}-${st.cls} ${st.num}번 ${esc(st.name)}</b> <span class="muted">· ${esc(absPeriod(a))}</span></div>
      <div class="muted sm">${esc(a.reason || '')}${a.submitDate ? ` · 신고 ${md(a.submitDate)}` : ''}</div>
    </div>
    <span class="ra-go">›</span>
  </article>`;
}

export function absTeacherDetail(C, a) {
  const { T, root } = C;
  if (T.resize) { window.removeEventListener('resize', T.resize); T.resize = null; }
  const st = a.student, g = a.guardian || {}, c = a.confirm || {};
  const mine = isHomeroom(T, a), canConfirm = mine && ['submitted', 'confirmed'].includes(a.status);
  const ev = (a.evidence || []).map(k => k === '기타' ? `기타(${a.evidenceEtc || ''})` : k).join(', ') || '없음';
  const method = c.method || '전화연락';
  const gUrl = new URL('guardian.html?abs=' + encodeURIComponent(a.id), location.href).href;
  const radios = (name, opts, sel) => `<div class="pills tight">${opts.map(o => `<label><input type="radio" name="${name}" value="${o}" ${o === sel ? 'checked' : ''}><span>${o}</span></label>`).join('')}</div>`;

  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>${st.grade}-${st.cls} ${st.num}번 ${esc(st.name)} 결석계</b><span style="width:60px"></span></header>
  <main class="wrap wide"><div class="detail">
    <div class="doc-pane"><div id="doc"></div></div>
    <div class="side">
      <section class="card">
        <div class="chips">${chipA(a.status)}</div>
        <dl class="sum" style="margin-top:10px">
          <div><dt>기간</dt><dd>${esc(absPeriod(a))}</dd></div>
          <div><dt>유형</dt><dd>${esc(a.absType || '')}</dd></div>
          <div><dt>증빙</dt><dd>${esc(ev)}</dd></div>
          <div><dt>사유</dt><dd>${esc(a.reason || '')}</dd></div>
          ${a.parentOpinion ? `<div><dt>학부모 의견</dt><dd>${esc(a.parentOpinion)}</dd></div>` : ''}
          <div><dt>보호자</dt><dd>${esc(a.guardianName || g.name || '')} (${esc(a.guardianRelation || g.rel || '')}) <a href="tel:${esc((g.phone || '').replace(/\D/g, ''))}">${esc(g.phone || '')}</a></dd></div>
        </dl>
        ${a.status === 'returned' ? `<p class="note red">반려 사유: ${esc(a.returnReason || '')}</p>` : ''}
        ${!mine ? '<p class="note">담임교사 확인서는 해당 반 담임 선생님만 작성할 수 있습니다.</p>' : ''}
      </section>

      ${canConfirm ? `<section class="card act-card">
        <h2>담임교사 확인서 ${a.status === 'confirmed' ? '<small>(수정 가능)</small>' : ''}</h2>
        ${T.me.sign ? '' : '<p class="note amber">서명이 등록되지 않아 ㊞ 자리에 이름만 들어갑니다.</p>'}
        <form id="cf">
          <label>확인일<input type="date" name="date" value="${esc(c.date || Cal.todayStr())}"></label>
          <p class="sub-h">확인방법</p>${radios('method', METHODS, method)}
          <input name="methodEtc" value="${esc(c.methodEtc || '')}" placeholder="기타 방법" style="margin-top:6px;width:100%;padding:9px 12px;border:1px solid #cfd5e2;border-radius:10px" ${method === '기타' ? '' : 'hidden'}>
          <label>결석 사유 (담임 의견) <small>"( ○○ )으로 인한"에 들어갑니다</small><input name="reason" value="${esc(c.reason || a.reason || '')}"></label>
          <p class="sub-h">출결 유형</p>${radios('absType', TYPES, c.absType || a.absType)}
          <p class="sub-h">구분</p>${radios('kind', KINDS, c.kind || '결석')}
          <label class="check"><input type="checkbox" name="hrEvidence" ${(c.date ? c.hrEvidence : !(a.evidence || []).length) ? 'checked' : ''}> <span>증빙자료에 '담임교사확인서' 표시</span></label>
        </form>
        <button class="btn primary block big" id="ok">${a.status === 'confirmed' ? '확인서 수정 저장' : '확인 완료'}</button>
        ${a.status === 'submitted' ? '<button class="btn block" id="ret">반려 (학생이 고쳐서 다시 제출)</button>' : ''}
      </section>` : ''}

      <section class="card">
        <h2>날짜 수정</h2>
        <p class="muted sm">서류에 찍히는 신고일을 직접 바꿀 수 있습니다.</p>
        <label>신고일<input type="date" id="subDate" value="${esc(a.submitDate || '')}"></label>
        <button class="btn sm block" id="saveDate">날짜 저장</button>
      </section>

      <section class="card">
        <h2>서류 · 알림</h2>
        <div class="grid2"><button class="btn" id="pdf">PDF 저장</button><button class="btn" id="print">인쇄</button></div>
        ${a.status === 'returned' ? `<a class="btn block" href="${esc(C.smsHref(a.studentPhone || '', `[${SCHOOL.name}] 결석계가 반려되었어요. 사유: ${a.returnReason}. 앱에서 고쳐서 다시 제출하세요.`))}">학생에게 문자</a>` : ''}
        ${a.status === 'guardian_pending' ? `<a class="btn block" href="${esc(C.smsHref(g.phone, `[${SCHOOL.name}] ${st.name} 학생의 결석 신고서 확인과 서명을 부탁드립니다.\n${gUrl}`))}">보호자에게 서명 요청 문자</a>` : ''}
        <button class="btn ghost block" id="copyLink">보호자 서명 링크 복사</button>
      </section>
    </div></div>
  </main>`;

  const pages = () => absencePages(a);
  T.resize = previewPages($('#doc'), pages());
  window.addEventListener('resize', T.resize);
  const back = async () => { await C.load(); C.home(); };
  $('#back').onclick = back;
  $('#pdf').onclick = async e => { e.target.disabled = true; try { await savePdf(pages(), absPdfName(a)); } catch (x) { C.toast(x.message); } e.target.disabled = false; };
  $('#print').onclick = () => printPages(pages());
  $('#copyLink').onclick = async () => { try { await navigator.clipboard.writeText(gUrl); C.toast('링크를 복사했습니다.'); } catch { C.toast(gUrl); } };
  $('#saveDate').onclick = async () => {
    const d = $('#subDate').value || null;
    await C.store.absUpdate(a.id, { submitDate: d }); a.submitDate = d;
    C.toast('날짜를 저장했습니다.'); absTeacherDetail(C, a);
  };
  if (!canConfirm) return;
  const cf = $('#cf');
  // 입력하는 대로 미리보기에 반영
  const read = () => {
    const fd = new FormData(cf);
    return {
      date: fd.get('date') || Cal.todayStr(), method: fd.get('method'), methodEtc: (fd.get('methodEtc') || '').trim(),
      reason: (fd.get('reason') || '').trim(), absType: fd.get('absType'), kind: fd.get('kind'), hrEvidence: !!fd.get('hrEvidence'),
      teacherName: T.me.name, teacherSign: T.me.sign || '', uid: T.me.uid
    };
  };
  cf.addEventListener('change', () => {
    cf.querySelector('[name=methodEtc]').hidden = new FormData(cf).get('method') !== '기타';
    previewPages($('#doc'), absencePages({ ...a, confirm: read() }));
  });
  $('#ok').onclick = async () => {
    const conf = read();
    if (!conf.reason) return C.dialog('결석 사유(담임 의견)를 입력해 주세요.');
    if (conf.method === '기타' && !conf.methodEtc) return C.dialog('기타 확인방법을 적어 주세요.');
    await C.store.absUpdate(a.id, { status: 'confirmed', confirm: conf });
    Object.assign(a, { status: 'confirmed', confirm: conf });
    C.toast('담임교사 확인서를 저장했습니다.'); absTeacherDetail(C, a);
  };
  if ($('#ret')) $('#ret').onclick = async () => {
    const reason = await C.prompt(`<b>${esc(st.name)}</b> 학생 결석계를 <b>반려</b>합니다.<br><small class="muted">학생이 고친 뒤 보호자 서명부터 다시 받습니다.</small>`,
      { placeholder: '반려 사유 (학생·보호자에게 보입니다)', okLabel: '반려', okCls: 'danger' });
    if (reason == null) return;
    await C.store.absUpdate(a.id, { status: 'returned', returnReason: reason, guardianSign: null, guardianName: null, guardianSignedAt: null });
    Object.assign(a, { status: 'returned', returnReason: reason, guardianSign: null });
    C.toast('반려했습니다.'); absTeacherDetail(C, a);
  };
}
