// 시연용 예시 데이터 (체험 모드 전용 · 이 브라우저에만 저장)
import { SCHOOL } from './config.js';
import * as Cal from './calendar.js';
import { readPdf, splitPages } from './score-core.js';

const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const KEYS = ['demo_users', 'demo_session', 'demo_apps', 'demo_abs', 'demo_roster', 'demo_assess', 'demo_pages', 'demo_pdfs', 'demo_conf'];
export const clearDemo = () => KEYS.forEach(k => localStorage.removeItem(k));

// 이름마다 모양이 다른 손글씨 서명 그림
function fakeSign(name, color = '#111') {
  const c = document.createElement('canvas'); c.width = 300; c.height = 110;
  const x = c.getContext('2d'); x.strokeStyle = color; x.lineWidth = 4; x.lineCap = 'round'; x.lineJoin = 'round';
  let seed = [...name].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) % 9973;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  x.beginPath(); x.moveTo(20, 60 + rnd() * 20);
  for (let i = 1; i <= 9; i++) x.quadraticCurveTo(20 + i * 28 - 14, 15 + rnd() * 80, 20 + i * 28, 35 + rnd() * 45);
  x.stroke();
  x.beginPath(); x.moveTo(40, 88); x.lineTo(250, 80 + rnd() * 10); x.stroke();
  return c.toDataURL('image/png');
}
// n번째 이전/이후 수업일 (주말·공휴일 건너뜀)
function schoolDay(from, n) {
  let d = from, k = 0; const step = n >= 0 ? 1 : -1;
  while (k < Math.abs(n)) { d = Cal.addDays(d, step); if (Cal.dayInfo(d).school) k++; }
  return d;
}

export async function seedDemo(onStep = () => {}) {
  clearDemo();
  const today = Cal.todayStr(), yr = Cal.schoolYear(today), now = Date.now();
  onStep('학생·선생님 계정 만드는 중…');
  const STU = [
    ['20701', '홍길동', '010-1234-5678'], ['20702', '김철수', '010-2222-3333'], ['20703', '이영희', '010-3333-4444'],
    ['20704', '박민준', '010-4444-5555'], ['20705', '최서연', '010-5555-6666'], ['20706', '정하늘', '010-6666-7777']
  ];
  const users = {}, roster = {};
  for (const [sid, name, phone] of STU) {
    const p4 = phone.slice(-4), b = { grade: +sid[0], cls: +sid.slice(1, 3), num: +sid.slice(3) };
    roster[sid] = { sid, name, phone, phone4: p4, ...b };
    users['u_' + sid] = { role: 'student', sid, name, phone, phone4: p4, ...b, pw: '123456', pwChanged: true, createdAt: now };
  }
  const T = {
    t_hr27: { tid: 'hr27', name: '이인승', duties: { homeroom: { grade: 2, cls: 7 }, head: null, vice: false, principal: false } },
    t_head2: { tid: 'head2', name: '2학년부장', duties: { homeroom: null, head: { grade: 2 }, vice: false, principal: false } },
    t_vice: { tid: 'vice', name: '교감', duties: { homeroom: null, head: null, vice: true, principal: false } },
    t_prin: { tid: 'prin', name: SCHOOL.principalName || '교장', duties: { homeroom: null, head: null, vice: false, principal: true } }
  };
  for (const [uid, t] of Object.entries(T)) users[uid] = { role: 'teacher', ...t, pw: '123456', sign: fakeSign(t.name, '#b0171f'), createdAt: now };
  set('demo_users', users); set('demo_roster', roster);

  onStep('체험학습 신청서 만드는 중…');
  const rec = (uid, date) => ({ name: users[uid].name, sign: users[uid].sign, date, at: now, uid });
  const stu = sid => ({ sid, name: users['u_' + sid].name, grade: 2, cls: 7, num: +sid.slice(3) });
  const base = (sid, o) => {
    const s = users['u_' + sid], days = o.type === 'half' ? SCHOOL.halfDayCount : Cal.countSchoolDays(o.startDate, o.endDate).days;
    const g = { name: o.gName, rel: o.gRel, phone: o.gPhone };
    return {
      id: 'demo_' + sid, studentUid: 'u_' + sid, student: stu(sid), studentPhone: s.phone, type: 'day', ruleOk: true,
      guardian: g, leader: g, sameLeader: true, safetyAgree: days >= SCHOOL.longTripDays, studentSign: fakeSign(s.name),
      guardianSign: o.status === 'guardian_pending' ? undefined : fakeSign(o.gName), guardianSignName: o.gName,
      applyDate: o.applyDate || schoolDay(today, -2), days, schoolYear: yr, createdAt: now, requestedAt: now, late: false, ...o
    };
  };
  const apps = {};
  const t1 = schoolDay(today, 8), t2 = schoolDay(today, 5), t3 = schoolDay(today, 9), t4s = schoolDay(today, -12), t4e = schoolDay(today, -9), t6 = schoolDay(today, 6);
  apps.demo_20701 = base('20701', { status: 'submitted', startDate: t1, endDate: schoolDay(t1, 4), learnType: 'family', destination: '제주특별자치도 서귀포시', lodging: '중문 ○○리조트',
    gName: '홍아빠', gRel: '부', gPhone: '010-9876-5432', purpose: '제주의 화산 지형과 해안 경관을 직접 답사하며 여행지리 수업 내용을 확인한다.',
    plan: '1일차 김포 → 제주, 성산일출봉 답사\n2일차 만장굴, 비자림 탐방\n3일차 한라산 영실 코스 (고도에 따른 식생 관찰)\n4일차 주상절리대, 천지연 폭포\n5일차 서귀포 올레시장 → 김포' });
  apps.demo_20702 = base('20702', { status: 'hr_ok', startDate: t2, endDate: schoolDay(t2, 1), learnType: 'relative', destination: '부산광역시 해운대구',
    gName: '김엄마', gRel: '모', gPhone: '010-1111-2222', purpose: '할머니 칠순 잔치 참석 및 부산 원도심 답사', plan: '1일차 KTX로 부산 이동, 칠순 잔치\n2일차 감천문화마을·국제시장 답사 후 귀가',
    approvals: { homeroom: rec('t_hr27', today) } });
  apps.demo_20703 = base('20703', { status: 'head_ok', startDate: t3, endDate: t3, learnType: 'field', destination: '경상북도 경주시',
    gName: '이아빠', gRel: '부', gPhone: '010-3434-5656', purpose: '신라 역사 유적 답사', plan: '불국사, 석굴암, 대릉원 답사 후 귀가',
    approvals: { homeroom: rec('t_hr27', schoolDay(today, -1)), head: rec('t_head2', today) } });
  apps.demo_20706 = base('20706', { status: 'vice_ok', startDate: t6, endDate: schoolDay(t6, 2), learnType: 'experience', destination: '강원특별자치도 평창군',
    gName: '정엄마', gRel: '모', gPhone: '010-7878-9090', purpose: '대관령 고랭지 농업 체험', plan: '1일차 대관령 양떼목장\n2일차 고랭지 배추밭 농업 체험\n3일차 오대산 월정사 탐방 후 귀가',
    approvals: { homeroom: rec('t_hr27', schoolDay(today, -2)), head: rec('t_head2', schoolDay(today, -1)), vice: rec('t_vice', today) } });
  const doneDate = schoolDay(t4s, -4);
  apps.demo_20704 = base('20704', { status: 'approved', startDate: t4s, endDate: t4e, learnType: 'family', destination: '일본 오사카·교토', lodging: '오사카 난바 ○○호텔',
    gName: '박아빠', gRel: '부', gPhone: '010-5656-7878', purpose: '일본의 도시 구조와 전통 문화 비교 답사', plan: '1일차 인천 → 간사이, 도톤보리\n2일차 교토 기요미즈데라·후시미이나리\n3일차 나라 도다이지\n4일차 오사카성 → 귀국',
    applyDate: schoolDay(doneDate, -2),
    approvals: { homeroom: rec('t_hr27', schoolDay(doneDate, -1)), head: rec('t_head2', schoolDay(doneDate, -1)), vice: rec('t_vice', doneDate), principal: rec('t_prin', doneDate) },
    notice: { date: doneDate, teacherName: '이인승', teacherSign: users.t_hr27.sign, cumulative: 4 },
    report: { status: 'submitted', destination: '일본 오사카·교토', companion: '박아빠(부), 박엄마(모)', learnType: 'family', title: '같은 동아시아, 다른 도시 풍경',
      content: '오사카와 교토를 다니며 같은 일본 안에서도 도시의 모습이 크게 다르다는 것을 느꼈다. 오사카는 상업 도시답게 도톤보리의 간판과 시장이 활기찼고, 교토는 오래된 목조 건물과 좁은 골목이 그대로 남아 있었다.\n\n후시미이나리 신사의 붉은 도리이 길을 걸으며 종교 경관이 관광 자원이 되는 모습을 직접 보았다. 수업 시간에 배운 문화 경관의 의미를 실제로 확인할 수 있었다.\n\n다음에는 우리나라의 경주와 교토를 비교해 역사 도시를 보존하는 방식의 차이를 탐구해 보고 싶다.',
      studentSign: fakeSign('박민준'), guardianSign: fakeSign('박아빠'), guardianSignName: '박아빠', submitDate: schoolDay(t4e, 3), requestedAt: now } });
  apps.demo_20705 = base('20705', { status: 'guardian_pending', type: 'half', halfDate: schoolDay(today, 4), halfStart: '13:00', halfEnd: '16:30', hours: 3.5,
    learnType: 'experience', destination: '서울 국립중앙박물관', gName: '최아빠', gRel: '부', gPhone: '010-2323-4545', purpose: '진로 탐색: 학예사 직업 체험 프로그램 참여', plan: '13:00 출발 → 14:00~16:00 학예사 체험 프로그램 → 16:30 귀가' });
  set('demo_apps', JSON.parse(JSON.stringify(apps)));

  onStep('결석계 만드는 중…');
  const a1 = schoolDay(today, -1), a2 = schoolDay(today, -6);
  const abs = {
    demo_abs1: { id: 'demo_abs1', kind: 'abs', status: 'submitted', studentUid: 'u_20702', student: stu('20702'), studentPhone: users.u_20702.phone,
      startDate: a1, endDate: a1, days: 1, schoolYear: yr, absType: '질병', evidence: ['학부모의견서'], evidenceEtc: '', reason: '장염으로 복통이 심해 집에서 쉼',
      guardian: { name: '김엄마', rel: '모', phone: '010-1111-2222' }, guardianSign: fakeSign('김엄마'), guardianName: '김엄마', guardianRelation: '모',
      parentOpinion: '전날 저녁부터 복통과 설사가 심해 밤새 잠을 못 자서 하루 집에서 쉬게 했습니다.', submitDate: today, createdAt: now },
    demo_abs2: { id: 'demo_abs2', kind: 'abs', status: 'confirmed', studentUid: 'u_20705', student: stu('20705'), studentPhone: users.u_20705.phone,
      startDate: a2, endDate: a2, days: 1, schoolYear: yr, absType: '질병', evidence: ['진료확인서'], evidenceEtc: '', reason: '독감으로 고열',
      guardian: { name: '최아빠', rel: '부', phone: '010-2323-4545' }, guardianSign: fakeSign('최아빠'), guardianName: '최아빠', guardianRelation: '부',
      submitDate: schoolDay(a2, 1), createdAt: now,
      confirm: { date: schoolDay(a2, 1), method: '전화연락', reason: '독감', absType: '질병', kind: '결석', hrEvidence: false, teacherName: '이인승', teacherSign: users.t_hr27.sign, uid: 't_hr27' } }
  };
  set('demo_abs', abs);

  onStep('성적 확인 예시(여행지리 수행평가) 만드는 중…');
  const bytes = new Uint8Array(await (await fetch('assets/demo-ilramp.pdf')).arrayBuffer());
  const r = await readPdf(bytes, { roster, gradeHint: 2 });
  const good = r.pages.filter(p => /^\d{5}$/.test(p.sid || ''));
  const b64 = await splitPages(bytes, good.map(p => p.pageIndex));
  const aid = 'demo_score1';
  set('demo_assess', { [aid]: { id: aid, ownerUid: 't_hr27', ownerName: '이인승', subject: '여행지리', grade: 2, kind: 'perf', term: null, semester: 2,
    title: '맛집 홍보 · 슬로시티', year: yr, deadline: Cal.addDays(today, 3), subjects: r.subjects, count: good.length, createdAt: now } });
  const pages = {}, pdfs = {};
  good.forEach(p => {
    const id = `${aid}_${p.sid}`;
    pages[id] = { aid, sid: p.sid, ownerUid: 't_hr27', name: p.name, grade: 2, cls: 7, num: +p.sid.slice(3), scores: p.scores, total: p.total, sig: p.sig, order: p.pageIndex };
    pdfs[id] = b64[p.pageIndex];
  });
  set('demo_pages', pages); set('demo_pdfs', pdfs);
  set('demo_conf', {
    [`${aid}_20702`]: { aid, sid: '20702', ownerUid: 't_hr27', status: 'signed', signature: fakeSign('김철수'), at: now, date: today },
    [`${aid}_20703`]: { aid, sid: '20703', ownerUid: 't_hr27', status: 'objection', objection: '슬로시티 보고서 점수가 채점 기준표와 달라 확인 부탁드립니다.', at: now, date: today },
    [`${aid}_20704`]: { aid, sid: '20704', ownerUid: 't_hr27', status: 'viewed', viewedAt: now, views: 1 }
  });
  onStep('완료');
}
