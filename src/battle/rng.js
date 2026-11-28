// 고정 시드 난수(mulberry32).
// 난수 상태를 전투 상태(battle.rng) 안에 숫자 하나로 두기 때문에,
// 같은 시드로 같은 순서의 행동을 하면 언제나 같은 결과가 나온다.

export function seedToState(seed) {
  return (Number(seed) || 0) >>> 0;
}

// 0 이상 1 미만의 수를 돌려주고 battle.rng를 다음 상태로 넘긴다.
export function nextRandom(battle) {
  battle.rng = (battle.rng + 0x6D2B79F5) >>> 0;
  let t = battle.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
