// 원소 연출 공통 부품. 원본은 reference/elements-scene/S01.html(숏폼용 7초 장면)이다.
//
// 원본은 장면 전체를 시각 하나(t)로 그렸다. 게임에서는 연출이 스킬마다 따로 시작하므로
// 모든 부품을 "기록"으로 다룬다: 기록 하나 = { 주인(owner), 시작 시각(t0), 초기값 }.
// 매 프레임 kit.update()가 지금 시각에서 각 기록의 모습을 바로 계산해 그린다(시뮬레이션 없음).
// - 입자·파편·가시·고리·자국은 미리 만든 풀을 돌려 쓴다(전투 중에 새로 만들지 않는다).
// - 연출이 끝나거나 건너뛰어지면 finish(owner)로 그 연출의 기록을 풀에 돌려준다.
// - 얼음 결정은 빙결 상태와 함께 사라지고, 바위 가시는 연출이 끝나면 가라앉는다.
// - 새 전투가 시작되면 clearField()로 바닥 자국까지 모두 치운다.
// - 난수는 고정 시드만 쓴다(같은 시드 = 같은 모양).

const THREE = window.THREE;
const V3 = THREE.Vector3;
const PI = Math.PI;
const E = Math.exp;

// 성능 상한(설계서 11장)
export const MAX_PARTICLES = 1500;
export const MAX_DEBRIS = 160;
const MAX_SPIKES = 54; // 원소별(얼음·땅) 가시 수
const MAX_RINGS = 8;
const MAX_MARKS = 10; // 그을음·균열 각각
const MAX_COLUMNS = 6; // 기둥 겹 수(대상 3 × 2겹)
const STRIKE_SHADOW_SIZE = 512;

// 원본 장면은 적 키가 2.45였다. 게임의 도형은 그 절반쯤이라 크기·속도를 줄여 옮긴다.
export const SCALE = 0.6;
// 투사체는 작으면 안 보여서 덜 줄인다
const PROJ = 0.95;
// 조명 세기도 줄인다(무대가 좁아 빛이 한곳에 몰린다)
const LIGHT_K = 0.3;

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (k) => k * k * (3 - 2 * k);
export const easeOut = (k) => 1 - Math.pow(1 - k, 3);
export const lerp = (a, b, k) => a + (b - a) * k;
const pop = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2));

// 고정 시드 난수
export function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 포물선: 발생 뒤 tau초가 지났을 때의 위치. 바닥(floorY)에 닿으면 멈춘다.
// 돌려주는 값: [x, y, z, 실제로 움직인 시간, 바닥에 닿는 시간]
export function fall(o, tau, g, floorY) {
  const tl = (o.vy + Math.sqrt(o.vy * o.vy + 2 * g * Math.max(o.y - floorY, 0))) / g;
  const tt = Math.min(tau, tl);
  return [o.x + o.vx * tt, Math.max(floorY, o.y + o.vy * tt - 0.5 * g * tt * tt), o.z + o.vz * tt, tt, tl];
}

// 원소 설정(원본 장면의 ELS 표)
export const ELS = {
  lightning: {
    id: 'lightning', spark: [0.65, 0.85, 1], ember: [1, 0.5, 0.12], emberG: 5,
    light: 0x9fcbff, glow: 0x4d9bff, core: 0xeaf4ff, mid: 0x6fb6ff, ring: 0x8fd0ff, circle: 0xffffff,
    flashCss: '#d6e8ff', flashK: 1, shakeK: 1, lightK: 1,
    crack: { line: '185,222,255', g0: '210,235,255', g1: '90,160,255', sh: '#4aa0ff', add: true, life: 3.8, pow: 1.5 },
  },
  fire: {
    id: 'fire', spark: [1, 0.62, 0.2], ember: [1, 0.45, 0.1], emberG: 3,
    light: 0xff9a4a, glow: 0xff7a2a, core: 0xfff1c8, mid: 0xff8a2a, ring: 0xffb060, circle: 0xffa040,
    flashCss: '#ffd9a8', flashK: 0.8, shakeK: 1, lightK: 0.75,
    crack: { line: '255,190,110', g0: '255,225,170', g1: '255,120,40', sh: '#ff7a20', add: true, life: 5.5, pow: 1.1 },
  },
  ice: {
    id: 'ice', spark: [0.8, 0.95, 1], ember: [0.9, 0.97, 1], emberG: 1.2,
    light: 0xa8e6ff, glow: 0x7fd8ff, core: 0xf2fcff, mid: 0x8fe0ff, ring: 0xc8f2ff, circle: 0xbff0ff,
    flashCss: '#e6f8ff', flashK: 0.6, shakeK: 0.8, lightK: 1,
    crack: { line: '225,245,255', g0: '235,250,255', g1: '150,215,255', sh: '#9fe0ff', add: true, life: 9, pow: 0.35 },
  },
  water: {
    id: 'water', spark: [0.5, 0.78, 1], ember: [0.55, 0.8, 1], emberG: 16,
    light: 0x6fb8ff, glow: 0x3f9bff, core: 0xe8f6ff, mid: 0x4fa8ff, ring: 0x9fd8ff, circle: 0x7fc0ff,
    flashCss: '#cfe8ff', flashK: 0.3, shakeK: 0.8, lightK: 1,
    crack: null,
  },
  earth: {
    id: 'earth', spark: [0.9, 0.72, 0.45], ember: [0.75, 0.6, 0.42], emberG: 2,
    light: 0xffc078, glow: 0xd89a50, core: 0xf4e0b8, mid: 0xb8814a, ring: 0xd8b078, circle: 0xe0a860,
    flashCss: '#f0dcc0', flashK: 0, shakeK: 1.7, lightK: 0.24,
    crack: { line: '24,14,8', g0: '0,0,0', g1: '0,0,0', sh: 'rgba(0,0,0,0)', add: false, life: 9, pow: 0.15 },
  },
};

/* ---------- 코드로 그리는 텍스처 ---------- */

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function makeGlowTexture() {
  const c = canvas(64);
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,.55)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeScorchTexture() {
  const c = canvas(128);
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,.85)');
  r.addColorStop(0.6, 'rgba(0,0,0,.5)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function makeCrackTexture(C, R) {
  const gr = (a, b) => a + R() * (b - a);
  const c = canvas(256);
  const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 70);
  r.addColorStop(0, `rgba(${C.g0},${C.add ? 0.95 : 0.5})`);
  r.addColorStop(0.3, `rgba(${C.g1},${C.add ? 0.35 : 0.25})`);
  r.addColorStop(1, `rgba(${C.g1},0)`);
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  g.lineCap = 'round';
  g.shadowColor = C.sh;
  g.shadowBlur = 9;
  const n = 9 + Math.floor(R() * 5);
  for (let i = 0; i < n; i += 1) {
    let a = (i / n) * 6.283 + gr(-0.25, 0.25);
    const len = gr(55, 118);
    let x = 128;
    let y = 128;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 1; s <= 7; s += 1) {
      a += gr(-0.45, 0.45);
      x += (Math.cos(a) * len) / 7;
      y += (Math.sin(a) * len) / 7;
      g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(${C.line},.95)`;
    g.lineWidth = gr(1.2, 3.4) * (C.add ? 1 : 1.6);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

function makeCircleTexture() {
  const c = canvas(512);
  const g = c.getContext('2d');
  g.translate(256, 256);
  g.strokeStyle = 'rgba(190,225,255,1)';
  g.shadowColor = '#4aa0ff';
  g.shadowBlur = 14;
  g.lineWidth = 9;
  g.beginPath(); g.arc(0, 0, 236, 0, 6.2832); g.stroke();
  g.lineWidth = 4;
  g.beginPath(); g.arc(0, 0, 196, 0, 6.2832); g.stroke();
  g.beginPath(); g.arc(0, 0, 92, 0, 6.2832); g.stroke();
  g.lineWidth = 5;
  for (let k = 0; k < 2; k += 1) {
    g.beginPath();
    for (let j = 0; j < 3; j += 1) {
      const b = (k * PI) / 3 + (j * 2 * PI) / 3 - PI / 2;
      if (j) g.lineTo(Math.cos(b) * 194, Math.sin(b) * 194);
      else g.moveTo(Math.cos(b) * 194, Math.sin(b) * 194);
    }
    g.closePath();
    g.stroke();
  }
  for (let m = 0; m < 24; m += 1) {
    const d = (m * PI) / 12;
    g.beginPath();
    g.moveTo(Math.cos(d) * 204, Math.sin(d) * 204);
    g.lineTo(Math.cos(d) * 228, Math.sin(d) * 228);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

function flatMesh(geometry, options) {
  const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, ...options,
  }));
  m.rotation.x = -PI / 2;
  m.visible = false;
  return m;
}

/* ---------- 연출 도구 묶음 ---------- */

// stage: createStage가 돌려준 무대. flashEl: 화면 번쩍임에 쓸 DOM 요소(없어도 된다)
export function createFxKit(stage, { flashEl = null } = {}) {
  const scene = stage.scene;
  const glowTex = makeGlowTexture();
  const scorchTex = makeScorchTexture();
  const circleTex = makeCircleTexture();
  const crackTex = {}; // 원소 id → 텍스처 3장(처음 쓸 때 만든다)
  const texRng = rng(20261125);

  let now = 0; // 연출 시계(초). 2배속이면 두 배로 흐른다

  /* ----- 입자(Points 하나, 1,500칸) ----- */
  const parts = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) parts.push({ on: false });
  let partCursor = 0;
  const pPos = new Float32Array(MAX_PARTICLES * 3);
  const pCol = new Float32Array(MAX_PARTICLES * 4);
  const pSize = new Float32Array(MAX_PARTICLES);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('pcolor', new THREE.BufferAttribute(pCol, 4));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: glowTex }, scale: { value: 600 } },
    vertexShader: 'attribute float size;attribute vec4 pcolor;varying vec4 vC;uniform float scale;void main(){vC=pcolor;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=size*scale/-mv.z;gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'uniform sampler2D map;varying vec4 vC;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vC.rgb,vC.a*a);}',
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);

  // 빈 칸을 찾는다. 다 찼으면 가장 오래된 칸을 덮어쓴다(상한 1,500을 넘지 않는다)
  function particle(owner, p) {
    let slot = -1;
    for (let n = 0; n < MAX_PARTICLES; n += 1) {
      const i = (partCursor + n) % MAX_PARTICLES;
      if (!parts[i].on) { slot = i; break; }
    }
    if (slot < 0) slot = partCursor;
    partCursor = (slot + 1) % MAX_PARTICLES;
    const q = parts[slot];
    q.on = true; q.owner = owner; q.t0 = p.t0; q.life = p.life; q.size = p.size;
    q.x = p.x; q.y = p.y; q.z = p.z; q.vx = p.vx; q.vy = p.vy; q.vz = p.vz;
    q.r = p.r; q.g = p.g; q.b = p.b; q.gv = p.gv || 0;
  }

  function updateParticles() {
    let active = 0;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      const p = parts[i];
      if (!p.on) { pSize[i] = 0; pCol[i * 4 + 3] = 0; continue; }
      const tau = now - p.t0;
      if (tau > p.life) { p.on = false; pSize[i] = 0; pCol[i * 4 + 3] = 0; continue; }
      active += 1;
      if (tau < 0) { pSize[i] = 0; pCol[i * 4 + 3] = 0; continue; }
      const k = 1 - tau / p.life;
      const j = i * 3;
      if (p.gv > 0) {
        const q = fall(p, tau, p.gv, 0.03);
        pPos[j] = q[0]; pPos[j + 1] = q[1]; pPos[j + 2] = q[2];
      } else {
        pPos[j] = p.x + p.vx * tau; pPos[j + 1] = p.y + p.vy * tau; pPos[j + 2] = p.z + p.vz * tau;
      }
      pSize[i] = p.size * (0.4 + 0.6 * k);
      pCol[i * 4] = p.r; pCol[i * 4 + 1] = p.g; pCol[i * 4 + 2] = p.b; pCol[i * 4 + 3] = k;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.pcolor.needsUpdate = true;
    pGeo.attributes.size.needsUpdate = true;
    return active;
  }

  /* ----- 파편(InstancedMesh 하나, 160칸) ----- */
  const debris = [];
  for (let i = 0; i < MAX_DEBRIS; i += 1) debris.push({ on: false });
  let debrisCursor = 0;
  const dMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.2, 0.13, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
    MAX_DEBRIS
  );
  dMesh.frustumCulled = false;
  dMesh.castShadow = true;
  dMesh.receiveShadow = true;
  const dObj = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < MAX_DEBRIS; i += 1) dMesh.setColorAt(i, tmpColor.setHex(0x3a4570));
  scene.add(dMesh);

  function chunk(owner, d) {
    let slot = -1;
    for (let n = 0; n < MAX_DEBRIS; n += 1) {
      const i = (debrisCursor + n) % MAX_DEBRIS;
      if (!debris[i].on) { slot = i; break; }
    }
    if (slot < 0) slot = debrisCursor;
    debrisCursor = (slot + 1) % MAX_DEBRIS;
    Object.assign(debris[slot], d, { on: true, owner });
    dMesh.setColorAt(slot, tmpColor.setHex(d.c));
    dMesh.instanceColor.needsUpdate = true;
  }

  function updateDebris() {
    let active = 0;
    for (let i = 0; i < MAX_DEBRIS; i += 1) {
      const d = debris[i];
      let s = 0;
      if (d.on) {
        const tau = now - d.t0;
        if (tau >= d.life) d.on = false;
        else {
          active += 1;
          if (tau >= 0) {
            const q = fall(d, tau, 22, 0.07);
            s = d.s * Math.min((d.life - tau) / 0.4, 1);
            dObj.position.set(q[0], q[1], q[2]);
            dObj.rotation.set(d.rx + d.wx * q[3], d.ry + d.wy * q[3], d.rz + d.wz * q[3]);
          }
        }
      }
      if (s === 0) dObj.position.set(0, -9, 0);
      dObj.scale.set(s, s, s);
      dObj.updateMatrix();
      dMesh.setMatrixAt(i, dObj.matrix);
    }
    dMesh.instanceMatrix.needsUpdate = true;
    return active;
  }

  /* ----- 충격파 고리 ----- */
  const ringGeo = new THREE.RingGeometry(0.9, 1, 64);
  const rings = [];
  for (let i = 0; i < MAX_RINGS; i += 1) {
    const m = flatMesh(ringGeo, { blending: THREE.AdditiveBlending });
    scene.add(m);
    rings.push({ on: false, m });
  }
  function ring(owner, o) {
    const r = rings.find((x) => !x.on) || rings[0];
    Object.assign(r, o, { on: true, owner });
    r.m.material.color.setHex(o.color);
    r.m.position.set(o.x, o.y, o.z);
  }

  /* ----- 바닥 자국(그을음·균열). 전투가 끝날 때까지 남는다 ----- */
  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const scorches = [];
  const cracks = [];
  for (let i = 0; i < MAX_MARKS; i += 1) {
    const a = flatMesh(planeGeo, { map: scorchTex });
    const b = flatMesh(planeGeo, {});
    scene.add(a);
    scene.add(b);
    scorches.push({ on: false, m: a });
    cracks.push({ on: false, m: b });
  }
  let markCursor = 0;
  function mark(owner, el, t0, x, z, size, R) {
    const index = markCursor % MAX_MARKS;
    markCursor += 1;
    const y = 0.02 + index * 0.003;
    const a = scorches[index];
    Object.assign(a, { on: true, owner, t0, life: 9, base: 0.5, keep: 0.5 });
    a.m.position.set(x, y, z);
    a.m.scale.set(size * 1.1, size * 1.1, 1);
    const b = cracks[index];
    b.on = false;
    b.m.visible = false;
    if (el.crack) {
      if (!crackTex[el.id]) crackTex[el.id] = [0, 1, 2].map(() => makeCrackTexture(el.crack, texRng));
      Object.assign(b, { on: true, owner, t0, life: el.crack.life, base: 1, pow: el.crack.pow });
      b.m.material.map = crackTex[el.id][index % 3];
      b.m.material.blending = el.crack.add ? THREE.AdditiveBlending : THREE.NormalBlending;
      b.m.material.needsUpdate = true;
      b.m.rotation.z = R() * 6.283;
      b.m.position.set(x, y + 0.002, z);
      b.m.scale.set(size, size, 1);
    }
  }

  function updateFlat() {
    for (const r of rings) {
      const tau = now - r.t0;
      if (!r.on || tau < 0) { r.m.visible = false; continue; }
      if (tau >= r.life) { r.on = false; r.m.visible = false; continue; }
      const k = 1 - tau / r.life;
      r.m.visible = true;
      r.m.material.opacity = r.base * k;
      const s = r.start + easeOut(1 - k) * r.grow;
      r.m.scale.set(s, s, 1);
    }
    for (const a of scorches) {
      const tau = now - a.t0;
      if (!a.on || tau < 0) { a.m.visible = false; continue; }
      const k = Math.max(0, 1 - tau / a.life);
      a.m.visible = true;
      a.m.material.opacity = a.base * (a.keep + (1 - a.keep) * k);
    }
    for (const c of cracks) {
      const tau = now - c.t0;
      if (!c.on || tau < 0) { c.m.visible = false; continue; }
      if (tau >= c.life) { c.on = false; c.m.visible = false; continue; }
      c.m.visible = true;
      c.m.material.opacity = c.base * Math.pow(1 - tau / c.life, c.pow || 1);
    }
  }

  /* ----- 번개 줄기: 초당 15번 모양이 바뀐다(같은 시각 = 같은 모양) ----- */
  let bolts = [];
  let boltMeshes = [];
  let boltKey = '';
  function bolt(owner, o) {
    bolts.push({ owner, n: 10, ...o });
  }
  function tube(pts, r, color, opacity) {
    const m = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), pts.length * 2, r, 7, false),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    scene.add(m);
    boltMeshes.push(m);
  }
  function clearBoltMeshes() {
    for (const m of boltMeshes) {
      scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    boltMeshes = [];
  }
  function updateBolts() {
    bolts = bolts.filter((b) => now - b.t0 < b.dur);
    const active = bolts.filter((b) => now >= b.t0);
    // 모양이 바뀌는 순간(1/15초 단위)에만 다시 만든다
    const key = active.map((b) => `${b.seed}:${Math.floor((now - b.t0) * 15 + 1e-6)}`).join('|');
    if (key !== boltKey) {
      boltKey = key;
      clearBoltMeshes();
      for (const b of active) {
        const tau = now - b.t0;
        const fz = Math.floor(tau * 15 + 1e-6);
        const R0 = rng(b.seed * 977 + fz);
        const k = (1 - tau / b.dur) * (0.6 + 0.4 * R0());
        const R = rng(b.seed * 131 + fz);
        const pts = [];
        for (let i = 0; i <= b.n; i += 1) {
          const p = new V3().lerpVectors(b.a, b.b, i / b.n);
          if (i > 0 && i < b.n) {
            p.x += (R() * 2 - 1) * b.jit;
            p.y += (R() * 2 - 1) * b.jit * 0.35;
            p.z += (R() * 2 - 1) * b.jit;
          }
          pts.push(p);
        }
        tube(pts, b.r * 0.75, b.core, 0.9 * k);
        tube(pts, b.r * 2.0, b.mid, 0.3 * k);
        b.k = k;
      }
    }
  }

  /* ----- 기둥(불·물): 위가 열린 원통을 두 겹으로 ----- */
  function makeColumns(topRadius) {
    const geo = new THREE.CylinderGeometry(topRadius, 1, 1, 24, 1, true);
    geo.translate(0, 0.5, 0);
    const list = [];
    for (let i = 0; i < MAX_COLUMNS; i += 1) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      }));
      m.visible = false;
      scene.add(m);
      list.push({ on: false, m });
    }
    return list;
  }
  const columns = { fire: makeColumns(0.22), water: makeColumns(0.85) };
  // o = { kind:'fire'|'water', t0, x, z, H(높이), L(지속), r(반지름), color, op(불투명도), wob(일렁임 위상) }
  function column(owner, o) {
    const list = columns[o.kind];
    const c = list.find((x) => !x.on) || list[0];
    Object.assign(c, o, { on: true, owner });
    c.m.material.color.setHex(o.color);
    c.m.position.set(o.x, 0, o.z);
  }
  function updateColumns() {
    for (const kind of ['fire', 'water']) {
      const fire = kind === 'fire';
      for (const c of columns[kind]) {
        const tau = now - c.t0;
        if (!c.on || tau < 0) { c.m.visible = false; continue; }
        if (tau >= c.L) { c.on = false; c.m.visible = false; continue; }
        const k = tau / c.L;
        const rise = easeOut(Math.min(1, tau / 0.14));
        const h = c.H * rise * (fire ? 1 - 0.25 * k : k < 0.45 ? 1 : 1 - smooth((k - 0.45) / 0.55));
        const r = c.r * (fire ? (1 - 0.45 * k) * (1 + 0.08 * Math.sin(now * 60 + c.wob)) : 1 - 0.2 * k);
        c.m.visible = true;
        c.m.scale.set(r, Math.max(0.01, h), r);
        c.m.material.opacity = c.op * (fire ? 1 - k : 1 - k * k);
      }
    }
  }

  /* ----- 솟는 가시(얼음 결정·바위 가시) -----
     가시는 적별 묶음(group)으로 다룬다. out(사라지기 시작하는 시각)이 있으면 그때 사라지고, 없으면 남는다.
     - 얼음 결정은 빙결 상태의 모습이다: 얼어 있는 적의 결정만 남기고(holdSpikes), 풀리면 부순다(releaseSpikes).
     - 바위 가시는 연출이 끝날 때 가라앉는다. */
  function makeSpikes(segments, material) {
    const geo = new THREE.ConeGeometry(1, 1, segments);
    geo.translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(geo, material, MAX_SPIKES);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    const list = [];
    for (let i = 0; i < MAX_SPIKES; i += 1) list.push({ on: false });
    return { mesh, list };
  }
  const spikes = {
    ice: makeSpikes(5, new THREE.MeshStandardMaterial({
      color: 0xc8eeff, emissive: 0x2f9fe8, emissiveIntensity: 0.3, roughness: 0.15, metalness: 0.1,
      transparent: true, opacity: 0.92, flatShading: true,
    })),
    earth: makeSpikes(6, new THREE.MeshStandardMaterial({ color: 0x7a5c40, roughness: 1, flatShading: true })),
  };
  const SPIKE_OUT = { ice: 0.25, earth: 0.4 }; // 사라지는 데 걸리는 시간(초)
  // o = { kind:'ice'|'earth', group(적 id), t0, x, z, h, r, rx, rz, out(없으면 남는다) }
  function spike(owner, o) {
    const set = spikes[o.kind];
    // 빈 칸을 찾고, 다 찼으면 가장 먼저 솟은 가시를 바꾼다
    let s = set.list.find((x) => !x.on);
    if (!s) s = set.list.reduce((old, x) => (x.t0 < old.t0 ? x : old));
    Object.assign(s, { out: null, burst: false }, o, { on: true, owner });
  }
  const alive = (s, group) => s.on && s.group === group && (s.out == null || s.out > now);
  // 그 적 둘레에 (사라지는 중이 아닌) 가시가 있는가
  function hasSpikes(kind, group) {
    return spikes[kind].list.some((s) => alive(s, group));
  }
  // 그 적의 가시를 남긴다(빙결이 걸렸을 때)
  function holdSpikes(kind, group) {
    for (const s of spikes[kind].list) if (alive(s, group)) s.out = null;
  }
  // 그 적의 가시를 지금부터 없앤다(빙결이 풀렸을 때)
  function releaseSpikes(kind, group) {
    for (const s of spikes[kind].list) if (alive(s, group)) s.out = now;
  }
  // 가시 하나가 사라지기 시작하는 순간: 얼음은 조각이 튀고, 바위는 흙먼지가 인다
  function burstSpike(kind, s) {
    const top = s.h * 0.6;
    if (kind === 'ice') {
      chunk(0, {
        t0: now, x: s.x, y: top, z: s.z, vx: Math.sin(s.rx * 9) * 1.4, vy: 2.2 + s.h, vz: Math.cos(s.rz * 9) * 1.4,
        rx: s.rx * 5, ry: s.rz * 7, rz: 0, wx: 7, wy: -6, wz: 5, life: 0.7, s: 0.9 * SCALE, c: 0xc8eeff,
      });
      for (let i = 0; i < 2; i += 1) {
        particle(0, {
          t0: now, x: s.x, y: top * (0.5 + 0.5 * i), z: s.z, vx: (i ? 1 : -1) * 0.8, vy: 1.6, vz: 0.4,
          life: 0.45, size: 0.22 * SCALE, r: 0.8, g: 0.95, b: 1, gv: 3,
        });
      }
    } else {
      particle(0, {
        t0: now, x: s.x, y: 0.1, z: s.z, vx: Math.sin(s.rx * 9) * 0.6, vy: 0.9, vz: Math.cos(s.rz * 9) * 0.6,
        life: 0.6, size: 0.3 * SCALE, r: 0.75, g: 0.6, b: 0.42, gv: 0,
      });
    }
  }
  function updateSpikes() {
    for (const kind of ['ice', 'earth']) {
      const set = spikes[kind];
      for (let i = 0; i < MAX_SPIKES; i += 1) {
        const s = set.list[i];
        let g = 0;
        let sink = 0;
        if (s.on) {
          const tau = now - s.t0;
          g = tau < 0 ? 0 : pop(Math.min(1, tau / 0.14));
          if (s.out != null && now >= s.out) {
            const k = (now - s.out) / SPIKE_OUT[kind];
            if (k >= 1) {
              s.on = false;
              g = 0;
            } else {
              if (!s.burst) {
                s.burst = true;
                if (g > 0) burstSpike(kind, s);
              }
              if (kind === 'ice') g *= 1 - k * k; // 부서지며 줄어든다
              else sink = k * k; // 땅속으로 가라앉는다
            }
          }
        }
        if (g > 0) {
          dObj.position.set(s.x, -0.05 - s.h * sink, s.z);
          dObj.rotation.set(s.rx, 0, s.rz);
          dObj.scale.set(s.r * g, s.h * g, s.r * g);
        } else {
          dObj.position.set(0, -9, 0);
          dObj.rotation.set(0, 0, 0);
          dObj.scale.set(0, 0, 0);
        }
        dObj.updateMatrix();
        set.mesh.setMatrixAt(i, dObj.matrix);
      }
      set.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /* ----- 투사체(불덩이·얼음 창·물방울·바위) ----- */
  function glowSprite() {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    }));
    s.visible = false;
    scene.add(s);
    return s;
  }
  const iceGeo = new THREE.ConeGeometry(0.13 * PROJ, 0.85 * PROJ, 6);
  iceGeo.rotateX(PI / 2);
  const projMeshes = {
    fire: new THREE.Mesh(new THREE.SphereGeometry(0.2 * PROJ, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffe2a0, fog: false })),
    ice: new THREE.Mesh(iceGeo, new THREE.MeshBasicMaterial({ color: 0xe4f8ff, fog: false })),
    water: new THREE.Mesh(new THREE.SphereGeometry(0.24 * PROJ, 14, 12), new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.9, fog: false })),
    earth: new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 * PROJ), new THREE.MeshStandardMaterial({ color: 0x8a6848, roughness: 1, flatShading: true })),
  };
  projMeshes.earth.castShadow = true;
  for (const m of Object.values(projMeshes)) { m.visible = false; scene.add(m); }
  const projGlow = glowSprite();
  let proj = null; // { owner, kind, t0, dur, from, to, glow }
  function projectile(owner, o) {
    proj = { owner, ...o };
  }
  const tmpV = new V3();
  function updateProjectile() {
    for (const m of Object.values(projMeshes)) m.visible = false;
    projGlow.visible = false;
    if (!proj) return;
    const k = (now - proj.t0) / proj.dur;
    if (k >= 1) { proj = null; return; }
    if (k < 0) return;
    const m = projMeshes[proj.kind];
    m.position.lerpVectors(proj.from, proj.to, k);
    m.position.y += Math.sin(k * PI) * 0.5 * SCALE;
    m.lookAt(tmpV.copy(proj.to));
    m.visible = true;
    if (proj.glow != null) {
      projGlow.material.color.setHex(proj.glow);
      projGlow.position.copy(m.position);
      projGlow.scale.set(1.6 * PROJ, 1.6 * PROJ, 1);
      projGlow.visible = true;
    }
  }

  /* ----- 마법진(큰 기술의 기 모으기) ----- */
  const circleMesh = flatMesh(planeGeo, { map: circleTex, blending: THREE.AdditiveBlending });
  scene.add(circleMesh);
  let circleRec = null; // { owner, t0, charge, out, x, z, size, color }
  function circle(owner, o) {
    circleRec = { owner, ...o };
    circleMesh.material.color.setHex(o.color);
    circleMesh.position.set(o.x, 0.05, o.z);
  }
  function updateCircle() {
    if (!circleRec) { circleMesh.visible = false; return; }
    const c = circleRec;
    const tau = now - c.t0;
    if (tau >= c.charge + c.out) { circleRec = null; circleMesh.visible = false; return; }
    const a = tau < 0 ? 0 : smooth(seg(tau, 0, c.charge * 0.8)) * (1 - seg(tau, c.charge, c.charge + c.out));
    circleMesh.visible = a > 0.01;
    circleMesh.material.opacity = 0.8 * a;
    circleMesh.rotation.z = now * 1.6;
    const s = c.size * (0.7 + 0.3 * easeOut(seg(tau, 0, c.charge * 0.7)));
    circleMesh.scale.set(s, s, 1);
  }

  /* ----- 손끝의 빛(기 모으는 동안) ----- */
  const handGlow = glowSprite();
  let handRec = null; // { owner, t0, life, x, y, z, color, size }
  function hand(owner, o) {
    handRec = { owner, ...o };
    handGlow.material.color.setHex(o.color);
    handGlow.position.set(o.x, o.y, o.z);
  }
  function updateHand() {
    if (!handRec) { handGlow.visible = false; return; }
    const h = handRec;
    const tau = now - h.t0;
    if (tau >= h.life) { handRec = null; handGlow.visible = false; return; }
    if (tau < 0) { handGlow.visible = false; return; }
    const ch = smooth(seg(tau, 0, h.life * 0.7)) * (1 - seg(tau, h.life * 0.85, h.life));
    const s = (0.25 + 1.9 * ch) * (1 + 0.15 * Math.sin(now * 22)) * h.size;
    handGlow.visible = true;
    handGlow.scale.set(s, s, 1);
    handGlow.material.opacity = Math.min(0.6, 0.1 + 0.4 * ch);
  }

  /* ----- 명중 순간 터지는 빛(기본 스킬이 맞는 자리) ----- */
  const burstSprites = [glowSprite(), glowSprite()];
  for (const sprite of burstSprites) sprite.material.depthTest = false; // 맞은 도형에 가려지지 않게 항상 앞에 그린다
  let bursts = []; // { owner, t0, life, x, y, z, color, size }
  function burst(owner, o) {
    bursts.push({ owner, life: 0.26, ...o });
  }
  function updateBursts() {
    bursts = bursts.filter((b) => now - b.t0 < b.life);
    const active = bursts.filter((b) => now >= b.t0).slice(-burstSprites.length);
    burstSprites.forEach((sprite, i) => {
      const b = active[i];
      if (!b) { sprite.visible = false; return; }
      const k = (now - b.t0) / b.life;
      const size = b.size * (0.4 + 1.6 * easeOut(k));
      sprite.visible = true;
      sprite.material.color.setHex(b.color);
      sprite.material.opacity = 0.9 * (1 - k * k);
      sprite.position.set(b.x, b.y, b.z);
      sprite.scale.set(size, size, 1);
    });
  }

  /* ----- 타격 조명(가장 센 하나만 그림자) · 화면 번쩍임 · 흔들림 · 카메라 ----- */
  const strikeLight = new THREE.PointLight(0xffffff, 0, 26 * SCALE, 2);
  strikeLight.castShadow = true;
  strikeLight.shadow.mapSize.set(STRIKE_SHADOW_SIZE, STRIKE_SHADOW_SIZE);
  strikeLight.shadow.bias = -0.002;
  strikeLight.position.set(0, 3, 0);
  scene.add(strikeLight);
  const fillLights = [0, 1].map(() => {
    const l = new THREE.PointLight(0xffffff, 0, 16 * SCALE, 2);
    scene.add(l);
    return l;
  });
  const allLights = [strikeLight, ...fillLights];

  let pulses = []; // 조명: { owner, t0, x, y, z, power, decay, color }
  let flashes = []; // 화면 번쩍임: { owner, t0, amount, decay, css }
  let shakes = []; // 흔들림: { owner, t0, amp, decay }
  let cams = []; // 카메라 다가가기: { owner, t0, dur, x, z, amount }
  const light = (owner, o) => pulses.push({ owner, ...o });
  const flash = (owner, o) => flashes.push({ owner, ...o });
  const shake = (owner, o) => shakes.push({ owner, ...o });
  const camera = (owner, o) => cams.push({ owner, ...o });

  function updateScreen() {
    pulses = pulses.filter((p) => now - p.t0 < 2.5);
    const lit = [];
    for (const p of pulses) {
      const tau = now - p.t0;
      if (tau < 0) continue;
      const v = p.power * LIGHT_K * E(-tau * p.decay);
      if (v > 0.02) lit.push([v, p]);
    }
    lit.sort((a, b) => b[0] - a[0]);
    allLights.forEach((l, i) => {
      const item = lit[i];
      if (item) {
        l.intensity = item[0];
        l.color.setHex(item[1].color);
        l.position.set(item[1].x, item[1].y, item[1].z);
      } else {
        l.intensity = 0;
      }
    });

    flashes = flashes.filter((f) => now - f.t0 < 1.5);
    let amount = 0;
    let css = null;
    for (const f of flashes) {
      const tau = now - f.t0;
      if (tau < 0) continue;
      amount += f.amount * E(-tau * f.decay);
      css = f.css;
    }
    if (flashEl) {
      if (css) flashEl.style.background = css;
      flashEl.style.opacity = Math.min(amount, 0.2).toFixed(3);
    }

    shakes = shakes.filter((s) => now - s.t0 < 2.5);
    let amp = 0;
    for (const s of shakes) {
      const tau = now - s.t0;
      if (tau >= 0) amp += s.amp * E(-tau * s.decay);
    }
    amp *= SCALE;
    stage.setShake(Math.sin(now * 83) * amp, Math.cos(now * 71) * amp * 0.8);

    cams = cams.filter((c) => now - c.t0 < c.dur);
    let push = 0;
    let fx = 0;
    let fz = 0;
    for (const c of cams) {
      const tau = now - c.t0;
      if (tau < 0) continue;
      const k = smooth(seg(tau, 0, c.dur * 0.3)) * (1 - smooth(seg(tau, c.dur * 0.62, c.dur))) * c.amount;
      if (k > push) { push = k; fx = c.x; fz = c.z; }
    }
    stage.setShot(push, fx, fz);
  }

  /* ----- 자주 쓰는 입자 묶음(원본의 sparks·embers·fireUp·chunks) ----- */
  // R: 그 연출의 난수. p: {x, z}. 크기·속도에는 SCALE이 곱해진다
  function sparks(owner, R, el, t0, p, n, y = 0.2, pw = 1) {
    const gr = (a, b) => a + R() * (b - a);
    for (let i = 0; i < n; i += 1) {
      const a = R() * 6.283;
      const s = gr(2, 11) * pw * SCALE;
      particle(owner, {
        t0, x: p.x, y, z: p.z, vx: Math.cos(a) * s, vy: gr(1, 8) * pw * SCALE, vz: Math.sin(a) * s,
        life: gr(0.15, 0.5), size: gr(0.12, 0.3) * SCALE, r: el.spark[0], g: el.spark[1], b: el.spark[2], gv: 14 * SCALE,
      });
    }
  }
  function embers(owner, R, el, t0, p, n, pw = 1, y = 0.15) {
    const gr = (a, b) => a + R() * (b - a);
    for (let i = 0; i < n; i += 1) {
      const a = R() * 6.283;
      const s = gr(0.5, 4.5) * pw * SCALE;
      particle(owner, {
        t0, x: p.x + gr(-0.4, 0.4) * SCALE, y, z: p.z + gr(-0.4, 0.4) * SCALE,
        vx: Math.cos(a) * s, vy: gr(2.5, 7.5) * pw * SCALE, vz: Math.sin(a) * s,
        life: gr(0.8, 2.2) * 0.7, size: gr(0.09, 0.2) * (el.id === 'water' ? 1.5 : 1) * SCALE,
        r: el.ember[0], g: el.ember[1] * gr(0.8, 1.1), b: el.ember[2], gv: el.emberG * SCALE,
      });
    }
  }
  function fireUp(owner, R, t0, p, n, pw = 1) {
    const gr = (a, b) => a + R() * (b - a);
    for (let i = 0; i < n; i += 1) {
      particle(owner, {
        t0: t0 + gr(0, 0.28), x: p.x + gr(-0.6, 0.6) * pw * SCALE, y: gr(0, 1.2) * SCALE, z: p.z + gr(-0.6, 0.6) * pw * SCALE,
        vx: gr(-0.7, 0.7) * SCALE, vy: gr(4, 11) * pw * SCALE, vz: gr(-0.7, 0.7) * SCALE,
        life: gr(0.35, 0.8), size: gr(0.2, 0.45) * SCALE, r: 1, g: gr(0.3, 0.7), b: 0.08, gv: 0,
      });
    }
  }
  function chunks(owner, R, t0, p, n, pw = 1, y0 = 0.15, color = 0x3a4570, big = 1) {
    const gr = (a, b) => a + R() * (b - a);
    for (let i = 0; i < n; i += 1) {
      const a = R() * 6.283;
      const s = gr(1.5, 6) * pw * SCALE;
      chunk(owner, {
        t0, x: p.x + Math.cos(a) * 0.3 * SCALE, y: y0, z: p.z + Math.sin(a) * 0.3 * SCALE,
        vx: Math.cos(a) * s, vy: gr(4, 10) * pw * SCALE, vz: Math.sin(a) * s,
        rx: gr(0, 6), ry: gr(0, 6), rz: gr(0, 6), wx: gr(-9, 9), wy: gr(-9, 9), wz: gr(-9, 9),
        life: gr(1.5, 2.5) * 0.6, s: gr(0.8, 1.8) * big * SCALE, c: color,
      });
    }
  }

  // 땅에 꽂히는 타격 하나(원본의 STRIKES 한 줄): 스파크·불티·파편·자국·고리·조명·번쩍임·흔들림
  // big=true면 큰 기술의 한 발, false면 기본 스킬의 명중
  function strike(owner, R, el, t0, p, big) {
    const water = el.id === 'water';
    const fire = el.id === 'fire';
    const bolt0 = el.id === 'lightning';
    const emberCount = bolt0 ? (big ? 26 : 0) : fire ? (big ? 40 : 14) : water ? (big ? 80 : 26) : big ? 34 : 10;
    sparks(owner, R, el, t0, p, big ? 40 : 12, 0.2, big ? 1.2 : 1);
    embers(owner, R, el, t0, p, emberCount, (big ? 1.15 : 1) * (water ? 1.45 : 1));
    chunks(owner, R, t0, p, (el.id === 'earth' ? 2 : 1) * (big ? 9 : 3), big ? 1.1 : 0.75);
    if (fire) fireUp(owner, R, t0, p, big ? 70 : 26, big ? 1 : 0.6);
    mark(owner, el, t0, p.x, p.z, (big ? 5.4 : 3.4) * SCALE, R);
    if (water) {
      for (const delay of [0.1, 0.24]) {
        ring(owner, { t0: t0 + delay, x: p.x, y: 0.08, z: p.z, life: 0.55, base: 0.4, grow: (big ? 4.6 : 2.6) * SCALE, start: 0.3 * SCALE, color: el.ring });
      }
    }
    if (big) ring(owner, { t0, x: p.x, y: 0.09, z: p.z, life: 0.45, base: 0.45, grow: 5.6 * SCALE, start: 0.3 * SCALE, color: el.ring });
    light(owner, { t0, x: p.x, y: (big ? 3.2 : 2.4) * SCALE, z: p.z, power: (big ? 5 : 2.4) * el.lightK, decay: big ? 5 : 8, color: el.light });
    if (big) flash(owner, { t0, amount: 0.22 * el.flashK, decay: 8, css: el.flashCss });
    shake(owner, { t0, amp: (big ? 0.3 : 0.08) * el.shakeK, decay: big ? 4.5 : 8 });
  }

  /* ----- 시계·정리 ----- */

  function update() {
    const particles = updateParticles();
    const debrisCount = updateDebris();
    updateFlat();
    updateBolts();
    updateColumns();
    updateSpikes();
    updateProjectile();
    updateCircle();
    updateHand();
    updateBursts();
    updateScreen();
    stats.particles = particles;
    stats.debris = debrisCount;
    stats.spikes = spikes.ice.list.filter((x) => x.on).length + spikes.earth.list.filter((x) => x.on).length;
    stats.iceHeld = spikes.ice.list.filter((x) => x.on && x.out == null).length;
    stats.marks = scorches.filter((x) => x.on).length;
  }

  // 지금 쓰이고 있는 수(검수용): 입자, 파편, 가시(사라지는 중인 것 포함), 남아 있을 얼음 결정, 바닥 자국
  const stats = { particles: 0, debris: 0, spikes: 0, iceHeld: 0, marks: 0 };

  function advance(dt) {
    now += dt;
  }

  // 연출 하나를 끝낸다(다 재생됐거나 건너뛰었을 때).
  // 날아다니던 것은 풀에 돌려주고, 남아야 하는 것(얼어 있는 적의 결정·바닥 자국)은 다 자란 모습으로 둔다.
  function finish(owner) {
    for (const p of parts) if (p.on && p.owner === owner) p.on = false;
    for (const d of debris) if (d.on && d.owner === owner) d.on = false;
    for (const r of rings) if (r.on && r.owner === owner) r.on = false;
    for (const kind of ['fire', 'water']) for (const c of columns[kind]) if (c.on && c.owner === owner) c.on = false;
    bolts = bolts.filter((b) => b.owner !== owner);
    pulses = pulses.filter((x) => x.owner !== owner);
    flashes = flashes.filter((x) => x.owner !== owner);
    shakes = shakes.filter((x) => x.owner !== owner);
    cams = cams.filter((x) => x.owner !== owner);
    if (proj && proj.owner === owner) proj = null;
    if (circleRec && circleRec.owner === owner) circleRec = null;
    if (handRec && handRec.owner === owner) handRec = null;
    bursts = bursts.filter((x) => x.owner !== owner);
    // 가시: 사라질 예정이던 것은 지금 사라지고, 남을 것은 다 자란 모습으로 둔다
    const past = now - 60;
    for (const kind of ['ice', 'earth']) {
      for (const s of spikes[kind].list) {
        if (!s.on || s.owner !== owner) continue;
        if (s.out != null) s.out = Math.min(s.out, now);
        else s.t0 = Math.min(s.t0, past);
      }
    }
    for (const a of scorches) if (a.on && a.owner === owner) a.t0 = Math.min(a.t0, now);
    for (const c of cracks) if (c.on && c.owner === owner) c.t0 = Math.min(c.t0, now);
  }

  // 새 전투가 시작될 때 무대를 깨끗이 치운다(얼음 결정·바위 가시·균열·그을음 포함)
  function clearField() {
    for (const p of parts) p.on = false;
    for (const d of debris) d.on = false;
    for (const r of rings) r.on = false;
    for (const a of scorches) a.on = false;
    for (const c of cracks) c.on = false;
    for (const kind of ['fire', 'water']) for (const c of columns[kind]) c.on = false;
    for (const kind of ['ice', 'earth']) for (const s of spikes[kind].list) s.on = false;
    bolts = [];
    pulses = [];
    flashes = [];
    shakes = [];
    cams = [];
    proj = null;
    circleRec = null;
    handRec = null;
    bursts = [];
    update();
  }

  function resize() {
    const fov = stage.camera.fov;
    const height = stage.renderer.domElement.height; // 그리기 버퍼 높이(px)
    pMat.uniforms.scale.value = (height * 0.5) / Math.tan((fov * PI) / 360);
  }

  // 저사양 모드: 타격 조명 그림자를 끈다
  function setLowSpec(on) {
    strikeLight.castShadow = !on;
  }

  let ownerCount = 0;
  const newOwner = () => { ownerCount += 1; return ownerCount; };

  return {
    get now() { return now; },
    stats, advance, update, finish, clearField, resize, setLowSpec, newOwner,
    particle, chunk, ring, mark, bolt, column, spike, hasSpikes, holdSpikes, releaseSpikes,
    projectile, circle, hand, burst, light, flash, shake, camera,
    sparks, embers, fireUp, chunks, strike,
  };
}
