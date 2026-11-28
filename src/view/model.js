// 화면이 보여주는 값(화면 모델).
// 전투 규칙의 상태를 직접 보지 않고, "시작할 때의 복사본 + 결과 목록"만으로 만든다.
// 결과 한 줄을 재생할 때마다 applyEvent로 값을 옮겨 적으므로, HP 막대는 맞는 순간에 줄어든다.
// (DOM·three.js를 쓰지 않아 Node 테스트로 규칙 상태와 어긋나지 않는지 확인할 수 있다.)

const HERO_ID = 'hero';

export function createViewModel(snapshot) {
  return JSON.parse(JSON.stringify(snapshot));
}

export function findUnit(vm, id) {
  if (id === HERO_ID) return vm.hero;
  return vm.enemies.find((e) => e.id === id) || null;
}

function tickStatuses(unit) {
  for (const status of Object.values(unit.statuses)) {
    if (status.turns != null) status.turns -= 1;
  }
}

export function applyEvent(vm, ev, enemyDefs) {
  const hero = vm.hero;
  switch (ev.type) {
    case 'skill':
      hero.energy = ev.energyAfter;
      break;
    case 'damage': {
      const unit = findUnit(vm, ev.target);
      unit.hp = ev.hpAfter;
      unit.shield = ev.shieldAfter;
      break;
    }
    case 'death': {
      const unit = findUnit(vm, ev.target);
      if (unit !== hero) {
        unit.alive = false;
        unit.statuses = {};
        unit.shield = 0;
        unit.intent = null;
      }
      break;
    }
    case 'status':
      findUnit(vm, ev.target).statuses[ev.status] = { turns: ev.turns };
      break;
    case 'status_end':
      delete findUnit(vm, ev.target).statuses[ev.status];
      break;
    case 'heal':
      findUnit(vm, ev.target).hp = ev.hpAfter;
      break;
    case 'shield':
      findUnit(vm, ev.target).shield = ev.shieldAfter;
      break;
    case 'turn_end':
      hero.energy = 0;
      break;
    case 'energy_drain':
      hero.energyPenalty = ev.penalty;
      break;
    case 'summon': {
      const def = enemyDefs[ev.enemyType];
      vm.enemies.push({
        id: ev.enemy, type: ev.enemyType, name: def.name, element: def.element, boss: Boolean(def.boss),
        hp: def.hp, maxHp: def.hp, shield: 0, statuses: {}, slot: ev.slot, alive: true, intent: null,
      });
      break;
    }
    case 'turn_start':
      vm.turn = ev.turn;
      break;
    case 'energy':
      // 규칙은 "지속 피해 → 상태 남은 턴 −1 → 에너지 회복" 순서로 처리하고,
      // 남은 턴이 0이 된 상태만 status_end로 알린다. 그래서 에너지 회복을 받는 시점에
      // 아직 남아 있는 상태의 턴을 1씩 줄이면 규칙과 같아진다(tests/view-model.test.mjs가 지킨다).
      tickStatuses(hero);
      for (const e of vm.enemies) if (e.alive) tickStatuses(e);
      hero.energy = ev.value;
      hero.energyPenalty = 0;
      hero.energyDrained = ev.penalty; // 이번 턴에 방해로 줄어든 에너지(화면 표시용, 규칙 상태에는 없다)
      break;
    case 'intent': {
      const unit = findUnit(vm, ev.enemy);
      if (unit) unit.intent = ev.action;
      break;
    }
    case 'battle_end':
      vm.outcome = ev.outcome;
      break;
    default:
      break; // combo, enemy_action, summon_failed, rejected: 값이 바뀌지 않는다
  }
}

function statusText(statuses) {
  return Object.keys(statuses).sort().map((id) => `${id}:${statuses[id].turns}`).join(',');
}

// 화면 모델과 규칙 상태의 복사본이 다른 곳을 문장 목록으로 돌려준다(같으면 빈 목록).
export function diffModel(vm, snapshot) {
  const out = [];
  const check = (label, a, b) => {
    if (a !== b) out.push(`${label}: 화면 ${a} / 규칙 ${b}`);
  };
  check('turn', vm.turn, snapshot.turn);
  check('outcome', vm.outcome ?? null, snapshot.outcome ?? null);
  for (const key of ['hp', 'maxHp', 'shield', 'energy', 'maxEnergy', 'energyPenalty']) {
    check(`hero.${key}`, vm.hero[key], snapshot.hero[key]);
  }
  check('hero.statuses', statusText(vm.hero.statuses), statusText(snapshot.hero.statuses));
  check('enemies.length', vm.enemies.length, snapshot.enemies.length);
  for (const real of snapshot.enemies) {
    const shown = findUnit(vm, real.id);
    if (!shown) {
      out.push(`${real.id}: 화면에 없음`);
      continue;
    }
    for (const key of ['type', 'slot', 'alive', 'hp', 'maxHp', 'shield']) {
      check(`${real.id}.${key}`, shown[key], real[key]);
    }
    check(`${real.id}.statuses`, statusText(shown.statuses), statusText(real.statuses));
    // 전투가 끝나면 다음 행동을 새로 예고하지 않으므로 예고는 비교하지 않는다
    if (!snapshot.outcome) {
      check(`${real.id}.intent`, JSON.stringify(shown.intent ?? null), JSON.stringify(real.intent ?? null));
    }
  }
  return out;
}
