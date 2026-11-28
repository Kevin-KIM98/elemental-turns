// 땅 연출. 기본: 바위 던지기 / 큰 기술: 적 둘레에 솟는 바위 가시와 균열.
// 가시는 연출이 끝날 때 가라앉고, 바닥 균열과 그을음은 남는다.
// 번쩍임이 없는 대신 흔들림이 가장 크다.

import { ELS, rng } from './common.js';
import { throwProjectile, chargeUp, spikeRing } from './shared.js';

const EL = ELS.earth;
const ROCK = 0x7a5c40;

export function basic(kit, o) {
  const R = rng(o.seed);
  throwProjectile(kit, o, R, EL, 'earth', null); // 바위는 빛나지 않는다
  kit.strike(o.owner, R, EL, o.hitAt, o.target, false);
  kit.chunks(o.owner, R, o.hitAt, o.target, 8, 0.9, o.target.y, ROCK, 1.1); // 부서진 바위 조각
  kit.sparks(o.owner, R, EL, o.hitAt, o.target, 14, o.target.y, 0.8);
  kit.burst(o.owner, { t0: o.hitAt, x: o.target.x, y: o.target.y, z: o.target.z + 0.3, color: EL.glow, size: 1.1 });
}

export function big(kit, o) {
  const R = rng(o.seed);
  chargeUp(kit, o, EL);
  const out = o.t0 + o.duration - 0.45; // 여운이 끝날 즈음 가라앉는다
  for (const tg of o.targets) {
    spikeRing(kit, o, R, 'earth', tg, 8, out);
    kit.strike(o.owner, R, EL, tg.hitAt, tg, true);
    kit.chunks(o.owner, R, tg.hitAt, tg, 4, 1.0, 0.3, ROCK, 1.2);
  }
}
