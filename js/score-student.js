// 학생용 성적 확인: 내 성적 목록 · 본인 쪽 보기 · 서명 / 이의
import * as Cal from './calendar.js';
import { renderPage, assessLabel } from './score-core.js';
import { SignPad } from './sign.js';
import { $, $$, esc } from './ui.js';

const ST = { none: ['확인 필요', 'red'], viewed: ['확인 필요', 'red'], signed: ['서명 완료', 'green'], objection: ['이의 제출', 'amber'], paper: ['종이 제출', 'green'] };
const chipS = s => { const [t, c] = ST[s || 'none']; return `<span class="chip ${c}">${t}</span>`; };
export const scoreTodo = list => list.filter(x => !x.confirm || x.confirm.status === 'viewed').length;
const md = s => s ? `${+s.slice(5, 7)}/${+s.slice(8)}(${Cal.weekdayKo(s)})` : '';

export async function scoreHome(C, box) {
  const { S } = C;
  if (!S.scores) { box.innerHTML = '<p class="loading">불러오는 중…</p>'; S.scores = await C.store.myScores(S.user.sid); C.home(); return; }
  const list = [...S.scores].sort((a, b) => (b.assess.createdAt || 0) - (a.assess.createdAt || 0));
  box.innerHTML = `
    <section class="card"><p style="margin:0">선생님이 올린 <b>내 성적</b>을 확인하고 서명해요.</p>
      <p class="muted sm" style="margin:6px 0 0">점수가 다르면 서명하지 말고 '점수에 이의가 있어요'로 알려 주세요.</p></section>
    ${list.length ? list.map(x => `<article class="card app sc" data-id="${x.page.id}">
      <div class="row">${chipS(x.confirm?.status)}<span class="muted sm">${x.assess.deadline ? `마감 ${md(x.assess.deadline)}` : ''}</span></div>
      <h3>${esc(x.assess.subject)}</h3><p class="muted">${esc(assessLabel(x.assess))} · ${esc(x.assess.ownerName || '')} 선생님</p>
      <div class="acts"><button class="btn sm ${!x.confirm || x.confirm.status === 'viewed' ? 'primary' : ''}">${!x.confirm || x.confirm.status === 'viewed' ? '확인하고 서명하기' : '다시 보기'}</button></div></article>`).join('')
      : '<p class="empty">아직 확인할 성적이 없습니다.</p>'}`;
  $$('.sc', box).forEach(el => el.onclick = () => scoreView(C, S.scores.find(x => x.page.id === el.dataset.id)));
}

async function scoreView(C, x) {
  const { S, root } = C, a = x.assess, p = x.page;
  const subs = a.subjects || [];
  root.innerHTML = `
  <header class="top"><button class="btn sm ghost" id="back">← 목록</button><b>${esc(a.subject)} 성적 확인</b><span style="width:60px"></span></header>
  <main class="wrap">
    <section class="card">
      <div class="row"><b>${esc(assessLabel(a))}</b>${chipS(x.confirm?.status)}</div>
      <p class="muted sm" style="margin:4px 0 0">${p.grade}학년 ${p.cls}반 ${p.num}번 ${esc(p.name)}${a.deadline ? ` · 마감 ${md(a.deadline)}` : ''}</p>
      ${p.scores && p.scores.length ? `<table class="sc-table">${p.scores.map((v, i) => `<tr><td>${esc(subs[i]?.name || `평가 ${i + 1}`)}</td><td>${v}${subs[i]?.max ? ` <small>/ ${subs[i].max}</small>` : ''}</td></tr>`).join('')}
        ${p.total != null && p.scores.length > 1 ? `<tr class="tot"><td>합계</td><td>${p.total}</td></tr>` : ''}</table>` : ''}
    </section>
    <section class="card" style="padding:8px"><p class="muted sm" style="margin:4px 6px 8px">선생님이 올린 내 성적표</p><div id="pg" style="overflow:auto;text-align:center"><canvas></canvas></div></section>
    <div id="act"></div>
  </main>`;
  $('#back').onclick = () => C.home();
  const b64 = await C.store.pdfGet(p.id);
  if (b64) renderPage(b64, $('#pg canvas'), $('#pg').clientWidth - 4).catch(e => { $('#pg').innerHTML = `<p class="err">성적표를 그리지 못했습니다: ${esc(e.message)}</p>`; });

  // 조회 기록
  const st = x.confirm?.status;
  if (!st) {
    const rec = { aid: p.aid, sid: p.sid, ownerUid: p.ownerUid, status: 'viewed', viewedAt: Date.now(), views: 1 };
    C.store.confirmSet(p.id, rec).then(() => { x.confirm = rec; }).catch(() => {});
  } else if (st === 'viewed') C.store.confirmSet(p.id, { viewedAt: Date.now(), views: (x.confirm.views || 1) + 1 }).catch(() => {});

  const act = $('#act');
  const showDone = () => {
    const c = x.confirm;
    act.innerHTML = `<section class="card center">${c.status === 'objection'
      ? `<div class="big-ico">📮</div><h2>이의 제출 완료</h2><p class="muted">선생님께 전달됐어요. 확인 후 연락드릴게요.</p><p class="note" style="text-align:left">${esc(c.objection || '')}</p>`
      : c.status === 'paper' ? `<div class="big-ico">✅</div><h2>종이로 제출 처리됨</h2><p class="muted">따로 서명하지 않아도 돼요.</p>`
      : `<div class="big-ico">✅</div><h2>서명 완료</h2>${c.signature ? `<img src="${c.signature}" style="height:56px">` : ''}<p class="muted">${c.date ? c.date.replaceAll('-', '. ') + '.' : ''} 제출했어요.</p>`}
      <p class="muted sm">다시 해야 하면 선생님께 말씀드리세요.</p></section>`;
  };
  if (st && st !== 'viewed') return showDone();

  const choose = () => {
    act.innerHTML = `<section class="card"><button class="btn primary block big" id="yes">맞아요, 서명할게요</button><button class="btn block" id="no">점수에 이의가 있어요</button></section>`;
    $('#yes').onclick = sign; $('#no').onclick = object;
  };
  const sign = () => {
    act.innerHTML = `<section class="card"><h2>아래 칸에 서명해 주세요</h2>
      <div class="pad-wrap"><canvas class="pad"></canvas><span class="pad-ph">여기에 손가락으로 서명</span></div>
      <button type="button" class="btn sm ghost" id="clr">다시 쓰기</button>
      <label class="check"><input type="checkbox" id="agree"> <span>위 성적을 확인하였으며 이의가 없음을 확인합니다.</span></label>
      <p class="err" id="err"></p>
      <button class="btn primary block big" id="go">서명 제출</button><button class="btn ghost block" id="bk">뒤로</button></section>`;
    const pad = new SignPad($('.pad'));
    $('.pad').addEventListener('pointerdown', () => $('.pad-ph')?.remove(), { once: true });
    $('#clr').onclick = () => pad.clear(); $('#bk').onclick = choose;
    $('#go').onclick = async () => {
      if (pad.isEmpty()) return $('#err').textContent = '서명해 주세요.';
      if (!$('#agree').checked) return $('#err').textContent = '확인 문장에 체크해 주세요.';
      $('#go').disabled = true;
      const rec = { aid: p.aid, sid: p.sid, ownerUid: p.ownerUid, status: 'signed', signature: pad.toDataURL(), at: Date.now(), date: Cal.todayStr() };
      try { await C.store.confirmSet(p.id, rec); x.confirm = { ...x.confirm, ...rec }; showDone(); C.toast('서명을 제출했습니다.'); }
      catch (e) { $('#go').disabled = false; $('#err').textContent = '제출하지 못했습니다. 다시 시도해 주세요. (' + e.message + ')'; }
    };
  };
  const object = () => {
    act.innerHTML = `<section class="card"><h2>어떤 점이 다른가요?</h2>
      <textarea id="ob" rows="5" maxlength="1000" style="width:100%;padding:10px;border:1px solid #cfd5e2;border-radius:10px;font-size:16px" placeholder="예) 2번 평가 점수가 제가 알던 것과 달라요. 채점 기준을 확인하고 싶어요."></textarea>
      <p class="muted sm">선생님께 전달돼요. 확인 후 연락드릴게요.</p><p class="err" id="err"></p>
      <button class="btn danger block big" id="go">이의 제출</button><button class="btn ghost block" id="bk">뒤로</button></section>`;
    $('#bk').onclick = choose;
    $('#go').onclick = async () => {
      const t = $('#ob').value.trim();
      if (t.length < 5) return $('#err').textContent = '어떤 점이 다른지 조금 더 적어 주세요.';
      $('#go').disabled = true;
      const rec = { aid: p.aid, sid: p.sid, ownerUid: p.ownerUid, status: 'objection', objection: t, at: Date.now(), date: Cal.todayStr() };
      try { await C.store.confirmSet(p.id, rec); x.confirm = { ...x.confirm, ...rec }; showDone(); C.toast('이의를 제출했습니다.'); }
      catch (e) { $('#go').disabled = false; $('#err').textContent = '제출하지 못했습니다. (' + e.message + ')'; }
    };
  };
  choose();
}
