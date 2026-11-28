// 적 AI: 패턴 표를 순서대로 반복한다(무작위 없음). 설계서 6장.

// 지금 차례의 행동(= 예고되는 행동)
export function currentAction(enemy, def) {
  return def.pattern[enemy.patternIndex % def.pattern.length];
}

// 행동을 마친 뒤 패턴을 다음 칸으로 넘긴다. 빙결로 쉰 턴에는 부르지 않는다.
export function advancePattern(enemy, def) {
  enemy.patternIndex = (enemy.patternIndex + 1) % def.pattern.length;
}

// 머리 위에 띄울 예고. blocked=true면 빙결이라 이번 적 턴에 행동하지 못한다.
// attackMult는 약화처럼 공격 피해를 바꾸는 배수(없으면 1).
export function buildIntent(enemy, def, attackMult, floorFn) {
  const action = currentAction(enemy, def);
  const intent = { ...action, blocked: Boolean(enemy.statuses.freeze) };
  if (action.type === 'attack') {
    intent.amount = floorFn(action.damage * attackMult);
    intent.hits = action.hits || 1;
  }
  return intent;
}
