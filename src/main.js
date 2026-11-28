// 엘리멘탈 턴즈 — 시작점
// M0: 바닥과 조명만 있는 빈 3D 무대를 띄운다.
// (M2에서 무대 코드는 src/view/stage.js로 옮기고, 여기에는 화면 전환만 남긴다.)
// three.js는 index.html에서 vendor/three.min.js(r128)로 먼저 불러온 전역 THREE를 쓴다.

const THREE = window.THREE;

// 화면 기준과 성능 상한(설계서 2장·11장)
const BASE_W = 720;
const BASE_H = 1280;
const PIXEL_RATIO_MAX_PC = 2;
const PIXEL_RATIO_MAX_PHONE = 1.5;
const SHADOW_MAP_SIZE = 2048;

// 색·조명 값은 원소 연출 참고 장면(reference/elements-scene/S01.html)과 같다
const COLOR_BG = 0x0B1026;
const FLOOR_SIZE = 120;            // 바닥 한 변(월드 단위)
const CSS_FLOOR = '#4a5380';       // 격자 칸 색
const CSS_GRID = '#aab4e6';        // 격자 선 색

const frame = document.getElementById('frame');
const canvas = document.getElementById('stage');
const notice = document.getElementById('notice');

function showNotice(text) {
  notice.textContent = text;
  notice.style.display = 'flex';
}

function isPhone() {
  return window.matchMedia('(pointer: coarse)').matches;
}

function pixelRatio() {
  const max = isPhone() ? PIXEL_RATIO_MAX_PHONE : PIXEL_RATIO_MAX_PC;
  return Math.min(window.devicePixelRatio || 1, max);
}

// 격자 한 칸짜리 무늬를 코드로 그린다(이미지 파일 없이 바닥의 원근이 보이게)
function makeGridTexture() {
  const size = 128;
  const line = 4;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = CSS_FLOOR;
  g.fillRect(0, 0, size, size);
  g.fillStyle = CSS_GRID;
  g.fillRect(0, 0, size, line);
  g.fillRect(0, 0, line, size);
  return new THREE.CanvasTexture(c);
}

function createStage() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLOR_BG);
  scene.fog = new THREE.Fog(COLOR_BG, 16, 42);

  // 고정 카메라: 주인공이 왼쪽 아래, 적이 오른쪽 위에 서는 구도(위치는 M2에서 맞춘다)
  const camera = new THREE.PerspectiveCamera(50, BASE_W / BASE_H, 0.1, 120);
  camera.position.set(5.6, 4.6, 6.6);
  camera.lookAt(0.4, 0.9, -0.6);

  // 바닥: 격자 무늬 평면(자리표시, 1칸 = 월드 1). 바닥 타일 이미지는 M5에서 입힌다
  const floorTex = makeGridTexture();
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

  function resize() {
    const w = frame.clientWidth;
    const h = frame.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, camera);
  }

  return { renderer, scene, camera, resize, render };
}

function start() {
  if (!THREE) {
    showNotice('3D 라이브러리를 불러오지 못했습니다. 새로 고침해 주세요.');
    return;
  }
  let stage;
  try {
    stage = createStage();
  } catch (err) {
    showNotice('이 브라우저에서는 3D 화면을 열 수 없습니다.');
    console.warn('무대 생성 실패:', err);
    return;
  }

  stage.resize();
  if (window.ResizeObserver) {
    new ResizeObserver(stage.resize).observe(frame);
  } else {
    window.addEventListener('resize', stage.resize);
  }

  function loop() {
    stage.render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // 검수용: 콘솔에서 그리기 호출 수 등을 볼 수 있게 열어 둔다
  window.__game = { stage };
}

start();
