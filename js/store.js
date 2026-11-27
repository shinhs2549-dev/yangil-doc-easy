// 데이터 저장소: Firebase 설정이 있으면 Firebase, 없으면 체험 모드(localStorage)
import { FIREBASE_CONFIG, SCHOOL, DEMO } from './config.js';

export function parseSid(sid) {
  return { grade: +sid[0], cls: +sid.slice(1, 3), num: +sid.slice(3, 5) };
}
const emailOf = sid => `${sid}@${SCHOOL.emailDomain}`;
const pwOf = pw => pw + SCHOOL.pwSuffix;
const clean = o => JSON.parse(JSON.stringify(o)); // undefined 제거
const teacherEmail = tid => `t.${tid.toLowerCase()}@${SCHOOL.emailDomain}`;
const ACTIVE = ['guardian_pending', 'submitted', 'hr_ok', 'head_ok', 'vice_ok', 'approved', 'returned', 'rejected'];
const ROSTER_MSG = '학교 학생 명단과 맞지 않습니다. 학번·이름·휴대폰 번호를 다시 확인하고, 그래도 안 되면 담임 선생님께 문의하세요.';
export const DEMO_JOIN_CODE = 'yangil';        // 체험 모드: 담임
export const DEMO_ADMIN_CODE = 'yangiladmin';  // 체험 모드: 부장·교감·교장
const isManager = d => !!(d.head || d.vice || d.principal);

// ---------- Firebase ----------
const V = '10.14.1';
let fb = null;
async function initFb() {
  if (fb) return fb;
  const [appM, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const app = appM.initializeApp(FIREBASE_CONFIG);
  fb = { auth: A.getAuth(app), db: F.getFirestore(app), A, F };
  return fb;
}
function authMsg(e) {
  const c = e?.code || '';
  if (c.includes('email-already-in-use')) return '이미 등록된 학번입니다. 로그인해 주세요. (본인이 등록한 적 없다면 담임 선생님께 알려 주세요)';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return '학번 또는 비밀번호가 맞지 않습니다.';
  if (c.includes('too-many-requests')) return '시도가 너무 많습니다. 잠시 후 다시 해 주세요.';
  if (c.includes('network')) return '인터넷 연결을 확인해 주세요.';
  return '오류가 발생했습니다: ' + (e?.message || c);
}

const firebaseStore = {
  async onAuth(cb) {
    const { auth, A } = await initFb();
    A.onAuthStateChanged(auth, async u => cb(u ? await this.profile(u.uid) : null));
  },
  async profile(uid) {
    const { db, F } = await initFb();
    const s = await F.getDoc(F.doc(db, 'users', uid));
    return s.exists() ? { uid, ...s.data() } : { uid };
  },
  async register({ sid, name, phone }) {
    const { auth, A, db, F } = await initFb();
    try {
      const phone4 = phone.replace(/\D/g, '').slice(-4);
      const cred = await A.createUserWithEmailAndPassword(auth, emailOf(sid), pwOf(phone4));
      const prof = { role: 'student', sid, name, phone, phone4, ...parseSid(sid), createdAt: Date.now() };
      try { await F.setDoc(F.doc(db, 'users', cred.user.uid), prof); }
      catch (e) { await cred.user.delete().catch(() => {}); throw new Error(ROSTER_MSG); }
      return { uid: cred.user.uid, ...prof };
    } catch (e) { throw e.code ? new Error(authMsg(e)) : e; }
  },
  async login(sid, pw) {
    const { auth, A } = await initFb();
    try {
      const cred = await A.signInWithEmailAndPassword(auth, emailOf(sid), pwOf(pw));
      return await this.profile(cred.user.uid);
    } catch (e) { throw new Error(authMsg(e)); }
  },
  async logout() { const { auth, A } = await initFb(); await A.signOut(auth); },
  async listMine(uid) {
    const { db, F } = await initFb();
    const q = F.query(F.collection(db, 'applications'), F.where('studentUid', '==', uid));
    const snap = await F.getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async get(id) {
    const { db, F } = await initFb();
    const s = await F.getDoc(F.doc(db, 'applications', id));
    return s.exists() ? { id, ...s.data() } : null;
  },
  async save(app) {
    const { db, F } = await initFb();
    const { id, ...data } = clean(app);
    delete data.guardianSign; delete data.guardianSignedAt; delete data.guardianSignName;
    data.updatedAt = Date.now();
    if (id) { await F.setDoc(F.doc(db, 'applications', id), data, { merge: true }); return id; }
    const ref = F.doc(F.collection(db, 'applications'));
    data.createdAt = Date.now();
    await F.setDoc(ref, data);
    return ref.id;
  },
  async guardianSign(id, p) {
    const { db, F } = await initFb();
    await F.updateDoc(F.doc(db, 'applications', id), clean({
      guardianSign: p.sign, guardianSignName: p.name, guardianSignedAt: Date.now(),
      applyDate: p.applyDate, status: 'submitted'
    }));
  },
  async remove(id) { const { db, F } = await initFb(); await F.deleteDoc(F.doc(db, 'applications', id)); },

  // ----- 교사 -----
  async registerTeacher({ tid, pw, name, duties, joinCode }) {
    const { auth, A, db, F } = await initFb();
    try {
      const cred = await A.createUserWithEmailAndPassword(auth, teacherEmail(tid), pw);
      const prof = { role: 'teacher', tid, name, duties, joinCode, createdAt: Date.now() };
      try { await F.setDoc(F.doc(db, 'users', cred.user.uid), prof); }
      catch (e) { await cred.user.delete().catch(() => {}); throw new Error(isManager(duties) ? '가입 코드가 맞지 않습니다. 부장·교감·교장은 관리자 코드로 가입해야 합니다.' : '가입 코드가 맞지 않습니다.'); }
      return { uid: cred.user.uid, ...prof };
    } catch (e) { throw e.code ? new Error(authMsg(e).replace('학번', '아이디')) : e; }
  },
  async loginTeacher(tid, pw) {
    const { auth, A } = await initFb();
    try {
      const cred = await A.signInWithEmailAndPassword(auth, teacherEmail(tid), pw);
      return await this.profile(cred.user.uid);
    } catch (e) { throw new Error(authMsg(e).replace('학번', '아이디')); }
  },
  async updateProfile(uid, patch) { const { db, F } = await initFb(); await F.updateDoc(F.doc(db, 'users', uid), clean(patch)); },
  async listForStaff(me) {
    const { db, F } = await initFb();
    const col = F.collection(db, 'applications'), d = me.duties || {};
    const runs = [];
    if (d.vice || d.principal) runs.push(F.query(col, F.where('status', 'in', ACTIVE)));
    else {
      if (d.head) runs.push(F.query(col, F.where('student.grade', '==', +d.head.grade)));
      if (d.homeroom) runs.push(F.query(col, F.where('student.grade', '==', +d.homeroom.grade), F.where('student.cls', '==', +d.homeroom.cls)));
    }
    const map = new Map();
    for (const q of runs) (await F.getDocs(q)).docs.forEach(x => map.set(x.id, { id: x.id, ...x.data() }));
    return [...map.values()].filter(a => a.status !== 'draft');
  },
  async listByStudent(uid) { return this.listMine(uid); },
  async update(id, patch) { const { db, F } = await initFb(); await F.updateDoc(F.doc(db, 'applications', id), clean({ ...patch, updatedAt: Date.now() })); },

  // ----- 결과보고서 -----
  async saveReport(id, report) {
    const { db, F } = await initFb();
    await F.updateDoc(F.doc(db, 'applications', id), { report: clean(report), updatedAt: Date.now() });
  },
  async guardianSignReport(id, p) {
    const { db, F } = await initFb();
    await F.updateDoc(F.doc(db, 'applications', id), {
      'report.guardianSign': p.sign, 'report.guardianSignName': p.name, 'report.guardianSignedAt': Date.now(),
      'report.submitDate': p.submitDate, 'report.status': 'submitted'
    });
  },

  // ----- 결석계 -----
  async absMine(uid) {
    const { db, F } = await initFb();
    const snap = await F.getDocs(F.query(F.collection(db, 'absences'), F.where('studentUid', '==', uid)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async absGet(id) {
    const { db, F } = await initFb();
    const s = await F.getDoc(F.doc(db, 'absences', id));
    return s.exists() ? { id, ...s.data() } : null;
  },
  async absSave(abs) {
    const { db, F } = await initFb();
    const { id, ...data } = clean(abs);
    for (const k of ['guardianSign', 'guardianName', 'guardianRelation', 'parentOpinion', 'guardianSignedAt', 'confirm']) delete data[k];
    data.updatedAt = Date.now();
    if (id) { await F.setDoc(F.doc(db, 'absences', id), data, { merge: true }); return id; }
    const ref = F.doc(F.collection(db, 'absences'));
    data.createdAt = Date.now();
    await F.setDoc(ref, data);
    return ref.id;
  },
  async absRemove(id) { const { db, F } = await initFb(); await F.deleteDoc(F.doc(db, 'absences', id)); },
  async absGuardianSign(id, p) {
    const { db, F } = await initFb();
    await F.updateDoc(F.doc(db, 'absences', id), clean({
      guardianSign: p.sign, guardianName: p.name, guardianRelation: p.relation || '', parentOpinion: p.opinion || '',
      guardianSignedAt: Date.now(), submitDate: p.submitDate, status: 'submitted'
    }));
  },
  async absForStaff(me) {
    const { db, F } = await initFb();
    const col = F.collection(db, 'absences'), d = me.duties || {};
    const runs = [];
    if (d.vice || d.principal) runs.push(F.query(col, F.where('status', 'in', ['guardian_pending', 'submitted', 'confirmed', 'returned'])));
    else {
      if (d.head) runs.push(F.query(col, F.where('student.grade', '==', +d.head.grade)));
      if (d.homeroom) runs.push(F.query(col, F.where('student.grade', '==', +d.homeroom.grade), F.where('student.cls', '==', +d.homeroom.cls)));
    }
    const map = new Map();
    for (const q of runs) (await F.getDocs(q)).docs.forEach(x => map.set(x.id, { id: x.id, ...x.data() }));
    return [...map.values()].filter(a => a.status !== 'draft');
  },
  async absUpdate(id, patch) { const { db, F } = await initFb(); await F.updateDoc(F.doc(db, 'absences', id), clean({ ...patch, updatedAt: Date.now() })); },

  // ----- 학생 명단 -----
  async rosterSave(rows) {
    const { db, F } = await initFb();
    for (let i = 0; i < rows.length; i += 400) {
      const b = F.writeBatch(db);
      rows.slice(i, i + 400).forEach(r => b.set(F.doc(db, 'roster', r.sid), clean(r)));
      await b.commit();
    }
  },
  async rosterAll() {
    const { db, F } = await initFb();
    const out = {};
    (await F.getDocs(F.collection(db, 'roster'))).forEach(d => out[d.id] = d.data());
    return out;
  },
  // ----- 성적 확인 -----
  async assessCreate(meta) {
    const { db, F } = await initFb();
    const ref = F.doc(F.collection(db, 'assessments'));
    await F.setDoc(ref, clean({ ...meta, createdAt: Date.now() }));
    return ref.id;
  },
  async assessMine(uid) {
    const { db, F } = await initFb();
    const snap = await F.getDocs(F.query(F.collection(db, 'assessments'), F.where('ownerUid', '==', uid)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async assessGet(id) { const { db, F } = await initFb(); const s = await F.getDoc(F.doc(db, 'assessments', id)); return s.exists() ? { id, ...s.data() } : null; },
  async assessUpdate(id, patch) { const { db, F } = await initFb(); await F.updateDoc(F.doc(db, 'assessments', id), clean(patch)); },
  async assessRemove(id, uid) {
    const { db, F } = await initFb();
    for (const c of ['scorePages', 'scorePdfs', 'scoreConfirms']) {
      const s = await F.getDocs(F.query(F.collection(db, c), F.where('aid', '==', id), F.where('ownerUid', '==', uid)));
      for (let i = 0; i < s.docs.length; i += 400) { const b = F.writeBatch(db); s.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
    }
    await F.deleteDoc(F.doc(db, 'assessments', id));
  },
  // 쪽 정보(scorePages)와 PDF 내용(scorePdfs)을 따로 저장 — 목록을 볼 때 PDF까지 받지 않도록
  async pagesPut(pages) {
    const { db, F } = await initFb();
    for (let i = 0; i < pages.length; i += 15) {
      const b = F.writeBatch(db);
      pages.slice(i, i + 15).forEach(({ b64, ...p }) => {
        const id = `${p.aid}_${p.sid}`;
        b.set(F.doc(db, 'scorePages', id), clean(p));
        b.set(F.doc(db, 'scorePdfs', id), { aid: p.aid, sid: p.sid, ownerUid: p.ownerUid, b64 });
      });
      await b.commit();
    }
  },
  async pdfGet(pid) { const { db, F } = await initFb(); const s = await F.getDoc(F.doc(db, 'scorePdfs', pid)); return s.exists() ? s.data().b64 : null; },
  async pdfsOf(aid, uid) {
    const { db, F } = await initFb();
    const s = await F.getDocs(F.query(F.collection(db, 'scorePdfs'), F.where('aid', '==', aid), F.where('ownerUid', '==', uid)));
    const out = {}; s.forEach(d => out[d.id] = d.data().b64); return out;
  },
  async pagesOf(aid, uid) {
    const { db, F } = await initFb();
    const s = await F.getDocs(F.query(F.collection(db, 'scorePages'), F.where('aid', '==', aid), F.where('ownerUid', '==', uid)));
    return s.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async pageGet(pid) { const { db, F } = await initFb(); const s = await F.getDoc(F.doc(db, 'scorePages', pid)); return s.exists() ? { id: pid, ...s.data() } : null; },
  async myScores(sid) {
    const { db, F } = await initFb();
    const [ps, cs] = await Promise.all([
      F.getDocs(F.query(F.collection(db, 'scorePages'), F.where('sid', '==', sid))),
      F.getDocs(F.query(F.collection(db, 'scoreConfirms'), F.where('sid', '==', sid)))
    ]);
    const conf = {}; cs.forEach(d => conf[d.id] = d.data());
    const pages = ps.docs.map(d => ({ id: d.id, ...d.data() }));
    const metas = await Promise.all([...new Set(pages.map(p => p.aid))].map(id => this.assessGet(id)));
    const am = {}; metas.filter(Boolean).forEach(m => am[m.id] = m);
    return pages.filter(p => am[p.aid]).map(p => ({ page: p, assess: am[p.aid], confirm: conf[p.id] || null }));
  },
  async confirmsOf(aid, uid) {
    const { db, F } = await initFb();
    const s = await F.getDocs(F.query(F.collection(db, 'scoreConfirms'), F.where('aid', '==', aid), F.where('ownerUid', '==', uid)));
    const out = {}; s.forEach(d => out[d.id] = d.data()); return out;
  },
  async confirmSet(pid, data) { const { db, F } = await initFb(); await F.setDoc(F.doc(db, 'scoreConfirms', pid), clean(data), { merge: true }); },
  async confirmDelete(pid) { const { db, F } = await initFb(); await F.deleteDoc(F.doc(db, 'scoreConfirms', pid)); },

  // ----- 비밀번호 변경 -----
  async changePassword(user, cur, next) {
    const { auth, A } = await initFb();
    const u = auth.currentUser;
    if (!u) throw new Error('다시 로그인해 주세요.');
    const conv = p => user.role === 'teacher' ? p : pwOf(p);
    try { await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, conv(cur))); }
    catch { throw new Error('현재 비밀번호가 맞지 않습니다.'); }
    await A.updatePassword(u, conv(next));
  }
};

// ---------- 체험 모드 (localStorage) ----------
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);

const demoStore = {
  async onAuth(cb) {
    const uid = LS.get('demo_session', null);
    const u = uid && LS.get('demo_users', {})[uid];
    cb(u ? { uid, ...u } : null);
  },
  async register({ sid, name, phone }) {
    const users = LS.get('demo_users', {});
    if (Object.values(users).some(u => u.sid === sid)) throw new Error('이미 등록된 학번입니다. 로그인해 주세요.');
    const roster = LS.get('demo_roster', {}), phone4 = phone.replace(/\D/g, '').slice(-4);
    if (Object.keys(roster).length && !(roster[sid] && roster[sid].name === name && roster[sid].phone4 === phone4)) throw new Error(ROSTER_MSG);
    const uid = 'u_' + sid;
    users[uid] = { role: 'student', sid, name, phone, phone4, ...parseSid(sid), pw: phone4, createdAt: Date.now() };
    LS.set('demo_users', users); LS.set('demo_session', uid);
    return { uid, ...users[uid] };
  },
  async login(sid, pw) {
    const users = LS.get('demo_users', {});
    const e = Object.entries(users).find(([, u]) => u.sid === sid && u.pw === pw);
    if (!e) throw new Error('학번 또는 비밀번호가 맞지 않습니다.');
    LS.set('demo_session', e[0]);
    return { uid: e[0], ...e[1] };
  },
  async logout() { LS.set('demo_session', null); },
  async listMine(uid) { return Object.values(LS.get('demo_apps', {})).filter(a => a.studentUid === uid); },
  async get(id) { return LS.get('demo_apps', {})[id] || null; },
  async save(app) {
    const apps = LS.get('demo_apps', {});
    const id = app.id || rid();
    const prev = apps[id] || { createdAt: Date.now() };
    const data = clean({ ...prev, ...app, id, updatedAt: Date.now() });
    if (prev.guardianSign) data.guardianSign = prev.guardianSign;
    apps[id] = data; LS.set('demo_apps', apps);
    return id;
  },
  async guardianSign(id, p) {
    const apps = LS.get('demo_apps', {});
    Object.assign(apps[id], { guardianSign: p.sign, guardianSignName: p.name, guardianSignedAt: Date.now(), applyDate: p.applyDate, status: 'submitted' });
    LS.set('demo_apps', apps);
  },
  async remove(id) { const apps = LS.get('demo_apps', {}); delete apps[id]; LS.set('demo_apps', apps); },

  async registerTeacher({ tid, pw, name, duties, joinCode }) {
    if (!(joinCode === DEMO_ADMIN_CODE || (!isManager(duties) && joinCode === DEMO_JOIN_CODE)))
      throw new Error(isManager(duties) ? '부장·교감·교장은 관리자 코드로 가입해야 합니다.' : '가입 코드가 맞지 않습니다.');
    const users = LS.get('demo_users', {});
    if (Object.values(users).some(u => u.tid === tid)) throw new Error('이미 등록된 아이디입니다.');
    const uid = 't_' + tid;
    users[uid] = { role: 'teacher', tid, name, duties, pw, createdAt: Date.now() };
    LS.set('demo_users', users); LS.set('demo_session', uid);
    return { uid, ...users[uid] };
  },
  async loginTeacher(tid, pw) {
    const users = LS.get('demo_users', {});
    const e = Object.entries(users).find(([, u]) => u.tid === tid && u.pw === pw);
    if (!e) throw new Error('아이디 또는 비밀번호가 맞지 않습니다.');
    LS.set('demo_session', e[0]);
    return { uid: e[0], ...e[1] };
  },
  async updateProfile(uid, patch) { const users = LS.get('demo_users', {}); Object.assign(users[uid], patch); LS.set('demo_users', users); },
  async listForStaff(me) {
    const d = me.duties || {};
    return Object.values(LS.get('demo_apps', {})).filter(a => a.status !== 'draft' && (
      d.vice || d.principal ||
      (d.head && a.student.grade === +d.head.grade) ||
      (d.homeroom && a.student.grade === +d.homeroom.grade && a.student.cls === +d.homeroom.cls)));
  },
  async listByStudent(uid) { return this.listMine(uid); },
  async update(id, patch) {
    const apps = LS.get('demo_apps', {});
    for (const [k, v] of Object.entries(clean({ ...patch, updatedAt: Date.now() }))) setPath(apps[id], k, v);
    LS.set('demo_apps', apps);
  },
  async saveReport(id, report) { await this.update(id, { report }); },
  async guardianSignReport(id, p) {
    await this.update(id, { 'report.guardianSign': p.sign, 'report.guardianSignName': p.name, 'report.guardianSignedAt': Date.now(),
      'report.submitDate': p.submitDate, 'report.status': 'submitted' });
  },
  async absMine(uid) { return Object.values(LS.get('demo_abs', {})).filter(a => a.studentUid === uid); },
  async absGet(id) { return LS.get('demo_abs', {})[id] || null; },
  async absSave(abs) {
    const all = LS.get('demo_abs', {}), id = abs.id || rid();
    const prev = all[id] || { createdAt: Date.now() };
    const keep = {};
    for (const k of ['guardianSign', 'guardianName', 'guardianRelation', 'parentOpinion', 'guardianSignedAt', 'confirm']) if (k in prev) keep[k] = prev[k];
    all[id] = clean({ ...prev, ...abs, ...keep, id, updatedAt: Date.now() });
    LS.set('demo_abs', all); return id;
  },
  async absRemove(id) { const all = LS.get('demo_abs', {}); delete all[id]; LS.set('demo_abs', all); },
  async absGuardianSign(id, p) {
    await this.absUpdate(id, { guardianSign: p.sign, guardianName: p.name, guardianRelation: p.relation || '', parentOpinion: p.opinion || '',
      guardianSignedAt: Date.now(), submitDate: p.submitDate, status: 'submitted' });
  },
  async absForStaff(me) {
    const d = me.duties || {};
    return Object.values(LS.get('demo_abs', {})).filter(a => a.status !== 'draft' && (
      d.vice || d.principal || (d.head && a.student.grade === +d.head.grade) ||
      (d.homeroom && a.student.grade === +d.homeroom.grade && a.student.cls === +d.homeroom.cls)));
  },
  async absUpdate(id, patch) {
    const all = LS.get('demo_abs', {});
    for (const [k, v] of Object.entries(clean({ ...patch, updatedAt: Date.now() }))) setPath(all[id], k, v);
    LS.set('demo_abs', all);
  },
  async rosterSave(rows) { const r = LS.get('demo_roster', {}); rows.forEach(x => r[x.sid] = x); LS.set('demo_roster', r); },
  async rosterAll() { return LS.get('demo_roster', {}); },
  async assessCreate(meta) { const all = LS.get('demo_assess', {}), id = rid(); all[id] = clean({ ...meta, id, createdAt: Date.now() }); LS.set('demo_assess', all); return id; },
  async assessMine(uid) { return Object.values(LS.get('demo_assess', {})).filter(a => a.ownerUid === uid); },
  async assessGet(id) { return LS.get('demo_assess', {})[id] || null; },
  async assessUpdate(id, patch) { const all = LS.get('demo_assess', {}); Object.assign(all[id], clean(patch)); LS.set('demo_assess', all); },
  async assessRemove(id) {
    const all = LS.get('demo_assess', {}); delete all[id]; LS.set('demo_assess', all);
    for (const k of ['demo_pages', 'demo_conf', 'demo_pdfs']) { const m = LS.get(k, {}); for (const p in m) if (p.startsWith(id + '_')) delete m[p]; LS.set(k, m); }
  },
  async pagesPut(pages) {
    const m = LS.get('demo_pages', {}), f = LS.get('demo_pdfs', {});
    pages.forEach(({ b64, ...p }) => { const id = `${p.aid}_${p.sid}`; m[id] = clean(p); f[id] = b64; });
    LS.set('demo_pages', m);
    try { localStorage.setItem('demo_pdfs', JSON.stringify(f)); } catch { throw new Error('체험 모드는 브라우저 저장 용량이 작아 PDF를 다 저장하지 못했습니다. 실제 운영(Firebase)에서는 문제없습니다.'); }
  },
  async pdfGet(pid) { return LS.get('demo_pdfs', {})[pid] || null; },
  async pdfsOf(aid) { const out = {}; for (const [k, v] of Object.entries(LS.get('demo_pdfs', {}))) if (k.startsWith(aid + '_')) out[k] = v; return out; },
  async pagesOf(aid) { return Object.entries(LS.get('demo_pages', {})).filter(([, p]) => p.aid === aid).map(([id, p]) => ({ id, ...p })); },
  async pageGet(pid) { const p = LS.get('demo_pages', {})[pid]; return p ? { id: pid, ...p } : null; },
  async myScores(sid) {
    const pages = Object.entries(LS.get('demo_pages', {})).filter(([, p]) => p.sid === sid).map(([id, p]) => ({ id, ...p }));
    const conf = LS.get('demo_conf', {}), am = LS.get('demo_assess', {});
    return pages.filter(p => am[p.aid]).map(p => ({ page: p, assess: am[p.aid], confirm: conf[p.id] || null }));
  },
  async confirmsOf(aid) { const out = {}; for (const [k, v] of Object.entries(LS.get('demo_conf', {}))) if (v.aid === aid) out[k] = v; return out; },
  async confirmSet(pid, data) { const m = LS.get('demo_conf', {}); m[pid] = clean({ ...(m[pid] || {}), ...data }); LS.set('demo_conf', m); },
  async confirmDelete(pid) { const m = LS.get('demo_conf', {}); delete m[pid]; LS.set('demo_conf', m); },
  async changePassword(user, cur, next) {
    const users = LS.get('demo_users', {});
    if (users[user.uid]?.pw !== cur) throw new Error('현재 비밀번호가 맞지 않습니다.');
    users[user.uid].pw = next; LS.set('demo_users', users);
  }
};
function setPath(o, path, v) {
  const ks = path.split('.'); let t = o;
  ks.slice(0, -1).forEach(k => { if (typeof t[k] !== 'object' || t[k] === null) t[k] = {}; t = t[k]; });
  t[ks.at(-1)] = v;
}

export const store = DEMO ? demoStore : firebaseStore;
