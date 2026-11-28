// 번개 연출. 기본: 손에서 적으로 뻗는 줄기 / 큰 기술: 하늘에서 적마다 내리치는 줄기와 바닥을 기는 잔번개.
// o의 시각(t0, hitAt)은 연출 시계 기준의 절대 시각이다(src/view/fx/index.js가 채운다).

import { ELS, SCALE, rng } from './common.js';
import { chargeUp } from './shared.js';

const V3 = window.THREE.Vector3;
const EL = ELS.lightning;
const SKY = 16; // 줄기가 내려오기 시작하는 높이

// o = { owner, seed, t0, hand:{x,y,z}, target:{x,y,z,h}, hitAt }
export function basic(kit, o) {
  const R = rng(o.seed);
  const from = new V3(o.hand.x, o.hand.y, o.hand.z);
  const to = new V3(o.target.x, o.target.y, o.target.z);
  const colors = { core: EL.core, mid: EL.mid };

  kit.hand(o.owner, { t0: o.t0, life: o.hitAt - o.t0 + 0.12, ...o.hand, color: EL.glow, size: 0.55 });
  // 손끝에서 튀는 잔번개
  for (let q = 0; q < 3; q += 1) {
    const d = new V3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).multiplyScalar(0.5);
    kit.bolt(o.owner, { t0: o.t0 + q * 0.06, dur: 0.14, a: from, b: new V3().addVectors(from, d), r: 0.018, jit: 0.1, n: 5, seed: o.seed * 7 + q, ...colors });
  }
  // 적에게 뻗는 줄기(굵은 것 + 가는 것)
  kit.bolt(o.owner, { t0: o.hitAt - 0.02, dur: 0.3, a: from, b: to, r: 0.06, jit: 0.5 * SCALE, n: 9, seed: o.seed * 3 + 1, ...colors });
  kit.bolt(o.owner, { t0: o.hitAt - 0.02, dur: 0.24, a: from, b: to, r: 0.026, jit: 0.85 * SCALE, n: 7, seed: o.seed * 3 + 2, ...colors });

  kit.sparks(o.owner, R, EL, o.hitAt, o.target, 26, o.target.y);
  kit.burst(o.owner, { t0: o.hitAt, x: o.target.x, y: o.target.y, z: o.target.z + 0.3, color: EL.glow, size: 1.6 });
  kit.mark(o.owner, EL, o.hitAt, o.target.x, o.target.z, 2.4 * SCALE, R);
  kit.light(o.owner, { t0: o.hitAt, x: o.target.x, y: o.target.y + 0.6, z: o.target.z + 0.5, power: 2.4, decay: 8, color: EL.light });
  kit.shake(o.owner, { t0: o.hitAt, amp: 0.05, decay: 9 });
}

// o = { owner, seed, t0, duration, charge, hand, targets:[{x,y,z,h,hitAt}], center:{x,z}, radius }
export function big(kit, o) {
  const R = rng(o.seed);
  const gr = (a, b) => a + R() * (b - a);
  const from = new V3(o.hand.x, o.hand.y, o.hand.z);
  const colors = { core: EL.core, mid: EL.mid };

  chargeUp(kit, o, EL);
  // 기를 모으는 동안 손끝에서 튀는 잔번개
  let q = 0;
  for (let at = o.t0 + 0.08; at < o.t0 + o.charge; at += 0.07) {
    const d = new V3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).multiplyScalar(0.7);
    kit.bolt(o.owner, { t0: at, dur: 0.12, a: from, b: new V3().addVectors(from, d), r: 0.018, jit: 0.12, n: 5, seed: o.seed * 11 + q, ...colors });
    q += 1;
  }

  o.targets.forEach((tg, i) => {
    const t = tg.hitAt;
    const top = new V3(tg.x + gr(-2.5, 2.5) * SCALE, SKY, tg.z + gr(-3, 1) * SCALE);
    const end = new V3(tg.x, 0, tg.z);
    kit.bolt(o.owner, { t0: t, dur: 0.42, a: top, b: end, r: 0.1, jit: 1.0 * SCALE, n: 18, seed: o.seed * 17 + i * 5, ...colors });
    kit.bolt(o.owner, { t0: t, dur: 0.34, a: new V3(top.x + 0.6, SKY, top.z), b: new V3(tg.x + 0.12, 0, tg.z), r: 0.045, jit: 1.3 * SCALE, n: 16, seed: o.seed * 17 + i * 5 + 1, ...colors });
    const mid = new V3().lerpVectors(top, end, gr(0.55, 0.8));
    const branch = new V3(mid.x + gr(-3, 3) * SCALE, mid.y - gr(2, 4) * SCALE, mid.z + gr(-2, 2) * SCALE);
    kit.bolt(o.owner, { t0: t, dur: 0.3, a: mid, b: branch, r: 0.04, jit: 0.4 * SCALE, n: 6, seed: o.seed * 17 + i * 5 + 2, ...colors });
    kit.strike(o.owner, R, EL, t, tg, true);
    kit.sparks(o.owner, R, EL, t, tg, 14, tg.y);
  });

  // 여운: 맞은 자리 주변 바닥을 기는 잔번개
  const last = Math.max(...o.targets.map((tg) => tg.hitAt));
  let n = 0;
  for (let at = last + 0.3; at < o.t0 + o.duration - 0.15; at += 0.11) {
    const tg = o.targets[Math.floor(R() * o.targets.length)];
    const a = R() * 6.283;
    const len = gr(0.7, 1.8) * SCALE;
    kit.bolt(o.owner, {
      t0: at, dur: 0.13, a: new V3(tg.x, 0.1, tg.z), b: new V3(tg.x + Math.cos(a) * len, 0.1, tg.z + Math.sin(a) * len),
      r: 0.026, jit: 0.16 * SCALE, n: 6, seed: o.seed * 23 + n, ...colors,
    });
    n += 1;
  }
}
