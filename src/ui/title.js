// 타이틀 화면: 게임 이름, [이어하기](저장이 있을 때만), [새로 시작].
// 저장이 있는데 [새로 시작]을 누르면 한 번 더 물어본다.

import { ELEMENTS, ELEMENT_ORDER } from '../view/theme.js';

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export function createTitle(root, { onContinue, onNew }) {
  const screen = el('div', 'screen title-screen', root);
  screen.hidden = true;
  const dots = el('div', 'title-dots', screen);
  for (const element of ELEMENT_ORDER) el('i', '', dots).style.background = ELEMENTS[element].css;
  el('h1', 'title-name', screen, '엘리멘탈 턴즈');
  el('p', 'title-sub', screen, 'Elemental Turns');

  const main = el('div', 'title-buttons', screen);
  const cont = el('button', 'btn primary', main);
  cont.type = 'button';
  el('span', 'btn-main', cont, '이어하기');
  const contInfo = el('span', 'btn-info', cont, '');
  const fresh = el('button', 'btn', main, '새로 시작');
  fresh.type = 'button';

  const confirm = el('div', 'title-confirm', screen);
  el('p', '', confirm, '저장된 진행을 지우고 새로 시작할까요?');
  const confirmRow = el('div', 'title-buttons', confirm);
  const yes = el('button', 'btn danger', confirmRow, '지우고 새로 시작');
  const no = el('button', 'btn', confirmRow, '취소');
  yes.type = 'button';
  no.type = 'button';

  const note = el('p', 'title-note', screen, '');

  let hasSave = false;
  function setConfirm(on) {
    confirm.hidden = !on;
    main.hidden = on;
  }

  cont.addEventListener('click', () => onContinue());
  fresh.addEventListener('click', () => {
    if (hasSave) setConfirm(true);
    else onNew();
  });
  yes.addEventListener('click', () => onNew());
  no.addEventListener('click', () => setConfirm(false));

  // save: 저장된 진행 { stage, hp, maxHp, phase } 또는 null. canSave: 이 브라우저에서 저장이 되는가
  function show({ save, canSave }) {
    hasSave = Boolean(save);
    cont.hidden = !hasSave;
    if (save) {
      const where = save.phase === 'reward' ? `스테이지 ${save.stage} 보상 고르기` : `스테이지 ${save.stage}`;
      contInfo.textContent = `${where} · HP ${save.hp} / ${save.maxHp}`;
    }
    fresh.classList.toggle('primary', !hasSave);
    note.textContent = canSave ? '' : '이 브라우저에서는 저장이 되지 않습니다. 창을 닫으면 처음부터 시작합니다.';
    setConfirm(false);
    screen.hidden = false;
  }

  function hide() {
    screen.hidden = true;
  }

  return { show, hide, get open() { return !screen.hidden; } };
}
