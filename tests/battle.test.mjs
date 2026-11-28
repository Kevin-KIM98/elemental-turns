// 전투 규칙 테스트. 실행: node --test tests/*.test.mjs
// 제목 앞의 [15-n]은 설계서 15장 완료 기준의 n번째 줄, [4-6-n]은 설계서 4-6 세부 규칙 n번을 뜻한다.
// 기대값은 되도록 data/*.json에서 계산한다(M6에서 숫자를 바꿔도 규칙 테스트는 그대로 통과해야 한다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createEngine, HERO_ID } from '../src/battle/engine.js';
import { loadData } from './load-data.mjs';

const data = loadData();
const engine = createEngine(data);
const rules = data.rules;
const skill = Object.fromEntries(data.skills.skills.map((s) => [s.id, s]));
const enemyDef = data.enemies.enemies;
const fl = (x) => Math.floor(x + 1e-9);

function battleWith(enemies, extra = {}) {
  return engine.createBattle({ enemies, seed: 1, ...extra });
}
function of(events, type) {
  return events.filter((e) => e.type === type);
}
function first(events, type) {
  const e = events.find((x) => x.type === type);
  assert.ok(e, `결과 목록에 ${type}이(가) 없다`);
  return e;
}
function enemy(battle, index = 0) {
  return battle.enemies[index];
}
// 확률이 걸린 스킬에서, 상태가 걸린 시드와 안 걸린 시드를 하나씩 찾는다
function findSeeds(enemies, skillId, statusId) {
  let hit = null;
  let miss = null;
  for (let seed = 1; seed <= 200 && (hit === null || miss === null); seed += 1) {
    const b = engine.createBattle({ enemies, seed });
    engine.useSkill(b, skillId);
    if (enemy(b).statuses[statusId]) hit ??= seed;
    else miss ??= seed;
  }
  assert.ok(hit !== null && miss !== null, '상태가 걸린 시드와 안 걸린 시드가 모두 있어야 한다');
  return { hit, miss };
}

/* ---------- 데이터 ---------- */

test('데이터: 스킬은 원소 5개 × (기본 1 + 큰 기술 1) = 10종이다', () => {
  assert.equal(data.skills.skills.length, 10);
  for (const element of Object.keys(rules.affinity.beats)) {
    const mine = data.skills.skills.filter((s) => s.element === element);
    assert.deepEqual(mine.map((s) => s.kind).sort(), ['basic', 'big'], element);
  }
  for (const s of data.skills.skills) {
    assert.equal(s.target, s.kind === 'big' ? 'all' : 'single', s.id);
    assert.ok(s.cost >= 1 && s.damage > 0, s.id);
  }
});

test('데이터: 스테이지는 10개이고, 적은 1~3마리이며 모두 enemies.json에 있다', () => {
  assert.equal(data.stages.stages.length, 10);
  data.stages.stages.forEach((stage, i) => {
    assert.equal(stage.id, i + 1);
    assert.ok(stage.enemies.length >= 1 && stage.enemies.length <= rules.maxEnemies);
    for (const type of stage.enemies) assert.ok(enemyDef[type], `${type} 없음`);
  });
  for (const def of Object.values(enemyDef)) {
    for (const action of def.pattern) if (action.type === 'summon') assert.ok(enemyDef[action.enemy]);
  }
});

test('규칙 코드는 three.js·DOM·시계·Math.random을 쓰지 않는다', () => {
  const dir = new URL('../src/battle/', import.meta.url);
  const banned = /\bTHREE\b|\bdocument\b|\bwindow\b|\bDate\b|\bperformance\b|Math\.random|setTimeout|setInterval|requestAnimationFrame|\bfetch\b|node:/;
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  assert.ok(files.length >= 3);
  for (const file of files) {
    const text = readFileSync(new URL(file, dir), 'utf8');
    const found = text.match(banned);
    assert.equal(found, null, `${file}에 금지된 것: ${found && found[0]}`);
  }
});

/* ---------- 턴·에너지·스킬 ---------- */

test('[15-2] 플레이어 턴 시작 때 에너지가 3이 된다(남은 에너지는 이월되지 않는다)', () => {
  const b = battleWith(['turtle_rock']);
  assert.equal(b.hero.energy, rules.hero.energy);
  assert.equal(b.turn, 1);
  engine.useSkill(b, 'fire_basic');
  const events = engine.endTurn(b);
  assert.equal(b.turn, 2);
  assert.equal(b.phase, 'player');
  assert.equal(b.hero.energy, rules.hero.energy);
  assert.equal(first(events, 'energy').value, rules.hero.energy);
});

test('[15-3] 기본 스킬을 쓰면 에너지가 1 줄고 대상 HP가 계산식대로 줄어든다', () => {
  const b = battleWith(['shade']);
  const events = engine.useSkill(b, 'fire_basic', enemy(b).id);
  assert.equal(b.hero.energy, rules.hero.energy - skill.fire_basic.cost);
  const dmg = first(events, 'damage');
  assert.equal(dmg.amount, skill.fire_basic.damage); // 무속성 적: 배수 전부 1
  assert.deepEqual(dmg.mult, { affinity: 1, combo: 1, shock: 1, upgrade: 1 });
  assert.equal(enemy(b).hp, enemyDef.shade.hp - skill.fire_basic.damage);
});

test('[15-3] 단일 스킬의 기본 대상은 맨 앞 생존 적이고, 고른 대상에게만 들어간다', () => {
  const b = battleWith(['shade', 'shade']);
  engine.useSkill(b, 'earth_basic'); // 대상 생략
  assert.equal(enemy(b, 0).hp, enemyDef.shade.hp - skill.earth_basic.damage);
  assert.equal(enemy(b, 1).hp, enemyDef.shade.hp);
  engine.useSkill(b, 'earth_basic', enemy(b, 1).id);
  assert.equal(enemy(b, 1).hp, enemyDef.shade.hp - skill.earth_basic.damage);
});

test('[15-4] 큰 기술을 쓰면 에너지가 3 줄고 생존한 적 전원이 피해를 받는다', () => {
  const b = battleWith(['shade', 'turtle_rock', 'shade']);
  const events = engine.useSkill(b, 'water_big');
  assert.equal(b.hero.energy, rules.hero.energy - skill.water_big.cost);
  assert.equal(of(events, 'damage').length, 3);
  for (const e of b.enemies) assert.ok(e.hp < e.maxHp, e.type);
});

test('[15-4][4-6-3] 큰 기술은 쓴 턴 다음 3턴 동안 못 쓰고 4번째 턴부터 다시 쓴다(스킬마다 따로)', () => {
  const b = battleWith(['turtle_rock', 'turtle_rock'], { hero: { hp: 9999, maxHp: 9999 } });
  for (const e of b.enemies) { e.hp = 9999; e.maxHp = 9999; }
  assert.equal(first(engine.useSkill(b, 'water_big'), 'skill').skill, 'water_big'); // 1턴에 사용
  for (let turn = 2; turn <= 1 + skill.water_big.cooldown; turn += 1) {
    engine.endTurn(b);
    assert.equal(b.turn, turn);
    assert.equal(engine.canUseSkill(b, 'water_big').reason, 'cooldown', `${turn}턴`);
    assert.equal(engine.useSkill(b, 'water_big')[0].type, 'rejected');
    assert.equal(engine.canUseSkill(b, 'fire_big').ok, true, '다른 큰 기술은 쓸 수 있다');
  }
  engine.endTurn(b);
  assert.equal(engine.cooldownLeft(b, 'water_big'), 0);
  assert.equal(engine.canUseSkill(b, 'water_big').ok, true);
});

test('[15-5] 에너지가 부족하면 스킬을 쓸 수 없고 상태가 바뀌지 않는다', () => {
  const b = battleWith(['turtle_rock']);
  engine.useSkill(b, 'fire_basic');
  const before = JSON.stringify(b);
  assert.equal(engine.canUseSkill(b, 'fire_big').reason, 'energy');
  const events = engine.useSkill(b, 'fire_big');
  assert.deepEqual(events, [{ type: 'rejected', reason: 'energy', skill: 'fire_big' }]);
  assert.equal(JSON.stringify(b), before);
  engine.useSkill(b, 'fire_basic');
  engine.useSkill(b, 'fire_basic');
  assert.equal(b.hero.energy, 0);
  assert.equal(engine.useSkill(b, 'fire_basic')[0].reason, 'energy');
});

/* ---------- 상성 ---------- */

test('[15-6] 화염 임프에게 물 스킬은 1.5배, 얼음 스킬은 0.5배 피해가 들어간다', () => {
  const b = battleWith(['imp_fire'], { hero: { hp: 9999, maxHp: 9999 } });
  enemy(b).hp = 9999;
  const water = first(engine.useSkill(b, 'water_basic'), 'damage');
  assert.equal(water.mult.affinity, 1.5);
  assert.equal(water.amount, fl(skill.water_basic.damage * 1.5));
  const ice = first(engine.useSkill(b, 'ice_basic'), 'damage');
  assert.equal(ice.mult.affinity, 0.5);
  // 물에 젖은 상태라 얼음과의 조합(빙결 100%)은 터지지만 피해 배수는 1.0이다
  assert.equal(ice.amount, fl(skill.ice_basic.damage * 0.5));
  assert.equal(engine.affinityOf(b, 'water_basic', enemy(b).id), 'strong');
  assert.equal(engine.affinityOf(b, 'ice_basic', enemy(b).id), 'weak');
  assert.equal(engine.affinityOf(b, 'earth_basic', enemy(b).id), 'normal');
});

test('상성: 물 → 화염 → 얼음 → 땅 → 번개 → 물, 같은 원소와 무속성은 1.0', () => {
  const cases = [
    ['water_basic', 'imp_fire', 1.5], ['fire_basic', 'golem_ice', 1.5], ['ice_basic', 'turtle_rock', 1.5],
    ['earth_basic', 'spirit_bolt', 1.5], ['lightning_basic', 'imp_fire', 1.0], ['fire_basic', 'imp_fire', 1.0],
    ['lightning_basic', 'turtle_rock', 0.5], ['earth_basic', 'golem_ice', 0.5], ['fire_basic', 'shade', 1.0],
    ['water_basic', 'spirit_bolt', 0.5],
  ];
  for (const [skillId, type, expected] of cases) {
    const b = battleWith([type]);
    enemy(b).hp = 9999;
    assert.equal(first(engine.useSkill(b, skillId), 'damage').mult.affinity, expected, `${skillId} → ${type}`);
  }
});

/* ---------- 조합·상태 ---------- */

test('[15-7] 젖은 적에게 번개를 쓰면 1.5배 피해가 들어가고 젖음이 사라진다', () => {
  const b = battleWith(['turtle_rock']);
  engine.useSkill(b, 'water_basic');
  assert.ok(enemy(b).statuses.wet);
  const events = engine.useSkill(b, 'lightning_basic');
  const dmg = first(events, 'damage');
  assert.equal(dmg.mult.combo, 1.5);
  // 땅 속성 거북에게 번개는 불리(0.5)
  assert.equal(dmg.amount, fl(skill.lightning_basic.damage * 0.5 * 1.5));
  assert.equal(first(events, 'combo').combo, 'wet_lightning');
  assert.equal(enemy(b).statuses.wet, undefined);
});

test('[15-8] 빙결된 적에게 땅을 쓰면 2배 피해가 들어가고 빙결이 풀린다', () => {
  const b = battleWith(['shade']);
  engine.useSkill(b, 'water_basic');
  engine.useSkill(b, 'ice_basic'); // 젖음 + 얼음 = 빙결 100%
  assert.ok(enemy(b).statuses.freeze);
  const dmg = first(engine.useSkill(b, 'earth_basic'), 'damage');
  assert.equal(dmg.mult.combo, 2);
  assert.equal(dmg.amount, skill.earth_basic.damage * 2);
  assert.equal(enemy(b).statuses.freeze, undefined);
});

test('[15-8] 빙결된 적은 그 턴에 행동하지 않고, 패턴 순서는 그대로 유지된다', () => {
  const b = battleWith(['shade']);
  const hpBefore = b.hero.hp;
  engine.useSkill(b, 'water_basic');
  engine.useSkill(b, 'ice_basic');
  assert.equal(engine.getIntent(b, enemy(b).id).blocked, true);
  b.hero.energy = 0; // 턴 종료 보호막이 섞이지 않게
  const events = engine.endTurn(b);
  assert.equal(first(events, 'enemy_action').skipped, 'freeze');
  assert.equal(of(events, 'damage').filter((e) => e.target === HERO_ID).length, 0, '주인공이 피해를 받지 않는다');
  assert.equal(b.hero.hp, hpBefore);
  assert.equal(enemy(b).patternIndex, 0, '패턴이 넘어가지 않는다');
  assert.equal(enemy(b).statuses.freeze, undefined, '[4-6-1] 다음 플레이어 턴 시작에 풀린다');
  assert.equal(engine.getIntent(b, enemy(b).id).blocked, false);
  b.hero.energy = 0;
  const next = engine.endTurn(b);
  assert.equal(first(next, 'enemy_action').action, 'attack');
  assert.equal(b.hero.hp, hpBefore - enemyDef.shade.pattern[0].damage);
});

test('조합: 젖은 적에게 얼음을 쓰면 빙결 확률이 100%가 되고 젖음이 사라진다', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const b = engine.createBattle({ enemies: ['turtle_rock'], seed });
    engine.useSkill(b, 'water_basic');
    const events = engine.useSkill(b, 'ice_basic');
    assert.ok(enemy(b).statuses.freeze, `시드 ${seed}`);
    assert.equal(enemy(b).statuses.wet, undefined);
    assert.equal(first(events, 'damage').mult.combo, 1);
  }
});

test('[15-9] 화상에 걸린 적은 턴 시작 때 4씩 3번 피해를 받는다', () => {
  const b = battleWith(['turtle_rock']);
  const st = skill.fire_basic.status;
  engine.useSkill(b, 'fire_basic');
  assert.deepEqual(enemy(b).statuses.burn, { turns: st.turns, damage: st.damage });
  let ticks = 0;
  for (let i = 0; i < st.turns + 2; i += 1) {
    const events = engine.endTurn(b);
    const burns = of(events, 'damage').filter((e) => e.cause === 'burn' && e.target === enemy(b).id);
    for (const e of burns) assert.equal(e.amount, st.damage);
    ticks += burns.length;
  }
  assert.equal(ticks, st.turns);
  assert.equal(enemy(b).statuses.burn, undefined);
});

test('[4-6-2] 화상은 배수가 붙지 않는 고정 피해이고 보호막이 먼저 막는다', () => {
  const b = battleWith(['turtle_rock', 'imp_fire'], { hero: { hp: 9999, maxHp: 9999 } });
  const turtle = enemy(b, 0);
  engine.useSkill(b, 'lightning_big'); // 감전 100%
  engine.endTurn(b); // 거북: 방어(보호막)
  engine.useSkill(b, 'fire_basic', turtle.id);
  assert.ok(turtle.statuses.shock && turtle.statuses.burn);
  turtle.shield = 1;
  const hp = turtle.hp;
  const events = engine.endTurn(b);
  const burn = of(events, 'damage').find((e) => e.cause === 'burn' && e.target === turtle.id);
  assert.equal(burn.amount, skill.fire_basic.status.damage, '감전 1.25배가 붙지 않는다');
  assert.equal(burn.absorbed, 1);
  assert.equal(burn.hpLost, skill.fire_basic.status.damage - 1);
  assert.equal(turtle.hp, hp - burn.hpLost);
});

test('감전: 감전된 대상은 받는 피해가 1.25배이고, 건 턴과 그다음 턴까지 간다', () => {
  const b = battleWith(['turtle_rock'], { hero: { hp: 9999, maxHp: 9999 } });
  enemy(b).hp = 9999;
  const big = first(engine.useSkill(b, 'lightning_big'), 'damage');
  assert.equal(big.mult.shock, 1, '[4-6-7] 감전은 그 스킬 자체의 피해에는 붙지 않는다');
  assert.equal(enemy(b).statuses.shock.turns, skill.lightning_big.status.turns);
  engine.endTurn(b); // 2턴
  const hit = first(engine.useSkill(b, 'fire_basic'), 'damage');
  assert.equal(hit.mult.shock, rules.statuses.shock.damageTakenMult);
  assert.equal(hit.amount, fl(skill.fire_basic.damage * rules.statuses.shock.damageTakenMult));
  engine.endTurn(b); // 3턴: 감전이 풀려 있다
  assert.equal(enemy(b).statuses.shock, undefined);
  assert.equal(first(engine.useSkill(b, 'fire_basic'), 'damage').mult.shock, 1);
});

test('확률 상태(번개 화살의 감전 30%)는 시드에 따라 걸리기도 하고 안 걸리기도 한다', () => {
  const { hit, miss } = findSeeds(['turtle_rock'], 'lightning_basic', 'shock');
  assert.notEqual(hit, miss);
  let count = 0;
  const trials = 2000;
  for (let seed = 1; seed <= trials; seed += 1) {
    const b = engine.createBattle({ enemies: ['turtle_rock'], seed });
    engine.useSkill(b, 'lightning_basic');
    if (enemy(b).statuses.shock) count += 1;
  }
  const rate = count / trials;
  const chance = skill.lightning_basic.status.chance;
  assert.ok(Math.abs(rate - chance) < 0.05, `감전 비율 ${rate} (기대 ${chance})`);
});

test('같은 상태는 중첩되지 않고 남은 턴만 갱신된다', () => {
  const b = battleWith(['turtle_rock']);
  engine.useSkill(b, 'fire_basic');
  engine.endTurn(b);
  assert.equal(enemy(b).statuses.burn.turns, skill.fire_basic.status.turns - 1);
  engine.useSkill(b, 'fire_basic');
  assert.equal(enemy(b).statuses.burn.turns, skill.fire_basic.status.turns);
  assert.equal(Object.keys(enemy(b).statuses).length, 1);
});

test('물 스킬은 자신을 회복하되 최대 HP를 넘지 않고, 큰 기술의 회복은 한 번만 들어온다', () => {
  const full = battleWith(['shade']);
  const healFull = first(engine.useSkill(full, 'water_basic'), 'heal');
  assert.equal(healFull.amount, 0);
  assert.equal(full.hero.hp, rules.hero.hp);

  const b = battleWith(['turtle_rock', 'turtle_rock', 'turtle_rock'], { hero: { hp: 50 } });
  const events = engine.useSkill(b, 'water_big');
  assert.equal(of(events, 'heal').length, 1);
  assert.equal(b.hero.hp, 50 + skill.water_big.heal);
});

test('땅 스킬은 자신에게 보호막을 주고, 보호막은 상한 40을 넘지 않는다', () => {
  const b = battleWith(['turtle_rock'], { hero: { hp: 9999, maxHp: 9999 } });
  enemy(b).hp = 9999;
  engine.useSkill(b, 'earth_basic');
  assert.equal(b.hero.shield, skill.earth_basic.shield);
  for (let i = 0; i < 6; i += 1) {
    engine.useSkill(b, 'earth_basic');
    engine.useSkill(b, 'earth_basic');
    engine.useSkill(b, 'earth_basic');
    assert.ok(b.hero.shield <= rules.hero.shieldCap);
    b.hero.shield = Math.max(b.hero.shield, rules.hero.shieldCap - 1);
    b.phase = 'player';
    b.hero.energy = rules.hero.energy;
  }
  engine.useSkill(b, 'earth_basic');
  assert.equal(b.hero.shield, rules.hero.shieldCap);
});

test('강화: 원소 강화 1번마다 그 원소 스킬의 피해가 20% 늘고, 회복·보호막은 그대로다', () => {
  const step = data.rewards.skillUpgrade.damagePerStack;
  for (let stacks = 0; stacks <= data.rewards.skillUpgrade.maxStacksPerElement; stacks += 1) {
    for (const s of data.skills.skills) {
      const b = battleWith(['shade'], { hero: { hp: 50, upgrades: { [s.element]: stacks } } });
      enemy(b).hp = 9999;
      const events = engine.useSkill(b, s.id);
      const dmg = first(events, 'damage');
      assert.equal(dmg.amount, fl(s.damage * (1 + step * stacks)), `${s.id} 강화 ${stacks}`);
      if (s.heal) assert.equal(first(events, 'heal').amount, s.heal);
      if (s.shield) assert.equal(first(events, 'shield').amount, s.shield);
    }
  }
  const other = battleWith(['shade'], { hero: { upgrades: { fire: 3 } } });
  assert.equal(first(engine.useSkill(other, 'ice_basic'), 'damage').mult.upgrade, 1);
});

test('피해 계산은 소수 오차 없이 내림한다(여러 배수가 겹쳐도)', () => {
  // 대지 가시 18 × 빙결 조합 2.0 × 감전 1.25 × 땅 강화 2번(1.4) = 정확히 63.
  // 컴퓨터 계산으로는 62.99999999999999가 나와서, 보정 없이 내리면 62가 된다.
  const b = battleWith(['shade'], { hero: { upgrades: { earth: 2 } } });
  enemy(b).hp = 9999;
  enemy(b).statuses.freeze = { turns: 1 };
  enemy(b).statuses.shock = { turns: 2 };
  const dmg = first(engine.useSkill(b, 'earth_big'), 'damage');
  assert.deepEqual(dmg.mult, { affinity: 1, combo: 2, shock: 1.25, upgrade: 1.4 });
  assert.equal(dmg.amount, 63);
});

/* ---------- 턴 종료·보호막 ---------- */

test('[15-10] 턴 종료 시 남은 에너지 1당 보호막 3이 붙는다', () => {
  const b = battleWith(['golem_ice']); // 골렘의 첫 행동은 힘 모으기(피해 없음)
  engine.useSkill(b, 'fire_basic');
  const events = engine.endTurn(b);
  const gained = (rules.hero.energy - 1) * rules.shieldPerEnergy;
  assert.equal(first(events, 'shield').amount, gained);
  assert.equal(b.hero.shield, gained);

  const none = battleWith(['golem_ice']);
  engine.useSkill(none, 'fire_big');
  assert.equal(of(engine.endTurn(none), 'shield').length, 0);
});

test('[15-10] 보호막이 HP보다 먼저 깎이고, 턴이 바뀌어도 유지된다', () => {
  const b = battleWith(['shade']);
  engine.endTurn(b); // 에너지 3 남김 → 보호막 9, 졸개 공격 6
  const attack = enemyDef.shade.pattern[0].damage;
  const gained = rules.hero.energy * rules.shieldPerEnergy;
  assert.equal(b.hero.hp, rules.hero.hp);
  assert.equal(b.hero.shield, gained - attack);
  b.hero.shield = 2;
  b.hero.energy = 0;
  const events = engine.endTurn(b);
  const dmg = of(events, 'damage').find((e) => e.target === HERO_ID);
  assert.equal(dmg.absorbed, 2);
  assert.equal(dmg.hpLost, attack - 2);
  assert.equal(b.hero.hp, rules.hero.hp - (attack - 2));
});

test('[4-6-4] 적의 보호막은 깨질 때까지 유지되고 상한 40을 넘지 않는다', () => {
  const b = battleWith(['turtle_rock'], { hero: { hp: 9999, maxHp: 9999 } });
  const turtle = enemy(b);
  engine.endTurn(b);
  const one = enemyDef.turtle_rock.pattern[0].shield;
  assert.equal(turtle.shield, one);
  engine.endTurn(b); // 공격 턴: 보호막 유지
  assert.equal(turtle.shield, one);
  const hp = turtle.hp;
  const dmg = first(engine.useSkill(b, 'fire_basic'), 'damage'); // 12 피해 = 보호막 12
  assert.equal(dmg.absorbed, Math.min(one, skill.fire_basic.damage));
  assert.equal(turtle.hp, hp - (skill.fire_basic.damage - dmg.absorbed));
  for (let i = 0; i < 12; i += 1) engine.endTurn(b);
  assert.equal(turtle.shield, rules.enemyShieldCap);
});

/* ---------- 적 AI ---------- */

test('[15-11] 모든 적이 다음 행동을 예고하고, 예고한 대로 행동한다(스테이지 1~10)', () => {
  for (const stage of data.stages.stages) {
    const b = engine.createBattle({ stageId: stage.id, seed: 7, hero: { hp: 99999, maxHp: 99999 } });
    for (let turn = 0; turn < 9; turn += 1) {
      const intents = new Map(engine.livingEnemies(b).map((e) => [e.id, engine.getIntent(b, e.id)]));
      assert.equal(intents.size, engine.livingEnemies(b).length);
      for (const intent of intents.values()) assert.ok(intent && intent.type, '예고가 있다');
      b.hero.energy = 0; // 턴 종료 보호막이 섞이지 않게
      const hpBefore = b.hero.hp;
      const shieldBefore = b.hero.shield;
      const events = engine.endTurn(b);
      const actions = of(events, 'enemy_action');
      assert.deepEqual(actions.map((a) => a.enemy), [...intents.keys()], '왼쪽부터 순서대로 행동한다');
      let expectedDamage = 0;
      for (const action of actions) {
        const intent = intents.get(action.enemy);
        assert.equal(action.action, intent.type, `스테이지 ${stage.id}`);
        if (intent.type === 'attack') expectedDamage += intent.amount * intent.hits;
      }
      const taken = of(events, 'damage').filter((e) => e.target === HERO_ID && e.cause === 'attack')
        .reduce((sum, e) => sum + e.amount, 0);
      assert.equal(taken, expectedDamage, `스테이지 ${stage.id} ${turn + 1}턴: 예고한 숫자만큼 맞는다`);
      const burn = of(events, 'damage').filter((e) => e.target === HERO_ID && e.cause === 'burn')
        .reduce((sum, e) => sum + e.amount, 0);
      assert.equal(hpBefore + shieldBefore - taken - burn, b.hero.hp + b.hero.shield, '보호막+HP 합이 맞는다');
      // 턴이 시작되면 살아 있는 적마다 새 예고가 나온다
      assert.equal(of(events, 'intent').length, engine.livingEnemies(b).length);
    }
  }
});

test('적 패턴: 설계서 5장의 순서대로 반복한다', () => {
  const expected = {
    shade: ['attack', 'attack', 'defend', 'attack'],
    imp_fire: ['attack', 'burn', 'attack'],
    golem_ice: ['charge', 'attack', 'charge'],
    spirit_bolt: ['attack', 'attack', 'drain', 'attack'],
    turtle_rock: ['defend', 'attack', 'defend'],
  };
  for (const [type, order] of Object.entries(expected)) {
    const b = battleWith([type], { hero: { hp: 9999, maxHp: 9999 } });
    const seen = [];
    for (let i = 0; i < order.length; i += 1) seen.push(first(engine.endTurn(b), 'enemy_action').action);
    assert.deepEqual(seen, order, type);
  }
});

test('적 행동: 임프의 화상은 주인공에게 2턴 동안 턴당 3 피해를 준다', () => {
  const b = battleWith(['imp_fire']);
  const imp = enemy(b);
  const burn = enemyDef.imp_fire.pattern[1];
  imp.patternIndex = 1; // 화상 걸기 차례
  b.hero.energy = 0;
  const applied = engine.endTurn(b);
  assert.equal(first(applied, 'status').status, 'burn');
  const hpStart = rules.hero.hp;
  assert.equal(b.hero.hp, hpStart - burn.damage, '다음 턴 시작에 첫 피해');
  let ticks = 1;
  for (let i = 0; i < 4; i += 1) {
    imp.patternIndex = 0; // 다시 걸지 못하게 공격만 시킨다
    b.hero.energy = 0;
    const events = engine.endTurn(b);
    ticks += of(events, 'damage').filter((e) => e.cause === 'burn' && e.target === HERO_ID).length;
  }
  assert.equal(ticks, burn.turns);
  assert.equal(b.hero.statuses.burn, undefined);
  assert.equal(b.hero.hp, hpStart - burn.damage * burn.turns - enemyDef.imp_fire.pattern[0].damage * 4);
});

test('적 행동: 번개 정령은 5 피해를 2번 주고, 3번째 행동에 다음 턴 에너지를 1 줄인다', () => {
  const b = battleWith(['spirit_bolt']);
  const events = engine.endTurn(b);
  const hits = of(events, 'damage').filter((e) => e.target === HERO_ID);
  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((h) => h.amount), [5, 5].map(() => enemyDef.spirit_bolt.pattern[0].damage));
  engine.endTurn(b);
  const third = engine.endTurn(b);
  assert.equal(first(third, 'energy_drain').amount, 1);
  assert.equal(b.hero.energy, rules.hero.energy - 1);
  engine.endTurn(b);
  assert.equal(b.hero.energy, rules.hero.energy, '방해는 한 턴만 간다');
});

test('[4-6-6] 에너지 방해는 겹치고 0 아래로 내려가지 않는다', () => {
  const b = battleWith(['spirit_bolt', 'spirit_bolt'], { hero: { hp: 9999, maxHp: 9999 } });
  engine.endTurn(b);
  engine.endTurn(b);
  engine.endTurn(b);
  assert.equal(b.hero.energy, rules.hero.energy - 2);
  const c = battleWith(['spirit_bolt'], { hero: { hp: 9999, maxHp: 9999 } });
  c.hero.energyPenalty = 99;
  engine.endTurn(c);
  assert.equal(c.hero.energy, 0);
});

test('적 행동: 얼음 골렘은 2턴에 한 번 강공격 14를 한다', () => {
  const b = battleWith(['golem_ice']);
  b.hero.energy = 0;
  engine.endTurn(b);
  assert.equal(b.hero.hp, rules.hero.hp);
  b.hero.energy = 0;
  engine.endTurn(b);
  assert.equal(b.hero.hp, rules.hero.hp - enemyDef.golem_ice.pattern[1].damage);
});

/* ---------- 보스 ---------- */

test('보스: 공격 → 공격 → 강공격 24 → 소환 순서로 행동한다', () => {
  const b = battleWith(['shade_lord'], { hero: { hp: 9999, maxHp: 9999 } });
  const seen = [];
  for (let i = 0; i < 4; i += 1) {
    const intent = engine.getIntent(b, 'e1');
    seen.push(intent.type === 'attack' ? `attack${intent.amount}` : intent.type);
    engine.endTurn(b);
  }
  assert.deepEqual(seen, ['attack12', 'attack12', 'attack24', 'summon']);
});

test('[4-6-5] 보스 소환: 적이 3마리 미만이면 졸개가 빈 자리에 나오고 다음 적 턴부터 행동한다', () => {
  const b = battleWith(['shade_lord', 'shade', 'shade'], { hero: { hp: 9999, maxHp: 9999 } });
  const boss = enemy(b, 0);
  boss.patternIndex = 3; // 소환 차례
  const dead = enemy(b, 1);
  dead.hp = 1;
  engine.useSkill(b, 'fire_basic', dead.id);
  assert.equal(dead.alive, false);
  const events = engine.endTurn(b);
  const summon = first(events, 'summon');
  assert.equal(summon.enemyType, 'shade');
  assert.equal(summon.slot, 1, '빈 자리 중 가장 왼쪽');
  assert.equal(engine.livingEnemies(b).length, 3);
  assert.ok(!of(events, 'enemy_action').some((a) => a.enemy === summon.enemy), '나온 턴에는 행동하지 않는다');
  assert.ok(of(events, 'intent').some((i) => i.enemy === summon.enemy), '다음 행동을 예고한다');
  const next = engine.endTurn(b);
  assert.ok(of(next, 'enemy_action').some((a) => a.enemy === summon.enemy));
});

test('[4-6-5] 보스 소환: 적이 3마리면 아무 일도 없고 패턴은 다음으로 넘어간다', () => {
  const b = battleWith(['shade_lord', 'shade', 'shade'], { hero: { hp: 9999, maxHp: 9999 } });
  enemy(b, 0).patternIndex = 3;
  const events = engine.endTurn(b);
  assert.equal(of(events, 'summon').length, 0);
  assert.equal(of(events, 'summon_failed').length, 1);
  assert.equal(b.enemies.length, 3);
  assert.equal(enemy(b, 0).patternIndex, 0);
});

test('보스는 빙결되지 않고, 대신 다음 공격 1번의 피해가 30% 줄어든다', () => {
  const b = battleWith(['shade_lord'], { hero: { hp: 9999, maxHp: 9999 } });
  const boss = enemy(b);
  engine.useSkill(b, 'water_basic');
  const events = engine.useSkill(b, 'ice_basic'); // 젖음 + 얼음 = 빙결 100% → 보스는 약화
  assert.equal(boss.statuses.freeze, undefined);
  assert.ok(boss.statuses.weaken);
  assert.equal(first(events, 'status').insteadOf, 'freeze');
  const base = enemyDef.shade_lord.pattern[0].damage;
  const reduced = fl(base * rules.statuses.weaken.damageDealtMult);
  assert.equal(engine.getIntent(b, boss.id).amount, reduced, '예고 숫자도 줄어든 값');
  assert.equal(engine.getIntent(b, boss.id).blocked, false);
  const hp = b.hero.hp;
  b.hero.energy = 0;
  engine.endTurn(b);
  assert.equal(b.hero.hp, hp - reduced);
  assert.equal(boss.statuses.weaken, undefined, '한 번 쓰이면 사라진다');
  b.hero.energy = 0;
  engine.endTurn(b);
  assert.equal(b.hero.hp, hp - reduced - base);
});

/* ---------- 승패 ---------- */

test('[15-12] 적을 모두 처치하면 승리로 끝난다(걸린 턴 수 포함)', () => {
  const b = battleWith(['shade']);
  enemy(b).hp = 1;
  const events = engine.useSkill(b, 'fire_basic');
  assert.deepEqual(events.at(-1), { type: 'battle_end', outcome: 'victory', turns: 1 });
  assert.equal(b.outcome, 'victory');
  assert.equal(b.phase, 'ended');
  assert.equal(engine.useSkill(b, 'fire_basic')[0].type, 'rejected');
  assert.equal(engine.endTurn(b)[0].type, 'rejected');
});

test('[15-12] 화상으로 마지막 적이 쓰러져도 승리한다', () => {
  const b = battleWith(['golem_ice']);
  engine.useSkill(b, 'fire_basic');
  enemy(b).hp = 1;
  const events = engine.endTurn(b);
  assert.equal(events.at(-1).outcome, 'victory');
  assert.equal(b.hero.hp, rules.hero.hp);
});

test('[15-13] 주인공 HP가 0이 되면 패배로 끝나고, 남은 적은 행동하지 않는다', () => {
  const b = battleWith(['shade', 'shade'], { hero: { hp: 3 } });
  b.hero.energy = 0;
  const events = engine.endTurn(b);
  assert.equal(b.hero.hp, 0);
  assert.equal(b.outcome, 'defeat');
  assert.equal(events.at(-1).outcome, 'defeat');
  assert.equal(of(events, 'enemy_action').length, 1);
  assert.equal(engine.useSkill(b, 'fire_basic')[0].type, 'rejected');
});

test('[15-14] 스테이지 10 구성은 마왕 + 졸개 2이고, 전멸시키면 승리한다', () => {
  const b = engine.createBattle({ stageId: 10, seed: 1 });
  assert.deepEqual(b.enemies.map((e) => e.type), ['shade_lord', 'shade', 'shade']);
  assert.equal(b.enemies[0].boss, true);
  for (const e of b.enemies) e.hp = 1;
  const events = engine.useSkill(b, 'earth_big');
  assert.equal(events.at(-1).outcome, 'victory');
});

test('이전 전투에서 이어지는 값(HP·최대 에너지·강화)이 전투에 반영된다', () => {
  const b = engine.createBattle({ stageId: 2, seed: 1, hero: { hp: 77, maxHp: 135, maxEnergy: 4, upgrades: { fire: 2 } } });
  assert.equal(b.hero.hp, 77);
  assert.equal(b.hero.maxHp, 135);
  assert.equal(b.hero.energy, 4);
  const dmg = first(engine.useSkill(b, 'fire_basic'), 'damage');
  assert.equal(dmg.amount, fl(skill.fire_basic.damage * 1.4));
  engine.endTurn(b);
  assert.equal(b.hero.energy, 4);
});

/* ---------- 고정 시드 ---------- */

// 간단한 자동 플레이: 유리한 기본 스킬을 에너지가 남는 동안 쓰고 턴을 넘긴다
function autoPlay(stageId, seed, maxTurns = 200) {
  const b = engine.createBattle({ stageId, seed });
  const log = [];
  const basics = data.skills.skills.filter((s) => s.kind === 'basic');
  const rank = { strong: 2, normal: 1, weak: 0 };
  while (!b.outcome && b.turn <= maxTurns) {
    while (!b.outcome && b.hero.energy > 0) {
      const target = engine.defaultTarget(b);
      const best = [...basics].sort((x, y) =>
        rank[engine.affinityOf(b, y.id, target)] - rank[engine.affinityOf(b, x.id, target)] || y.damage - x.damage)[0];
      log.push(...engine.useSkill(b, best.id, target));
    }
    if (!b.outcome) log.push(...engine.endTurn(b));
  }
  return { battle: b, log };
}

test('같은 시드로 두 번 돌리면 결과가 완전히 같다', () => {
  for (const stage of data.stages.stages) {
    const a = autoPlay(stage.id, 12345);
    const b = autoPlay(stage.id, 12345);
    assert.deepEqual(a.log, b.log, `스테이지 ${stage.id}`);
    assert.deepEqual(a.battle, b.battle);
  }
});

test('시드가 다르면 확률 결과가 달라질 수 있다', () => {
  // 확률이 걸린 스킬(번개 화살 감전 30%, 얼음 창 빙결 30%)만 쓰는 고정 순서
  const logs = new Set();
  for (let seed = 1; seed <= 20; seed += 1) {
    const b = engine.createBattle({ stageId: 8, seed });
    const log = [];
    for (let turn = 0; turn < 3 && !b.outcome; turn += 1) {
      log.push(...engine.useSkill(b, 'lightning_basic'), ...engine.useSkill(b, 'ice_basic'), ...engine.useSkill(b, 'lightning_basic'));
      log.push(...engine.endTurn(b));
    }
    logs.add(JSON.stringify(log));
  }
  assert.ok(logs.size > 1);
});

test('스테이지 1~10 자동 플레이가 오류 없이 승패로 끝난다(200턴 안)', () => {
  for (const stage of data.stages.stages) {
    for (let seed = 1; seed <= 20; seed += 1) {
      const { battle } = autoPlay(stage.id, seed);
      assert.ok(battle.outcome === 'victory' || battle.outcome === 'defeat', `스테이지 ${stage.id} 시드 ${seed}`);
      assert.ok(battle.hero.hp >= 0 && battle.hero.hp <= battle.hero.maxHp);
      assert.ok(battle.hero.shield <= rules.hero.shieldCap);
      for (const e of battle.enemies) assert.ok(e.hp >= 0 && e.shield <= rules.enemyShieldCap);
    }
  }
});

test('전투 상태는 JSON으로 저장했다가 되살려도 이어서 진행된다', () => {
  const a = engine.createBattle({ stageId: 7, seed: 99 });
  engine.useSkill(a, 'lightning_basic');
  engine.endTurn(a);
  const b = JSON.parse(JSON.stringify(a));
  const ea = [...engine.useSkill(a, 'ice_big'), ...engine.endTurn(a)];
  const eb = [...engine.useSkill(b, 'ice_big'), ...engine.endTurn(b)];
  assert.deepEqual(ea, eb);
  assert.deepEqual(a, b);
});
