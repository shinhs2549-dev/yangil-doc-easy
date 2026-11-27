// 학교 양식(<서식 1>) 재현 + PDF 저장/인쇄
import { SCHOOL } from './config.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = s => s ? s.split('-').map(Number) : ['', '', ''];
const B = v => (v === '' || v == null) ? '&nbsp;&nbsp;&nbsp;' : esc(v); // 빈칸
const LEARN = [['family', '가족 여행'], ['relative', '친인척 방문'], ['field', '답사∙견학 활동'], ['experience', '체험 활동']];

const STYLE = `
.yp-page{width:210mm;height:297mm;padding:10mm 13mm 8mm;box-sizing:border-box;background:#fff;color:#000;
  font-family:'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo','Noto Sans KR','Noto Sans CJK KR',sans-serif;
  font-size:9.3pt;line-height:1.35;position:relative;overflow:hidden;word-break:keep-all;overflow-wrap:break-word;letter-spacing:-0.01em}
.yp-page *{box-sizing:border-box}
.yp-tag{font-size:9pt;margin-bottom:1mm}
.yp-head{display:flex;align-items:flex-end;justify-content:space-between;margin-bottom:1.5mm}
.yp-title{font-size:15.5pt;font-weight:800;letter-spacing:-0.04em;white-space:nowrap}
.yp-sub{font-size:7.6pt;margin-top:1.2mm;color:#222}
.yp-appr{border-collapse:collapse;table-layout:fixed;width:84mm}
.yp-appr td{border:1px solid #000;text-align:center;padding:0;font-size:8.6pt}
.yp-appr tr:first-child td{height:6mm}
.yp-appr tr:last-child td{height:14mm;position:relative}
.yp-appr img{max-width:18mm;max-height:11mm;display:block;margin:auto}
.yp-appr .d{position:absolute;bottom:.4mm;left:0;right:0;font-size:6pt;color:#333}
.yp-t{width:100%;border-collapse:collapse;table-layout:fixed;border:1.6px solid #000}
.yp-t td{border:1px solid #000;padding:1mm 1.4mm;text-align:center;vertical-align:middle;height:7mm}
.yp-t .l{background:#f1f1f1;font-weight:700}
.yp-t .s{font-size:8pt}
.yp-t .left{text-align:left}
.yp-t .tiny{font-size:7.4pt;font-weight:700}
.yp-o{display:inline-block;min-width:4.6mm;text-align:center}
.yp-sel{border:1.3px solid #000;border-radius:50%;padding:0 .9mm}
.yp-plan{height:46mm;text-align:left;white-space:pre-wrap;padding:1.5mm 2mm;overflow:hidden;line-height:1.45}
.yp-purpose{min-height:9mm;text-align:left;white-space:pre-wrap}
.yp-safe{color:#1d3fa8;text-align:left;font-size:8.8pt}
.yp-safe b{text-decoration:underline}
.yp-foot{padding:2mm 4mm !important;height:auto !important}
.yp-foot .c{text-align:center;font-weight:700;line-height:1.7}
.yp-sigrow{display:flex;justify-content:space-between;align-items:flex-end;margin-top:1mm}
.yp-sigs{text-align:right;font-weight:700;line-height:2}
.yp-sig{display:inline-block;position:relative;min-width:30mm;text-align:left}
.yp-sig .in{display:inline-block;width:9mm;text-align:right}
.yp-sig img{position:absolute;right:-1mm;top:50%;transform:translateY(-50%);max-height:9.5mm;max-width:22mm}
.yp-cut{display:flex;align-items:center;gap:2mm;margin:3.5mm 0 2mm;font-size:8pt;color:#333}
.yp-cut:before,.yp-cut:after{content:"";flex:1;border-top:1.2px dashed #555}
.yp-ntitle{text-align:center;font-size:12.5pt;font-weight:800;margin-bottom:1.5mm}
.yp-notice{line-height:1.6;text-align:center;height:auto !important;padding:1.5mm 3mm !important}
.yp-notes{margin-top:1.5mm;font-size:8.3pt;line-height:1.45;letter-spacing:-0.035em}
.yp-notes p{margin:0 0 .3mm;padding-left:3.5mm;text-indent:-3.5mm}
.yp-notes .blue{color:#1d3fa8}
.yp-rpt .yp-head{margin:7mm 0 3mm}
.yp-rpt .yp-title{font-size:17pt}
.yp-guide{font-size:7.8pt;text-align:left;padding:1mm 1.6mm .6mm;line-height:1.3;border-bottom:1px solid #000}
.yp-lines{position:relative;height:146mm;overflow:hidden}
.yp-ln{position:absolute;left:0;right:0;border-top:1px solid #000}
.yp-ltext{position:relative;z-index:1;white-space:pre-wrap;text-align:left;padding:0 3mm;word-break:keep-all;overflow-wrap:break-word}
.yp-rpt .yp-foot .c{line-height:1.9}
.yp-rpt .yp-sigs{line-height:2.1;margin:1mm 6mm 0 0}
.yp-rpt .to{text-align:center;font-weight:700;margin-top:1.5mm}
.yp-due{font-size:8.5pt;margin-top:2mm}
.yp-notes u{text-underline-offset:1px}
`;

function ensureStyle() {
  if (document.getElementById('yp-style')) return;
  const s = document.createElement('style'); s.id = 'yp-style'; s.textContent = STYLE + ABS_STYLE;
  document.head.appendChild(s);
}

function approvalBox(app) {
  const a = app.approvals || {};
  const cell = k => {
    const v = a[k];
    if (!v) return '<td></td>';
    const inner = v.sign ? `<img src="${v.sign}">` : `<b>${esc(v.name || '')}</b>`;
    return `<td>${inner}<div class="d">${esc((v.date || '').slice(5).replace('-', '.'))}</div></td>`;
  };
  return `<table class="yp-appr"><tr><td>담임</td><td>부장</td><td>교감</td><td>교장</td></tr>
    <tr>${cell('homeroom')}${cell('head')}${cell('vice')}${cell('principal')}</tr></table>`;
}

const sig = (name, img) => `<span class="yp-sig">${B(name)}<span class="in">(인)</span>${img ? `<img src="${img}">` : ''}</span>`;
const colgroup = n => `<colgroup>${'<col>'.repeat(n)}</colgroup>`;

// 신청서 + 통보서 (1쪽)
export function applicationPageHTML(app) {
  const st = app.student || {};
  const isDay = app.type === 'day', isHalf = app.type === 'half';
  const [sy, sm, sd] = isDay ? ymd(app.startDate) : ['', '', ''];
  const [ey, em, ed] = isDay ? ymd(app.endDate) : ['', '', ''];
  const [hy, hm, hd] = isHalf ? ymd(app.halfDate) : ['', '', ''];
  const [h1, m1] = isHalf && app.halfStart ? app.halfStart.split(':') : ['', ''];
  const [h2, m2] = isHalf && app.halfEnd ? app.halfEnd.split(':') : ['', ''];
  const endYear = isDay && ey && ey !== sy ? `${ey} 년 ` : '';
  const totalDays = isDay ? app.days : (isHalf ? SCHOOL.halfDayCount : '');
  const learn = LEARN.map(([k, l]) => `∘${l}(<span class="yp-o">${app.learnType === k ? '○' : '&nbsp;'}</span>)`).join(' &nbsp;');
  const rule = `( <span class="yp-o ${app.ruleOk === true ? 'yp-sel' : ''}">○</span> , <span class="yp-o ${app.ruleOk === false ? 'yp-sel' : ''}">×</span> )`;
  const [ay, am, ad] = ymd(app.applyDate);
  const g = app.guardian || {}, ld = app.leader || {};
  const N = app.notice || {}; // 담임 통보 (2단계)
  const [ny, nm, nd] = ymd(N.date);
  const yr = (sy || hy || ay || new Date().getFullYear());

  return `<div class="yp-page"><div class="yp-inner">
  <div class="yp-tag">&lt;서식 1&gt;</div>
  <div class="yp-head">
    <div><div class="yp-title">「학교장허가 교외체험학습」 신청서</div>
      <div class="yp-sub">※신청서 제출 기한 (${SCHOOL.applyDeadlineDays})일 이전, 보고서 제출 기한 (${SCHOOL.reportDeadlineDays})일 이내</div></div>
    ${approvalBox(app)}
  </div>
  <table class="yp-t">${colgroup(24)}
    <tr><td colspan="4" class="l">성 명</td><td colspan="6">${B(st.name)}</td>
      <td colspan="6"><b>${B(st.grade)} 학년 &nbsp;${B(st.cls)} 반 &nbsp;${B(st.num)} 번</b></td>
      <td colspan="3" class="l">휴대폰</td><td colspan="5">${B(app.studentPhone)}</td></tr>
    <tr><td colspan="4" rowspan="4" class="l">본교<br>출석인정기간<br>연간( ${SCHOOL.annualLimit} )일</td>
      <td colspan="2" rowspan="3" class="l">신청<br>기간</td>
      <td colspan="5" class="l">1일 기준</td>
      <td colspan="9">${yr} 년 &nbsp;${B(sm)} 월 &nbsp;${B(sd)} 일 &nbsp;~&nbsp; ${endYear}${B(em)} 월 &nbsp;${B(ed)} 일</td>
      <td colspan="4" rowspan="3">총 ( ${B(totalDays)} )일간</td></tr>
    <tr><td colspan="3" rowspan="2" class="l s">반일 기준<br>(4시간 미만)</td><td colspan="2">날짜</td>
      <td colspan="9">${yr} 년 &nbsp;${B(hm)} 월 &nbsp;${B(hd)} 일</td></tr>
    <tr><td colspan="2">시간</td><td colspan="9">${B(h1)} 시 &nbsp;${B(m1)} 분 ~ &nbsp;${B(h2)} 시 &nbsp;${B(m2)} 분</td></tr>
    <tr><td colspan="16" class="s">우리 학교 학교장허가 교외체험학습 세부 규칙 및 불허기간 확인<br><span class="tiny">※ 필요시 담임교사와의 사전 협의 또는 문의</span></td>
      <td colspan="4">${rule}</td></tr>
    <tr><td colspan="4" class="l">학습형태</td><td colspan="20" class="left s">${learn}</td></tr>
    <tr><td colspan="4" class="l">목적지</td><td colspan="9">${B(app.destination)}</td>
      <td colspan="4" class="l"><span style="font-size:6.5pt">(숙박시)</span> 숙박장소</td><td colspan="7">${B(app.lodging)}</td></tr>
    <tr><td colspan="4" class="l">보호자명</td><td colspan="6">${B(g.name)}</td><td colspan="3" class="l">관계</td><td colspan="3">${B(g.rel)}</td>
      <td colspan="3" class="l">휴대폰</td><td colspan="5">${B(g.phone)}</td></tr>
    <tr><td colspan="4" class="l">인솔자명</td><td colspan="6">${B(ld.name)}</td><td colspan="3" class="l">관계</td><td colspan="3">${B(ld.rel)}</td>
      <td colspan="3" class="l">휴대폰</td><td colspan="5">${B(ld.phone)}</td></tr>
    <tr><td colspan="4" class="l">목 적</td><td colspan="20" class="yp-purpose">${esc(app.purpose)}</td></tr>
    <tr><td colspan="4" class="l">교외체험<br>학습계획</td><td colspan="20" style="padding:0"><div class="yp-plan">${esc(app.plan)}</div></td></tr>
    <tr><td colspan="4" class="l" style="color:#1d3fa8">학생안전</td>
      <td colspan="17" class="yp-safe">교외체험학습이 <b>5일 이상 연속</b>될 경우 학생의 건강과 안전을 위하여 <b>주 1회 이상</b> 학생이 <span style="white-space:nowrap">담임(담당)교사와</span> <b>직접 통화</b>하겠습니다.</td>
      <td colspan="3" style="color:#1d3fa8;font-weight:700">${app.safetyAgree ? '☑' : '□'}<br>동의함</td></tr>
    <tr><td colspan="24" class="yp-foot">
      <div class="c">위와 같이 「학교장허가 교외체험학습」을 신청합니다.<br>${ay || yr} &nbsp;년 &nbsp;&nbsp;${B(am)} &nbsp;월 &nbsp;&nbsp;${B(ad)} &nbsp;일</div>
      <div class="yp-sigrow"><b style="padding-bottom:1mm">${SCHOOL.name}장 &nbsp;귀하</b>
        <div class="yp-sigs">보호자 : ${sig(app.guardianSignName || g.name, app.guardianSign)}<br>학생 : ${sig(st.name, app.studentSign)}</div></div>
    </td></tr>
  </table>

  <div class="yp-cut">(이하 담임 작성)</div>
  <div class="yp-ntitle">학교장허가 교외체험학습 통보서</div>
  <table class="yp-t">${colgroup(24)}
    <tr><td colspan="4" class="l">성 명</td><td colspan="8">${N.date ? esc(st.name) : ''}</td><td colspan="4" class="l">학년 반</td>
      <td colspan="8">제 ${B(st.grade)} 학년 &nbsp;${B(st.cls)} 반 &nbsp;&nbsp;${N.date ? B(st.num) : '&nbsp;&nbsp;&nbsp;'} 번</td></tr>
    <tr><td colspan="4" rowspan="2" class="l s">본교<br>출석 인정 기간<br>연간 ( ${SCHOOL.annualLimit} )일</td>
      <td colspan="2" rowspan="2" class="l">신청<br>기간</td><td colspan="4" class="l">1일 기준</td>
      <td colspan="14">${N.date && isDay ? `${sy} 년 &nbsp;${sm} 월 &nbsp;${sd} 일 ~ &nbsp;${endYear}${em} 월 &nbsp;${ed} 일( ${app.days} ) 일간` : `${yr} 년 &nbsp;&nbsp;&nbsp;&nbsp;월 &nbsp;&nbsp;&nbsp;&nbsp;일 ~ &nbsp;&nbsp;&nbsp;&nbsp;월 &nbsp;&nbsp;&nbsp;&nbsp;일(&nbsp;&nbsp;&nbsp;) 일간`}</td></tr>
    <tr><td colspan="4" class="l s">반일 기준<br>(4시간 미만)</td>
      <td colspan="14">${N.date && isHalf ? `${hy} 년 &nbsp;${hm} 월 &nbsp;${hd} 일<br>${h1} 시 &nbsp;${m1} 분 ~ &nbsp;${h2} 시 &nbsp;${m2} 분( ${app.hours} 시간)` : `20&nbsp;&nbsp;&nbsp; 년 &nbsp;&nbsp;&nbsp;&nbsp;월 &nbsp;&nbsp;&nbsp;&nbsp;일<br>시 &nbsp;&nbsp;&nbsp;분 &nbsp;~ &nbsp;&nbsp;&nbsp;시 &nbsp;&nbsp;&nbsp;분( &nbsp;&nbsp;&nbsp;시간)`}</td></tr>
    <tr><td colspan="4" class="l s">금회까지<br>누적 사용 기간<br>( ${N.cumulative ?? '&nbsp;&nbsp;&nbsp;'} )일</td>
      <td colspan="20" class="yp-notice">위와 같이 허가 처리되었음을 알려 드립니다.<br>
        ${ny || yr} &nbsp;. &nbsp;${B(nm)} &nbsp;. &nbsp;${B(nd)} &nbsp;.<br>
        ${SCHOOL.name} ( ${N.date ? st.grade : '&nbsp;&nbsp;'} )학년 &nbsp;( ${N.date ? st.cls : '&nbsp;&nbsp;'} )반 담임교사 : ${sig(N.teacherName, N.teacherSign)}<br>
        <div style="text-align:right">보호자님 귀하</div></td></tr>
  </table>
  <div class="yp-notes">
    <p class="blue">※ 보호자가 신청서를 제출하였다 하여 체험학습이 허가된 것이 아니며 담임교사로부터 반드시 <b><u>최종 허가 여부 통보서(또는 문자)를 받은 후 실시</u></b>해야 합니다.</p>
    <p>※ 신청서 제출 기한은 (${SCHOOL.applyDeadlineDays})일 이전, 보고서 제출 기한은 (${SCHOOL.reportDeadlineDays})일 이내</p>
    <p>※ 교외체험학습 실시 중에는 보호자와 담임(담당)교사 간 연락체계를 유지하고 사안(사고) 발생 시 보호자는 담임(담당)교사에게 연락을 하도록 합니다.</p>
    <p class="blue">※ 교외체험학습이 5일 이상 연속될 경우 주1회 이상 학생이 담임(담당)교사와 직접 통화하여 건강과 안전을 확인시켜야 합니다. 미이행의 경우 <span style="white-space:nowrap">시‧군‧구</span> 아동복지과 또는 수사기관에 통보될 수 있음을 알려드립니다.</p>
  </div>
  </div></div>`;
}

// 결과보고서 (2쪽)
export function reportPageHTML(app) {
  const r = app.report || {}, st = app.student || {};
  const isDay = app.type === 'day', isHalf = app.type === 'half';
  const [sy, sm, sd] = isDay ? ymd(app.startDate) : ['', '', ''];
  const [ey, em, ed] = isDay ? ymd(app.endDate) : ['', '', ''];
  const [hy, hm, hd] = isHalf ? ymd(app.halfDate) : ['', '', ''];
  const yr = sy || hy || new Date().getFullYear();
  const endYear = isDay && ey && ey !== sy ? `${ey} 년 ` : '';
  const lt = r.learnType || app.learnType;
  const learn = LEARN.map(([k, l]) => `∘${l}(<span class="yp-o">${lt === k ? '○' : '&nbsp;'}</span>)`).join(' &nbsp;');
  const [by, bm, bd] = ymd(r.submitDate);
  return `<div class="yp-page yp-rpt"><div class="yp-inner">
  <div class="yp-head"><div class="yp-title">「학교장허가 교외체험학습」 결과보고서</div>${approvalBox(r)}</div>
  <table class="yp-t">${colgroup(24)}
    <tr><td colspan="4" class="l">성 명</td><td colspan="6">${B(st.name)}</td><td colspan="5" class="l">학년 반</td>
      <td colspan="9"><b>${B(st.grade)} 학년 &nbsp;${B(st.cls)} 반 &nbsp;${B(st.num)} 번</b></td></tr>
    <tr><td colspan="4" rowspan="2" class="l">기간</td><td colspan="6" class="l">1일 기준</td>
      <td colspan="14">${yr} 년 &nbsp;${B(sm)} 월 &nbsp;${B(sd)} 일 &nbsp;~&nbsp; ${endYear}${B(em)} 월 &nbsp;${B(ed)} 일 ( ${isDay ? app.days : '&nbsp;&nbsp;'} ) 일간</td></tr>
    <tr><td colspan="6" class="l s">반일 기준<br>(4시간 미만)</td>
      <td colspan="14">${yr} 년 &nbsp;${B(hm)} 월 &nbsp;${B(hd)} 일 &nbsp;&nbsp; ${isHalf ? `${esc(app.halfStart)} ~ ${esc(app.halfEnd)}` : '&nbsp;&nbsp;:&nbsp;&nbsp; ~ &nbsp;&nbsp;:&nbsp;&nbsp;'}</td></tr>
    <tr><td colspan="4" rowspan="2" class="l">목적지<br>및 동반자</td><td colspan="6" class="l">목적지</td><td colspan="14">${B(r.destination ?? app.destination)}</td></tr>
    <tr><td colspan="6" class="l">보호자(동반자)</td><td colspan="14">${B(r.companion)}</td></tr>
    <tr><td colspan="4" class="l">학습형태</td><td colspan="20" class="left s">${learn}</td></tr>
    <tr><td colspan="4" class="l">제 &nbsp;목</td><td colspan="20">${B(r.title)}</td></tr>
    <tr><td colspan="24" style="padding:0;height:auto">
      <div class="yp-guide">* 교외체험학습을 통해 느낀 점, 배운 점 등을 학생이 직접 글, 그림 등으로 기록합니다.<br>(사진, 티켓 등은 별지에 부착)</div>
      <div class="yp-lines"><div class="yp-ltext">${esc(r.content)}</div></div></td></tr>
    <tr><td colspan="24" class="yp-foot">
      <div class="c">위와 같이「학교장허가 교외체험학습」결과보고서를 제출합니다.<br>${by || yr} &nbsp;. &nbsp;${B(bm)} &nbsp;. &nbsp;${B(bd)} &nbsp;.</div>
      <div class="yp-sigs">보호자 : ${sig(r.guardianSignName || app.guardian?.name, r.guardianSign)}<br>학생 : ${sig(st.name, r.studentSign)}</div>
      <div class="to">${SCHOOL.name}장 &nbsp;귀하</div></td></tr>
  </table>
  <div class="yp-due">※ 보고서 제출 기한: 체험학습 종료 후 &nbsp;(${SCHOOL.reportDeadlineDays})일 이내</div>
  </div></div>`;
}

// 보고서 줄 칸: 글이 길면 줄 간격과 글자를 줄여 한 장에 맞춤
function fitLines(pageEl) {
  const box = pageEl.querySelector('.yp-lines');
  if (!box) return;
  const txt = box.querySelector('.yp-ltext');
  const steps = [[8.6, 10.5], [7.6, 10], [6.6, 9.4], [5.8, 8.7], [5.1, 8], [4.5, 7.2]];
  let i = 0;
  const apply = ([lh, fs]) => { txt.style.lineHeight = lh + 'mm'; txt.style.fontSize = fs + 'pt'; };
  apply(steps[0]);
  while (txt.scrollHeight > box.clientHeight + 1 && i < steps.length - 1) apply(steps[++i]);
  box.querySelectorAll('.yp-ln').forEach(n => n.remove());
  const lh = steps[i][0], n = Math.floor((box.clientHeight / (96 / 25.4)) / lh);
  for (let k = 1; k <= n; k++) { const d = document.createElement('div'); d.className = 'yp-ln'; d.style.top = (k * lh) + 'mm'; box.appendChild(d); }
}

// 계획란이 넘치면 글자 크기를 줄여 한 장에 맞춤
function fit(pageEl) {
  fitLines(pageEl);
  const plan = pageEl.querySelector('.yp-plan');
  if (!plan) return;
  let size = 9.3;
  plan.style.fontSize = size + 'pt';
  while (plan.scrollHeight > plan.clientHeight + 1 && size > 6) {
    size -= 0.3; plan.style.fontSize = size.toFixed(1) + 'pt';
    plan.style.lineHeight = size < 8 ? '1.3' : '1.45';
  }
}

// 화면 밖에 실제 크기로 그려 둔 페이지 요소들 반환
function stage(pagesHTML) {
  ensureStyle();
  let host = document.getElementById('yp-stage');
  if (!host) {
    host = document.createElement('div'); host.id = 'yp-stage';
    host.style.cssText = 'position:fixed;left:-10000px;top:0;pointer-events:none';
    document.body.appendChild(host);
  }
  host.innerHTML = pagesHTML.join('');
  const pages = [...host.querySelectorAll('.yp-page')];
  pages.forEach(fit);
  return pages;
}

function loadScript(src) {
  return new Promise((res, rej) => {
    if ([...document.scripts].some(s => s.src === src)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('PDF 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'));
    document.head.appendChild(s);
  });
}
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
              'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'];

export async function savePdf(pagesHTML, filename) {
  await Promise.all(LIBS.map(loadScript));
  if (document.fonts?.ready) await document.fonts.ready;
  const pages = stage(pagesHTML);
  const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  for (let i = 0; i < pages.length; i++) {
    const canvas = await window.html2canvas(pages[i], { scale: 2.5, backgroundColor: '#fff', useCORS: true, logging: false });
    if (i) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, 210, 297);
  }
  pdf.save(filename);
}

export function printPages(pagesHTML) {
  const pages = stage(pagesHTML);
  const w = window.open('', '_blank');
  if (!w) { alert('팝업이 차단되었습니다. 팝업을 허용해 주세요.'); return; }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>인쇄</title>
    <style>${STYLE}${ABS_STYLE}@page{size:A4;margin:0}body{margin:0}.yp-page{page-break-after:always}</style></head>
    <body>${pages.map(p => p.outerHTML).join('')}</body></html>`);
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 600);
}

// 실제 양식을 지정한 영역 폭에 맞춰 축소해서 보여 줌
export function previewPages(container, pagesHTML) {
  const pages = stage(pagesHTML);
  container.innerHTML = '';
  pages.forEach(p => {
    const wrap = document.createElement('div'); wrap.className = 'preview-page';
    wrap.appendChild(p.cloneNode(true)); container.appendChild(wrap);
  });
  const scale = () => container.querySelectorAll('.preview-page').forEach(w => {
    const s = Math.min(1, (container.clientWidth - 16) / 794);
    w.style.width = 794 * s + 'px'; w.style.height = 1123 * s + 'px';
    w.firstChild.style.transform = `scale(${s})`; w.firstChild.style.transformOrigin = '0 0';
  });
  scale();
  return scale;
}

// 미리보기 모달
export function openPreview(pagesHTML, filename) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `<div class="modal-box preview-box">
    <div class="preview-bar"><b>미리보기</b><span style="flex:1"></span>
      <button class="btn sm primary" data-a="pdf">PDF 저장</button>
      <button class="btn sm" data-a="print">인쇄</button>
      <button class="btn sm ghost" data-a="close">닫기</button></div>
    <div class="preview-scroll"></div></div>`;
  document.body.appendChild(m);
  const scale = previewPages(m.querySelector('.preview-scroll'), pagesHTML);
  window.addEventListener('resize', scale);
  m.addEventListener('click', async e => {
    const a = e.target.dataset.a;
    if (a === 'close' || e.target === m) { window.removeEventListener('resize', scale); m.remove(); }
    if (a === 'print') printPages(pagesHTML);
    if (a === 'pdf') {
      e.target.disabled = true; e.target.textContent = '만드는 중…';
      try { await savePdf(pagesHTML, filename); } catch (err) { alert(err.message); }
      e.target.disabled = false; e.target.textContent = 'PDF 저장';
    }
  });
}

export const pdfName = app => `교외체험학습신청서_${app.student?.sid || ''}_${app.student?.name || ''}.pdf`;
export const reportPdfName = app => `교외체험학습결과보고서_${app.student?.sid || ''}_${app.student?.name || ''}.pdf`;
export const bothPdfName = app => `교외체험학습_신청서·보고서_${app.student?.sid || ''}_${app.student?.name || ''}.pdf`;

/* ===================== 결석계 양식 ===================== */
const ABS_STYLE = `
.ab-page{font-family:'Batang','바탕','AppleMyungjo','Noto Serif KR','Noto Serif CJK KR',serif;font-size:11.5pt;padding:14mm 18mm 10mm}
.ab-title{text-align:center;font-size:20pt;letter-spacing:.35em;margin:8mm 0 8mm}
.ab-top{display:flex;justify-content:space-between;align-items:flex-start}
.ab-who{font-size:12.5pt;line-height:2.6;padding:2mm 0 0 6mm}
.ab-who b{font-weight:400;display:inline-block;min-width:10mm;text-align:center}
.ab-appr{border-collapse:collapse;border:1.6px solid #000;table-layout:fixed;width:80mm}
.ab-appr td{border:1px solid #000;text-align:center;font-size:11pt;letter-spacing:.3em;padding:0}
.ab-appr tr:first-child td{height:6.5mm}
.ab-appr tr:last-child td{height:15mm;position:relative}
.ab-appr svg{position:absolute;inset:0;width:100%;height:100%}
.ab-lead{text-align:center;line-height:2;margin:5mm 0 3mm;font-size:11.5pt;letter-spacing:.06em}
.ab-t{width:100%;border-collapse:collapse;table-layout:fixed;border-top:1.6px solid #000;border-bottom:1.6px solid #000}
.ab-t td{padding:2.6mm 2.5mm;vertical-align:middle;border-bottom:1px dotted #444}
.ab-t tr:last-child td{border-bottom:0}
.ab-t td.l{width:24mm;text-align:center;border-right:1px solid #000;letter-spacing:.4em}
.ab-ev{display:grid;grid-template-columns:repeat(4,auto);row-gap:2.2mm;column-gap:3mm;font-size:10.8pt;letter-spacing:-.02em}
.ab-ev span{white-space:nowrap}
.ab-date{text-align:center;margin:10mm 0 0;font-size:12pt;letter-spacing:.08em}
.ab-sign{text-align:right;margin:16mm 10mm 0 0;font-size:12.5pt;position:relative}
.ab-sign .who{letter-spacing:.35em}
.ab-sign .nm{display:inline-block;min-width:32mm;text-align:center;letter-spacing:0;position:relative}
.ab-sign .nm img{position:absolute;right:-17mm;top:50%;transform:translateY(-55%);max-height:11mm;max-width:24mm}
.ab-sign small{font-size:8.5pt}
.ab-to{text-align:center;font-size:17pt;letter-spacing:.12em;margin:16mm 0 4mm}
.ab-cut{border-top:1.3px dashed #000;margin:0 -6mm 3mm}
.ab-ttl2{text-align:center;font-size:17pt;letter-spacing:.12em;margin-bottom:3mm}
.ab-t2 td{padding:4mm 2.5mm}
.ab-t2 td.l{width:30mm;letter-spacing:0;line-height:1.5}
.ab-op{border:1.6px solid #000;border-collapse:collapse;width:100%;table-layout:fixed}
.ab-op>tbody>tr>td{border:1px solid #000;vertical-align:middle}
.ab-op td.l{width:36mm;text-align:center;font-family:'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo','Noto Sans KR','Noto Sans CJK KR',sans-serif;font-size:13pt}
.ab-in{width:100%;border-collapse:collapse;table-layout:fixed;border-top:1.6px solid #000;border-bottom:1.6px solid #000}
.ab-in td{border-bottom:1px dotted #444;padding:2mm}
.ab-in td.l2{width:20mm;text-align:center;border-right:1px solid #000;letter-spacing:.4em}
.ab-note{font-size:9.6pt;line-height:1.55;margin:2mm 0 0}
.ab-note p{margin:0;padding-left:4mm;text-indent:-4mm}
`;
const ABS_TYPES = ['인정', '질병', '기타', '미인정'];
const ABS_EVIDENCE = [['진료확인서', '진료비영수증', '처방전', '의사소견서'], ['진단서', '학부모의견서', '담임교사확인서'], ['내부결재문서', '사망확인서', '기타']];
const CONFIRM_METHODS = ['전화연락', '학생 면담', '학부형내교', '가정방문', '기타'];
const ATT_KINDS = ['결석', '지각', '조퇴', '결과'];
const circ = (opts, sel, sep = ', ') => opts.map(o => o === sel ? `<span class="yp-sel">${o}</span>` : o).join(sep);

function absDays(a) { return a.days ?? ''; }

// 결석 신고서 + 담임교사 확인서 (1쪽)
export function absencePageHTML(a) {
  const st = a.student || {}, c = a.confirm || {};
  const [sy, sm, sd] = ymd(a.startDate), [, em, ed] = ymd(a.endDate), [by, bm, bd] = ymd(a.submitDate), [cy, cm, cd] = ymd(c.date);
  const ev = new Set(a.evidence || []);
  if (c.hrEvidence) ev.add('담임교사확인서');
  const box = k => `${ev.has(k) ? '☑' : '☐'}${k === '기타' ? `기타 ( ${ev.has('기타') ? esc(a.evidenceEtc || '') : '&nbsp;'.repeat(16)} )` : k}`;
  const yr = sy || by || new Date().getFullYear();
  const method = c.method ? circ(CONFIRM_METHODS.slice(0, 4), c.method) + ', ' + (c.method === '기타' ? `<span class="yp-sel">기타</span>(${esc(c.methodEtc || '')})` : '기타(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)')
                          : `${CONFIRM_METHODS.slice(0, 4).join(', ')}, 기타(&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;)`;
  return `<div class="yp-page ab-page"><div class="yp-inner">
  <div class="ab-title">결석 신고서</div>
  <div class="ab-top">
    <div class="ab-who"><b>${B(st.grade)}</b>학년 &nbsp;&nbsp;&nbsp;&nbsp;<b>${B(st.cls)}</b>반 &nbsp;&nbsp;&nbsp;&nbsp;<b>${B(st.num)}</b>번<br>성&nbsp;&nbsp;&nbsp;명 : &nbsp;${esc(st.name || '')}</div>
    <table class="ab-appr"><tr><td>계</td><td>부장</td><td>교감</td><td>교장</td></tr>
      <tr><td></td><td></td><td></td><td><svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" y1="0" x2="100" y2="100" stroke="#000" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg></td></tr></table>
  </div>
  <div class="ab-lead">본인은 다음과 같이 (${circ(ABS_TYPES, a.absType)}) 결석을 하였기에 학부모 연서로<br>신고합니다.</div>
  <table class="ab-t">
    <tr><td class="l">기간</td><td>${yr}년 &nbsp;&nbsp;&nbsp;${B(sm)}월 &nbsp;&nbsp;&nbsp;${B(sd)}일 &nbsp;&nbsp;~ &nbsp;&nbsp;&nbsp;${B(em)}월 &nbsp;&nbsp;&nbsp;${B(ed)}일 &nbsp;&nbsp;&nbsp;&nbsp;${B(absDays(a))}일간</td></tr>
    <tr><td class="l" style="letter-spacing:0">증빙자료</td><td><div class="ab-ev">${ABS_EVIDENCE.map(r => r.map(k => `<span>${box(k)}</span>`).join('') + (r.length < 4 ? '<span></span>'.repeat(4 - r.length) : '')).join('')}</div></td></tr>
    <tr><td class="l">사유</td><td style="height:11mm;line-height:1.5">${esc(a.reason || '')}</td></tr>
  </table>
  <div class="ab-date">${by || yr} 년 &nbsp;&nbsp;&nbsp;${B(bm)} 월 &nbsp;&nbsp;&nbsp;${B(bd)} 일</div>
  <div class="ab-sign">▨ <span class="who">보호자</span> <span class="nm">${esc(a.guardianName || '')}${a.guardianSign ? `<img src="${a.guardianSign}">` : ''}</span> <small>(서명)</small></div>
  <div class="ab-to">양일고등학교장 귀하</div>
  <div class="ab-cut"></div>
  <div class="ab-ttl2">담임교사 확인서</div>
  <table class="ab-t ab-t2">
    <tr><td class="l">확인일시</td><td style="text-align:center">${cy || yr} 년 &nbsp;&nbsp;&nbsp;${B(cm)} 월 &nbsp;&nbsp;&nbsp;${B(cd)} 일</td></tr>
    <tr><td class="l">확인방법</td><td>${method}</td></tr>
    <tr><td class="l">결석 사유에<br>대한 담임<br>의견</td><td style="line-height:2">( ${c.reason ? esc(c.reason) : '&nbsp;'.repeat(36)} )으로 인한<br>(${circ(ABS_TYPES, c.absType)})(${circ(ATT_KINDS, c.date ? (c.kind || '결석') : '')})임을 확인합니다.</td></tr>
  </table>
  <div class="ab-sign" style="margin-top:6mm">▨ <span class="who" style="letter-spacing:.1em">담임</span> <span class="nm">${esc(c.teacherName || '')}${c.teacherSign ? `<img src="${c.teacherSign}">` : ''}</span> ㊞</div>
  </div></div>`;
}

// 학부모 의견서 (2쪽, 학부모의견서를 증빙으로 고른 경우)
export function opinionPageHTML(a) {
  const st = a.student || {};
  const [sy, sm, sd] = ymd(a.startDate), [, em, ed] = ymd(a.endDate), [by, bm, bd] = ymd(a.submitDate);
  return `<div class="yp-page ab-page"><div class="yp-inner">
  <div class="ab-title" style="font-family:'Malgun Gothic','맑은 고딕','Apple SD Gothic Neo','Noto Sans KR','Noto Sans CJK KR',sans-serif;font-weight:800;letter-spacing:.2em;margin-bottom:8mm">학부모 의견서</div>
  <div style="text-align:right;font-weight:700;font-size:13pt;margin-bottom:2mm;font-family:'Malgun Gothic','Noto Sans KR','Noto Sans CJK KR',sans-serif">양일고등학교</div>
  <table class="ab-op">
    <tr><td class="l" rowspan="2">인적사항</td><td colspan="2" style="text-align:center;height:15mm">${B(st.grade)} 학년 &nbsp;&nbsp;&nbsp;&nbsp;${B(st.cls)} 반 &nbsp;&nbsp;&nbsp;&nbsp;${B(st.num)} 번</td></tr>
    <tr><td style="text-align:center;height:15mm">성명</td><td style="text-align:center">${esc(st.name || '')}</td></tr>
    <tr><td class="l">사유</td><td colspan="2" style="padding:2mm 1mm 4mm">
      <div style="line-height:1.8;padding:0 1mm;letter-spacing:.04em">위 학생은 다음과 같은 사유로 (${circ(ATT_KINDS, '결석', '·')})이/가 필요하다고 생각합니다.</div>
      <table class="ab-in">
        <tr><td class="l2">기간</td><td style="text-align:center">${sy} 년 &nbsp;&nbsp;${B(sm)} 월 &nbsp;&nbsp;${B(sd)} 일 &nbsp;~ &nbsp;&nbsp;${B(em)} 월 &nbsp;&nbsp;${B(ed)} 일 &nbsp;&nbsp;&nbsp;${B(absDays(a))} 일간</td></tr>
        <tr><td class="l2">사유</td><td style="height:48mm;vertical-align:top;line-height:1.6;white-space:pre-wrap">${esc(a.parentOpinion || '')}</td></tr>
      </table>
      <div class="ab-note">
        <p>※ 학부모 의견서는 상습적이지 않은 2일 이내 결석에만 사용할 수 있습니다.</p>
        <p>※ 학부모님께서는 사유를 구체적으로 기재해 주시길 부탁드립니다.</p>
        <p>※ 생리통에 의한 출결은 결석, 조퇴, 지각, 결과 상관없이 <b>월 1회</b>에 한해 인정 출결로 인정됩니다.</p>
      </div>
      <div style="text-align:center;margin-top:16mm;font-size:12.5pt">${by || sy} 년 &nbsp;&nbsp;${B(bm)} 월 &nbsp;&nbsp;${B(bd)} 일</div>
      <div style="text-align:center;margin-top:7mm;font-size:12.5pt;position:relative">성명 : <span class="nm" style="display:inline-block;min-width:44mm;position:relative">${esc(a.guardianName || '')}${a.guardianSign ? `<img src="${a.guardianSign}" style="position:absolute;left:62%;top:50%;transform:translateY(-55%);max-height:10mm;max-width:24mm">` : ''}</span> (인)</div>
      <div style="text-align:center;margin-top:5mm;font-size:12.5pt">학생과의 관계: <span style="display:inline-block;min-width:28mm;border-bottom:1px solid #000">${esc(a.guardianRelation || '')}</span></div>
    </td></tr>
    <tr><td class="l" style="height:20mm">기타사항</td><td colspan="2"></td></tr>
  </table>
  </div></div>`;
}

export const absencePages = a => [absencePageHTML(a), ...((a.evidence || []).includes('학부모의견서') ? [opinionPageHTML(a)] : [])];
export const absPdfName = a => `결석신고서_${a.student?.sid || ''}_${a.student?.name || ''}_${a.startDate || ''}.pdf`;
