// 연출 시간표 테스트: 결과 목록이 연출 단위로 빠짐없이 묶이는지, 길이가 설계서 10장과 맞는지 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/battle/engine.js';
import { buildCues, TIMING, skillHitTime } from '../src/view/cues.js';
import { createViewModel, applyEvent, diffModel } from '../src/view/model.js';
import { loadData } from './load-data.mjs';

const data = loadData();
const engine = createEngine(data);
const skillsById = new Map(data.skills.skills.map((s) => [s.id, s]));
const enemyDefs = data.enemies.enemies;

function snapshot(battle) {
  const copy = JSON.parse(JSON.stringify(battle));
  for (const e of copy.enemies) e.intent = e.alive ? engine.getIntent(battle, e.id) : null;
  return copy;
}

// 시드로 정해지는 "아무 스킬이나 쓰는" 플레이. 매 호출의 결과 목록을 onEvents에 넘긴다
function randomPlay(stageId, seed, onEvents) {
  let r = seed >>> 0;
  const rand = () => {
    r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
    return r / 4294967296;
  };
  const battle = engine.createBattle({ stageId, seed, hero: { hp: 300, maxHp: 300 } });
  while (!battle.outcome && battle.turn <= 40) {
    for (let i = 0; i < 4 && !battle.outcome; i += 1) {
      const usable = engine.skills.filter((s) => engine.canUseSkill(battle, s.id).ok);
      if (!usable.length || rand() < 0.15) break;
      const skill = usable[Math.floor(rand() * usable.length)];
      const alive = engine.livingEnemies(battle);
      onEvents(engine.useSkill(battle, skill.id, alive[Math.floor(rand() * alive.length)].id), battle);
    }
    if (!battle.outcome) onEvents(engine.endTurn(battle), battle);
  }
}

test('[설계서 10장] 연출 길이: 기본 0.9초, 큰 기술 2.0초, 적 공격 0.6초, 처치 0.4초', () => {
  assert.equal(TIMING.basic.duration, 0.9);
  assert.equal(TIMING.basic.travel, 0.16);
  assert.equal(TIMING.big.duration, 2.0);
  assert.equal(TIMING.big.charge, 0.5);
  assert.equal(TIMING.big.afterglow, 0.6);
  assert.equal(TIMING.enemyAttack.duration, 0.6);
  assert.equal(TIMING.death, 0.4);
});

test('스킬 10개 모두 정해진 길이의 연출 하나가 되고, 그 안에서 맞는다', () => {
  for (const skill of data.skills.skills) {
    const battle = engine.createBattle({ enemies: ['turtle_rock', 'turtle_rock', 'turtle_rock'], seed: 3 });
    const events = engine.useSkill(battle, skill.id);
    const cues = buildCues(events, skillsById);
    const skillCues = cues.filter((c) => c.kind === 'skill');
    assert.equal(skillCues.length, 1, skill.id);
    const cue = skillCues[0];
    assert.equal(cue.duration, skill.kind === 'big' ? 2.0 : 0.9, skill.id);
    assert.equal(cue.element, skill.element);
    assert.equal(cue.targets.length, skill.kind === 'big' ? 3 : 1);
    for (const step of cue.steps) assert.ok(step.at >= 0 && step.at <= cue.duration, `${skill.id} ${step.event.type} ${step.at}`);
    const hits = cue.steps.filter((s) => s.event.type === 'damage');
    assert.equal(hits.length, cue.targets.length);
    hits.forEach((s, i) => assert.equal(s.at, skillHitTime(skill.kind, i)));
    // 처치 연출(0.4초)과 큰 기술의 여운(0.6초)이 길이 안에 들어간다
    const lastHit = Math.max(...cue.hitAt);
    assert.ok(lastHit + TIMING.death <= cue.duration + 1e-9, skill.id);
    if (skill.kind === 'big') assert.ok(lastHit + TIMING.big.afterglow <= cue.duration + 1e-9);
  }
});

test('모든 결과가 정확히 한 번씩 어느 연출에 들어간다(스테이지 1~10, 시드 20개)', () => {
  let total = 0;
  for (const stage of data.stages.stages) {
    for (let seed = 1; seed <= 20; seed += 1) {
      randomPlay(stage.id, seed, (events) => {
        const cues = buildCues(events, skillsById);
        const played = cues.flatMap((c) => c.steps.map((s) => s.event));
        assert.equal(played.length, events.length, `스테이지 ${stage.id} 시드 ${seed}`);
        assert.equal(new Set(played).size, events.length);
        for (const ev of events) assert.ok(played.includes(ev));
        for (const cue of cues) {
          assert.ok(cue.duration >= 0 && cue.duration <= 3, `${cue.kind} ${cue.duration}`);
          for (let i = 1; i < cue.steps.length; i += 1) assert.ok(cue.steps[i].at >= cue.steps[i - 1].at);
          for (const step of cue.steps) assert.ok(step.at <= cue.duration + 1e-9, `${cue.kind} ${step.event.type}`);
        }
        total += events.length;
      });
    }
  }
  assert.ok(total > 5000);
});

test('연출 순서대로 재생해도 화면 모델이 규칙 상태와 같다', () => {
  for (const stage of data.stages.stages) {
    for (let seed = 1; seed <= 20; seed += 1) {
      let vm = null;
      randomPlay(stage.id, seed, (events, battle) => {
        if (!vm) {
          // 첫 결과가 나오기 전의 상태는 다시 만들 수 없으므로, 같은 시드의 새 전투에서 가져온다
          vm = createViewModel(snapshot(engine.createBattle({ stageId: stage.id, seed, hero: { hp: 300, maxHp: 300 } })));
        }
        for (const cue of buildCues(events, skillsById)) {
          for (const step of cue.steps) applyEvent(vm, step.event, enemyDefs);
        }
        assert.deepEqual(diffModel(vm, snapshot(battle)), [], `스테이지 ${stage.id} 시드 ${seed}`);
      });
    }
  }
});

test('적 행동 연출: 공격은 0.6초, 연속 공격은 간격을 두고 맞고, 빙결로 쉬면 0.45초', () => {
  const battle = engine.createBattle({ enemies: ['spirit_bolt', 'shade'], seed: 1 });
  engine.useSkill(battle, 'water_basic', 'e2');
  engine.useSkill(battle, 'ice_basic', 'e2'); // 젖음 + 얼음 = 빙결
  const cues = buildCues(engine.endTurn(battle), skillsById);
  const kinds = cues.map((c) => c.kind);
  assert.deepEqual(kinds, ['turn_end', 'enemy', 'enemy', 'turn_start']);
  const attack = cues[1];
  assert.equal(attack.duration, TIMING.enemyAttack.duration);
  const hits = attack.steps.filter((s) => s.event.type === 'damage').map((s) => s.at);
  assert.deepEqual(hits, [TIMING.enemyAttack.hit, TIMING.enemyAttack.hit + TIMING.enemyAttack.hitGap]);
  assert.equal(cues[2].skipped, true);
  assert.equal(cues[2].duration, TIMING.enemySkip.duration);
});

test('승패가 나면 마지막에 따로 끝 연출이 붙는다', () => {
  const battle = engine.createBattle({ enemies: ['shade'], seed: 1 });
  battle.enemies[0].hp = 1;
  const cues = buildCues(engine.useSkill(battle, 'fire_basic'), skillsById);
  assert.deepEqual(cues.map((c) => c.kind), ['skill', 'battle_end']);
  assert.ok(cues[0].steps.some((s) => s.event.type === 'death'));
});
