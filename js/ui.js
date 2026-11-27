// 공용 화면 도구
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtPhone(v) {
  const d = String(v || '').replace(/\D/g, '').slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return d.slice(0, 3) + '-' + d.slice(3);
  return d.slice(0, 3) + '-' + d.slice(3, d.length - 4) + '-' + d.slice(-4);
}
export function bindPhone(input) {
  input.addEventListener('input', () => { input.value = fmtPhone(input.value); });
}

export function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2400);
}

// 확인창: buttons = [{label, value, cls}]
export function dialog(html, buttons = [{ label: '확인', value: true, cls: 'primary' }]) {
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-box dlg"><div class="dlg-body">${html}</div>
      <div class="dlg-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${b.label}</button>`).join('')}</div></div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => {
      const i = e.target.dataset.i;
      if (i !== undefined) { m.remove(); res(buttons[i].value); }
    });
  });
}

// 입력창이 있는 확인창: 확인 → 입력값, 취소 → null
export function prompt(html, { placeholder = '', okLabel = '확인', okCls = 'primary', required = true } = {}) {
  return new Promise(res => {
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="modal-box dlg"><div class="dlg-body">${html}
      <textarea rows="3" placeholder="${esc(placeholder)}" style="width:100%;margin-top:12px;padding:10px;border:1px solid #cfd5e2;border-radius:10px;font-size:15px"></textarea>
      <p class="err" style="text-align:left"></p></div>
      <div class="dlg-btns"><button class="btn" data-a="no">취소</button><button class="btn ${okCls}" data-a="ok">${okLabel}</button></div></div>`;
    document.body.appendChild(m);
    const ta = m.querySelector('textarea'); ta.focus();
    m.addEventListener('click', e => {
      const a = e.target.dataset.a;
      if (a === 'no') { m.remove(); res(null); }
      if (a === 'ok') {
        if (required && !ta.value.trim()) { m.querySelector('.err').textContent = '내용을 입력해 주세요.'; return; }
        m.remove(); res(ta.value.trim());
      }
    });
  });
}

export const STATUS = {
  draft: ['작성 중', 'gray'],
  guardian_pending: ['보호자 확인 대기', 'amber'],
  submitted: ['담임 결재 대기', 'blue'],
  hr_ok: ['부장 결재 대기', 'blue'],
  head_ok: ['교감 결재 대기', 'blue'],
  vice_ok: ['교장 결재 대기', 'blue'],
  approved: ['최종 허가', 'green'],
  returned: ['반려 · 수정 필요', 'red'],
  rejected: ['불허', 'red'],
  cancelled: ['취소', 'gray']
};
export const chip = s => { const [t, c] = STATUS[s] || [s, 'gray']; return `<span class="chip ${c}">${t}</span>`; };

export const RSTATUS = {
  none: ['보고서 미제출', 'gray'],
  draft: ['보고서 작성 중', 'gray'],
  guardian_pending: ['보고서 보호자 확인 대기', 'amber'],
  submitted: ['보고서 담임 결재 대기', 'blue'],
  hr_ok: ['보고서 부장 결재 대기', 'blue'],
  head_ok: ['보고서 교감 결재 대기', 'blue'],
  vice_ok: ['보고서 교장 결재 대기', 'blue'],
  approved: ['보고서 결재 완료', 'green'],
  returned: ['보고서 반려', 'red']
};
export const chipR = s => { const [t, c] = RSTATUS[s || 'none'] || [s, 'gray']; return `<span class="chip ${c}">${t}</span>`; };

export const LEARN = [['family', '가족 여행'], ['relative', '친인척 방문'], ['field', '답사·견학 활동'], ['experience', '체험 활동']];

export function periodText(a) {
  const md = s => { const [, m, d] = s.split('-').map(Number); return `${m}/${d}`; };
  if (a.type === 'day' && a.startDate) return `${md(a.startDate)} ~ ${md(a.endDate || a.startDate)} · ${a.days ?? '?'}일`;
  if (a.type === 'half' && a.halfDate) return `${md(a.halfDate)} ${a.halfStart || ''}~${a.halfEnd || ''} · 반일`;
  return '기간 미입력';
}
