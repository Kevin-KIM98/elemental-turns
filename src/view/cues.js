// 연출 시간표: 전투 규칙이 돌려준 결과 목록을 "연출 단위(cue)"로 묶고,
// 결과 한 줄 한 줄이 그 연출의 몇 초째에 화면에 적용될지 정한다.
// DOM·three.js를 쓰지 않는 순수 계산이라 Node 테스트로 길이를 확인할 수 있다.
//
// 여기 숫자는 전투 능력치가 아니라 화면 표현 값(초)이다. 설계서 10장.

export const TIMING = {
  // 기본 스킬 0.9초: 손 내밀기 → 투사체 0.16초 → 명중
  basic: { duration: 0.9, cast: 0.2, travel: 0.16 },
  // 큰 기술 2.0초: 기 모으기 0.5초(마법진) → 원소 기술(대상마다 0.1초 간격) → 여운 0.6초
  big: { duration: 2.0, charge: 0.5, strike: 0.7, stagger: 0.1, afterglow: 0.6 },
  // 적 공격 0.6초: 튀어나왔다 돌아감. 여러 번 때리면 hitGap 간격
  enemyAttack: { duration: 0.6, hit: 0.25, hitGap: 0.12 },
  enemyOther: { duration: 0.4, at: 0.15 },
  enemySkip: { duration: 0.45 },
  death: 0.4, // 처치(파편·불티). 스킬·공격 연출 안에서 겹쳐 재생된다
  turnEnd: { duration: 0.4, at: 0.1 },
  turnStart: { duration: 0.4, burnAt: 0.15, burnGap: 0.25 },
  battleEnd: { duration: 0.4 },
};

export function skillHitTime(kind, index) {
  if (kind === 'big') return TIMING.big.strike + TIMING.big.stagger * index;
  return TIMING.basic.cast + TIMING.basic.travel;
}

// 결과 목록 → 연출 목록. 결과는 빠짐없이 정확히 한 번씩 어느 연출의 steps에 들어간다.
// 연출 하나: { kind, duration, steps: [{ at, event }], ...kind별 정보 }
export function buildCues(events, skillsById) {
  const cues = [];
  let i = 0;
  const take = (stop) => {
    const out = [];
    while (i < events.length && !stop(events[i])) {
      out.push(events[i]);
      i += 1;
    }
    return out;
  };
  const starts = (ev) => ['skill', 'turn_end', 'enemy_action', 'turn_start', 'battle_end', 'rejected'].includes(ev.type);

  while (i < events.length) {
    const ev = events[i];
    i += 1;

    if (ev.type === 'skill') {
      const skill = skillsById.get(ev.skill);
      const kind = skill.kind === 'big' ? 'big' : 'basic';
      const rest = take(starts);
      const steps = [{ at: 0, event: ev }];
      const hitAt = new Map(ev.targets.map((id, index) => [id, skillHitTime(kind, index)]));
      const lastHit = Math.max(...hitAt.values());
      for (const e of rest) {
        if (e.type === 'intent') steps.push({ at: TIMING[kind].duration, event: e });
        else if (e.type === 'heal' || (e.type === 'shield' && e.target === 'hero')) steps.push({ at: lastHit + 0.05, event: e });
        else steps.push({ at: hitAt.get(e.target) ?? lastHit, event: e });
      }
      cues.push({
        kind: 'skill', duration: TIMING[kind].duration, steps, skill: skill.id, element: skill.element, big: kind === 'big',
        targets: ev.targets, hitAt: ev.targets.map((id) => hitAt.get(id)),
      });
    } else if (ev.type === 'turn_end') {
      const rest = take(starts);
      const steps = [{ at: 0, event: ev }, ...rest.map((e) => ({ at: TIMING.turnEnd.at, event: e }))];
      cues.push({ kind: 'turn_end', duration: TIMING.turnEnd.duration, steps });
    } else if (ev.type === 'enemy_action') {
      const rest = take(starts);
      const steps = [{ at: 0, event: ev }];
      let duration;
      if (ev.skipped) {
        duration = TIMING.enemySkip.duration;
        for (const e of rest) steps.push({ at: 0, event: e });
      } else if (ev.action === 'attack') {
        duration = TIMING.enemyAttack.duration;
        let hit = 0;
        let at = TIMING.enemyAttack.hit;
        for (const e of rest) {
          if (e.type === 'damage') {
            at = TIMING.enemyAttack.hit + TIMING.enemyAttack.hitGap * hit;
            hit += 1;
          }
          steps.push({ at, event: e });
        }
      } else {
        duration = TIMING.enemyOther.duration;
        for (const e of rest) steps.push({ at: TIMING.enemyOther.at, event: e });
      }
      cues.push({ kind: 'enemy', duration, steps, enemy: ev.enemy, action: ev.action, skipped: Boolean(ev.skipped) });
    } else if (ev.type === 'turn_start') {
      const rest = take(starts);
      const steps = [{ at: 0, event: ev }];
      let burns = 0;
      let at = TIMING.turnStart.burnAt;
      for (const e of rest) {
        if (e.type === 'damage') {
          at = TIMING.turnStart.burnAt + TIMING.turnStart.burnGap * burns;
          burns += 1;
        } else if (e.type === 'intent') {
          at = Infinity; // 끝에서 적용(아래에서 길이로 바꾼다)
        }
        steps.push({ at, event: e });
      }
      const duration = TIMING.turnStart.duration + TIMING.turnStart.burnGap * burns;
      for (const s of steps) if (s.at === Infinity) s.at = duration;
      cues.push({ kind: 'turn_start', duration, steps });
    } else if (ev.type === 'battle_end') {
      cues.push({ kind: 'battle_end', duration: TIMING.battleEnd.duration, steps: [{ at: 0, event: ev }] });
    } else if (ev.type === 'rejected') {
      // 재생할 것이 없다
    } else {
      // 묶이지 않은 결과(예: 대상 예고만 바뀐 경우)는 바로 적용한다
      cues.push({ kind: 'misc', duration: 0, steps: [{ at: 0, event: ev }] });
    }
  }

  for (const cue of cues) cue.steps.sort((a, b) => a.at - b.at); // 같은 시각이면 원래 순서 유지
  return cues;
}
