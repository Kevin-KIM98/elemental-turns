// 스킬 연출을 시작하는 한 곳. 게임의 재생기와 미리보기(preview/fx.html)가 똑같이 이 함수를 쓴다.
// 언제 맞는지는 연출 시간표(src/view/cues.js)가 정하고, 연출은 그 시각에 맞춰 그린다.

import { TIMING, skillHitTime } from '../cues.js';
import * as lightning from './lightning.js';
import * as fire from './fire.js';
import * as ice from './ice.js';
import * as water from './water.js';
import * as earth from './earth.js';
import { ELS, SCALE, rng } from './common.js';
import { spikeRing } from './shared.js';

const MODULES = { lightning, fire, ice, water, earth };

// element: 원소 id, big: 큰 기술 여부, hand: 주인공 손 위치, targets: [{id,x,y,z,h}] (맞는 순서대로)
// 돌려주는 값: { owner, duration, hitAt: [연출 시작부터 각 대상이 맞는 시각(초)] }
export function playSkillFx(kit, { element, big, hand, targets, seed }) {
  const fx = MODULES[element];
  const owner = kit.newOwner();
  const t0 = kit.now;
  const kind = big ? 'big' : 'basic';
  const hitAt = targets.map((_, i) => skillHitTime(kind, i));
  if (!big) {
    fx.basic(kit, { owner, seed, t0, hand, target: targets[0], hitAt: t0 + hitAt[0] });
  } else {
    const center = {
      x: targets.reduce((s, t) => s + t.x, 0) / targets.length,
      z: targets.reduce((s, t) => s + t.z, 0) / targets.length,
    };
    const spread = Math.max(...targets.map((t) => Math.hypot(t.x - center.x, t.z - center.z)));
    fx.big(kit, {
      owner, seed, t0, hand, center,
      duration: TIMING.big.duration, charge: TIMING.big.charge,
      radius: Math.max(5.6 * SCALE, spread + 2.2), // 마법진 반지름: 대상을 모두 덮게
      targets: targets.map((t, i) => ({ ...t, hitAt: t0 + hitAt[i] })),
    });
  }
  return { owner, duration: TIMING[kind].duration, hitAt };
}

// 처치 연출(0.4초): 파편과 불티. color는 쓰러진 도형의 색
export function playDeathFx(kit, { spot, color, seed }) {
  const owner = kit.newOwner();
  const R = rng(seed);
  const el = ELS.lightning;
  kit.chunks(owner, R, kit.now, spot, 8, 0.85, spot.y, color, 1.25);
  kit.embers(owner, R, el, kit.now, spot, 10, 1, spot.y * 0.5);
  kit.sparks(owner, R, el, kit.now, spot, 10, spot.y);
  return { owner, duration: TIMING.death };
}

// 빙결이 걸린 적 둘레에 얼음 결정을 세운다(큰 기술이 이미 세운 결정이 없을 때).
// 결정은 빙결이 풀릴 때 kit.releaseSpikes('ice', id)로 부순다. instant=true면 솟는 동작 없이 바로 선다
export function playFreezeFx(kit, { spot, id, seed, instant = false }) {
  const owner = kit.newOwner();
  const R = rng(seed);
  const t = instant ? kit.now - 1 : kit.now;
  spikeRing(kit, { owner }, R, 'ice', { ...spot, id, hitAt: t }, 8, null);
  if (!instant) {
    kit.sparks(owner, R, ELS.ice, t, spot, 12, spot.y * 0.5, 0.7);
    kit.burst(owner, { t0: t, x: spot.x, y: spot.y, z: spot.z + 0.3, color: ELS.ice.glow, size: 1.2 });
  }
  return { owner };
}
