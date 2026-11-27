# 원소 연출 참고 장면 (게임 코드가 아니다)

숏폼 영상용으로 만든 7초짜리 3D 장면이다. M3(원소 연출 이식)에서 여기 코드를 스킬 단위로 잘라 `src/view/fx/`로 옮긴다. 이 폴더의 파일은 고치지 않는다.

## 열어 보기
로컬 서버를 띄운 뒤(`python3 -m http.server 8000`) 아래 주소를 연다. 주소 끝의 `el` 값으로 원소를 고른다.

```
http://localhost:8000/reference/elements-scene/S01.html?el=lightning   (fire / ice / water / earth)
```

화면은 `window.seek(초)`를 불러야 움직인다. 브라우저 콘솔에서 예를 들어 `seek(2.95)`를 실행하면 큰 기술 순간이 보인다. 0~7초 범위다.

## 구조
- `window.seek(t)` 하나가 화면 전체를 정한다(같은 t = 같은 화면). 시계와 `Math.random`을 쓰지 않고 고정 시드 난수만 쓴다.
- 입자·파편·기둥 붕괴는 "발생 시각 + 초기 속도"에서 현재 위치를 바로 계산한다(`fall` 함수).
- 원소 설정은 `ELS` 표(색, 입자 색, 조명 색, 번쩍임·흔들림 세기, 균열 색).

## 게임으로 옮길 때 가져갈 것
| 가져갈 것 | 장면에서 찾는 곳 |
| --- | --- |
| 원소 설정 표 | `var ELS={...}` |
| 번개 줄기 | `drawBolt`, `tube`, `updateBolts` |
| 투사체(불덩이·얼음 창·물방울·바위) | `PROJ`, `updateProj` |
| 솟는 가시(얼음·땅) | `SPIKES`, `updateSpikes` |
| 기둥(불·물) | `COLS`, `updateCols` |
| 입자·파편 | `sparks`, `embers`, `fireUp`, `chunks`, `updateParticles`, `updateDebris` |
| 바닥 자국·충격파·마법진 | `addFx`, `updateFx`, `makeCrackTex`, `circleTex` |
| 이미지 스프라이트를 세우는 평면(윤곽 그림자 포함) | `billboard`, `setSprite` |
| 조명·그림자·블룸 값 | 장면 앞부분(렌더러·조명 설정) |

## 그대로 쓰면 안 되는 점
- 장면 전체가 시각 하나(t)로 묶여 있다. 게임에서는 연출마다 자기 시작 시각을 갖고, 끝나면 입자·파편을 풀에 반납해야 한다.
- 타격 위치·시각이 `STRIKES` 표에 고정돼 있다. 게임에서는 전투 결과(대상 위치)를 받아야 한다.
- `sprites_image3d.js`는 이미지를 글자로 묶은 파일(약 5MB)이라 게임에는 쓰지 않는다. 게임은 `assets/sprites/`의 이미지 파일을 직접 불러온다.
- 알려진 약점: 물기둥이 유리 블록처럼 보이고, 불기둥은 일렁임이 부족하다.
