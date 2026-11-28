// 전투 규칙(설계서 4~6장).
// - 화면·시계·브라우저 기능을 쓰지 않는다. 확률은 고정 시드 난수만 쓴다.
// - 숫자는 전부 data/*.json에서 받는다(createEngine의 data).
// - 각 함수는 전투 상태(battle)를 바꾸고, 일어난 일을 순서대로 담은 "결과 목록"을 돌려준다.
//   화면은 이 목록을 재생만 한다.
//
// 결과 한 줄의 type
//   skill        스킬을 썼다            { source, skill, element, kind, targets, cost, energyAfter }
//   combo        조합이 터졌다          { target, combo, status, element, damageMult }
//   damage       피해                   { source, target, amount, absorbed, hpLost, hpAfter, shieldAfter, cause, mult? }
//   death        쓰러짐                 { target }
//   status       상태가 걸림/갱신됨     { target, status, turns, source, insteadOf? }
//   status_end   상태가 사라짐          { target, status, reason }
//   heal         회복                   { target, amount, hpAfter }
//   shield       보호막 얻음            { target, amount, shieldAfter, cause }
//   rejected     쓸 수 없어서 무시됨    { reason, skill? }
//   turn_end     플레이어 턴 종료       { turn, energyLeft }
//   enemy_action 적 행동                { enemy, action, skipped? }
//   energy_drain 에너지 방해            { source, amount, penalty }
//   summon       소환                   { source, enemy, enemyType, slot } / summon_failed { source }
//   turn_start   플레이어 턴 시작       { turn }
//   energy       에너지 회복            { value, max, penalty }
//   intent       적의 다음 행동 예고    { enemy, action }
//   battle_end   승패                   { outcome, turns }

import { seedToState, nextRandom } from './rng.js';
import { currentAction, advancePattern, buildIntent } from './ai.js';

export const HERO_ID = 'hero';

// 1.2배 같은 배수는 계산 결과가 11.999…처럼 나올 수 있어서, 아주 작은 값을 더한 뒤 내린다.
const EPSILON = 1e-9;
function floorSafe(x) {
  return Math.floor(x + EPSILON);
}

export function createEngine(data) {
  const rules = data.rules;
  const skillList = data.skills.skills;
  const skillsById = new Map(skillList.map((s) => [s.id, s]));
  const enemyDefs = data.enemies.enemies;
  const stagesById = new Map(data.stages.stages.map((s) => [s.id, s]));
  const upgradeStep = data.rewards.skillUpgrade.damagePerStack;

  /* ---------- 만들기 ---------- */

  function makeEnemy(battle, type, slot) {
    const def = enemyDefs[type];
    if (!def) throw new Error(`없는 적 종류: ${type}`);
    battle.enemyCount += 1;
    return {
      id: `e${battle.enemyCount}`,
      type,
      name: def.name,
      element: def.element,
      boss: Boolean(def.boss),
      hp: def.hp,
      maxHp: def.hp,
      shield: 0,
      statuses: {},
      patternIndex: 0,
      slot,
      alive: true,
    };
  }

  // stageId(1~10) 또는 enemies(적 종류 목록) 중 하나로 전투를 만든다.
  // hero에는 이전 전투에서 이어지는 값(hp, maxHp, maxEnergy, shield, upgrades)을 넣을 수 있다.
  function createBattle({ stageId = null, enemies = null, hero = {}, seed = 1 } = {}) {
    let types = enemies;
    if (!types) {
      const stage = stagesById.get(stageId);
      if (!stage) throw new Error(`없는 스테이지: ${stageId}`);
      types = stage.enemies;
    }
    if (types.length < 1 || types.length > rules.maxEnemies) {
      throw new Error(`적은 1~${rules.maxEnemies}마리여야 한다`);
    }
    const maxHp = hero.maxHp ?? rules.hero.hp;
    const maxEnergy = hero.maxEnergy ?? rules.hero.energy;
    const battle = {
      stageId,
      seed,
      rng: seedToState(seed),
      turn: 1,
      phase: 'player', // player → enemy → turn_start → player … / ended
      outcome: null, // 'victory' | 'defeat'
      enemyCount: 0,
      hero: {
        id: HERO_ID,
        element: rules.hero.element,
        hp: Math.min(hero.hp ?? maxHp, maxHp),
        maxHp,
        shield: Math.min(hero.shield ?? 0, rules.hero.shieldCap),
        energy: maxEnergy,
        maxEnergy,
        energyPenalty: 0,
        statuses: {},
        upgrades: { ...(hero.upgrades || {}) }, // 원소별 강화 횟수
        cooldowns: {}, // 스킬 id → 다시 쓸 수 있는 턴 번호
      },
      enemies: [],
    };
    types.forEach((type, slot) => battle.enemies.push(makeEnemy(battle, type, slot)));
    return battle;
  }

  /* ---------- 조회 ---------- */

  function livingEnemies(battle) {
    return battle.enemies.filter((e) => e.alive).sort((a, b) => a.slot - b.slot);
  }

  function findUnit(battle, id) {
    if (id === HERO_ID) return battle.hero;
    return battle.enemies.find((e) => e.id === id) || null;
  }

  // 기본 대상: 맨 앞(가장 왼쪽) 생존 적
  function defaultTarget(battle) {
    const alive = livingEnemies(battle);
    return alive.length ? alive[0].id : null;
  }

  function affinityKind(attackElement, targetElement) {
    const beats = rules.affinity.beats;
    if (beats[attackElement] === targetElement) return 'strong';
    if (beats[targetElement] === attackElement) return 'weak';
    return 'normal';
  }

  // 스킬 버튼의 ▲▼ 표시에 쓴다: 'strong' | 'weak' | 'normal'
  function affinityOf(battle, skillId, enemyId) {
    const skill = skillsById.get(skillId);
    const enemy = findUnit(battle, enemyId);
    if (!skill || !enemy) return 'normal';
    return affinityKind(skill.element, enemy.element);
  }

  // 몇 번의 턴 시작 뒤에 다시 쓸 수 있는가(0이면 지금 쓸 수 있다)
  function cooldownLeft(battle, skillId) {
    const readyTurn = battle.hero.cooldowns[skillId] || 0;
    return Math.max(0, readyTurn - battle.turn);
  }

  function canUseSkill(battle, skillId) {
    const skill = skillsById.get(skillId);
    if (!skill) return { ok: false, reason: 'unknown_skill' };
    if (battle.phase !== 'player') return { ok: false, reason: 'not_player_turn' };
    if (cooldownLeft(battle, skillId) > 0) return { ok: false, reason: 'cooldown' };
    if (battle.hero.energy < skill.cost) return { ok: false, reason: 'energy' };
    return { ok: true, reason: null };
  }

  function attackMultOf(unit) {
    return unit.statuses.weaken ? rules.statuses.weaken.damageDealtMult : 1;
  }

  function takenMultOf(unit) {
    return unit.statuses.shock ? rules.statuses.shock.damageTakenMult : 1;
  }

  function getIntent(battle, enemyId) {
    const enemy = findUnit(battle, enemyId);
    if (!enemy || !enemy.alive) return null;
    return buildIntent(enemy, enemyDefs[enemy.type], attackMultOf(enemy), floorSafe);
  }

  /* ---------- 공통 처리 ---------- */

  function shieldCapOf(unit) {
    return unit.id === HERO_ID ? rules.hero.shieldCap : rules.enemyShieldCap;
  }

  function gainShield(events, unit, amount, cause) {
    const before = unit.shield;
    unit.shield = Math.min(shieldCapOf(unit), unit.shield + amount);
    events.push({ type: 'shield', target: unit.id, amount: unit.shield - before, shieldAfter: unit.shield, cause });
  }

  // 보호막이 먼저 깎이고 남은 피해가 HP에 들어간다.
  function dealDamage(events, target, amount, info) {
    const absorbed = Math.min(target.shield, amount);
    target.shield -= absorbed;
    const hpLost = Math.min(target.hp, amount - absorbed);
    target.hp -= hpLost;
    events.push({
      type: 'damage', ...info, target: target.id, amount, absorbed, hpLost,
      hpAfter: target.hp, shieldAfter: target.shield,
    });
    if (target.hp <= 0) {
      if (target.id !== HERO_ID) {
        target.alive = false;
        target.statuses = {};
        target.shield = 0;
      }
      events.push({ type: 'death', target: target.id });
    }
  }

  function isDown(unit) {
    return unit.hp <= 0;
  }

  // 같은 상태는 중첩되지 않고 남은 턴만 갱신된다.
  function setStatus(events, target, statusId, params, source, extra = {}) {
    const status = { turns: params.turns ?? null }; // turns가 null이면 쓰일 때까지 남는다(약화)
    if (params.damage != null) status.damage = params.damage;
    target.statuses[statusId] = status;
    events.push({ type: 'status', target: target.id, status: statusId, turns: status.turns, source, ...extra });
  }

  function removeStatus(events, target, statusId, reason) {
    if (!target.statuses[statusId]) return;
    delete target.statuses[statusId];
    events.push({ type: 'status_end', target: target.id, status: statusId, reason });
  }

  // 승패 판정. 끝났으면 battle_end를 한 번만 남긴다.
  function checkOutcome(battle, events) {
    if (battle.outcome) return true;
    if (isDown(battle.hero)) battle.outcome = 'defeat';
    else if (livingEnemies(battle).length === 0) battle.outcome = 'victory';
    if (!battle.outcome) return false;
    battle.phase = 'ended';
    events.push({ type: 'battle_end', outcome: battle.outcome, turns: battle.turn });
    return true;
  }

  function intentSnapshot(battle) {
    const map = {};
    for (const e of livingEnemies(battle)) map[e.id] = JSON.stringify(getIntent(battle, e.id));
    return map;
  }

  function pushIntents(battle, events, before = null) {
    for (const e of livingEnemies(battle)) {
      const intent = getIntent(battle, e.id);
      if (before && before[e.id] === JSON.stringify(intent)) continue;
      events.push({ type: 'intent', enemy: e.id, action: intent });
    }
  }

  /* ---------- 스킬 사용 ---------- */

  function hitWithSkill(battle, events, skill, target) {
    const hero = battle.hero;
    const affinity = affinityKind(skill.element, target.element);
    const mult = {
      affinity: rules.affinity[affinity],
      combo: 1,
      shock: takenMultOf(target),
      upgrade: 1 + upgradeStep * (hero.upgrades[skill.element] || 0),
    };

    // 조합(원소 반응): 대상의 상태와 맞는 원소가 만나면 터진다
    const consumed = [];
    let guaranteed = null;
    for (const combo of rules.combos) {
      if (combo.element !== skill.element || !target.statuses[combo.status]) continue;
      mult.combo *= combo.damageMult ?? 1;
      if (combo.guaranteeStatus) guaranteed = combo.guaranteeStatus;
      if (combo.removeStatus) consumed.push(combo.status);
      events.push({
        type: 'combo', target: target.id, combo: combo.id, status: combo.status,
        element: skill.element, damageMult: combo.damageMult ?? 1,
      });
    }

    const amount = floorSafe(skill.damage * mult.affinity * mult.combo * mult.shock * mult.upgrade);
    dealDamage(events, target, amount, {
      source: HERO_ID, cause: 'skill', skill: skill.id, element: skill.element,
      base: skill.damage, mult, affinity,
    });
    if (isDown(target)) return;

    for (const statusId of consumed) removeStatus(events, target, statusId, 'combo');

    // 피해를 준 뒤, 살아 있으면 상태를 건다
    const st = skill.status;
    if (!st) return;
    const chance = guaranteed === st.id ? 1 : st.chance;
    const applied = chance >= 1 || (chance > 0 && nextRandom(battle) < chance);
    if (!applied) return;
    const replacement = (enemyDefs[target.type].immune || {})[st.id];
    if (replacement) {
      // 면역(보스의 빙결): 대신 다른 상태가 걸린다
      setStatus(events, target, replacement, { turns: null }, HERO_ID, { insteadOf: st.id });
    } else {
      setStatus(events, target, st.id, st, HERO_ID);
    }
  }

  function useSkill(battle, skillId, targetId = null) {
    const check = canUseSkill(battle, skillId);
    if (!check.ok) return [{ type: 'rejected', reason: check.reason, skill: skillId }];
    const skill = skillsById.get(skillId);
    const hero = battle.hero;

    let targets;
    if (skill.target === 'all') {
      targets = livingEnemies(battle);
    } else {
      const target = findUnit(battle, targetId ?? defaultTarget(battle));
      if (!target || target.id === HERO_ID || !target.alive) {
        return [{ type: 'rejected', reason: 'bad_target', skill: skillId }];
      }
      targets = [target];
    }

    const events = [];
    const intentsBefore = intentSnapshot(battle);
    hero.energy -= skill.cost;
    if (skill.cooldown > 0) hero.cooldowns[skill.id] = battle.turn + skill.cooldown + 1;
    events.push({
      type: 'skill', source: HERO_ID, skill: skill.id, element: skill.element, kind: skill.kind,
      targets: targets.map((t) => t.id), cost: skill.cost, energyAfter: hero.energy,
    });

    for (const target of targets) hitWithSkill(battle, events, skill, target);

    // 자신에게 들어오는 회복·보호막은 맞은 적 수와 관계없이 한 번
    if (skill.heal) {
      const before = hero.hp;
      hero.hp = Math.min(hero.maxHp, hero.hp + skill.heal);
      events.push({ type: 'heal', target: HERO_ID, amount: hero.hp - before, hpAfter: hero.hp });
    }
    if (skill.shield) gainShield(events, hero, skill.shield, 'skill');

    if (!checkOutcome(battle, events)) pushIntents(battle, events, intentsBefore);
    return events;
  }

  /* ---------- 턴 종료 → 적 턴 → 다음 턴 시작 ---------- */

  // 턴 종료: 남은 에너지 1당 보호막을 얻는다.
  function endPlayerTurn(battle) {
    if (battle.phase !== 'player') return [{ type: 'rejected', reason: 'not_player_turn' }];
    const events = [];
    const hero = battle.hero;
    events.push({ type: 'turn_end', turn: battle.turn, energyLeft: hero.energy });
    if (hero.energy > 0) gainShield(events, hero, hero.energy * rules.shieldPerEnergy, 'end_turn');
    hero.energy = 0;
    battle.phase = 'enemy';
    return events;
  }

  function summon(battle, events, source, type) {
    const alive = livingEnemies(battle);
    if (alive.length >= rules.maxEnemies) {
      events.push({ type: 'summon_failed', source: source.id });
      return;
    }
    const used = new Set(alive.map((e) => e.slot));
    let slot = 0;
    while (used.has(slot)) slot += 1;
    const enemy = makeEnemy(battle, type, slot);
    battle.enemies.push(enemy);
    events.push({ type: 'summon', source: source.id, enemy: enemy.id, enemyType: type, slot });
  }

  function actEnemy(battle, events, enemy) {
    const def = enemyDefs[enemy.type];
    const hero = battle.hero;
    if (enemy.statuses.freeze) {
      // 빙결: 이번 행동을 건너뛰고 패턴 순서는 그대로 둔다
      events.push({ type: 'enemy_action', enemy: enemy.id, action: currentAction(enemy, def).type, skipped: 'freeze' });
      return;
    }
    const action = currentAction(enemy, def);
    events.push({ type: 'enemy_action', enemy: enemy.id, action: action.type });

    if (action.type === 'attack') {
      const amount = floorSafe(action.damage * attackMultOf(enemy) * takenMultOf(hero));
      const hits = action.hits || 1;
      for (let hit = 1; hit <= hits && !isDown(hero); hit += 1) {
        dealDamage(events, hero, amount, { source: enemy.id, cause: 'attack', base: action.damage, hit, hits });
      }
      removeStatus(events, enemy, 'weaken', 'used');
    } else if (action.type === 'defend') {
      gainShield(events, enemy, action.shield, 'defend');
    } else if (action.type === 'burn') {
      setStatus(events, hero, 'burn', action, enemy.id);
    } else if (action.type === 'drain') {
      hero.energyPenalty += action.energy;
      events.push({ type: 'energy_drain', source: enemy.id, amount: action.energy, penalty: hero.energyPenalty });
    } else if (action.type === 'summon') {
      summon(battle, events, enemy, action.enemy);
    }
    // charge(힘 모으기)는 아무 일도 하지 않는다
    advancePattern(enemy, def);
  }

  // 적 턴: 살아 있는 적이 왼쪽부터 예고한 행동을 한다.
  function enemyTurn(battle) {
    if (battle.phase !== 'enemy') return [{ type: 'rejected', reason: 'not_enemy_turn' }];
    const events = [];
    // 이번 턴에 소환된 적은 다음 적 턴부터 움직이므로, 시작할 때의 목록만 돈다
    for (const enemy of livingEnemies(battle)) {
      actEnemy(battle, events, enemy);
      if (checkOutcome(battle, events)) return events;
    }
    battle.phase = 'turn_start';
    return events;
  }

  // 플레이어 턴 시작: 지속 피해 → 상태 남은 턴 −1 → 에너지 회복 → 적의 다음 행동 예고
  function startPlayerTurn(battle) {
    if (battle.phase !== 'turn_start') return [{ type: 'rejected', reason: 'not_turn_start' }];
    const events = [];
    const hero = battle.hero;
    battle.turn += 1;
    events.push({ type: 'turn_start', turn: battle.turn });

    const units = [hero, ...livingEnemies(battle)];
    for (const unit of units) {
      const burn = unit.statuses.burn;
      if (burn) dealDamage(events, unit, burn.damage, { source: null, cause: 'burn', base: burn.damage });
    }
    if (checkOutcome(battle, events)) return events;

    for (const unit of units) {
      if (isDown(unit)) continue;
      for (const statusId of Object.keys(unit.statuses)) {
        const status = unit.statuses[statusId];
        if (status.turns == null) continue;
        status.turns -= 1;
        if (status.turns <= 0) removeStatus(events, unit, statusId, 'expired');
      }
    }

    const penalty = hero.energyPenalty;
    hero.energy = Math.max(0, hero.maxEnergy - penalty);
    hero.energyPenalty = 0;
    events.push({ type: 'energy', value: hero.energy, max: hero.maxEnergy, penalty });

    battle.phase = 'player';
    pushIntents(battle, events);
    return events;
  }

  // 화면에서 쓰는 한 번짜리 호출: 턴 종료 → 적 턴 → 다음 플레이어 턴 시작
  function endTurn(battle) {
    const events = endPlayerTurn(battle);
    if (battle.phase !== 'enemy') return events;
    events.push(...enemyTurn(battle));
    if (battle.phase !== 'turn_start') return events;
    events.push(...startPlayerTurn(battle));
    return events;
  }

  return {
    skills: skillList,
    createBattle,
    useSkill,
    endTurn,
    endPlayerTurn,
    enemyTurn,
    startPlayerTurn,
    canUseSkill,
    cooldownLeft,
    defaultTarget,
    livingEnemies,
    affinityOf,
    getIntent,
  };
}
