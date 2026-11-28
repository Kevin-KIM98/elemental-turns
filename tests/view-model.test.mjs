// 화면 모델 테스트: "시작할 때의 복사본 + 결과 목록"만으로 만든 화면 값이
// 전투 규칙의 실제 상태와 언제나 같은지 확인한다(화면은 결과 목록을 재생만 한다).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createEngine } from '../src/battle/engine.js';
import { createViewModel, applyEvent, diffModel } from '../src/view/model.js';
import { loadData } from './load-data.mjs';

const data = loadData();
const engine = createEngine(data);
const enemyDefs = data.enemies.enemies;

function snapshot(battle) {
  const copy = JSON.parse(JSON.stringify(battle));
  for (const e of copy.enemies) e.intent = e.alive ? engine.getIntent(battle, e.id) : null;
  return copy;
}

// 시드로 정해지는 "아무 스킬이나 쓰는" 플레이. 상태·조합·대기·소환이 고루 나오게 한다
function randomPlay(stageId, seed, onStep) {
  let r = seed >>> 0;
  const rand = () => {
    r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
    return r / 4294967296;
  };
  const battle = engine.createBattle({ stageId, seed, hero: { hp: 400, maxHp: 400 } });
  const vm = createViewModel(snapshot(battle));
  const play = (events) => {
    for (const ev of events) applyEvent(vm, ev, enemyDefs);
    onStep(vm, snapshot(battle), events);
  };
  while (!battle.outcome && battle.turn <= 60) {
    for (let i = 0; i < 4 && !battle.outcome; i += 1) {
      const usable = engine.skills.filter((s) => engine.canUseSkill(battle, s.id).ok);
      if (!usable.length || rand() < 0.15) break;
      const skill = usable[Math.floor(rand() * usable.length)];
      const alive = engine.livingEnemies(battle);
      const target = alive[Math.floor(rand() * alive.length)].id;
      play(engine.useSkill(battle, skill.id, target));
    }
    if (!battle.outcome) play(engine.endTurn(battle));
  }
  return battle;
}

test('화면 모델은 결과 목록만 재생해도 규칙 상태와 같다(스테이지 1~10, 시드 30개)', () => {
  let steps = 0;
  for (const stage of data.stages.stages) {
    for (let seed = 1; seed <= 30; seed += 1) {
      randomPlay(stage.id, seed, (vm, real) => {
        steps += 1;
        assert.deepEqual(diffModel(vm, real), [], `스테이지 ${stage.id} 시드 ${seed}`);
      });
    }
  }
  assert.ok(steps > 1000);
});

test('패배로 끝나도 화면 모델과 규칙 상태가 같다(스테이지 1~10에서 턴만 넘김)', () => {
  let defeats = 0;
  for (const stage of data.stages.stages) {
    const battle = engine.createBattle({ stageId: stage.id, seed: 3, hero: { hp: 40 } });
    const vm = createViewModel(snapshot(battle));
    while (!battle.outcome && battle.turn <= 60) {
      for (const ev of engine.endTurn(battle)) applyEvent(vm, ev, enemyDefs);
      assert.deepEqual(diffModel(vm, snapshot(battle)), [], `스테이지 ${stage.id} ${battle.turn}턴`);
    }
    if (battle.outcome === 'defeat') defeats += 1;
    assert.equal(vm.outcome ?? null, battle.outcome);
  }
  assert.ok(defeats >= 8, `패배 ${defeats}번`);
});

test('화면 모델 비교는 어긋난 값을 찾아낸다', () => {
  const battle = engine.createBattle({ stageId: 3, seed: 1 });
  const vm = createViewModel(snapshot(battle));
  assert.deepEqual(diffModel(vm, snapshot(battle)), []);
  vm.enemies[0].hp -= 1;
  vm.hero.energy = 0;
  const diffs = diffModel(vm, snapshot(battle));
  assert.equal(diffs.length, 2);
});

test('화면 코드(src/view, src/ui)는 전투 규칙을 직접 부르지 않는다', () => {
  // 규칙을 부르는 곳은 src/app.js 하나뿐이다. 화면 코드는 복사본과 결과 목록만 받는다.
  const banned = /battle\/engine|useSkill\(|endTurn\(|createBattle\(|\.hp\s*[-+]?=[^=]/;
  for (const dir of ['../src/view/', '../src/ui/']) {
    const url = new URL(dir, import.meta.url);
    for (const file of readdirSync(url).filter((f) => f.endsWith('.js') && f !== 'model.js')) {
      const found = readFileSync(new URL(file, url), 'utf8').match(banned);
      assert.equal(found, null, `${dir}${file}: ${found && found[0]}`);
    }
  }
});
