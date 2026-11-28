// 전투 화면 전체를 묶는 곳: 데이터 읽기 → 규칙 코드 → 무대·도형·조작부 → 입력 처리.
// 입력이 오면 전투 규칙을 부르고, 돌려받은 결과 목록을 재생기에 넘긴다.
// 화면 코드에는 전투 상태의 "복사본"과 결과 목록만 넘긴다(화면이 HP를 바꿀 수 없다).
//
// 주소 옵션: ?stage=3 (시작 스테이지), ?seed=123 (같은 판 다시 보기), ?bloom=0 (블룸 끄기), ?fps=1 (프레임 수 표시)

import { loadData } from './data.js';
import { createEngine } from './battle/engine.js';
import { createStage } from './view/stage.js';
import { createActors } from './view/actors.js';
import { createTimeline } from './view/timeline.js';
import { createFxKit } from './view/fx/common.js';
import { createViewModel, diffModel } from './view/model.js';
import { ELEMENT_ORDER } from './view/theme.js';
import { createHud } from './ui/hud.js';
import { createResult } from './ui/result.js';

const BASE_W = 720; // 화면 기준 폭(세로 720×1280)

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

// 전투마다 새 시드. 규칙 코드 밖에서 정해서 넘긴다
function newSeed() {
  const box = new Uint32Array(1);
  crypto.getRandomValues(box);
  return box[0];
}

export async function startApp(root) {
  const params = new URLSearchParams(window.location.search);
  root.classList.add('game');

  const wrap = el('div', 'stage-wrap', root);
  const canvas = el('canvas', '', wrap);
  const flashEl = el('div', 'fx-flash', wrap);
  const labels = el('div', 'labels', wrap);
  const floaterLayer = el('div', 'floaters', wrap);
  const topbar = el('div', 'topbar', wrap);
  const stageButton = el('button', 'stage-btn', topbar, '스테이지');
  stageButton.type = 'button';
  const turnLabel = el('div', 'turn-label', topbar, '1턴');
  const banner = el('div', 'banner', wrap);
  const fpsLabel = params.get('fps') === '1' ? el('div', 'fps', wrap, '') : null;

  function fail(message, err) {
    el('div', 'game-notice', root, message);
    console.warn(message, err);
    return null;
  }

  if (!window.THREE) return fail('3D 라이브러리를 불러오지 못했습니다. 새로 고침해 주세요.');
  let data;
  try {
    data = await loadData();
  } catch (err) {
    return fail('게임 데이터를 불러오지 못했습니다. 새로 고침해 주세요.', err);
  }
  let stage;
  try {
    stage = createStage(canvas, wrap, { bloom: params.get('bloom') !== '0', dimFloor: true });
  } catch (err) {
    return fail('이 브라우저에서는 3D 화면을 열 수 없습니다.', err);
  }

  const engine = createEngine(data);
  const stageCount = data.stages.stages.length;
  const statusNames = Object.fromEntries(
    Object.entries(data.rules.statuses).filter(([, v]) => v && v.name).map(([id, v]) => [id, v.name])
  );

  let battle = null; // 전투 규칙의 상태. 화면 코드에는 넘기지 않는다
  let vm = null; // 화면 모델
  let stageId = 1;
  let seed = 0;
  let targetId = null;
  let busy = false;
  let syncErrors = 0;

  const kit = createFxKit(stage, { flashEl }); // 원소 연출 도구
  const actors = createActors({ stage, layer: labels, statusNames, onPick: pickTarget });
  const hud = createHud(root, { data, onSkill: useSkill, onEndTurn: endTurn, onSpeed: (value) => timeline.setSpeed(value) });
  const result = createResult(root, { stageCount, onStart: startBattle });
  const timeline = createTimeline({ getModel: () => vm, data, actors, hud, floaterLayer, banner, kit });

  // 전투 상태의 복사본 + 적마다의 다음 행동 예고
  function snapshot() {
    const copy = JSON.parse(JSON.stringify(battle));
    for (const e of copy.enemies) e.intent = e.alive ? engine.getIntent(battle, e.id) : null;
    return copy;
  }

  function uiState() {
    const skills = {};
    for (const s of data.skills.skills) {
      const check = engine.canUseSkill(battle, s.id);
      skills[s.id] = {
        ok: check.ok,
        reason: check.reason,
        cooldownLeft: engine.cooldownLeft(battle, s.id),
        affinity: targetId ? engine.affinityOf(battle, s.id, targetId) : 'normal',
      };
    }
    return { ended: battle.outcome !== null, skills };
  }

  function refresh() {
    actors.setTarget(targetId);
    actors.sync(vm);
    hud.showHero(vm.hero);
    hud.render(uiState());
    stageButton.textContent = `스테이지 ${stageId}`;
  }

  function isAlive(id) {
    return engine.livingEnemies(battle).some((e) => e.id === id);
  }

  function startBattle(id) {
    stageId = Math.max(1, Math.min(stageCount, Number(id) || 1));
    seed = params.has('seed') ? Number(params.get('seed')) >>> 0 : newSeed();
    battle = engine.createBattle({ stageId, seed });
    vm = createViewModel(snapshot());
    targetId = engine.defaultTarget(battle);
    busy = false;
    result.hide();
    kit.clearField(); // 지난 전투의 얼음 결정·바위 가시·균열을 치운다
    actors.reset(vm);
    hud.setBusy(false);
    refresh();
    timeline.showBanner(`스테이지 ${stageId}`);
  }

  // 결과 목록을 재생하고, 끝나면 화면과 규칙이 같은지 확인한 뒤 입력을 다시 받는다
  async function run(events) {
    if (!events.length || events[0].type === 'rejected') return;
    busy = true;
    hud.setBusy(true);
    await timeline.play(events);
    const real = snapshot();
    const diffs = diffModel(vm, real);
    if (diffs.length) {
      syncErrors += diffs.length;
      console.warn('화면과 규칙이 어긋났습니다:', diffs);
      vm = createViewModel(real);
    }
    if (!targetId || !isAlive(targetId)) targetId = engine.defaultTarget(battle);
    busy = false;
    hud.setBusy(false);
    refresh();
    if (battle.outcome) result.show({ mode: battle.outcome, stageId, turns: battle.turn });
  }

  function useSkill(skillId) {
    if (busy || result.open || !battle) return;
    run(engine.useSkill(battle, skillId, targetId));
  }

  function endTurn() {
    if (busy || result.open || !battle) return;
    run(engine.endTurn(battle));
  }

  function pickTarget(id) {
    if (busy || result.open || !battle || !isAlive(id)) return;
    targetId = id;
    refresh();
  }

  function nextTarget() {
    const alive = engine.livingEnemies(battle);
    if (!alive.length) return;
    const index = alive.findIndex((e) => e.id === targetId);
    pickTarget(alive[(index + 1) % alive.length].id);
  }

  stageButton.addEventListener('click', () => {
    if (busy || !battle || battle.outcome) return;
    result.show({ mode: 'menu', stageId, turns: battle.turn });
  });

  // 연출 중에 무대를 탭하면 지금 재생 중인 연출 하나를 건너뛴다(결과는 즉시 적용)
  wrap.addEventListener('click', () => {
    if (busy) timeline.skip();
  });

  // PC 키보드: 1~5 기본 스킬, Shift+1~5 큰 기술, Tab 대상 변경, Enter 턴 종료
  window.addEventListener('keydown', (e) => {
    if (!battle || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const digit = /^Digit([1-5])$/.exec(e.code);
    if (digit) {
      const element = ELEMENT_ORDER[Number(digit[1]) - 1];
      const kind = e.shiftKey ? 'big' : 'basic';
      useSkill(data.skills.skills.find((s) => s.element === element && s.kind === kind).id);
      e.preventDefault();
    } else if (e.key === 'Tab') {
      nextTarget();
      e.preventDefault();
    } else if (e.key === 'Enter' && !result.open) {
      endTurn();
      e.preventDefault();
    }
  });

  function resize() {
    root.style.setProperty('--u', `${root.clientWidth / BASE_W}px`);
    stage.resize();
    kit.resize();
  }
  resize();
  if (window.ResizeObserver) new ResizeObserver(resize).observe(root);
  else window.addEventListener('resize', resize);

  startBattle(params.get('stage') || 1);

  let last = performance.now();
  let time = 0;
  let shownTurn = 0;
  let lowSpecApplied = false;
  let fpsTime = 0;
  let fpsFrames = 0;
  function showFps(dt) {
    fpsTime += dt;
    fpsFrames += 1;
    if (fpsTime < 0.5) return;
    fpsLabel.textContent = `${Math.round(fpsFrames / fpsTime)}fps · 그리기 ${stage.drawCalls} · 입자 ${kit.stats.particles}`;
    fpsTime = 0;
    fpsFrames = 0;
  }
  function frame(now) {
    // 첫 프레임은 시각이 앞설 수 있어서 0 아래로 내려가지 않게 한다
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    time += dt;
    kit.advance(dt * timeline.speed); // 연출 시계(2배속이면 두 배로 흐른다)
    timeline.update(dt);
    actors.update(dt, time);
    kit.update();
    stage.render();
    stage.watchFps(dt);
    if (stage.lowSpec && !lowSpecApplied) {
      lowSpecApplied = true;
      kit.setLowSpec(true); // 저사양 모드: 타격 조명 그림자도 끈다
    }
    if (fpsLabel) showFps(dt);
    if (vm.turn !== shownTurn) {
      shownTurn = vm.turn;
      turnLabel.textContent = `${shownTurn}턴`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 검수용: 콘솔·자동 확인에서 지금 상태를 볼 수 있게 열어 둔다(값을 읽기만 한다)
  const game = {
    stage,
    state() {
      return {
        stageId, seed, busy, targetId, syncErrors,
        turn: battle.turn, outcome: battle.outcome, energy: battle.hero.energy, heroHp: battle.hero.hp,
        enemies: engine.livingEnemies(battle).map((e) => ({ id: e.id, type: e.type, hp: e.hp })),
        drawCalls: stage.drawCalls, bloom: stage.bloomOn, lowSpec: stage.lowSpec,
        resultOpen: result.open, speed: timeline.speed, timeline: timeline.stats,
        particles: kit.stats.particles, debris: kit.stats.debris, spikes: kit.stats.spikes, marks: kit.stats.marks, fxClock: kit.now,
        shown: { heroHp: vm.hero.hp, enemies: vm.enemies.filter((e) => e.alive).map((e) => ({ id: e.id, hp: e.hp })) },
      };
    },
  };
  window.__game = game;
  return game;
}
