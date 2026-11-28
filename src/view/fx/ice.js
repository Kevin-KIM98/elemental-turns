// 얼음 연출. 기본: 얼음 창 / 큰 기술: 적 둘레에 솟는 얼음 결정.
// 결정은 빙결 상태의 모습이다. 큰 기술의 결정은 연출이 끝날 때 부서지고,
// 빙결이 걸린 적의 결정만 재생기가 남겨 둔다(빙결이 풀리면 부순다).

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
  const out = o.t0 + o.duration - 0.35; // 여운이 끝날 즈음 부서진다
  for (const tg of o.targets) {
    // 이미 얼어 있는(결정이 있는) 적에게는 결정을 또 세우지 않는다
    if (!kit.hasSpikes('ice', tg.id)) spikeRing(kit, o, R, 'ice', tg, 8, out);
    kit.strike(o.owner, R, EL, tg.hitAt, tg, true);
    kit.chunks(o.owner, R, tg.hitAt, tg, 4, 0.9, 0.4, SHARD, 0.9);
  }
}
