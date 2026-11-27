// 비밀번호 변경 (학생·교사 공용)
import { store } from './store.js';
import { toast } from './ui.js';

// force: 첫 로그인 학생 — 바꾸기 전에는 닫을 수 없음 (현재 비밀번호 = 휴대폰 뒤 4자리를 미리 채움)
export function passwordModal(user, { force = false, onDone } = {}) {
  const student = user.role !== 'teacher';
  const min = 6;
  const first = (user.phone4 || (user.phone || '').replace(/\D/g, '').slice(-4));
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="modal-box dlg"><div class="dlg-body" style="text-align:left">
    <b>${force ? '처음 로그인했어요. 비밀번호를 바꿔 주세요' : '비밀번호 변경'}</b>
    ${force ? '<p class="muted sm">지금 비밀번호(휴대폰 뒤 4자리)는 다른 사람도 알 수 있어요. 나만 아는 비밀번호로 바꿔야 계속 쓸 수 있어요.</p>' : ''}
    <label ${force ? 'hidden' : ''}>현재 비밀번호${student ? ' <small>처음엔 휴대폰 뒤 4자리</small>' : ''}<input type="password" name="cur" autocomplete="current-password" value="${force ? first : ''}"></label>
    <label>새 비밀번호 <small>${min}자 이상${student ? ' · 휴대폰 번호와 다르게' : ''}</small><input type="password" name="nw" autocomplete="new-password"></label>
    <label>새 비밀번호 확인<input type="password" name="nw2" autocomplete="new-password"></label>
    <p class="err"></p></div>
    <div class="dlg-btns">${force ? '' : '<button class="btn" data-a="no">취소</button>'}<button class="btn primary" data-a="ok">변경</button></div></div>`;
  document.body.appendChild(m);
  const v = n => m.querySelector(`[name=${n}]`).value;
  const err = t => { m.querySelector('.err').textContent = t; };
  m.querySelector(force ? '[name=nw]' : '[name=cur]').focus();
  m.addEventListener('click', async e => {
    const a = e.target.dataset.a;
    if (a === 'no') m.remove();
    if (a !== 'ok') return;
    if (!v('cur')) return err('현재 비밀번호를 입력해 주세요.');
    if (v('nw').length < min) return err(`새 비밀번호는 ${min}자 이상이어야 합니다.`);
    if (v('nw') !== v('nw2')) return err('새 비밀번호가 서로 다릅니다.');
    if (v('nw') === v('cur')) return err('지금과 다른 비밀번호를 입력해 주세요.');
    if (student && (user.phone || '').replace(/\D/g, '').includes(v('nw'))) return err('휴대폰 번호와 겹치지 않게 정해 주세요.');
    e.target.disabled = true;
    try {
      await store.changePassword(user, v('cur'), v('nw'));
      if (student && !user.pwChanged) { await store.updateProfile(user.uid, { pwChanged: true }).catch(() => {}); user.pwChanged = true; }
      m.remove(); toast('비밀번호를 바꿨습니다. 다음부터 새 비밀번호로 로그인하세요.'); onDone && onDone();
    }
    catch (x) { err(x.message); e.target.disabled = false; }
  });
}
