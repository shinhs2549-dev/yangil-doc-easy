// 비밀번호 변경 (학생·교사 공용)
import { store } from './store.js';
import { toast } from './ui.js';

export function passwordModal(user) {
  const student = user.role !== 'teacher';
  const min = student ? 4 : 6;
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="modal-box dlg"><div class="dlg-body" style="text-align:left">
    <b>비밀번호 변경</b>
    <label>현재 비밀번호${student ? ' <small>처음엔 휴대폰 뒤 4자리</small>' : ''}<input type="password" name="cur" autocomplete="current-password"></label>
    <label>새 비밀번호 <small>${min}자 이상</small><input type="password" name="nw" autocomplete="new-password"></label>
    <label>새 비밀번호 확인<input type="password" name="nw2" autocomplete="new-password"></label>
    <p class="err"></p></div>
    <div class="dlg-btns"><button class="btn" data-a="no">취소</button><button class="btn primary" data-a="ok">변경</button></div></div>`;
  document.body.appendChild(m);
  const v = n => m.querySelector(`[name=${n}]`).value;
  const err = t => { m.querySelector('.err').textContent = t; };
  m.querySelector('[name=cur]').focus();
  m.addEventListener('click', async e => {
    const a = e.target.dataset.a;
    if (a === 'no') m.remove();
    if (a !== 'ok') return;
    if (!v('cur')) return err('현재 비밀번호를 입력해 주세요.');
    if (v('nw').length < min) return err(`새 비밀번호는 ${min}자 이상이어야 합니다.`);
    if (v('nw') !== v('nw2')) return err('새 비밀번호가 서로 다릅니다.');
    if (v('nw') === v('cur')) return err('지금과 다른 비밀번호를 입력해 주세요.');
    e.target.disabled = true;
    try { await store.changePassword(user, v('cur'), v('nw')); m.remove(); toast('비밀번호를 바꿨습니다. 다음부터 새 비밀번호로 로그인하세요.'); }
    catch (x) { err(x.message); e.target.disabled = false; }
  });
}
