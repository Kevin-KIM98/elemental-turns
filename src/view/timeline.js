// 재생기: 전투 규칙이 돌려준 결과 목록을 연출 단위로 묶어(src/view/cues.js) 순서대로 재생한다.
// 연출 하나가 시작되면 원소 연출을 띄우고, 연출 시간표가 정한 시각마다 결과를 한 줄씩
// (1) 화면 모델에 옮겨 적고 (2) 번쩍임·숫자를 띄운다.
// - 2배속: 연출 시계가 두 배로 흐른다.
// - 건너뛰기: 지금 재생 중인 연출 하나를 끝낸다. 남은 결과는 즉시 적용된다.
// 전투 결과는 재생 전에 이미 계산돼 있으므로, 2배속·건너뛰기는 보여주는 속도만 바꾼다.

import { applyEvent } from './model.js';
import { buildCues } from './cues.js';
import { playSkillFx, playDeathFx, playFreezeFx } from './fx/index.js';

const HERO_ID = 'hero';
const FLOAT_TIME = 900; // 떠오르는 글자가 보이는 시간(ms, 1배속 기준)

// 도형 번쩍임 세기: 원소 연출이 함께 나올 때는 낮춰서 연출이 가려지지 않게 한다
const FLASH = { skill: 0.22, attack: 0.6, burn: 0.4 };

// 떠오르는 글자(피해 숫자 등)
function createFloaters(layer) {
  const recent = new Map(); // 같은 대상에 연달아 뜨면 아래로 한 줄씩 밀어 겹치지 않게 한다
  function show(text, at, className, key, speed) {
    const now = performance.now();
    const last = recent.get(key);
    const stack = last && now - last.time < 500 / speed ? last.stack + 1 : 0;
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
    anim.playbackRate = speed;
    anim.onfinish = () => node.remove();
  }
  return { show };
}

// getModel: 지금 화면 모델을 돌려주는 함수(전투가 바뀌면 모델도 바뀌므로 함수로 받는다)
// kit: 원소 연출 도구 묶음(src/view/fx/common.js)
export function createTimeline({ getModel, data, actors, hud, floaterLayer, banner, kit }) {
  const enemyDefs = data.enemies.enemies;
  const skillsById = new Map(data.skills.skills.map((s) => [s.id, s]));
  const statusNames = Object.fromEntries(
    Object.entries(data.rules.statuses).filter(([, v]) => v && v.name).map(([id, v]) => [id, v.name])
  );
  const floaters = createFloaters(floaterLayer);

  let queue = []; // 재생을 기다리는 연출
  let cue = null; // 지금 재생 중인 연출: { def, t, index, owners }
  let done = null; // 다 재생되면 부를 함수
  let speed = 1;
  let bannerTimer = 0;
  let fxSeed = 1; // 연출 모양을 정하는 시드(화면 표현용, 전투 결과와 무관)
  let played = 0; // 지금까지 재생한 연출 수(검수용)
  let skipped = 0;
  let lastCue = null; // 마지막으로 끝난 연출의 종류와 실제 길이(연출 시계 기준, 검수용)

  function say(target, text, className) {
    floaters.show(text, actors.point(target, 'body'), className, target, speed);
  }

  function showBanner(text) {
    banner.textContent = text;
    banner.classList.add('on');
    bannerTimer = 0.7;
  }

  // 얼음 결정은 빙결 상태의 모습이다(설계서 10장). 빙결이 걸리면 그 적의 결정을 남긴다.
  // 큰 기술이 세운 결정이 있으면 그것을 남기고, 없으면(얼음 창) 새로 세운다.
  // 건너뛰기 중에도 똑같이 해서 "결정이 보이면 얼어 있다"가 늘 맞게 한다
  function freezeOn(id, quiet) {
    if (kit.hasSpikes('ice', id)) {
      kit.holdSpikes('ice', id);
      return;
    }
    playFreezeFx(kit, { spot: actors.spot(id), id, seed: fxSeed, instant: quiet });
    fxSeed += 1;
  }

  // 결과 한 줄을 화면에 적용한다. quiet=true(건너뛰기)면 값만 옮기고 글자·번쩍임은 생략한다
  // (얼음 결정처럼 상태를 나타내는 것은 건너뛰기 중에도 맞춰 준다)
  function applyStep(ev, quiet) {
    const vm = getModel();
    applyEvent(vm, ev, enemyDefs);

    switch (ev.type) {
      case 'skill':
        if (!quiet) {
          actors.pulse(HERO_ID);
          hud.flashSkill(ev.skill);
        }
        break;
      case 'combo':
        if (!quiet) say(ev.target, ev.damageMult > 1 ? `조합 ×${ev.damageMult}` : '조합!', 'combo');
        break;
      case 'damage': {
        if (quiet) break;
        actors.flash(ev.target, FLASH[ev.cause] ?? 1);
        const classes = ['dmg'];
        if (ev.cause === 'skill' && cue && cue.def.big) classes.push('big');
        if (ev.target === HERO_ID) classes.push('to-hero');
        if (ev.amount > 0 && ev.hpLost === 0) classes.push('blocked');
        if (ev.cause === 'burn') classes.push('burn');
        say(ev.target, String(ev.amount), classes.join(' '));
        if (ev.affinity === 'strong') say(ev.target, '유리', 'aff strong');
        if (ev.affinity === 'weak') say(ev.target, '불리', 'aff weak');
        if (ev.cause === 'attack') kit.shake(0, { t0: kit.now, amp: 0.1, decay: 9 }); // 주인공이 맞으면 약하게 흔들린다
        break;
      }
      case 'death':
        if (ev.target !== HERO_ID) {
          kit.releaseSpikes('ice', ev.target); // 얼어 있던 적이 쓰러지면 결정도 부서진다
          if (!quiet) {
            const fx = playDeathFx(kit, { spot: actors.spot(ev.target), color: actors.colorOf(ev.target), seed: fxSeed });
            fxSeed += 1;
            if (cue) cue.owners.push(fx.owner);
          }
          actors.die(ev.target, quiet);
        }
        break;
      case 'status':
        if (ev.status === 'freeze') freezeOn(ev.target, quiet);
        if (!quiet) say(ev.target, statusNames[ev.status] || ev.status, `status st-${ev.status}`);
        break;
      case 'status_end':
        // 빙결이 풀리면(다음 턴 시작·땅 조합) 결정을 부순다
        if (ev.status === 'freeze') kit.releaseSpikes('ice', ev.target);
        break;
      case 'heal':
        if (!quiet && ev.amount > 0) say(ev.target, `+${ev.amount}`, 'heal');
        break;
      case 'shield':
        if (!quiet && ev.amount > 0) say(ev.target, `보호막 +${ev.amount}`, 'shield');
        break;
      case 'turn_end':
        showBanner('적 턴');
        break;
      case 'enemy_action':
        if (quiet) break;
        if (ev.skipped) say(ev.enemy, '빙결! 행동 못 함', 'status st-freeze');
        else if (ev.action === 'attack') actors.lunge(ev.enemy);
        else {
          actors.pulse(ev.enemy);
          if (ev.action === 'charge') say(ev.enemy, '힘 모으기', 'status');
        }
        break;
      case 'energy_drain':
        if (!quiet) say(HERO_ID, `다음 턴 에너지 −${ev.amount}`, 'status st-drain');
        break;
      case 'summon':
        actors.spawn(vm.enemies.find((e) => e.id === ev.enemy));
        if (!quiet) say(ev.source, '소환', 'status');
        break;
      case 'summon_failed':
        if (!quiet) say(ev.source, '소환 실패', 'status');
        break;
      case 'turn_start':
        showBanner(`${ev.turn}턴`);
        break;
      default:
        break;
    }

    actors.sync(vm);
    hud.showHero(vm.hero);
  }

  function runSteps() {
    while (cue.index < cue.def.steps.length && cue.def.steps[cue.index].at <= cue.t + 1e-9) {
      applyStep(cue.def.steps[cue.index].event, false);
      cue.index += 1;
    }
  }

  function startNext() {
    const def = queue.shift();
    cue = { def, t: 0, index: 0, owners: [], startedAt: kit.now };
    played += 1;
    if (def.kind === 'skill') {
      const fx = playSkillFx(kit, {
        element: def.element, big: def.big, hand: actors.handSpot(),
        targets: def.targets.map((id) => ({ ...actors.spot(id), id })), seed: fxSeed,
      });
      fxSeed += 1;
      cue.owners.push(fx.owner);
    }
    runSteps();
  }

  function endCue() {
    lastCue = { kind: cue.def.kind, length: kit.now - cue.startedAt, planned: cue.def.duration };
    cue = null;
  }

  function finishAll() {
    const resolve = done;
    done = null;
    if (resolve) resolve();
  }

  // 결과 목록을 재생한다. 끝나면 풀리는 Promise를 돌려준다
  function play(events) {
    return new Promise((resolve) => {
      queue = buildCues(events, skillsById);
      done = resolve;
    });
  }

  // 매 프레임 부른다(dt: 실제로 흐른 시간, 초). 연출 시계(kit)는 부르기 전에 같은 만큼 흘려 둔다
  function update(dt) {
    if (bannerTimer > 0) {
      bannerTimer -= dt * speed;
      if (bannerTimer <= 0) banner.classList.remove('on');
    }
    if (!done) return;
    if (cue) {
      cue.t += dt * speed;
      runSteps();
      if (cue.t >= cue.def.duration) endCue();
    }
    // 길이가 0인 연출이 이어질 수 있어서, 재생할 것이 생길 때까지 넘긴다
    while (!cue && queue.length) {
      startNext();
      if (cue.t >= cue.def.duration) endCue();
    }
    if (!cue && !queue.length) finishAll();
  }

  // 지금 재생 중인 연출 하나를 건너뛴다(남은 결과는 즉시 적용). 건너뛰었으면 true
  function skip() {
    if (!cue) return false;
    while (cue.index < cue.def.steps.length) {
      applyStep(cue.def.steps[cue.index].event, true);
      cue.index += 1;
    }
    for (const owner of cue.owners) kit.finish(owner);
    endCue();
    skipped += 1;
    return true;
  }

  return {
    play, update, skip, showBanner,
    get playing() { return done !== null; },
    get speed() { return speed; },
    get stats() { return { played, skipped, cue: cue ? cue.def.kind : null, lastCue }; },
    setSpeed(value) { speed = value; },
  };
}
