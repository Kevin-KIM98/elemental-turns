// 얼음 연출. 기본: 얼음 창 / 큰 기술: 적 둘레에 솟는 얼음 결정(전투가 끝날 때까지 남는다).

import { ELS, rng } from './common.js';
import { throwProjectile, chargeUp, spikeRing } from './shared.js';

const EL = ELS.ice;
const SHARD = 0xc8eeff;

export function basic(kit, o) {
  const R = rng(o.seed);
  throwProjectile(kit, o, R, EL, 'ice', EL.glow);
  kit.strike(o.owner, R, EL, o.hitAt, o.target, false);
  kit.sparks(o.owner, R, EL, o.hitAt, o.target, 22, o.target.y, 0.9);
  kit.burst(o.owner, { t0: o.hitAt, x: o.target.x, y: o.target.y, z: o.target.z + 0.3, color: EL.glow, size: 1.5 });
  kit.chunks(o.owner, R, o.hitAt, o.target, 5, 0.7, o.target.y, SHARD, 0.8); // 깨진 얼음 조각
}

export function big(kit, o) {
  const R = rng(o.seed);
  chargeUp(kit, o, EL);
  for (const tg of o.targets) {
    spikeRing(kit, o, R, 'ice', tg, 8);
    kit.strike(o.owner, R, EL, tg.hitAt, tg, true);
    kit.chunks(o.owner, R, tg.hitAt, tg, 4, 0.9, 0.4, SHARD, 0.9);
  }
}
