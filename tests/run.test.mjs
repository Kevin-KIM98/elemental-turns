// 진행 규칙 테스트(설계서 7장·7-1). 실행: node --test tests/*.test.mjs
// 제목 앞의 [15-n]은 설계서 15장 완료 기준의 n번째 줄, [7-1-n]은 설계서 7-1 세부 규칙 n번을 뜻한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/battle/engine.js';
import { createRunRules, SAVE_VERSION } from '../src/battle/run.js';
import { loadData } from './load-data.mjs';

const data = loadData();
const engine = createEngine(data);
const run = createRunRules(data);
const rules = data.rules;
const rewards = data.rewards;

// 스테이지 n을 막 이긴(보상 고르는 중인) 진행 상태를 만든다
// extra: 진행 상태에 덮어쓸 값. seed(시드)와 hpLeft(전투 뒤 남은 HP)는 따로 받는다
function atReward(stage, { seed = 77, hpLeft = null, ...extra } = {}) {
  const base = { ...run.newRun(seed), stage, ...extra };
  return run.afterVictory(base, { hp: hpLeft ?? base.hp, turns: 3 });
}
const types = (cards) => cards.map((c) => c.type);

test('새 진행: 스테이지 1, HP 120, 에너지 3, 강화 없음', () => {
  const r = run.newRun(5);
  assert.equal(r.stage, 1);
  assert.equal(r.phase, 'battle');
  assert.equal(r.hp, rules.hero.hp);
  assert.equal(r.maxHp, rules.hero.hp);
  assert.equal(r.maxEnergy, rules.hero.energy);
  assert.deepEqual(r.upgrades, {});
  assert.equal(run.stageCount, 10);
});

test('[15-12] 전투에서 이기면 보상 3장이 나온다', () => {
  for (let stage = 1; stage < run.stageCount; stage += 1) {
    const cards = run.rewardChoices(atReward(stage));
    assert.equal(cards.length, rewards.choices, `스테이지 ${stage}`);
    assert.equal(new Set(cards.map((c) => c.id)).size, 3, '카드는 서로 다르다');
  }
});

test('[7-1-1] 보상 카드는 강화 2장(서로 다른 원소) + 생존 1장이다', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    for (const stage of [1, 2, 3, 4, 6, 7, 8, 9]) {
      const cards = run.rewardChoices(atReward(stage, { seed }));
      const upgrades = cards.filter((c) => c.type === 'skillUpgrade');
      assert.equal(upgrades.length, 2, `시드 ${seed} 스테이지 ${stage}`);
      assert.notEqual(upgrades[0].element, upgrades[1].element);
      const survival = cards.filter((c) => c.type === 'maxHp' || c.type === 'heal');
      assert.equal(survival.length, 1);
      assert.ok(!types(cards).includes('energy'));
    }
  }
});

test('[7-1-1] 여러 시드를 돌리면 다섯 원소와 두 생존 카드가 모두 나온다', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 80; seed += 1) {
    for (const c of run.rewardChoices(atReward(2, { seed }))) seen.add(c.id);
  }
  for (const element of run.elements) assert.ok(seen.has(`skillUpgrade:${element}`), element);
  assert.ok(seen.has('maxHp') && seen.has('heal'));
});

test('[7-1-2] 에너지 +1은 스테이지 5 승리 때만, 한 번만 나온다', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const cards = run.rewardChoices(atReward(rewards.energy.onlyAfterStage, { seed }));
    assert.deepEqual(types(cards).slice(0, 2), ['skillUpgrade', 'energy'], `시드 ${seed}`);
    assert.ok(['maxHp', 'heal'].includes(cards[2].type));
    // 이미 받았으면 다시 나오지 않는다
    const again = run.rewardChoices(atReward(rewards.energy.onlyAfterStage, { seed, energyTaken: 1, maxEnergy: 4 }));
    assert.ok(!types(again).includes('energy'));
    assert.equal(again.filter((c) => c.type === 'skillUpgrade').length, 2);
  }
});

test('[7-1-1] 3회 강화한 원소는 카드로 나오지 않는다', () => {
  const max = rewards.skillUpgrade.maxStacksPerElement;
  for (let seed = 1; seed <= 40; seed += 1) {
    const cards = run.rewardChoices(atReward(8, { seed, upgrades: { fire: max, ice: max, water: max } }));
    const elements = cards.filter((c) => c.type === 'skillUpgrade').map((c) => c.element).sort();
    assert.deepEqual(elements, ['earth', 'lightning']);
  }
  // 열려 있는 원소가 하나뿐이면 생존 카드 2장으로 채운다
  const few = run.rewardChoices(atReward(8, { upgrades: { fire: max, ice: max, water: max, earth: max } }));
  assert.deepEqual(types(few).sort(), ['heal', 'maxHp', 'skillUpgrade']);
});

test('[7-1-5] 같은 진행·같은 스테이지면 카드가 언제나 같다(새로 고침으로 다시 뽑을 수 없다)', () => {
  const a = atReward(4, { seed: 1234 });
  assert.deepEqual(run.rewardChoices(a), run.rewardChoices(a));
  assert.deepEqual(run.rewardChoices(run.restore(JSON.parse(JSON.stringify(a)))), run.rewardChoices(a));
  const sets = new Set();
  for (let seed = 1; seed <= 20; seed += 1) sets.add(JSON.stringify(run.rewardChoices(atReward(4, { seed })).map((c) => c.id)));
  assert.ok(sets.size > 3, '시드가 다르면 카드도 달라진다');
});

test('보상 적용: 스킬 강화는 그 원소의 강화 횟수를 1 올리고 다음 스테이지로 간다', () => {
  const r = atReward(1, { seed: 3 });
  const card = run.rewardChoices(r).find((c) => c.type === 'skillUpgrade');
  const next = run.chooseReward(r, card.id);
  assert.equal(next.upgrades[card.element], 1);
  assert.equal(next.stage, 2);
  assert.equal(next.phase, 'battle');
  assert.deepEqual(r.upgrades, {}, '원래 상태는 바뀌지 않는다');
});

test('보상 적용: 최대 HP +15는 현재 HP도 15 올린다', () => {
  let found = false;
  for (let seed = 1; seed <= 40 && !found; seed += 1) {
    const r = atReward(1, { seed, hpLeft: 70 });
    if (!run.rewardChoices(r).some((c) => c.id === 'maxHp')) continue;
    found = true;
    const next = run.chooseReward(r, 'maxHp');
    assert.equal(next.maxHp, rules.hero.hp + rewards.maxHp.amount);
    assert.equal(next.hp, 70 + rewards.maxHp.amount);
  }
  assert.ok(found);
});

test('보상 적용: HP 회복은 최대 HP의 30%(내림)이고 최대 HP를 넘지 않는다', () => {
  let low = false;
  let high = false;
  for (let seed = 1; seed <= 60 && !(low && high); seed += 1) {
    const a = atReward(1, { seed, hpLeft: 50 });
    if (!run.rewardChoices(a).some((c) => c.id === 'heal')) continue;
    const amount = Math.floor(rules.hero.hp * rewards.heal.percentOfMaxHp);
    assert.equal(run.rewardChoices(a).find((c) => c.id === 'heal').amount, amount);
    assert.equal(run.chooseReward(a, 'heal').hp, 50 + amount);
    low = true;
    const b = atReward(1, { seed, hpLeft: rules.hero.hp - 5 });
    assert.equal(run.chooseReward(b, 'heal').hp, rules.hero.hp);
    high = true;
  }
  assert.ok(low && high);
});

test('보상 적용: 에너지 +1은 최대 에너지를 4로 올린다', () => {
  const r = atReward(rewards.energy.onlyAfterStage);
  const next = run.chooseReward(r, 'energy');
  assert.equal(next.maxEnergy, rules.hero.energy + rewards.energy.amount);
  assert.equal(next.energyTaken, 1);
});

test('나오지 않은 카드나 보상 단계가 아닐 때의 선택은 거부된다', () => {
  const r = atReward(2);
  assert.equal(run.chooseReward(r, 'energy'), null);
  assert.equal(run.chooseReward(r, 'skillUpgrade:없는원소'), null);
  assert.equal(run.chooseReward(run.newRun(1), 'maxHp'), null);
  assert.deepEqual(run.rewardChoices(run.newRun(1)), []);
});

test('[15-12] 고른 보상이 다음 전투에 반영된다(강화 → 피해 1.2배, 최대 HP, 에너지 4)', () => {
  const step = rewards.skillUpgrade.damagePerStack;
  const hero = run.heroFor({ ...run.newRun(1), stage: 2, hp: 90, maxHp: 135, maxEnergy: 4, upgrades: { fire: 1 } });
  const battle = engine.createBattle({ stageId: 2, seed: 1, hero });
  assert.equal(battle.hero.hp, 90);
  assert.equal(battle.hero.maxHp, 135);
  assert.equal(battle.hero.energy, 4);
  assert.equal(battle.hero.shield, 0, '[7-1-4] 보호막은 전투마다 0에서 시작한다');
  const fire = data.skills.skills.find((s) => s.id === 'fire_basic');
  const dmg = engine.useSkill(battle, 'fire_basic').find((e) => e.type === 'damage');
  assert.equal(dmg.amount, Math.floor(fire.damage * (1 + step) + 1e-9));
  const ice = engine.useSkill(battle, 'ice_basic').find((e) => e.type === 'damage');
  assert.equal(ice.mult.upgrade, 1, '다른 원소는 그대로');
});

test('[15-14] 스테이지 10을 이기면 보상 없이 전체 클리어가 된다', () => {
  const r = run.afterVictory({ ...run.newRun(1), stage: run.stageCount }, { hp: 20, turns: 6 });
  assert.equal(r.phase, 'cleared');
  assert.deepEqual(run.rewardChoices(r), []);
  assert.equal(r.turns, 6);
});

test('[15-13] 패배하면 진행 상태가 그대로라서 진입 때 HP로 그 스테이지를 다시 한다', () => {
  const r = { ...run.newRun(9), stage: 4, hp: 61 };
  const first = engine.createBattle({ stageId: r.stage, seed: 1, hero: run.heroFor(r) });
  first.hero.hp = 1;
  first.hero.energy = 0;
  while (!first.outcome) engine.endTurn(first);
  assert.equal(first.outcome, 'defeat');
  const again = engine.createBattle({ stageId: r.stage, seed: 2, hero: run.heroFor(r) });
  assert.equal(again.hero.hp, 61);
  assert.equal(r.stage, 4);
});

test('[15-15] 저장값을 되살리면 같은 스테이지·HP·강화 상태가 된다', () => {
  let r = atReward(3, { seed: 42, hpLeft: 88 });
  r = run.chooseReward(r, run.rewardChoices(r)[0].id);
  const restored = run.restore(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(restored, r);
  assert.equal(restored.version, SAVE_VERSION);
  assert.deepEqual(run.heroFor(restored), run.heroFor(r));
});

test('깨졌거나 형식이 다른 저장값은 거부한다(저장이 없는 것으로 다룬다)', () => {
  const good = JSON.parse(JSON.stringify({ ...run.newRun(1), stage: 3, hp: 80 }));
  assert.ok(run.restore(good));
  const bad = [
    null, 'text', 12, [], {},
    { ...good, version: 99 },
    { ...good, stage: 0 }, { ...good, stage: 11 }, { ...good, stage: 2.5 },
    { ...good, hp: 0 }, { ...good, hp: 9999 }, { ...good, hp: '80' },
    { ...good, maxHp: 50 }, { ...good, maxEnergy: 9 }, { ...good, maxEnergy: 1 },
    { ...good, phase: 'cheat' }, { ...good, phase: 'cleared' }, { ...good, stage: 10, phase: 'reward' },
    { ...good, upgrades: { fire: 4 } }, { ...good, upgrades: { wind: 1 } }, { ...good, upgrades: null },
    { ...good, seed: -1 }, { ...good, energyTaken: 2 }, { ...good, turns: -3 },
  ];
  for (const value of bad) assert.equal(run.restore(value), null, JSON.stringify(value));
});

test('[15-1][15-14] 스테이지 1부터 10까지 이어서 진행된다(자동 플레이, 지면 다시 도전)', () => {
  const basics = data.skills.skills.filter((s) => s.kind === 'basic');
  const rank = { strong: 2, normal: 1, weak: 0 };
  let r = run.newRun(2026);
  let battles = 0;
  let retries = 0;
  while (r.phase !== 'cleared' && battles < 60) {
    assert.equal(r.phase, 'battle');
    const battle = engine.createBattle({ stageId: r.stage, seed: 100 + battles, hero: run.heroFor(r) });
    battles += 1;
    while (!battle.outcome && battle.turn <= 200) {
      while (!battle.outcome && battle.hero.energy > 0) {
        const target = engine.defaultTarget(battle);
        const best = [...basics].sort((x, y) =>
          rank[engine.affinityOf(battle, y.id, target)] - rank[engine.affinityOf(battle, x.id, target)] || y.damage - x.damage)[0];
        engine.useSkill(battle, best.id, target);
      }
      if (!battle.outcome) engine.endTurn(battle);
    }
    if (battle.outcome !== 'victory') {
      retries += 1;
      continue;
    }
    const stage = r.stage;
    r = run.afterVictory(r, { hp: battle.hero.hp, turns: battle.turn });
    if (r.phase === 'reward') {
      const cards = run.rewardChoices(r);
      // 다치면 생존 카드, 아니면 첫 카드
      const pick = r.hp < r.maxHp * 0.6 ? cards.find((c) => c.type === 'heal' || c.type === 'maxHp') : cards[0];
      r = run.chooseReward(r, pick.id);
      assert.equal(r.stage, stage + 1);
    }
  }
  assert.equal(r.phase, 'cleared', `전투 ${battles}번, 다시 도전 ${retries}번`);
  assert.equal(r.stage, run.stageCount);
  assert.ok(r.turns > 10);
});
