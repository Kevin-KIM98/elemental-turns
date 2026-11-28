// 주인공·적을 원소 색 도형(자리표시)으로 세우고, 적 머리 위에 HP 막대·상태·다음 행동 예고를 띄운다.
// 값은 화면 모델(model.js)에서만 읽는다. 이미지 스프라이트는 M5에서 입힌다.

import { ELEMENTS, COLORS, intentText, intentKind } from './theme.js';

const THREE = window.THREE;

const HERO_ID = 'hero';
const HERO_POS = { x: -1.9, z: 2.3 };
const ENEMY_SLOTS = [{ x: -1.7, z: -0.4 }, { x: 0.4, z: -1.9 }, { x: 2.5, z: -0.4 }];

// 연출 길이(초). 전투 숫자가 아니라 화면 표현 값이다
const FLASH_TIME = 0.3;
const LUNGE_TIME = 0.25;
const PULSE_TIME = 0.18;
const FADE_TIME = 0.3;

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra });
}

function part(geometry, material, y, group) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = y;
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

// 종류마다 다른 도형. height는 머리 높이(이름표를 띄울 곳)
function buildShape(type, element) {
  const group = new THREE.Group();
  const color = ELEMENTS[element].hex;
  let height = 1.2;
  if (type === HERO_ID) {
    part(new THREE.CylinderGeometry(0.26, 0.36, 1.0, 20), mat(COLORS.heroTrim), 0.5, group);
    part(new THREE.SphereGeometry(0.27, 20, 14), mat(COLORS.hero), 1.2, group);
    height = 1.5;
  } else if (type === 'shade') {
    part(new THREE.ConeGeometry(0.42, 1.2, 20), mat(color), 0.6, group);
    height = 1.25;
  } else if (type === 'imp_fire') {
    part(new THREE.ConeGeometry(0.3, 0.7, 4), mat(color), 0.35, group);
    part(new THREE.SphereGeometry(0.22, 16, 12), mat(color), 0.85, group);
    height = 1.1;
  } else if (type === 'golem_ice') {
    part(new THREE.BoxGeometry(0.95, 1.3, 0.7), mat(color), 0.65, group);
    part(new THREE.BoxGeometry(0.5, 0.4, 0.5), mat(color), 1.5, group);
    height = 1.75;
  } else if (type === 'spirit_bolt') {
    part(new THREE.OctahedronGeometry(0.4), mat(color, { emissive: color, emissiveIntensity: 0.25 }), 1.0, group);
    height = 1.45;
  } else if (type === 'turtle_rock') {
    part(new THREE.SphereGeometry(0.65, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(color), 0, group);
    part(new THREE.SphereGeometry(0.2, 12, 10), mat(color), 0.25, group).position.z = 0.7;
    height = 0.8;
  } else if (type === 'shade_lord') {
    part(new THREE.ConeGeometry(0.7, 2.0, 24), mat(color), 1.0, group);
    part(new THREE.TorusGeometry(0.55, 0.06, 8, 32), mat(0xff4a5a, { emissive: 0xff2a3a, emissiveIntensity: 0.9 }), 1.35, group)
      .rotation.x = Math.PI / 2;
    height = 2.1;
  } else {
    part(new THREE.BoxGeometry(0.7, 1.0, 0.7), mat(color), 0.5, group);
  }
  return { group, height };
}

function el(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (parent) parent.appendChild(node);
  return node;
}

export function createActors({ stage, layer, statusNames, onPick }) {
  const actors = new Map(); // id → actor
  let targetId = null;

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 48),
    new THREE.MeshBasicMaterial({ color: COLORS.ring, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.visible = false;
  stage.scene.add(ring);

  function addActor(unit) {
    const isHero = unit.id === HERO_ID;
    const shape = buildShape(isHero ? HERO_ID : unit.type, isHero ? 'none' : unit.element);
    const pos = isHero ? HERO_POS : ENEMY_SLOTS[unit.slot];
    shape.group.position.set(pos.x, 0, pos.z);
    stage.scene.add(shape.group);
    const materials = [];
    shape.group.traverse((o) => {
      if (!o.isMesh) return;
      o.material.userData.baseEmissive = o.material.emissive.getHex();
      o.material.userData.baseIntensity = o.material.emissiveIntensity;
      materials.push(o.material);
    });
    const actor = {
      id: unit.id, isHero, type: unit.type, group: shape.group, materials, height: shape.height,
      pos, floats: unit.type === 'spirit_bolt', gone: false,
      flash: 0, lunge: 0, pulse: 0, fade: 0, grow: 0, tag: null, tap: null, signature: '',
    };
    if (!isHero) {
      actor.tag = el('div', 'enemy-tag', layer);
      actor.tap = el('button', 'enemy-tap', layer);
      actor.tap.type = 'button';
      actor.tap.setAttribute('aria-label', `${unit.name} 선택`);
      actor.tap.addEventListener('click', () => onPick(unit.id));
    }
    actors.set(unit.id, actor);
    return actor;
  }

  function removeActor(actor) {
    stage.scene.remove(actor.group);
    actor.group.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.dispose();
    });
    if (actor.tag) actor.tag.remove();
    if (actor.tap) actor.tap.remove();
  }

  function chips(unit) {
    const out = [];
    if (unit.shield > 0) out.push(`<span class="chip shield">보호막 ${unit.shield}</span>`);
    for (const id of Object.keys(unit.statuses)) {
      const turns = unit.statuses[id].turns;
      out.push(`<span class="chip st-${id}">${statusNames[id]}${turns != null ? ` ${turns}` : ''}</span>`);
    }
    return out.join('');
  }

  // 화면 모델의 값으로 이름표를 다시 그린다(달라졌을 때만)
  function sync(vm) {
    for (const unit of vm.enemies) {
      const actor = actors.get(unit.id);
      if (!actor || actor.gone) continue;
      const signature = JSON.stringify([unit.hp, unit.shield, unit.statuses, unit.intent, unit.id === targetId]);
      if (signature === actor.signature) continue;
      actor.signature = signature;
      const pct = Math.max(0, Math.min(100, (unit.hp / unit.maxHp) * 100));
      actor.tag.className = `enemy-tag${unit.id === targetId ? ' selected' : ''}`;
      actor.tag.innerHTML =
        `<div class="intent k-${intentKind(unit.intent)}">${intentText(unit.intent)}</div>` +
        `<div class="hpbar"><i style="width:${pct}%"></i><b>${unit.hp}</b></div>` +
        `<div class="chips">${chips(unit)}</div>`;
    }
  }

  function reset(vm) {
    for (const actor of actors.values()) removeActor(actor);
    actors.clear();
    targetId = null;
    ring.visible = false;
    addActor({ id: HERO_ID, type: HERO_ID });
    for (const unit of vm.enemies) if (unit.alive) addActor(unit);
    sync(vm);
  }

  function setTarget(id) {
    targetId = id;
    for (const actor of actors.values()) actor.signature = '';
  }

  // strength: 번쩍임 세기(1 = 온통 흰색). 원소 연출이 함께 나올 때는 낮춰서 연출이 가려지지 않게 한다
  function flash(id, strength = 1) {
    const actor = actors.get(id);
    if (!actor) return;
    actor.flash = FLASH_TIME;
    actor.flashStrength = strength;
  }
  function lunge(id) {
    const actor = actors.get(id);
    if (actor) actor.lunge = LUNGE_TIME;
  }
  function pulse(id) {
    const actor = actors.get(id);
    if (actor) actor.pulse = PULSE_TIME;
  }
  // instant=true(건너뛰기)면 줄어드는 동작 없이 바로 사라진다
  function die(id, instant = false) {
    const actor = actors.get(id);
    if (!actor || actor.isHero || actor.gone) return;
    actor.fade = instant ? 0 : FADE_TIME;
    actor.gone = true;
    actor.tag.style.display = 'none';
    actor.tap.style.display = 'none';
  }
  function spawn(unit) {
    const actor = addActor(unit);
    actor.grow = FADE_TIME;
    actor.group.scale.setScalar(0.001);
  }

  // 화면 좌표(무대 영역 기준 CSS px). where: 'head'(머리 위) | 'body'(몸 가운데)
  function point(id, where = 'head') {
    const actor = actors.get(id);
    if (!actor) return { x: 0, y: 0 };
    const y = where === 'head' ? actor.height + 0.2 : actor.height * 0.55;
    return stage.project(actor.pos.x, y, actor.pos.z);
  }

  // 연출이 쓸 3D 위치: 발밑 x·z, 몸 가운데 높이 y, 키 h
  function spot(id) {
    const actor = actors.get(id);
    if (!actor) return null;
    return { x: actor.pos.x, z: actor.pos.z, y: actor.height * 0.55, h: actor.height };
  }
  // 도형의 색(처치 연출의 파편 색으로 쓴다)
  function colorOf(id) {
    const actor = actors.get(id);
    return actor && actor.materials.length ? actor.materials[0].color.getHex() : 0x3a4570;
  }
  // 주인공이 스킬을 내보내는 손 위치
  function handSpot() {
    return { x: HERO_POS.x + 0.38, y: 1.0, z: HERO_POS.z - 0.3 };
  }

  const tmpColor = new THREE.Color();
  function update(dt, time) {
    for (const actor of actors.values()) {
      actor.flash = Math.max(0, actor.flash - dt);
      actor.lunge = Math.max(0, actor.lunge - dt);
      actor.pulse = Math.max(0, actor.pulse - dt);

      // 번쩍임: 재질을 흰빛으로 밝혔다가 되돌린다
      const k = (actor.flash / FLASH_TIME) * (actor.flashStrength ?? 1);
      for (const m of actor.materials) {
        tmpColor.setHex(m.userData.baseEmissive).lerp(new THREE.Color(COLORS.flash), k);
        m.emissive.copy(tmpColor);
        m.emissiveIntensity = m.userData.baseIntensity + (1 - m.userData.baseIntensity) * k;
      }

      // 튀어나왔다 돌아오기(적은 주인공 쪽으로)
      const l = Math.sin((actor.lunge / LUNGE_TIME) * Math.PI);
      const dir = actor.isHero ? { x: 0.5, z: -0.5 } : { x: HERO_POS.x - actor.pos.x, z: HERO_POS.z - actor.pos.z };
      const len = Math.hypot(dir.x, dir.z) || 1;
      actor.group.position.x = actor.pos.x + (dir.x / len) * 0.55 * l;
      actor.group.position.z = actor.pos.z + (dir.z / len) * 0.55 * l;
      actor.group.position.y = actor.floats ? Math.sin(time * 2.4 + actor.pos.x) * 0.08 : 0;

      let scale = 1 + 0.12 * Math.sin((actor.pulse / PULSE_TIME) * Math.PI);
      if (actor.grow > 0) {
        actor.grow = Math.max(0, actor.grow - dt);
        scale *= 1 - actor.grow / FADE_TIME;
      }
      if (actor.gone) {
        actor.fade = Math.max(0, actor.fade - dt);
        scale *= actor.fade / FADE_TIME;
        if (actor.fade === 0) actor.group.visible = false;
      }
      actor.group.scale.setScalar(Math.max(0.001, scale));

      // 이름표와 탭 영역을 머리 위·몸에 맞춘다
      if (actor.tag && !actor.gone) {
        const head = stage.project(actor.pos.x, actor.height + 0.2, actor.pos.z);
        const feet = stage.project(actor.pos.x, 0, actor.pos.z);
        actor.tag.style.transform = `translate(${head.x.toFixed(1)}px, ${head.y.toFixed(1)}px) translate(-50%, -100%)`;
        const tagH = actor.tag.offsetHeight;
        const tagW = actor.tag.offsetWidth;
        const top = head.y - tagH;
        actor.tap.style.transform = `translate(${(head.x - tagW / 2).toFixed(1)}px, ${top.toFixed(1)}px)`;
        actor.tap.style.width = `${tagW}px`;
        actor.tap.style.height = `${Math.max(48, feet.y + 8 - top).toFixed(1)}px`;
      }
    }

    const target = targetId && actors.get(targetId);
    if (target && !target.gone) {
      ring.visible = true;
      ring.position.x = target.pos.x;
      ring.position.z = target.pos.z;
      const s = (target.type === 'shade_lord' ? 1.5 : 1) * (1 + 0.05 * Math.sin(time * 5));
      ring.scale.setScalar(s);
    } else {
      ring.visible = false;
    }
  }

  return { reset, sync, setTarget, flash, lunge, pulse, die, spawn, point, spot, colorOf, handSpot, update };
}
