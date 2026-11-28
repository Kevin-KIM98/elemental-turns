// 3D 무대: 바닥, 조명, 고정 카메라, 블룸 후처리.
// three.js는 페이지에서 vendor/three.min.js(r128)로 먼저 불러온 전역 THREE를 쓴다.
// 블룸은 vendor/three-bloom.js가 있을 때만 켠다.

import { COLORS } from './theme.js';

const THREE = window.THREE;

// 성능 상한(설계서 11장)
const PIXEL_RATIO_MAX_PC = 2;
const PIXEL_RATIO_MAX_PHONE = 1.5;
const SHADOW_MAP_SIZE = 2048;
const LOW_FPS = 28; // 이 값 아래로 LOW_FPS_SECONDS 동안 평균이 떨어지면 블룸을 끈다
const LOW_FPS_SECONDS = 2;

const FLOOR_SIZE = 120;
// 값은 원소 연출 참고 장면(reference/elements-scene/S01.html)과 같다
const BLOOM = { strength: 0.45, radius: 0.45, threshold: 0.88 };

function isPhone() {
  return window.matchMedia('(pointer: coarse)').matches;
}

function pixelRatio() {
  const max = isPhone() ? PIXEL_RATIO_MAX_PHONE : PIXEL_RATIO_MAX_PC;
  return Math.min(window.devicePixelRatio || 1, max);
}

// 격자 한 칸짜리 무늬(자리표시). 바닥 타일 이미지는 M5에서 입힌다
function makeGridTexture(dim) {
  const size = 128;
  const line = 4;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = dim ? COLORS.floorDim : COLORS.floor;
  g.fillRect(0, 0, size, size);
  g.fillStyle = dim ? COLORS.gridDim : COLORS.grid;
  g.fillRect(0, 0, size, line);
  g.fillRect(0, 0, line, size);
  return new THREE.CanvasTexture(c);
}

// canvas: 그릴 캔버스, wrap: 캔버스가 꽉 채우는 영역(크기 기준)
// dimFloor: 바닥을 어둡게(원소 연출의 빛이 살도록)
export function createStage(canvas, wrap, { bloom = true, dimFloor = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.bg);
  scene.fog = new THREE.Fog(COLORS.bg, 16, 42);

  // 고정 카메라: 주인공이 왼쪽 아래, 적이 오른쪽 위에 보이는 구도
  const camera = new THREE.PerspectiveCamera(40, 720 / 768, 0.1, 120);
  const camPos = new THREE.Vector3(0.5, 6.0, 9.8);
  const camLook = new THREE.Vector3(0.1, 0.8, -0.1);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // 큰 기술 때만 카메라가 다가갔다 빠진다(push 0~1, 다가갈 곳 x·z). 흔들림은 화면 좌우·상하 값
  const shot = { push: 0, x: 0, z: 0 };
  const shakeOffset = { x: 0, y: 0 };
  const lookNow = new THREE.Vector3();
  function setShot(push, x, z) {
    shot.push = push;
    shot.x = x;
    shot.z = z;
  }
  function setShake(x, y) {
    shakeOffset.x = x;
    shakeOffset.y = y;
  }
  function applyCamera() {
    const k = shot.push;
    lookNow.set(
      camLook.x + (shot.x - camLook.x) * 0.45 * k,
      camLook.y,
      camLook.z + (shot.z - camLook.z) * 0.45 * k
    );
    const dist = 1 - 0.1 * k;
    camera.position.set(
      lookNow.x + (camPos.x - camLook.x) * dist,
      lookNow.y + (camPos.y - camLook.y) * dist,
      lookNow.z + (camPos.z - camLook.z) * dist
    );
    camera.lookAt(lookNow);
    camera.position.x += shakeOffset.x * 0.5;
    camera.position.y += shakeOffset.y * 0.5;
    camera.rotation.z += shakeOffset.x * 0.012;
    camera.updateMatrixWorld();
  }
  // 첫 그리기 전에도 project()가 맞는 자리를 돌려주게, 카메라 계산을 미리 한 번 해 둔다
  // (하지 않으면 전투 시작 첫 프레임에 적 이름표가 엉뚱한 곳에 뜬다)
  applyCamera();

  const floorTex = makeGridTexture(dimFloor);
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(FLOOR_SIZE, FLOOR_SIZE);
  floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 조명: 은은한 전체광 + 그림자를 만드는 방향광 1개
  scene.add(new THREE.AmbientLight(0x6f80b4, 0.5));
  scene.add(new THREE.HemisphereLight(0x8fa6e0, 0x1a1420, 0.35));
  const moon = new THREE.DirectionalLight(0xa9bdf0, 0.75);
  moon.position.set(-7, 14, 7);
  moon.target.position.set(0, 0, -1);
  moon.castShadow = true;
  moon.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  moon.shadow.bias = -0.0006;
  const sc = moon.shadow.camera;
  sc.left = -13; sc.right = 13; sc.top = 13; sc.bottom = -13; sc.near = 1; sc.far = 40;
  sc.updateProjectionMatrix();
  scene.add(moon);
  scene.add(moon.target);

  // 후처리(블룸)
  let composer = null;
  let bloomOn = false;
  if (bloom && THREE.EffectComposer && THREE.UnrealBloomPass) {
    composer = new THREE.EffectComposer(renderer);
    composer.addPass(new THREE.RenderPass(scene, camera));
    composer.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(720, 768), BLOOM.strength, BLOOM.radius, BLOOM.threshold));
    bloomOn = true;
  }

  let width = 1;
  let height = 1;

  function resize() {
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w === 0 || h === 0) return;
    width = w;
    height = h;
    const ratio = pixelRatio();
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    applyCamera();
  }

  // 블룸을 켜면 한 프레임에 여러 번 그리므로, 그리기 호출 수는 프레임 단위로 직접 센다
  renderer.info.autoReset = false;
  let drawCalls = 0;

  function render() {
    applyCamera();
    renderer.info.reset();
    if (bloomOn) composer.render();
    else renderer.render(scene, camera);
    drawCalls = renderer.info.render.calls;
  }

  function setBloom(on) {
    bloomOn = Boolean(on) && composer !== null;
  }

  // 저사양 감시: 평균 프레임이 낮으면 블룸을 끈다(한 번 끄면 다시 켜지 않는다)
  let fpsTime = 0;
  let fpsFrames = 0;
  let lowSpec = false;
  function watchFps(dt) {
    if (lowSpec || !bloomOn) return;
    fpsTime += dt;
    fpsFrames += 1;
    if (fpsTime < LOW_FPS_SECONDS) return;
    if (fpsFrames / fpsTime < LOW_FPS) {
      lowSpec = true;
      setBloom(false);
    }
    fpsTime = 0;
    fpsFrames = 0;
  }

  // 3D 위치 → 무대 영역 안의 화면 좌표(CSS px)
  const tmp = new THREE.Vector3();
  function project(x, y, z) {
    tmp.set(x, y, z).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * width, y: (-tmp.y * 0.5 + 0.5) * height };
  }

  return {
    renderer, scene, camera, resize, render, project, setBloom, watchFps, setShot, setShake,
    get bloomOn() { return bloomOn; },
    get drawCalls() { return drawCalls; },
    get lowSpec() { return lowSpec; },
    get size() { return { width, height }; },
  };
}
