// 재생기: 전투 규칙이 돌려준 결과 목록을 순서대로 화면에 재생한다.
// 결과 한 줄마다 (1) 화면 모델에 값을 옮겨 적고 (2) 번쩍임·숫자를 띄우고 (3) 정해진 시간만큼 기다린다.
// M2에서는 0.3초 번쩍임과 피해 숫자만 있다. 원소별 3D 연출·2배속·건너뛰기는 M3에서 넣는다.

import { applyEvent } from './model.js';

const HERO_ID = 'hero';

// 결과 종류별로 기다리는 시간(초). 전투 숫자가 아니라 화면 표현 값이다
const WAIT = {
  skill: 0.18, damage: 0.3, damage_multi: 0.16, damage_burn: 0.25, death: 0.3, status: 0.15,
  heal: 0.15, shield: 0.15, turn_end: 0.4, enemy_action: 0.22, enemy_skip: 0.45, energy_drain: 0.35,
  summon: 0.4, summon_failed: 0.35, turn_start: 0.4, energy: 0.05, battle_end: 0.4,
};
const FLOAT_TIME = 900; // 떠오르는 글자가 보이는 시간(ms)

// 떠오르는 글자(피해 숫자 등)
function createFloaters(layer) {
  const recent = new Map(); // 같은 대상에 연달아 뜨면 아래로 한 줄씩 밀어 겹치지 않게 한다
  function show(text, at, className, key) {
    const now = performance.now();
    const last = recent.get(key);
    const stack = last && now - last.time < 500 ? last.stack + 1 : 0;
    recent.set(key, { time: now, stack });
    const node = document.createElement('div');
    node.className = `floater ${className}`;
    node.textContent = text;
    node.style.left = `${at.x.toFixed(1)}px`;
    node.style.top = `${at.y.toFixed(1)}px`;
    node.style.setProperty('--stack', String(stack));
    layer.appendChild(node);
    const anim = node.animate(
      [
        { transform: 'translate(-50%, -50%) translateY(calc(var(--stack) * var(--u) * 40)) scale(0.6)', opacity: 0 },
        { transform: 'translate(-50%, -50%) translateY(calc(var(--stack) * var(--u) * 40 - var(--u) * 14)) scale(1.1)', opacity: 1, offset: 0.18 },
        { transform: 'translate(-50%, -50%) translateY(calc(var(--stack) * var(--u) * 40 - var(--u) * 46)) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%, -50%) translateY(calc(var(--stack) * var(--u) * 40 - var(--u) * 70)) scale(1)', opacity: 0 },
      ],
      { duration: FLOAT_TIME, easing: 'ease-out' }
    );
    anim.onfinish = () => node.remove();
  }
  return { show };
}

// getModel: 지금 화면 모델을 돌려주는 함수(전투가 바뀌면 모델도 바뀌므로 함수로 받는다)
export function createTimeline({ getModel, data, actors, hud, floaterLayer, banner }) {
  const enemyDefs = data.enemies.enemies;
  const skillsById = new Map(data.skills.skills.map((s) => [s.id, s]));
  const statusNames = Object.fromEntries(
    Object.entries(data.rules.statuses).filter(([, v]) => v && v.name).map(([id, v]) => [id, v.name])
  );
  const floaters = createFloaters(floaterLayer);

  let job = null; // { events, index, wait, resolve }
  let speed = 1;
  let lastSkill = null;
  let bannerTimer = 0;

  // 글자는 몸 가운데에서 뜬다(머리 위에는 이름표가 있어서 가리지 않게)
  function say(target, text, className) {
    floaters.show(text, actors.point(target, 'body'), className, target);
  }

  function showBanner(text) {
    banner.textContent = text;
    banner.classList.add('on');
    bannerTimer = 0.7;
  }

  // 결과 한 줄을 재생하고 기다릴 시간(초)을 돌려준다
  function step(ev) {
    const vm = getModel();
    applyEvent(vm, ev, enemyDefs);
    let wait = 0;

    switch (ev.type) {
      case 'skill':
        lastSkill = skillsById.get(ev.skill);
        actors.pulse(HERO_ID);
        hud.flashSkill(ev.skill);
        wait = WAIT.skill;
        break;
      case 'combo':
        say(ev.target, ev.damageMult > 1 ? `조합 ×${ev.damageMult}` : '조합!', 'combo');
        break;
      case 'damage': {
        actors.flash(ev.target);
        const big = ev.cause === 'skill' && lastSkill && lastSkill.kind === 'big';
        const classes = ['dmg'];
        if (big) classes.push('big');
        if (ev.target === HERO_ID) classes.push('to-hero');
        if (ev.amount > 0 && ev.hpLost === 0) classes.push('blocked');
        if (ev.cause === 'burn') classes.push('burn');
        say(ev.target, String(ev.amount), classes.join(' '));
        if (ev.affinity === 'strong') say(ev.target, '유리', 'aff strong');
        if (ev.affinity === 'weak') say(ev.target, '불리', 'aff weak');
        if (ev.cause === 'burn') wait = WAIT.damage_burn;
        else wait = big || ev.hits > 1 ? WAIT.damage_multi : WAIT.damage;
        break;
      }
      case 'death':
        actors.die(ev.target);
        wait = WAIT.death;
        break;
      case 'status':
        say(ev.target, statusNames[ev.status] || ev.status, `status st-${ev.status}`);
        wait = WAIT.status;
        break;
      case 'heal':
        if (ev.amount > 0) say(ev.target, `+${ev.amount}`, 'heal');
        wait = WAIT.heal;
        break;
      case 'shield':
        if (ev.amount > 0) say(ev.target, `보호막 +${ev.amount}`, 'shield');
        wait = WAIT.shield;
        break;
      case 'turn_end':
        showBanner('적 턴');
        wait = WAIT.turn_end;
        break;
      case 'enemy_action':
        if (ev.skipped) {
          say(ev.enemy, '빙결! 행동 못 함', 'status st-freeze');
          wait = WAIT.enemy_skip;
        } else {
          if (ev.action === 'attack') actors.lunge(ev.enemy);
          else actors.pulse(ev.enemy);
          if (ev.action === 'charge') say(ev.enemy, '힘 모으기', 'status');
          wait = WAIT.enemy_action;
        }
        break;
      case 'energy_drain':
        say(HERO_ID, `다음 턴 에너지 −${ev.amount}`, 'status st-drain');
        wait = WAIT.energy_drain;
        break;
      case 'summon':
        actors.spawn(vm.enemies.find((e) => e.id === ev.enemy));
        say(ev.source, '소환', 'status');
        wait = WAIT.summon;
        break;
      case 'summon_failed':
        say(ev.source, '소환 실패', 'status');
        wait = WAIT.summon_failed;
        break;
      case 'turn_start':
        showBanner(`${ev.turn}턴`);
        wait = WAIT.turn_start;
        break;
      case 'energy':
        wait = WAIT.energy;
        break;
      case 'battle_end':
        wait = WAIT.battle_end;
        break;
      default:
        break;
    }

    actors.sync(vm);
    hud.showHero(vm.hero, vm.turn);
    return wait;
  }

  // 결과 목록을 재생한다. 끝나면 풀리는 Promise를 돌려준다
  function play(events) {
    return new Promise((resolve) => {
      job = { events, index: 0, wait: 0, resolve };
    });
  }

  // 매 프레임 부른다(dt: 초)
  function update(dt) {
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.remove('on');
    }
    if (!job) return;
    job.wait -= dt * speed;
    while (job && job.wait <= 0) {
      if (job.index >= job.events.length) {
        const done = job.resolve;
        job = null;
        done();
        return;
      }
      job.wait += step(job.events[job.index]);
      job.index += 1;
    }
  }

  return {
    play, update, showBanner,
    get playing() { return job !== null; },
    setSpeed(value) { speed = value; },
  };
}
