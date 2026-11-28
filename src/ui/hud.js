// 조작부(화면 아래 40%): 주인공 HP·보호막·상태, 에너지 구슬, 스킬 버튼 10개, 턴 종료, 2배속(▶▶).
// 버튼을 누르면 밖에서 받은 함수(onSkill, onEndTurn)만 부른다. 전투 값은 여기서 바꾸지 않는다.

import { ELEMENTS, ELEMENT_ORDER } from '../view/theme.js';

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export function createHud(root, { data, onSkill, onEndTurn, onSpeed }) {
  const skills = data.skills.skills;
  const statusNames = Object.fromEntries(
    Object.entries(data.rules.statuses).filter(([, v]) => v && v.name).map(([id, v]) => [id, v.name])
  );

  const hud = el('div', 'hud', root);

  // 주인공 줄
  const heroRow = el('div', 'hero-row', hud);
  const heroBox = el('div', 'hero-box', heroRow);
  const hpBar = el('div', 'hpbar hero', heroBox);
  const hpFill = el('i', '', hpBar);
  const hpText = el('b', '', hpBar);
  const heroChips = el('div', 'chips', heroBox);
  const orbBox = el('div', 'orbs', heroRow);
  orbBox.setAttribute('aria-label', '에너지');

  // 스킬 버튼: 큰 기술 5칸(위), 기본 스킬 5칸(아래)
  const buttons = new Map(); // 스킬 id → { button, cd, aff }
  for (const kind of ['big', 'basic']) {
    const row = el('div', `skills ${kind}`, hud);
    for (const element of ELEMENT_ORDER) {
      const skill = skills.find((s) => s.element === element && s.kind === kind);
      const button = el('button', `skill ${kind}`, row);
      button.type = 'button';
      button.dataset.skill = skill.id;
      button.style.setProperty('--el', ELEMENTS[element].css);
      const cost = el('span', 'cost', button);
      for (let i = 0; i < skill.cost; i += 1) el('i', '', cost);
      const aff = el('span', 'aff', button);
      el('span', 'name', button, skill.name);
      const cd = el('span', 'cd', button);
      const up = el('span', 'up', button); // 강화 횟수(+1 ~ +3)
      button.addEventListener('click', () => onSkill(skill.id));
      buttons.set(skill.id, { button, cd, aff, up, skill });
    }
  }

  const actions = el('div', 'actions', hud);
  const endButton = el('button', 'end-turn', actions, '턴 종료');
  endButton.type = 'button';
  endButton.addEventListener('click', () => onEndTurn());
  // 2배속: 연출 중에도 누를 수 있다
  const speedButton = el('button', 'speed', actions, '▶▶');
  speedButton.type = 'button';
  speedButton.setAttribute('aria-label', '2배속');
  speedButton.setAttribute('aria-pressed', 'false');
  let fast = false;
  speedButton.addEventListener('click', () => {
    fast = !fast;
    speedButton.classList.toggle('on', fast);
    speedButton.setAttribute('aria-pressed', String(fast));
    onSpeed(fast ? 2 : 1);
  });

  let busy = false;
  let lastUi = null;

  // 주인공 값 표시(재생 중에는 화면 모델의 값으로 줄마다 갱신된다)
  function showHero(hero) {
    const pct = Math.max(0, Math.min(100, (hero.hp / hero.maxHp) * 100));
    hpFill.style.width = `${pct}%`;
    hpText.textContent = `${hero.hp} / ${hero.maxHp}`;
    const chips = [];
    if (hero.shield > 0) chips.push(`<span class="chip shield">보호막 ${hero.shield}</span>`);
    for (const id of Object.keys(hero.statuses)) {
      const turns = hero.statuses[id].turns;
      chips.push(`<span class="chip st-${id}">${statusNames[id]}${turns != null ? ` ${turns}` : ''}</span>`);
    }
    if (hero.energyDrained > 0) chips.push(`<span class="chip st-drain">에너지 방해 −${hero.energyDrained}</span>`); // 이번 턴에 구슬이 꺼져 있는 이유
    if (hero.energyPenalty > 0) chips.push(`<span class="chip st-drain">다음 턴 에너지 −${hero.energyPenalty}</span>`);
    const html = chips.join('');
    if (heroChips.innerHTML !== html) heroChips.innerHTML = html;

    if (orbBox.childElementCount !== hero.maxEnergy) {
      orbBox.textContent = '';
      for (let i = 0; i < hero.maxEnergy; i += 1) el('i', 'orb', orbBox);
    }
    [...orbBox.children].forEach((orb, i) => orb.classList.toggle('on', i < hero.energy));
  }

  function applyButtons() {
    if (!lastUi) return;
    for (const [id, item] of buttons) {
      const state = lastUi.skills[id];
      const { button, cd, aff, up } = item;
      button.disabled = busy || lastUi.ended || !state.ok;
      button.classList.toggle('cooling', state.cooldownLeft > 0);
      button.classList.toggle('no-energy', state.reason === 'energy');
      cd.textContent = state.cooldownLeft > 0 ? `대기 ${state.cooldownLeft}` : '';
      up.textContent = state.upgrade > 0 && state.cooldownLeft === 0 ? `+${state.upgrade}` : '';
      aff.textContent = state.affinity === 'strong' ? '▲' : state.affinity === 'weak' ? '▼' : '';
      aff.className = `aff ${state.affinity}`;
    }
    endButton.disabled = busy || lastUi.ended;
  }

  // ui = { ended, skills: { id: { ok, reason, cooldownLeft, affinity, upgrade } } }
  function render(ui) {
    lastUi = ui;
    applyButtons();
  }

  // 연출이 재생되는 동안에는 모든 버튼을 잠근다
  function setBusy(value) {
    busy = value;
    hud.classList.toggle('busy', busy);
    applyButtons();
  }

  function flashSkill(id) {
    const item = buttons.get(id);
    if (!item) return;
    item.button.animate(
      [{ filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }],
      { duration: 260, easing: 'ease-out' }
    );
  }

  return { showHero, render, setBusy, flashSkill, element: hud };
}
