// 학생용 결석계: 목록 · 작성 · 보호자 서명 요청
import { SCHOOL } from './config.js';
import * as Cal from './calendar.js';
import { $, $$, esc, fmtPhone, bindPhone } from './ui.js';

export const ABS_STATUS = {
  draft: ['작성 중', 'gray'],
  guardian_pending: ['보호자 서명 대기', 'amber'],
  submitted: ['담임 확인 대기', 'blue'],
  confirmed: ['담임 확인 완료', 'green'],
  returned: ['반려 · 수정 필요', 'red']
};
export const chipA = s => { const [t, c] = ABS_STATUS[s] || [s, 'gray']; return `<span class="chip ${c}">${t}</span>`; };
export const ABS_TYPES = [['인정', '학교장 허가 등 출석으로 인정되는 결석'], ['질병', '아파서 결석'], ['기타', '부득이한 개인 사정'], ['미인정', '정당한 사유가 없는 결석']];
export const EVIDENCE = ['진료확인서', '진료비영수증', '처방전', '의사소견서', '진단서', '학부모의견서', '내부결재문서', '사망확인서', '기타'];
const md = s => s ? s.slice(5).replace('-', '/') : '';
export const absPeriod = a => a.startDate ? `${md(a.startDate)}${a.endDate && a.endDate !== a.startDate ? ' ~ ' + md(a.endDate) : ''} · ${a.days ?? '?'}일` : '기간 미입력';

/* ---------- 목록 ---------- */
export function absHome(C, box) {
  const { S } = C;
  box.innerHTML = `
    <section class="card">
      <p style="margin:0"><b>결석한 날에만 써요.</b> 지각·조퇴·결과는 결석계를 쓰지 않아요.</p>
      <p class="muted sm" style="margin:6px 0 0">작성 → 보호자 서명 → 담임 선생님 확인 순서로 처리돼요. 진료확인서 같은 증빙서류는 실물로 담임 선생님께 내 주세요.</p>
    </section>
    <button class="btn primary block big" id="newAbs">+ 결석계 쓰기</button>
    <h2 class="sec">내 결석계</h2>
    ${S.abs.length ? S.abs.map(card).join('') : '<p class="empty">아직 작성한 결석계가 없습니다.</p>'}`;
  $('#newAbs').onclick = () => newAbs(C);
  $$('.abs [data-act]', box).forEach(b => b.onclick = () => act(C, b.dataset.act, b.closest('.abs').dataset.id));
}

function card(a) {
  const btn = (act, label, cls = '') => `<button class="btn sm ${cls}" data-act="${act}">${label}</button>`;
  let acts;
  if (a.status === 'draft') acts = btn('edit', '이어서 작성', 'primary') + btn('del', '삭제', 'ghost');
  else if (a.status === 'guardian_pending') acts = btn('share', '보호자에게 다시 보내기', 'primary') + btn('edit', '수정') + btn('view', '보기') + btn('del', '취소', 'ghost');
  else if (a.status === 'returned') acts = btn('edit', '수정하기', 'primary') + btn('view', '보기');
  else acts = btn('view', '결석계 보기 · PDF', 'primary');
  return `<article class="card app abs" data-id="${a.id}">
    <div class="row">${chipA(a.status)}<span class="chip">${esc(a.absType || '')}</span></div>
    <h3>${esc(absPeriod(a))}</h3>
    <p class="muted">${esc(a.reason || '')}</p>
    ${a.status === 'returned' && a.returnReason ? `<p class="note red">반려 사유: ${esc(a.returnReason)}</p>` : ''}
    <div class="acts">${acts}</div></article>`;
}

async function act(C, kind, id) {
  const a = C.S.abs.find(x => x.id === id);
  if (!a) return;
  if (kind === 'edit') { C.S.cur = structuredClone(a); absForm(C); }
  if (kind === 'share') C.share(a, 'abs');
  if (kind === 'view') C.preview(a);
  if (kind === 'del') {
    const ok = await C.dialog('이 결석계를 삭제할까요?<br><small class="muted">보호자에게 보낸 링크도 더 이상 열리지 않습니다.</small>',
      [{ label: '아니요', value: false }, { label: '삭제', value: true, cls: 'danger' }]);
    if (!ok) return;
    await C.store.absRemove(id); await C.loadApps(); C.home(); C.toast('삭제했습니다.');
  }
}

/* ---------- 작성 ---------- */
function newAbs(C) {
  const u = C.S.user;
  // 보호자 정보는 최근 결석계·체험학습 신청서에서 가져옴
  const last = C.S.abs[0]?.guardian || C.S.apps[0]?.guardian || {};
  C.S.cur = {
    kind: 'abs', status: 'draft', studentUid: u.uid,
    student: { sid: u.sid, name: u.name, grade: u.grade, cls: u.cls, num: u.num }, studentPhone: u.phone || '',
    absType: '', evidence: [], evidenceEtc: '', reason: '', guardian: { name: last.name || '', rel: last.rel || '', phone: last.phone || '' }
  };
  absForm(C);
}

export function absForm(C) {
  const { S, root } = C, a = S.cur, g = a.guardian || {};
  const v = x => esc(x ?? '');
  const today = Cal.todayStr();
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>결석계 작성</b><span style="width:60px"></span></header>
  <main class="wrap">
  <form id="aform" autocomplete="off">
    ${a.status === 'returned' && a.returnReason ? `<p class="note red">반려 사유: ${esc(a.returnReason)}</p>` : ''}
    <section class="card">
      <h2><i>1</i>결석 기간</h2>
      <div class="grid2">
        <label>시작일<input type="date" name="startDate" value="${v(a.startDate)}" max="${Cal.addDays(today, 30)}"></label>
        <label>종료일<input type="date" name="endDate" value="${v(a.endDate)}"></label>
      </div>
      <p class="sm" id="days" style="margin:8px 0 0"></p>
    </section>
    <section class="card">
      <h2><i>2</i>결석 유형</h2>
      <div class="pills">${ABS_TYPES.map(([k, d]) => `<label><input type="radio" name="absType" value="${k}" ${a.absType === k ? 'checked' : ''}><span>${k}<small style="display:block;font-weight:400">${d}</small></span></label>`).join('')}</div>
      <p class="hint">잘 모르겠으면 담임 선생님께 먼저 물어보세요. 담임 선생님이 확인할 때 바뀔 수 있어요.</p>
    </section>
    <section class="card">
      <h2><i>3</i>증빙자료 <small>해당하는 것 모두</small></h2>
      <div class="ev-list">${EVIDENCE.map(k => `<label class="check"><input type="checkbox" name="ev" value="${k}" ${(a.evidence || []).includes(k) ? 'checked' : ''}> <span>${k}${k === '학부모의견서' ? ' <small>상습적이지 않은 2일 이내 결석만</small>' : ''}</span></label>`).join('')}</div>
      <input name="evidenceEtc" value="${v(a.evidenceEtc)}" placeholder="'기타'를 골랐다면 무엇인지 적어 주세요" style="margin-top:8px;width:100%;padding:10px 12px;border:1px solid #cfd5e2;border-radius:10px">
      <p class="hint">학부모의견서를 고르면 보호자가 서명할 때 의견서 내용도 함께 씁니다. 다른 증빙서류는 실물로 담임 선생님께 내 주세요.</p>
    </section>
    <section class="card">
      <h2><i>4</i>사유</h2>
      <label>구체적인 사유<textarea name="reason" rows="3" placeholder="예) 감기 몸살로 고열이 나서 병원 진료 후 집에서 쉼">${v(a.reason)}</textarea></label>
    </section>
    <section class="card">
      <h2><i>5</i>보호자 <small>서명 링크를 받을 분</small></h2>
      <div class="grid3">
        <label>이름<input name="gName" value="${v(g.name)}"></label>
        <label>관계<input name="gRel" value="${v(g.rel)}" placeholder="부, 모 등"></label>
        <label>휴대폰<input name="gPhone" inputmode="tel" value="${v(g.phone)}"></label>
      </div>
    </section>
  </form>
  <div class="actbar">
    <button class="btn" id="save">임시저장</button>
    <button class="btn" id="prev">미리보기</button>
    <button class="btn primary" id="send">보호자 서명 요청</button>
  </div>
  </main>`;
  bindPhone($('[name=gPhone]'));
  const refresh = () => {
    collect(S);
    const el = $('#days');
    if (a.startDate && a.endDate && a.endDate >= a.startDate) {
      const r = Cal.countSchoolDays(a.startDate, a.endDate);
      el.innerHTML = `수업일 기준 <b>${r.days}일</b>${r.skipped.length ? ` <span class="muted">(빠진 날: ${r.skipped.map(s => `${md(s.date)} ${esc(s.reason)}`).join(', ')})</span>` : ''}`
        + ((a.evidence || []).includes('학부모의견서') && r.days > 2 ? '<br><span class="red">학부모의견서는 2일 이내 결석에만 쓸 수 있어요.</span>' : '');
    } else el.textContent = '';
  };
  $('#aform').addEventListener('input', refresh);
  $('#aform').addEventListener('change', refresh);
  refresh();
  const save = async silent => {
    try { a.id = await C.store.absSave(strip(a)); if (!silent) C.toast('임시저장했습니다.'); }
    catch (e) { if (!silent) C.dialog('저장하지 못했습니다.<br><small>' + esc(e.message) + '</small>'); throw e; }
  };
  $('#back').onclick = async () => { collect(S); if (a.id || a.reason || a.startDate) await save(true); await C.loadApps(); C.home(); };
  $('#save').onclick = async () => { collect(S); await save(); };
  $('#prev').onclick = () => { collect(S); C.preview(a); };
  $('#send').onclick = async () => {
    collect(S);
    const errs = check(a);
    if (errs.length) { await C.dialog(`<b>아래 내용을 확인해 주세요</b><ul class="errs">${errs.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`); return; }
    a.status = 'guardian_pending'; a.requestedAt = Date.now();
    await save(true);
    await C.loadApps();
    C.share(C.S.abs.find(x => x.id === a.id) || a, 'abs');
  };
}

const strip = a => { const o = {}; for (const [k, v] of Object.entries(a)) if (!k.startsWith('_')) o[k] = v; return o; };

function collect(S) {
  const a = S.cur, fd = new FormData($('#aform'));
  const s = k => (fd.get(k) || '').toString().trim();
  Object.assign(a, {
    startDate: s('startDate'), endDate: s('endDate') || s('startDate'), absType: s('absType'),
    evidence: fd.getAll('ev').map(String), evidenceEtc: s('evidenceEtc'), reason: s('reason'),
    guardian: { name: s('gName'), rel: s('gRel'), phone: fmtPhone(s('gPhone')) }
  });
  if (a.startDate && a.endDate >= a.startDate) {
    a.days = Cal.countSchoolDays(a.startDate, a.endDate).days;
    a.schoolYear = Cal.schoolYear(a.startDate);
  }
}

function check(a) {
  const e = [];
  if (!a.startDate) e.push('결석 기간을 입력해 주세요.');
  else if (a.endDate < a.startDate) e.push('종료일이 시작일보다 빠릅니다.');
  else if (!a.days) e.push('선택한 기간에 수업일이 없습니다.');
  if (!a.absType) e.push('결석 유형을 골라 주세요.');
  if (a.evidence.includes('학부모의견서') && a.days > 2) e.push('학부모의견서는 2일 이내 결석에만 쓸 수 있어요. 다른 증빙을 골라 주세요.');
  if (a.evidence.includes('기타') && !a.evidenceEtc) e.push("증빙자료 '기타'의 내용을 적어 주세요.");
  if (!a.reason) e.push('사유를 입력해 주세요.');
  if (!a.guardian.name || !a.guardian.rel || a.guardian.phone.replace(/\D/g, '').length < 10) e.push('보호자 이름·관계·휴대폰을 모두 입력해 주세요.');
  return e;
}
