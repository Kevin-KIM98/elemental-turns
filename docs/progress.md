# 진행 기록

- 현재 단계: **M0 (저장소 세팅) — 로컬 확인 완료, GitHub Pages 확인만 남음**
- 다음 할 일
  1. M0 작업을 `main`에 올린다(작업 브랜치 `ccr-8f4f9e7a-d49xmn` → `main`. 방법은 영주가 정한다: PR 머지 또는 직접 푸시 허락)
  2. 영주가 Pages를 켠다(`docs/GITHUB_GUIDE.md` 5장) → https://kevin-kim98.github.io/elemental-turns/ 에서 같은 화면 확인
  3. M1(전투 규칙) 계획 제시
- 결정 대기: `main`에 올리는 방법

## M0 완료 확인
- [x] 로컬 서버에서 `index.html`을 열면 바닥이 보이고 콘솔 오류가 0건이다 (720×1280, 375×812, PC 1280×800에서 확인. 그리기 호출 1회)
- [ ] GitHub Pages 주소에서도 같은 화면이 열린다 (`main` 반영과 Pages 켜기 뒤에 확인)

## 저장소에 이미 들어 있는 것
| 위치 | 내용 |
| --- | --- |
| `CLAUDE.md` | 매 세션 규칙 |
| `docs/` | 설계서, 작업지시서, 에셋 목록, GitHub 가이드 |
| `vendor/` | three.min.js(three@0.128.0), three-bloom.js(블룸 후처리 묶음) — 버전 고정 |
| `assets/sprites/` | 주인공(주문 5프레임, 달리기 8프레임), 그림자 적, 바닥 타일, 정렬 값 `meta.json` |
| `reference/elements-scene/` | 원소 연출 5종의 원본 장면(M3에서 이식할 코드). 게임 코드가 아니다 |
| `index.html`, `src/main.js` | 빈 3D 무대(격자 바닥 자리표시·조명·고정 카메라). M2에서 무대 코드는 `src/view/stage.js`로 옮긴다 |
| `src/battle`, `src/view/fx`, `src/ui`, `data`, `tests`, `tools`, `preview`, `assets/incoming`, `assets/sfx` | 빈 폴더(`.gitkeep`만 있음) |

## 기록
- 2026-11-27 설계서·작업지시서 초안 작성. 저장소 생성(공개), 이름 `elemental-turns` 확정. 문서·고정 라이브러리·스프라이트·참고 장면을 첫 커밋으로 넣음.
- 2026-11-27 설계서 승인. 16장 1번 = 명령형 턴제(주인공 1 대 적 1~3), 2번 = 새 적 4종은 도형 자리표시로 시작.
- 2026-11-27 M0 구현. `index.html` + `src/main.js`로 빈 3D 무대를 띄우고 폴더 구조를 만듦. 헤드리스 브라우저로 콘솔 오류 0건 확인. 바닥은 코드로 그린 격자 무늬(처음에 쓴 1픽셀 격자선은 거의 안 보여서 교체).
