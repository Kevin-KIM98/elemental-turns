// 보상 화면: 위에 "스테이지 N 승리 · N턴", 아래에 카드 3장. 1장을 고른다.
// 어떤 카드가 나올지는 진행 규칙(src/battle/run.js)이 정하고, 여기서는 글자로 풀어 보여주기만 한다.

import { ELEMENTS } from '../view/theme.js';

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// 카드 한 장의 이름·효과 한 줄·색
function describe(card, hero) {
  if (card.type === 'skillUpgrade') {
    const element = ELEMENTS[card.element];
    return {
      title: `${element.name} 강화`,
      desc: `${element.name} 스킬 피해 +${card.percent}% (강화 ${card.stacks} → ${card.stacks + 1} / ${card.maxStacks})`,
      color: element.css, tag: '공격',
    };
  }
  if (card.type === 'energy') {
    return { title: `에너지 +${card.amount}`, desc: `매 턴 쓸 수 있는 에너지가 ${card.amount} 늘어납니다`, color: '#7FD0FF', tag: '특별' };
  }
  if (card.type === 'maxHp') {
    return {
      title: `최대 HP +${card.amount}`,
      desc: `최대 HP ${hero.maxHp} → ${hero.maxHp + card.amount}, 현재 HP도 ${card.amount} 늘어납니다`,
      color: '#3FBF6E', tag: '생존',
    };
  }
  const after = Math.min(hero.maxHp, hero.hp + card.amount);
  return {
    title: `HP ${card.amount} 회복`,
    desc: `HP ${hero.hp} → ${after} (최대 HP의 ${card.percent}%)`,
    color: '#3FBF6E', tag: '생존',
  };
}

export function createReward(root, { onPick }) {
  const screen = el('div', 'screen reward-screen', root);
  screen.hidden = true;
  const title = el('h2', 'reward-title', screen);
  const sub = el('p', 'reward-sub', screen);
  el('p', 'reward-ask', screen, '보상을 하나 고르세요');
  const list = el('div', 'reward-cards', screen);

  // cards: 진행 규칙이 낸 카드 목록. hero: { hp, maxHp }
  function show({ stage, turns, hero, cards }) {
    title.textContent = `스테이지 ${stage} 승리`;
    sub.textContent = `${turns}턴 만에 이겼습니다 · HP ${hero.hp} / ${hero.maxHp}`;
    list.textContent = '';
    for (const card of cards) {
      const info = describe(card, hero);
      const button = el('button', 'reward-card', list);
      button.type = 'button';
      button.dataset.card = card.id;
      button.style.setProperty('--el', info.color);
      el('span', 'card-tag', button, info.tag);
      el('span', 'card-title', button, info.title);
      el('span', 'card-desc', button, info.desc);
      button.addEventListener('click', () => {
        for (const b of list.children) b.disabled = true; // 두 번 고르지 못하게
        onPick(card.id);
      });
    }
    screen.hidden = false;
  }

  function hide() {
    screen.hidden = true;
  }

  return { show, hide, get open() { return !screen.hidden; } };
}
