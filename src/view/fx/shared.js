// 여러 원소가 함께 쓰는 연출 조각: 투사체 던지기, 큰 기술의 기 모으기, 적 둘레에 솟는 가시.

import { SCALE } from './common.js';
import { TIMING } from '../cues.js';

const V3 = window.THREE.Vector3;
const TRAVEL = TIMING.basic.travel; // 투사체가 날아가는 시간(초)

// 손에서 대상의 몸으로 투사체를 날린다. 지나간 자리에 스파크 색 입자를 남긴다.
// kind: 'fire' | 'ice' | 'water' | 'earth', glow: 따라가는 빛 색(없으면 null)
export function throwProjectile(kit, o, R, el, kind, glow) {
  const gr = (a, b) => a + R() * (b - a);
  const from = new V3(o.hand.x, o.hand.y, o.hand.z);
  const to = new V3(o.target.x, o.target.y, o.target.z);
  const start = o.hitAt - TRAVEL;
  kit.hand(o.owner, { t0: o.t0, life: start - o.t0 + 0.08, ...o.hand, color: el.glow, size: 0.5 });
  kit.projectile(o.owner, { kind, t0: start, dur: TRAVEL, from, to, glow });
  for (let i = 0; i < 10; i += 1) {
    const k = i / 10;
    const p = new V3().lerpVectors(from, to, k);
    kit.particle(o.owner, {
      t0: start + TRAVEL * k, x: p.x, y: p.y + Math.sin(k * Math.PI) * 0.5 * SCALE, z: p.z,
      vx: gr(-0.5, 0.5) * SCALE, vy: gr(-0.2, 0.8) * SCALE, vz: gr(-0.5, 0.5) * SCALE,
      life: gr(0.2, 0.45), size: gr(0.18, 0.36) * SCALE, r: el.spark[0], g: el.spark[1], b: el.spark[2], gv: 0,
    });
  }
}

// 큰 기술 공통: 마법진, 손끝의 빛, 카메라 다가가기
export function chargeUp(kit, o, el) {
  kit.circle(o.owner, { t0: o.t0, charge: o.charge, out: 0.35, x: o.center.x, z: o.center.z, size: o.radius, color: el.circle });
  kit.hand(o.owner, { t0: o.t0, life: o.charge + 0.25, ...o.hand, color: el.glow, size: 1 });
  kit.camera(o.owner, { t0: o.t0, dur: o.duration, x: o.center.x, z: o.center.z, amount: 1 });
}

// 적 둘레에 가시를 솟게 한다(얼음 결정·바위 가시).
// 원본은 적이 서 있던 자리 한가운데에 가장 큰 가시가 솟지만, 게임에서는 적이 살아남으므로
// 적을 가리지 않게 둘레에 세운다.
// 카메라 쪽(앞)은 낮게, 뒤쪽은 높게 해서 적이 계속 보이게 한다.
// tg.id로 적별 묶음을 만든다. out: 사라지기 시작하는 시각(없으면 남는다)
export function spikeRing(kit, o, R, kind, tg, count, out = null) {
  const gr = (a, b) => a + R() * (b - a);
  const icy = kind === 'ice';
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * 6.283 + gr(-0.25, 0.25);
    const d = gr(0.55, 1.0);
    const back = (1 - Math.sin(a)) / 2; // 0 = 카메라 쪽, 1 = 뒤쪽
    const h = (0.5 + 1.9 * back * gr(0.7, 1)) * (icy ? 1 : 0.85);
    const r = h * (icy ? gr(0.12, 0.17) : gr(0.2, 0.3));
    const tilt = gr(0.15, 0.45);
    kit.spike(o.owner, {
      kind, group: tg.id, out, t0: tg.hitAt + gr(0, 0.12), x: tg.x + Math.cos(a) * d, z: tg.z + Math.sin(a) * d,
      h, r, rx: Math.sin(a) * tilt, rz: -Math.cos(a) * tilt,
    });
  }
}
