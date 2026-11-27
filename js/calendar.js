import * as C from './calendar-data.js';

const pad = n => String(n).padStart(2, '0');
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
export const toStr = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const todayStr = () => { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; };
export const weekdayKo = s => '일월화수목금토'[parse(s).getUTCDay()];
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const schoolYear = s => { const [y, m] = s.split('-').map(Number); return m >= 3 ? y : y - 1; };

const inPeriod = (s, p) => s >= p.start && s <= (p.end || p.start);

export function dayInfo(s) {
  if (C.EXTRA_SCHOOL_DAYS[s]) return { school: true };
  const dow = parse(s).getUTCDay();
  if (dow === 0 || dow === 6) return { school: false, reason: '주말' };
  if (C.PUBLIC_HOLIDAYS[s]) return { school: false, reason: C.PUBLIC_HOLIDAYS[s] };
  const p = C.NON_SCHOOL_PERIODS.find(p => inPeriod(s, p));
  if (p) return { school: false, reason: p.label };
  return { school: true };
}

export function eachDay(a, b) {
  const out = [];
  const d = parse(a);
  while (toStr(d) <= b) { out.push(toStr(d)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}

// 기간 안의 수업일수
export function countSchoolDays(a, b) {
  if (!a || !b || b < a) return { days: 0, calendarDays: 0, skipped: [] };
  const all = eachDay(a, b);
  let days = 0; const skipped = [];
  for (const s of all) {
    const i = dayInfo(s);
    if (i.school) days++;
    else if (i.reason !== '주말') skipped.push({ date: s, reason: i.reason });
  }
  return { days, calendarDays: all.length, skipped };
}

// 기간과 겹치는 불허 기간
export function blockedIn(a, b) {
  if (!a || !b) return [];
  return C.BLOCKED_PERIODS.filter(p => !((p.end || p.start) < a || p.start > b));
}

export const addDays = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return toStr(d); };
// 체험학습 마지막 날과 보고서 마감일
export const endOf = a => a.type === 'half' ? a.halfDate : a.endDate;
