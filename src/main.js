// 엘리멘탈 턴즈 — 시작점. 화면 전환을 맡는다:
//   타이틀 → 전투 → (승리) 보상 고르기 → 다음 스테이지 … → 스테이지 10 승리 → 전체 클리어
//                  → (패배) 다시 도전 / 타이틀로
// 진행 규칙(스테이지 순서·보상)은 src/battle/run.js, 저장은 src/save.js가 맡는다.
// three.js는 index.html에서 vendor/three.min.js(r128)로 먼저 불러온 전역 THREE를 쓴다.
//
// 주소 옵션: ?stage=7 → 저장하지 않는 연습 전투로 바로 들어간다(확인용).

import { createBattleScreen, newSeed } from './app.js';
import { createRunRules } from './battle/run.js';
import { createSave } from './save.js';
import { createTitle } from './ui/title.js';
import { createReward } from './ui/reward.js';
import { createOutcome } from './ui/outcome.js';

async function main() {
  const root = document.getElementById('frame');
  const params = new URLSearchParams(window.location.search);

  let run = null; // 진행 상태(스테이지·HP·강화). 연습 전투에서는 쓰지 않는다
  let practice = 0; // 연습 전투 중이면 그 스테이지 번호
  let title = null;
  let reward = null;
  let outcome = null;

  const battle = await createBattleScreen(root, {
    onEnd: onBattleEnd,
    isBlocked: () => !title || title.open || reward.open || outcome.open,
  });
  if (!battle) return;

  const rules = createRunRules(battle.data);
  const save = createSave();
  title = createTitle(root, { onContinue: continueRun, onNew: newRun });
  reward = createReward(root, { onPick: pickReward });
  outcome = createOutcome(root, { onRetry: retry, onTitle: showTitle });

  function hideAll() {
    title.hide();
    reward.hide();
    outcome.hide();
  }

  function showTitle() {
    hideAll();
    practice = 0;
    run = null;
    const saved = rules.restore(save.load());
    title.show({ save: saved, canSave: save.working });
  }

  function startStage() {
    hideAll();
    battle.start({ stageId: run.stage, hero: rules.heroFor(run) });
  }

  function showReward() {
    hideAll();
    reward.show({ stage: run.stage, turns: run.lastTurns, hero: { hp: run.hp, maxHp: run.maxHp }, cards: rules.rewardChoices(run) });
  }

  function newRun() {
    run = rules.newRun(newSeed());
    save.store(run); // 스테이지 진입 시점에 저장한다
    startStage();
  }

  function continueRun() {
    const saved = rules.restore(save.load());
    if (!saved) {
      showTitle();
      return;
    }
    run = saved;
    if (run.phase === 'reward') showReward();
    else startStage();
  }

  function pickReward(cardId) {
    const next = rules.chooseReward(run, cardId);
    if (!next) return;
    run = next;
    save.store(run);
    startStage();
  }

  function startPractice(stageId) {
    hideAll();
    practice = stageId;
    run = null;
    battle.start({ stageId, label: `스테이지 ${stageId} (연습)` });
  }

  // 패배 화면의 [다시 도전], 연습 전투의 [다시 하기]
  function retry() {
    if (practice) startPractice(practice);
    else startStage(); // 진행 상태가 그대로라서 진입 때 HP로 다시 시작한다
  }

  function onBattleEnd({ outcome: result, stageId, hp, turns }) {
    if (practice) {
      const hero = battle.data.rules.hero;
      outcome.show({ mode: result === 'victory' ? 'practice' : 'defeat', stage: stageId, turns, hp: hero.hp, maxHp: hero.hp });
      return;
    }
    if (result === 'defeat') {
      outcome.show({ mode: 'defeat', stage: run.stage, turns, hp: run.hp, maxHp: run.maxHp });
      return;
    }
    run = rules.afterVictory(run, { hp, turns });
    if (run.phase === 'cleared') {
      save.clear(); // 전체 클리어 뒤에는 저장을 지운다
      outcome.show({ mode: 'clear', stage: run.stage, totalTurns: run.turns });
    } else {
      save.store(run); // 보상 화면에서 새로 고쳐도 같은 카드가 나오게 저장한다
      showReward();
    }
  }

  const practiceStage = Number(params.get('stage'));
  if (Number.isInteger(practiceStage) && practiceStage >= 1 && practiceStage <= rules.stageCount) startPractice(practiceStage);
  else showTitle();

  // 검수용: 콘솔·자동 확인에서 지금 상태를 볼 수 있게 열어 둔다(값을 읽기만 한다)
  window.__game = {
    stage: battle.stage,
    state() {
      let screen = 'battle';
      if (title.open) screen = 'title';
      else if (reward.open) screen = 'reward';
      else if (outcome.open) screen = outcome.mode;
      return {
        ...battle.state(), screen, practice,
        resultOpen: reward.open || outcome.open,
        run: run ? JSON.parse(JSON.stringify(run)) : null,
        saveWorking: save.working,
      };
    },
  };
}

main();
