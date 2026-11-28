// 화염 연출. 기본: 불덩이 / 큰 기술: 적마다 솟는 불기둥과 솟는 불티, 여운으로 남는 잔불.

import { ELS, SCALE, rng } from './common.js';
import { throwProjectile, chargeUp } from './shared.js';

const EL = ELS.fire;

export function basic(kit, o) {
  const R = rng(o.seed);
  throwProjectile(kit, o, R, EL, 'fire', EL.glow);
  kit.strike(o.owner, R, EL, o.hitAt, o.target, false);
  kit.sparks(o.owner, R, EL, o.hitAt, o.target, 22, o.target.y, 0.9);
  kit.burst(o.owner, { t0: o.hitAt, x: o.target.x, y: o.target.y, z: o.target.z + 0.3, color: EL.glow, size: 1.5 });
}

export function big(kit, o) {
  const R = rng(o.seed);
  const gr = (a, b) => a + R() * (b - a);
  chargeUp(kit, o, EL);

  o.targets.forEach((tg, i) => {
    const t = tg.hitAt;
    // 불기둥: 바깥 겹(주황) + 안쪽 겹(밝은 노랑)
    kit.column(o.owner, { kind: 'fire', t0: t, x: tg.x, z: tg.z, H: 7.5 * SCALE, L: 0.75, r: 1.15 * SCALE, color: 0xff5a14, op: 0.3, wob: i });
    kit.column(o.owner, { kind: 'fire', t0: t, x: tg.x, z: tg.z, H: 7.5 * SCALE, L: 0.75, r: 0.6 * SCALE, color: 0xffc060, op: 0.34, wob: i + 1 });
    kit.strike(o.owner, R, EL, t, tg, true);
  });

  // 여운: 맞은 자리에 남는 잔불
  const last = Math.max(...o.targets.map((tg) => tg.hitAt));
  for (let at = last + 0.5; at < o.t0 + o.duration - 0.1; at += 0.04) {
    const tg = o.targets[Math.floor(R() * o.targets.length)];
    kit.particle(o.owner, {
      t0: at, x: tg.x + gr(-0.5, 0.5) * SCALE, y: 0.05, z: tg.z + gr(-0.5, 0.5) * SCALE,
      vx: gr(-0.2, 0.2), vy: gr(1.2, 2.8) * SCALE, vz: gr(-0.2, 0.2),
      life: gr(0.35, 0.6), size: gr(0.2, 0.4) * SCALE, r: 1, g: gr(0.35, 0.7), b: 0.08, gv: 0,
    });
  }
}
