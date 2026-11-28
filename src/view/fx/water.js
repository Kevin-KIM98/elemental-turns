// 물 연출. 기본: 물방울 / 큰 기술: 적마다 솟는 물기둥과 퍼지는 물결 고리.

import { ELS, SCALE, rng } from './common.js';
import { throwProjectile, chargeUp } from './shared.js';

const EL = ELS.water;

export function basic(kit, o) {
  const R = rng(o.seed);
  throwProjectile(kit, o, R, EL, 'water', EL.glow);
  kit.strike(o.owner, R, EL, o.hitAt, o.target, false);
  kit.sparks(o.owner, R, EL, o.hitAt, o.target, 22, o.target.y, 0.9);
  kit.burst(o.owner, { t0: o.hitAt, x: o.target.x, y: o.target.y, z: o.target.z + 0.3, color: EL.glow, size: 1.5 });
}

export function big(kit, o) {
  const R = rng(o.seed);
  chargeUp(kit, o, EL);
  o.targets.forEach((tg, i) => {
    const t = tg.hitAt;
    // 물기둥: 바깥 겹(진한 파랑) + 안쪽 겹(밝은 파랑)
    kit.column(o.owner, { kind: 'water', t0: t, x: tg.x, z: tg.z, H: 6 * SCALE, L: 0.9, r: 1.15 * SCALE, color: 0x1f7fe8, op: 0.2, wob: i });
    kit.column(o.owner, { kind: 'water', t0: t, x: tg.x, z: tg.z, H: 6 * SCALE, L: 0.9, r: 0.6 * SCALE, color: 0x8fcbff, op: 0.22, wob: i + 1 });
    kit.strike(o.owner, R, EL, t, tg, true);
  });
}
