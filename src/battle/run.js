// 한 판의 진행 규칙(설계서 7장·7-1): 스테이지 순서, 보상 카드, 보상 적용, 저장할 값.
// 전투 규칙과 마찬가지로 화면·시계·브라우저 기능을 쓰지 않고, 숫자는 data/*.json에서 받는다.
// 함수는 진행 상태(run)를 바꾸지 않고 새 상태를 돌려준다.
//
// 진행 상태(run) = {
//   version, seed, stage(지금 스테이지), phase('battle' 전투 | 'reward' 보상 고르는 중 | 'cleared' 전체 클리어),
//   hp, maxHp, maxEnergy, upgrades{원소: 강화 횟수}, energyTaken(에너지 +1을 받은 횟수),
//   turns(지금까지 쓴 턴 합계), lastTurns(방금 이긴 전투의 턴 수)
// }

import { seedToState, nextRandom } from './rng.js';

export const SAVE_VERSION = 1;

export function createRunRules(data) {
  const rules = data.rules;
  const rewards = data.rewards;
  const stageCount = data.stages.stages.length;
  const elements = Object.keys(rules.affinity.beats);
  const maxStacks = rewards.skillUpgrade.maxStacksPerElement;

  function newRun(seed) {
    return {
      version: SAVE_VERSION,
      seed: seedToState(seed),
      stage: 1,
      phase: 'battle',
      hp: rules.hero.hp,
      maxHp: rules.hero.hp,
      maxEnergy: rules.hero.energy,
      upgrades: {},
      energyTaken: 0,
      turns: 0,
      lastTurns: 0,
    };
  }

  // 전투를 만들 때 넘길 주인공 값. 보호막과 재사용 대기는 넘기지 않는다(전투마다 0에서 시작)
  function heroFor(run) {
    return { hp: run.hp, maxHp: run.maxHp, maxEnergy: run.maxEnergy, upgrades: { ...run.upgrades } };
  }

  // 전투에서 이긴 뒤: 남은 HP와 턴 수를 적고 보상 단계로(마지막 스테이지면 전체 클리어로)
  function afterVictory(run, { hp, turns }) {
    if (run.phase !== 'battle') return run;
    return {
      ...run,
      hp: Math.max(1, Math.min(run.maxHp, hp)),
      turns: run.turns + turns,
      lastTurns: turns,
      phase: run.stage >= stageCount ? 'cleared' : 'reward',
    };
  }

  // 순서를 섞는다(고정 시드)
  function shuffled(list, box) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(nextRandom(box) * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // 보상 카드 3장. 같은 진행·같은 스테이지면 언제 불러도 같은 카드가 나온다.
  // 카드 하나: { id, type('skillUpgrade'|'energy'|'maxHp'|'heal'), element?, ...효과 값 }
  function rewardChoices(run) {
    if (run.phase !== 'reward') return [];
    const box = { rng: seedToState(run.seed + Math.imul(run.stage, 0x9e3779b1)) };
    const cards = [];

    const energy = run.stage === rewards.energy.onlyAfterStage && run.energyTaken < rewards.energy.maxTimes;
    const open = shuffled(elements.filter((el) => (run.upgrades[el] || 0) < maxStacks), box);
    const upgradeCount = Math.min(energy ? 1 : 2, open.length);
    for (const element of open.slice(0, upgradeCount)) {
      cards.push({
        id: `skillUpgrade:${element}`, type: 'skillUpgrade', element,
        percent: Math.round(rewards.skillUpgrade.damagePerStack * 100), stacks: run.upgrades[element] || 0, maxStacks,
      });
    }
    if (energy) cards.push({ id: 'energy', type: 'energy', amount: rewards.energy.amount });

    // 생존 카드: 최대 HP 또는 회복. 강화 카드가 모자라면 둘 다 낸다
    const survival = shuffled([
      { id: 'maxHp', type: 'maxHp', amount: rewards.maxHp.amount },
      { id: 'heal', type: 'heal', amount: healAmount(run), percent: Math.round(rewards.heal.percentOfMaxHp * 100) },
    ], box);
    for (const card of survival) {
      if (cards.length < rewards.choices) cards.push(card);
    }
    return cards;
  }

  function healAmount(run) {
    return Math.floor(run.maxHp * rewards.heal.percentOfMaxHp + 1e-9);
  }

  // 카드를 골라 적용하고 다음 스테이지의 전투 단계로 넘어간다. 낼 수 없는 카드면 null
  function chooseReward(run, cardId) {
    const card = rewardChoices(run).find((c) => c.id === cardId);
    if (!card) return null;
    const next = { ...run, upgrades: { ...run.upgrades }, stage: run.stage + 1, phase: 'battle' };
    if (card.type === 'skillUpgrade') {
      next.upgrades[card.element] = Math.min(maxStacks, (next.upgrades[card.element] || 0) + 1);
    } else if (card.type === 'energy') {
      next.maxEnergy += rewards.energy.amount;
      next.energyTaken += 1;
    } else if (card.type === 'maxHp') {
      next.maxHp += rewards.maxHp.amount;
      next.hp += rewards.maxHp.amount;
    } else if (card.type === 'heal') {
      next.hp = Math.min(next.maxHp, next.hp + healAmount(run));
    }
    return next;
  }

  // 저장값을 되살린다. 형식이 다르거나 값이 이상하면 null(저장이 없는 것으로 다룬다)
  function restore(raw) {
    if (!raw || typeof raw !== 'object' || raw.version !== SAVE_VERSION) return null;
    const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
    const maxEnergyCap = rules.hero.energy + rewards.energy.amount * rewards.energy.maxTimes;
    const maxHpCap = rules.hero.hp + rewards.maxHp.amount * stageCount;
    if (!int(raw.seed, 0, 0xffffffff)) return null;
    if (!int(raw.stage, 1, stageCount)) return null;
    if (!['battle', 'reward', 'cleared'].includes(raw.phase)) return null;
    if (!int(raw.maxHp, rules.hero.hp, maxHpCap) || !int(raw.hp, 1, raw.maxHp)) return null;
    if (!int(raw.maxEnergy, rules.hero.energy, maxEnergyCap)) return null;
    if (!int(raw.energyTaken, 0, rewards.energy.maxTimes)) return null;
    if (!int(raw.turns, 0, 1e6) || !int(raw.lastTurns, 0, 1e6)) return null;
    if (!raw.upgrades || typeof raw.upgrades !== 'object') return null;
    const upgrades = {};
    for (const [element, count] of Object.entries(raw.upgrades)) {
      if (!elements.includes(element) || !int(count, 0, maxStacks)) return null;
      if (count > 0) upgrades[element] = count;
    }
    if (raw.phase === 'cleared' && raw.stage !== stageCount) return null;
    if (raw.phase === 'reward' && raw.stage >= stageCount) return null;
    return {
      version: SAVE_VERSION, seed: raw.seed, stage: raw.stage, phase: raw.phase,
      hp: raw.hp, maxHp: raw.maxHp, maxEnergy: raw.maxEnergy, upgrades,
      energyTaken: raw.energyTaken, turns: raw.turns, lastTurns: raw.lastTurns,
    };
  }

  return { stageCount, elements, newRun, heroFor, afterVictory, rewardChoices, chooseReward, restore };
}
