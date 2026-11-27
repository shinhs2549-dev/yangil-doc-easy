// 교사용 성적 확인: 학생 명단 · 성적 확인 만들기(PDF 업로드) · 현황 · 문자 · 서명본 PDF
import { SCHOOL } from './config.js';
import * as Cal from './calendar.js';
import { readPdf, splitPages, stampMerge, renderPage, download, EXAM_TERMS, assessLabel, assessTitle } from './score-core.js';
import { $, $$, esc, fmtPhone } from './ui.js';

const ST = {
  none: ['미확인', 'gray'], viewed: ['조회만 함', 'amber'], signed: ['서명 완료', 'green'],
  objection: ['이의 제기', 'red'], paper: ['종이 제출', 'green']
};
const chipS = s => { const [t, c] = ST[s || 'none']; return `<span class="chip ${c}">${t}</span>`; };
const done = s => s === 'signed' || s === 'paper';
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const studentUrl = () => new URL('index.html?tab=score', location.href).href;
const md = s => s ? `${+s.slice(5, 7)}월 ${+s.slice(8)}일(${Cal.weekdayKo(s)})` : '';

/* ================= 목록 ================= */
export async function scoreTeacherHome(C) {
  const { T, root } = C;
  root.innerHTML = `${C.chromeTop()}<p class="loading" style="margin-top:20px">불러오는 중…</p></main>`;
  C.bindChrome();
  const [list, roster] = await Promise.all([C.store.assessMine(T.me.uid), C.store.rosterAll()]);
  T.roster = roster;
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const stats = await Promise.all(list.map(a => C.store.confirmsOf(a.id, T.me.uid)));
  const nRoster = Object.keys(roster).length;
  root.innerHTML = `${C.chromeTop()}
    <div class="toolbar">
      <button class="btn primary" id="newA">+ 새 성적 확인 만들기</button>
      <button class="btn" id="roster">학생 명단 (${nRoster}명)</button>
    </div>
    ${nRoster ? '' : '<p class="note amber">학생 명단이 아직 없습니다. 명단(학번·이름·전화번호)을 먼저 올려야 학생이 가입하고 문자를 보낼 수 있어요.</p>'}
    ${list.length ? list.map((a, i) => {
      const cs = Object.values(stats[i]), n = a.count || 0;
      const ok = cs.filter(c => done(c.status)).length, obj = cs.filter(c => c.status === 'objection').length;
      return `<article class="card row-app" data-id="${a.id}">
        <div class="ra-main">
          <div class="chips"><span class="kind">${a.kind === 'exam' ? '지필평가' : '수행평가'}</span><span class="chip">${a.grade}학년</span>${obj ? `<span class="chip red">이의 ${obj}</span>` : ''}</div>
          <div class="ra-who"><b>${esc(assessTitle(a))}</b></div>
          <div class="muted sm">확인 ${ok} / ${n}명${a.deadline ? ` · 마감 ${md(a.deadline)}` : ''}</div>
          <div class="bar" style="height:6px;margin-top:6px"><i style="width:${n ? ok / n * 100 : 0}%"></i></div>
        </div><span class="ra-go">›</span></article>`;
    }).join('') : '<p class="empty">아직 만든 성적 확인이 없습니다.</p>'}
  </main>`;
  C.bindChrome();
  $('#newA').onclick = () => createView(C);
  $('#roster').onclick = () => rosterView(C);
  $$('.row-app').forEach(el => el.onclick = () => detailView(C, el.dataset.id));
}

/* ================= 학생 명단 ================= */
function parseRoster(text) {
  const rows = [], bad = [];
  text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(line => {
    const phoneM = line.match(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/);
    const rest = (phoneM ? line.replace(phoneM[0], ' ') : line).split(/[\t,]+|\s{1,}/).map(s => s.trim()).filter(Boolean);
    let sid = rest.find(s => /^[1-3](0[1-9]|1[0-9])\d{2}$/.test(s));
    if (!sid) {
      const nums = rest.filter(s => /^\d{1,2}$/.test(s));
      if (nums.length >= 3) sid = `${+nums[0]}${String(+nums[1]).padStart(2, '0')}${String(+nums[2]).padStart(2, '0')}`;
    }
    const name = rest.find(s => /^[가-힣]{2,5}$/.test(s) && !/^(학번|이름|성명|전화|연락처|번호)$/.test(s));
    if (!sid || !name) { if (!/학번|이름|성명/.test(line)) bad.push(line); return; }
    const phone = phoneM ? fmtPhone(phoneM[0]) : '';
    rows.push({ sid, name, grade: +sid[0], cls: +sid.slice(1, 3), num: +sid.slice(3), phone, phone4: phone ? phone.replace(/\D/g, '').slice(-4) : '' });
  });
  return { rows, bad };
}

function rosterView(C) {
  const { T, root } = C;
  const byGrade = [1, 2, 3].map(g => Object.values(T.roster || {}).filter(r => r.grade === g).length);
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>학생 명단</b><span style="width:60px"></span></header>
  <main class="wrap">
    <section class="card">
      <h2>현재 명단</h2>
      <p>1학년 <b>${byGrade[0]}</b>명 · 2학년 <b>${byGrade[1]}</b>명 · 3학년 <b>${byGrade[2]}</b>명</p>
      <p class="muted sm">학생은 이 명단의 <b>학번·이름·휴대폰 뒤 4자리</b>가 맞아야 가입할 수 있고, 성적 확인 문자는 이 번호로 보냅니다.</p>
    </section>
    <section class="card">
      <h2>명단 붙여넣기</h2>
      <p class="muted sm">엑셀·NEIS 명단을 그대로 복사해 붙여 넣으세요. 한 줄에 <b>학번(5자리) 이름 전화번호</b> 또는 <b>학년 반 번호 이름 전화번호</b>가 있으면 됩니다. 같은 학번은 새 내용으로 바뀝니다.</p>
      <textarea id="rt" rows="10" placeholder="20701	홍길동	010-1234-5678&#10;2	7	2	김철수	010-2222-3333"></textarea>
      <p class="sm" id="rp"></p>
      <button class="btn primary block" id="rs" disabled>명단 저장</button>
    </section>
  </main>`;
  let parsed = { rows: [], bad: [] };
  $('#rt').oninput = () => {
    parsed = parseRoster($('#rt').value);
    const noPhone = parsed.rows.filter(r => !r.phone).length;
    $('#rp').innerHTML = `읽은 학생 <b>${parsed.rows.length}</b>명${noPhone ? ` · <span class="red">전화번호 없음 ${noPhone}명</span>` : ''}${parsed.bad.length ? ` · <span class="red">못 읽은 줄 ${parsed.bad.length}개</span>: ${parsed.bad.slice(0, 3).map(esc).join(' / ')}` : ''}`;
    $('#rs').disabled = !parsed.rows.length;
  };
  $('#rs').onclick = async () => {
    $('#rs').disabled = true;
    try { await C.store.rosterSave(parsed.rows); C.toast(`${parsed.rows.length}명을 저장했습니다.`); T.roster = await C.store.rosterAll(); rosterView(C); }
    catch (e) { C.dialog('저장하지 못했습니다.<br><small>' + esc(e.message) + '</small>'); $('#rs').disabled = false; }
  };
  $('#back').onclick = () => scoreTeacherHome(C);
}

/* ================= 성적 확인 만들기 ================= */
function createView(C) {
  const { T, root } = C;
  const today = Cal.todayStr(), m = +today.slice(5, 7), sem = m >= 3 && m <= 8 ? 1 : 2;
  // 3~5월 1학기 1차, 6~8월 1학기 2차, 9~10월 2학기 1차, 11~2월 2학기 2차
  const termNow = m >= 3 && m <= 5 ? '1-1' : m <= 8 && m >= 6 ? '1-2' : m >= 9 && m <= 10 ? '2-1' : '2-2';
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>새 성적 확인</b><span style="width:60px"></span></header>
  <main class="wrap">
    <section class="card">
      <h2><i>1</i>평가 정보</h2>
      <div class="grid2">
        <label>과목명<input id="subj" placeholder="예) 여행지리"></label>
        <label>학년<select id="grade" class="sel"><option>1</option><option ${T.me.duties?.homeroom?.grade === 2 ? 'selected' : ''}>2</option><option>3</option></select></label>
      </div>
      <p class="sub-h">구분</p>
      <div class="seg"><label><input type="radio" name="kind" value="exam" checked><span>정기시험 (지필평가)</span></label><label><input type="radio" name="kind" value="perf"><span>수행평가</span></label></div>
      <div id="examBox"><p class="sub-h">시험</p>
        <div class="pills tight">${EXAM_TERMS.map(([k, t]) => `<label><input type="radio" name="term" value="${k}" ${k === termNow ? 'checked' : ''}><span>${t.replace(' 지필평가', '')}</span></label>`).join('')}</div></div>
      <div id="perfBox" hidden>
        <div class="grid2"><label>학기<select id="sem" class="sel"><option ${sem === 1 ? 'selected' : ''}>1</option><option ${sem === 2 ? 'selected' : ''}>2</option></select></label>
        <label>수행평가 이름 <small>선택</small><input id="ptitle" placeholder="예) 맛집 홍보 · 슬로시티"></label></div>
      </div>
      <label>확인 마감일<input type="date" id="deadline" value="${Cal.addDays(today, 3)}"></label>
    </section>
    <section class="card">
      <h2><i>2</i>학생별 성적 PDF</h2>
      <p class="muted sm"><b>학생 1명 = 1쪽</b>인 PDF를 올리세요 (예: NEIS 수행평가 강의실별 일람표, 개인별 성적표). 여러 파일을 한 번에 골라도 됩니다. 쪽마다 학번·'반/번호'·'N반 N번'·이름으로 학생을 찾고, 못 찾은 쪽은 직접 고를 수 있어요.</p>
      <input type="file" id="files" accept="application/pdf" multiple>
      <div id="review"></div>
    </section>
    <div class="actbar"><button class="btn" id="cancel">취소</button><button class="btn primary" id="go" disabled>등록하고 학생에게 열기</button></div>
  </main>`;
  $('#back').onclick = $('#cancel').onclick = () => scoreTeacherHome(C);
  $$('[name=kind]').forEach(r => r.onchange = () => { const ex = r.value === 'exam' && r.checked; if (r.checked) { $('#examBox').hidden = !ex; $('#perfBox').hidden = ex; } });

  let FILES = [], ROWS = [], SUBJECTS = null;
  const roster = T.roster || {};
  $('#files').onchange = async e => {
    FILES = []; ROWS = []; SUBJECTS = null;
    $('#review').innerHTML = '<p class="muted">PDF 읽는 중…</p>';
    try {
      for (const f of e.target.files) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const r = await readPdf(bytes, { roster, gradeHint: +$('#grade').value });
        if (r.grade) $('#grade').value = r.grade;
        if (!$('#subj').value && r.meta.course) $('#subj').value = r.meta.course;
        SUBJECTS ||= r.subjects;
        const fi = FILES.push({ name: f.name, bytes }) - 1;
        r.pages.forEach(p => ROWS.push({ fi, ...p, sid: p.sid || '', name: p.name || '' }));
      }
      review();
    } catch (x) { console.error(x); $('#review').innerHTML = `<p class="note red">PDF를 읽지 못했습니다: ${esc(x.message)}</p>`; }
  };

  function review() {
    const counts = {}; ROWS.forEach(r => { if (r.sid) counts[r.sid] = (counts[r.sid] || 0) + 1; });
    const ok = ROWS.filter(r => /^\d{5}$/.test(r.sid) && counts[r.sid] === 1).length;
    $('#review').innerHTML = `
      <p class="sm" style="margin:12px 0 6px">${FILES.length}개 파일 · ${ROWS.length}쪽 · <b>학생 확인됨 ${ok}</b>${ROWS.length - ok ? ` · <span class="red">확인 필요 ${ROWS.length - ok}</span>` : ''}${SUBJECTS ? ` · 평가 항목: ${SUBJECTS.map(s => esc(s.name)).join(', ')}` : ''}</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>쪽</th><th>학번</th><th>이름</th><th>점수</th><th></th></tr></thead><tbody>
      ${ROWS.map((r, i) => {
        const nm = roster[r.sid]?.name, warn = !/^\d{5}$/.test(r.sid) ? '학번 없음' : counts[r.sid] > 1 ? '중복' : (nm && r.name && nm !== r.name) ? `명단: ${nm}` : (!nm && Object.keys(roster).length) ? '명단에 없음' : '';
        return `<tr class="${warn && warn !== '명단에 없음' ? 'bad' : ''}"><td>${FILES.length > 1 ? `${r.fi + 1}-` : ''}${r.pageIndex + 1}</td>
          <td><input class="sidin" data-i="${i}" value="${esc(r.sid)}" maxlength="5" inputmode="numeric"></td>
          <td>${esc(r.name || nm || '')}</td><td class="sm">${r.scores ? `${r.total ?? ''}` : '-'}</td><td class="sm red">${warn}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    $$('.sidin').forEach(inp => inp.onchange = () => {
      const r = ROWS[+inp.dataset.i]; r.sid = inp.value.trim();
      if (roster[r.sid]) r.name = roster[r.sid].name;
      review();
    });
    $('#go').disabled = !ok;
  }

  $('#go').onclick = async () => {
    const subject = $('#subj').value.trim();
    if (!subject) return C.dialog('과목명을 입력해 주세요.');
    const counts = {}; ROWS.forEach(r => { if (r.sid) counts[r.sid] = (counts[r.sid] || 0) + 1; });
    const good = ROWS.filter(r => /^\d{5}$/.test(r.sid) && counts[r.sid] === 1);
    const skip = ROWS.length - good.length;
    const kind = document.querySelector('[name=kind]:checked').value;
    const meta = {
      ownerUid: T.me.uid, ownerName: T.me.name, subject, grade: +$('#grade').value, kind,
      term: kind === 'exam' ? document.querySelector('[name=term]:checked').value : null,
      semester: kind === 'exam' ? +document.querySelector('[name=term]:checked').value[0] : +$('#sem').value,
      title: kind === 'perf' ? $('#ptitle').value.trim() : '', year: Cal.schoolYear(Cal.todayStr()),
      deadline: $('#deadline').value, subjects: SUBJECTS || null, count: good.length
    };
    const ok = await C.dialog(`<b>${esc(assessTitle(meta))}</b><br>${good.length}명을 등록할까요?${skip ? `<br><small class="red">학번을 못 정한 ${skip}쪽은 빠집니다.</small>` : ''}`,
      [{ label: '취소', value: false }, { label: '등록', value: true, cls: 'primary' }]);
    if (!ok) return;
    $('#go').disabled = true; $('#go').textContent = '등록 중…';
    try {
      const aid = await C.store.assessCreate(meta);
      const pages = [];
      for (const [fi, f] of FILES.entries()) {
        const mine = good.filter(r => r.fi === fi);
        const b64 = await splitPages(f.bytes, mine.map(r => r.pageIndex));
        mine.forEach(r => pages.push({
          aid, sid: r.sid, ownerUid: T.me.uid, name: r.name || roster[r.sid]?.name || '', grade: +r.sid[0], cls: +r.sid.slice(1, 3), num: +r.sid.slice(3),
          scores: r.scores, total: r.total, sig: r.sig, order: fi * 10000 + r.pageIndex, b64: b64[r.pageIndex]
        }));
      }
      const { ok: fit, big } = splitBig(pages);
      await C.store.pagesPut(fit);
      if (big.length || fit.length !== meta.count) await C.store.assessUpdate(aid, { count: fit.length });
      if (big.length) await C.dialog(bigMsg(big));
      C.toast(`${fit.length}명 등록했습니다. 이제 학생에게 안내 문자를 보내세요.`);
      detailView(C, aid, 'sms');
    } catch (x) { console.error(x); C.dialog('등록하지 못했습니다.<br><small>' + esc(x.message) + '</small>'); $('#go').disabled = false; $('#go').textContent = '등록하고 학생에게 열기'; }
  };
}

/* ================= 현황 ================= */
const DEFAULT_SMS = a => `[${SCHOOL.name}] {과목} {평가} 성적 확인 안내

{이름} 학생, 아래 링크에서 본인 성적을 확인하고 서명해 주세요.

▶ {링크}

- 로그인: 학번 5자리 + 비밀번호(처음엔 휴대폰 뒤 4자리)
- 처음이면 '처음 사용'에서 학번·이름·휴대폰으로 등록
- 점수가 다르면 '점수에 이의가 있어요'로 제출
- 마감: {마감}까지

※ ${SCHOOL.name} ${a.ownerName} 선생님이 보내는 학교 성적 확인 링크입니다. 개인정보나 금융정보는 묻지 않아요.`;

export async function detailView(C, aid, tab = 'list') {
  const { T, root } = C;
  root.innerHTML = `<header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>성적 확인</b><span style="width:60px"></span></header><main class="wrap wide"><p class="loading">불러오는 중…</p></main>`;
  $('#back').onclick = () => scoreTeacherHome(C);
  const [a, pages, conf, roster] = await Promise.all([C.store.assessGet(aid), C.store.pagesOf(aid, T.me.uid), C.store.confirmsOf(aid, T.me.uid), T.roster ? T.roster : C.store.rosterAll()]);
  T.roster = roster;
  if (!a) return scoreTeacherHome(C);
  pages.sort((x, y) => x.sid.localeCompare(y.sid));
  const rows = pages.map(p => ({ p, c: conf[p.id] || null, st: conf[p.id]?.status || 'none', phone: roster[p.sid]?.phone || '' }));
  const cnt = k => rows.filter(r => r.st === k).length;
  const left = rows.filter(r => !done(r.st));
  const filt = T.sfilter || 'all';
  const shown = rows.filter(r => filt === 'all' || (filt === 'left' ? !done(r.st) : filt === 'done' ? done(r.st) : r.st === filt));
  const sentKey = 'sc_sent_' + aid, sent = LS.get(sentKey, {});
  const body = a.smsBody || DEFAULT_SMS(a);
  const fill = (r) => body.replaceAll('{이름}', r.p.name).replaceAll('{과목}', a.subject).replaceAll('{평가}', assessLabel(a))
    .replaceAll('{마감}', a.deadline ? md(a.deadline) : '선생님 안내').replaceAll('{링크}', studentUrl());
  const classes = [...new Set(rows.map(r => r.p.cls))].sort((x, y) => x - y);

  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>${esc(assessTitle(a))}</b><span style="width:60px"></span></header>
  <main class="wrap wide">
    <section class="card">
      <div class="stat-row">
        <div><b>${rows.length}</b><span>전체</span></div>
        <div class="ok"><b>${cnt('signed') + cnt('paper')}</b><span>확인 완료</span></div>
        <div class="warn"><b>${cnt('viewed')}</b><span>조회만 함</span></div>
        <div><b>${cnt('none')}</b><span>미확인</span></div>
        <div class="bad"><b>${cnt('objection')}</b><span>이의 제기</span></div>
      </div>
      <div class="row" style="margin-top:10px"><span class="sm muted">${a.grade}학년 · 마감 <input type="date" id="dl" value="${esc(a.deadline || '')}" class="mini-date"></span>
        <span class="sm muted">학생 주소: ${esc(studentUrl())}</span></div>
    </section>
    <div class="tabs2">
      <button data-t="list" class="${tab === 'list' ? 'on' : ''}">학생별 현황</button>
      <button data-t="sms" class="${tab === 'sms' ? 'on' : ''}">문자 보내기 <span class="badge">${left.length}</span></button>
      <button data-t="pdf" class="${tab === 'pdf' ? 'on' : ''}">서명본 PDF</button>
    </div>
    <div id="pane"></div>
  </main>`;
  $('#back').onclick = () => scoreTeacherHome(C);
  $('#dl').onchange = async e => { await C.store.assessUpdate(aid, { deadline: e.target.value }); C.toast('마감일을 바꿨습니다.'); };
  $$('.tabs2 button').forEach(b => b.onclick = () => detailView(C, aid, b.dataset.t));
  const pane = $('#pane');

  if (tab === 'list') {
    pane.innerHTML = `
      <div class="toolbar">${[['all', '전체'], ['left', '미확인 전체'], ['done', '확인 완료'], ['viewed', '조회만 함'], ['none', '미확인'], ['objection', '이의']].map(([k, t]) => `<button class="btn sm ${filt === k ? 'primary' : ''}" data-f="${k}">${t}</button>`).join('')}
        <span style="flex:1"></span><button class="btn sm" id="addPdf">PDF 추가 (빠진 학생·전학생)</button><input type="file" id="addFile" accept="application/pdf" multiple hidden><button class="btn sm" id="copyLeft">미확인 명단 복사</button></div>
      <div class="tbl-wrap card" style="padding:0"><table class="tbl"><thead><tr><th>학번</th><th>이름</th><th>상태</th><th>시각</th><th>점수</th><th></th></tr></thead><tbody>
      ${shown.map(r => `<tr data-pid="${r.p.id}">
        <td>${r.p.sid}</td><td>${esc(r.p.name)}</td><td>${chipS(r.st)}${r.c?.objection ? `<div class="obj">${esc(r.c.objection)}</div>` : ''}</td>
        <td class="sm muted">${r.c?.at ? new Date(r.c.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}</td>
        <td class="sm">${r.p.total ?? ''}</td>
        <td class="acts-cell"><button class="btn sm" data-a="view">보기</button>
          ${!done(r.st) && r.phone ? `<a class="btn sm" href="${esc(C.smsHref(r.phone, fill(r)))}" data-a="sms">문자</a>` : ''}
          ${!done(r.st) ? '<button class="btn sm" data-a="paper">종이 제출</button>' : ''}
          ${r.c ? '<button class="btn sm ghost" data-a="reset">초기화</button>' : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">해당 학생이 없습니다.</td></tr>'}
      </tbody></table></div>`;
    $$('[data-f]').forEach(b => b.onclick = () => { T.sfilter = b.dataset.f; detailView(C, aid, 'list'); });
    $('#addPdf').onclick = () => $('#addFile').click();
    $('#addFile').onchange = async e => {
      const files = [...e.target.files]; if (!files.length) return;
      C.toast('PDF 읽는 중…');
      try {
        const have = new Set(rows.map(r => r.p.sid)), add = [], miss = [], dup = [];
        for (const f of files) {
          const bytes = new Uint8Array(await f.arrayBuffer());
          const r = await readPdf(bytes, { roster, gradeHint: a.grade });
          const good = r.pages.filter(p => /^\d{5}$/.test(p.sid || ''));
          r.pages.filter(p => !/^\d{5}$/.test(p.sid || '')).forEach(p => miss.push(`${f.name} ${p.pageIndex + 1}쪽`));
          const b64 = await splitPages(bytes, good.map(p => p.pageIndex));
          good.forEach(p => {
            if (have.has(p.sid)) dup.push(p.sid);
            add.push({ aid, sid: p.sid, ownerUid: T.me.uid, name: p.name || roster[p.sid]?.name || '', grade: +p.sid[0], cls: +p.sid.slice(1, 3), num: +p.sid.slice(3),
              scores: p.scores, total: p.total, sig: p.sig, order: 900000 + add.length, b64: b64[p.pageIndex] });
          });
        }
        if (!add.length) return C.dialog(`학생을 찾은 쪽이 없습니다.${miss.length ? `<br><small>${miss.map(esc).join(', ')}</small>` : ''}`);
        const okGo = await C.dialog(`<b>${add.length}명</b>을 추가할까요?${dup.length ? `<br><small class="red">이미 있는 ${dup.length}명(${dup.join(', ')})은 새 PDF로 바뀝니다. 서명 기록은 남습니다.</small>` : ''}${miss.length ? `<br><small class="muted">학번을 못 찾은 ${miss.length}쪽은 빠집니다.</small>` : ''}`,
          [{ label: '취소', value: false }, { label: '추가', value: true, cls: 'primary' }]);
        if (!okGo) return;
        const { ok: fit, big } = splitBig(add);
        await C.store.pagesPut(fit);
        await C.store.assessUpdate(aid, { count: new Set([...have, ...fit.map(p => p.sid)]).size });
        if (big.length) await C.dialog(bigMsg(big));
        C.toast(`${fit.length}명을 추가했습니다.`); detailView(C, aid, 'list');
      } catch (x) { console.error(x); C.dialog('추가하지 못했습니다.<br><small>' + esc(x.message) + '</small>'); }
    };
    $('#copyLeft').onclick = async () => {
      const t = left.map(r => `${r.p.sid}\t${r.p.name}\t${ST[r.st][0]}`).join('\n');
      try { await navigator.clipboard.writeText(t); C.toast(`${left.length}명을 복사했습니다.`); } catch { C.dialog(`<textarea style="width:100%;height:200px">${esc(t)}</textarea>`); }
    };
    $$('tr[data-pid] [data-a]').forEach(b => b.onclick = async e => {
      const pid = b.closest('tr').dataset.pid, r = rows.find(x => x.p.id === pid), act = b.dataset.a;
      if (act === 'sms') { const s = LS.get(sentKey, {}); s[r.p.sid] = Date.now(); LS.set(sentKey, s); return; }
      e.preventDefault();
      if (act === 'view') return viewPage(C, r);
      if (act === 'paper') {
        if (!await C.dialog(`<b>${esc(r.p.name)}</b> 학생을 '종이로 제출함'으로 처리할까요?`, [{ label: '취소', value: false }, { label: '처리', value: true, cls: 'primary' }])) return;
        await C.store.confirmSet(pid, { aid, sid: r.p.sid, ownerUid: T.me.uid, status: 'paper', at: Date.now(), date: Cal.todayStr() });
      }
      if (act === 'reset') {
        if (!await C.dialog(`<b>${esc(r.p.name)}</b> 학생의 서명·이의 기록을 지울까요?<br><small class="muted">학생이 다시 확인하고 서명할 수 있게 됩니다.</small>`, [{ label: '취소', value: false }, { label: '초기화', value: true, cls: 'danger' }])) return;
        await C.store.confirmDelete(pid);
      }
      detailView(C, aid, 'list');
    });
  }

  if (tab === 'sms') {
    const noPhone = left.filter(r => !r.phone).length;
    pane.innerHTML = `
      <section class="card">
        <h2>미확인 학생에게 문자 보내기 <small>${left.length}명</small></h2>
        <p class="muted sm">'문자' 버튼을 누르면 휴대폰 문자 앱이 열리고 안내 문구가 채워집니다. PC에서는 아래 <b>안내 문구 복사</b>로 학교 문자 시스템에 붙여 넣으세요.</p>
        ${noPhone ? `<p class="note amber">전화번호가 없는 학생 ${noPhone}명 — 학생 명단에 번호를 넣으면 버튼이 생깁니다.</p>` : ''}
        <div class="toolbar"><button class="btn sm" id="copyBody">안내 문구 복사 (이름 없이)</button><button class="btn sm" id="copyNums">미확인 학생 번호 복사</button><button class="btn sm ghost" id="clearSent">보냄 표시 지우기</button></div>
        <div class="sms-list">${left.map(r => `<div class="sms-row">
          <div><b>${r.p.sid} ${esc(r.p.name)}</b> ${chipS(r.st)} <span class="sm muted">${esc(r.phone || '번호 없음')}</span>${sent[r.p.sid] ? ` <span class="chip blue">보냄 ${new Date(sent[r.p.sid]).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}</span>` : ''}</div>
          ${r.phone ? `<a class="btn sm ${sent[r.p.sid] ? '' : 'primary'}" href="${esc(C.smsHref(r.phone, fill(r)))}" data-sid="${r.p.sid}">${sent[r.p.sid] ? '다시 보내기' : '문자 보내기'}</a>` : ''}
        </div>`).join('') || '<p class="empty">모두 확인했습니다!</p>'}</div>
      </section>
      <section class="card">
        <h2>안내 문구</h2>
        <p class="muted sm">{이름} {과목} {평가} {마감} {링크}는 자동으로 바뀝니다.</p>
        <textarea id="body" rows="12">${esc(body)}</textarea>
        <div class="toolbar" style="margin-top:8px"><button class="btn sm primary" id="saveBody">문구 저장</button><button class="btn sm" id="defBody">기본 문구로</button></div>
      </section>`;
    $$('.sms-row a[data-sid]').forEach(el => el.addEventListener('click', () => { const s = LS.get(sentKey, {}); s[el.dataset.sid] = Date.now(); LS.set(sentKey, s); setTimeout(() => detailView(C, aid, 'sms'), 500); }));
    const copy = async (t, msg) => { try { await navigator.clipboard.writeText(t); C.toast(msg); } catch { C.dialog(`<textarea style="width:100%;height:220px">${esc(t)}</textarea>`); } };
    $('#copyBody').onclick = () => copy(fill({ p: { name: '' } }).replace(' 학생, 아래', '학생 여러분, 아래').replace(/\n학생 여러분/, '\n학생 여러분'), '안내 문구를 복사했습니다.');
    $('#copyNums').onclick = () => copy(left.filter(r => r.phone).map(r => r.phone).join('\n'), '번호를 복사했습니다.');
    $('#clearSent').onclick = () => { LS.set(sentKey, {}); detailView(C, aid, 'sms'); };
    $('#saveBody').onclick = async () => { await C.store.assessUpdate(aid, { smsBody: $('#body').value }); C.toast('문구를 저장했습니다.'); detailView(C, aid, 'sms'); };
    $('#defBody').onclick = async () => { await C.store.assessUpdate(aid, { smsBody: null }); detailView(C, aid, 'sms'); };
  }

  if (tab === 'pdf') {
    pane.innerHTML = `
      <section class="card">
        <h2>서명본 PDF 받기</h2>
        <p class="muted sm">올린 PDF에 학생 서명을 찍어 한 파일로 만듭니다. NEIS 일람표처럼 '비고' 칸이 있으면 그 칸에, 없으면 쪽 오른쪽 아래에 확인 칸을 그려 서명을 넣습니다. 종이 제출·미확인 학생은 서명 없이 들어갑니다.</p>
        <div class="toolbar"><button class="btn primary" data-c="all">전체 (${rows.length}쪽)</button>
          ${classes.length > 1 ? classes.map(c => `<button class="btn" data-c="${c}">${c}반</button>`).join('') : ''}</div>
        <p class="sm muted" id="pmsg"></p>
      </section>
      <section class="card">
        <h2>성적 확인 삭제</h2>
        <p class="muted sm">확인이 끝나면 개인정보 정리를 위해 지우는 것을 권장합니다. 올린 PDF와 서명이 모두 지워집니다.</p>
        <button class="btn danger" id="del">이 성적 확인 삭제</button>
      </section>`;
    $$('[data-c]').forEach(b => b.onclick = async () => {
      const c = b.dataset.c, pick = rows.filter(r => c === 'all' || r.p.cls === +c).sort((x, y) => (x.p.order ?? 0) - (y.p.order ?? 0) || x.p.sid.localeCompare(y.p.sid));
      $('#pmsg').textContent = 'PDF 만드는 중…'; b.disabled = true;
      try {
        const pdfs = await C.store.pdfsOf(aid, T.me.uid);
        const bytes = await stampMerge(pick.filter(r => pdfs[r.p.id]).map(r => ({
          b64: pdfs[r.p.id], sig: r.p.sig, signature: r.c?.status === 'signed' ? r.c.signature : null, date: r.c?.date ? r.c.date.replaceAll('-', '.') : ''
        })));
        download(bytes, `${assessTitle(a)}_${c === 'all' ? '전체' : c + '반'}_서명본.pdf`.replace(/[\\/:*?"<>|]/g, ''));
        $('#pmsg').textContent = `${pick.length}쪽 · 서명 ${pick.filter(r => r.st === 'signed').length}명`;
      } catch (x) { console.error(x); $('#pmsg').textContent = '만들지 못했습니다: ' + x.message; }
      b.disabled = false;
    });
    $('#del').onclick = async () => {
      if (!await C.dialog(`<b>${esc(assessTitle(a))}</b>를 삭제할까요?<br><small class="red">되돌릴 수 없습니다.</small>`, [{ label: '취소', value: false }, { label: '삭제', value: true, cls: 'danger' }])) return;
      await C.store.assessRemove(aid, T.me.uid); C.toast('삭제했습니다.'); scoreTeacherHome(C);
    };
  }
}

// Firestore 문서 1개 최대 1MB → 너무 큰 쪽(스캔 이미지 등)은 빼고 알려 줌
const MAX_B64 = 900000;
function splitBig(pages) { return { ok: pages.filter(p => p.b64 && p.b64.length <= MAX_B64), big: pages.filter(p => !p.b64 || p.b64.length > MAX_B64) }; }
const bigMsg = big => `<b>${big.length}명</b>은 PDF 쪽 용량이 너무 커서(약 650KB 초과) 올리지 못했습니다.<br><small>${big.map(p => `${p.sid} ${esc(p.name)}`).join(', ')}<br>스캔본이면 해상도를 낮추거나, NEIS에서 PDF로 바로 저장한 파일을 써 주세요.</small>`;

async function viewPage(C, r) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="modal-box preview-box"><div class="preview-bar"><b>${r.p.sid} ${esc(r.p.name)}</b><span style="flex:1"></span>${chipS(r.st)}<button class="btn sm ghost" data-a="x">닫기</button></div>
    <div class="preview-scroll" style="background:#fff;text-align:center"><canvas></canvas>
    ${r.c?.signature ? `<p class="sm">학생 서명: <img src="${r.c.signature}" style="height:40px;vertical-align:middle"></p>` : ''}
    ${r.c?.objection ? `<p class="note red" style="text-align:left">이의 내용: ${esc(r.c.objection)}</p>` : ''}</div></div>`;
  document.body.appendChild(m);
  m.addEventListener('click', e => { if (e.target.dataset.a === 'x' || e.target === m) m.remove(); });
  const b64 = await C.store.pdfGet(r.p.id);
  if (b64) await renderPage(b64, m.querySelector('canvas'), Math.min(820, m.querySelector('.preview-scroll').clientWidth - 20));
}
