# GitHub 저장소 생성 가이드 — 엘리멘탈 턴즈

- 작성일: 2026-11-27 · 계정: `Kevin-KIM98` · 저장소 이름(초안): `elemental-turns`
- 저장소 이름을 바꾸면 아래 주소의 `elemental-turns` 부분만 그 이름으로 바꿔 읽으면 된다.
- 화면 문구는 GitHub가 가끔 바꾼다. 문구가 다르면 비슷한 뜻의 항목을 고르면 된다.

## 자주 쓰는 주소

| 용도 | 주소 |
| --- | --- |
| 로그인 | https://github.com/login |
| 새 저장소 만들기 | https://github.com/new |
| 만든 뒤 저장소 | https://github.com/Kevin-KIM98/elemental-turns |
| 파일 직접 올리기 | https://github.com/Kevin-KIM98/elemental-turns/upload/main |
| 저장소 설정 | https://github.com/Kevin-KIM98/elemental-turns/settings |
| 게임 주소 켜기(Pages 설정) | https://github.com/Kevin-KIM98/elemental-turns/settings/pages |
| 게임 플레이 주소(Pages를 켠 뒤) | https://kevin-kim98.github.io/elemental-turns/ |
| 올린 기록(커밋) 보기 | https://github.com/Kevin-KIM98/elemental-turns/commits/main |
| 자동 작업 기록(Actions) | https://github.com/Kevin-KIM98/elemental-turns/actions |
| 설치된 앱의 저장소 권한 | https://github.com/settings/installations |
| 내 저장소 전체 목록 | https://github.com/Kevin-KIM98?tab=repositories |

## 1. 저장소 만들기 (폰·PC 동일, 약 2분)

1. https://github.com/login 에서 `Kevin-KIM98` 계정으로 로그인한다.
2. https://github.com/new 를 연다. (화면 오른쪽 위 **+** 를 누르고 **New repository**를 골라도 같은 화면이다.)
3. 아래대로 채운다.

| 항목 | 입력 |
| --- | --- |
| Owner | `Kevin-KIM98` |
| Repository name | `elemental-turns` |
| Description(선택) | `원소 스킬로 싸우는 3D 턴제 배틀 (three.js)` |
| 공개 범위 | **Public** 또는 **Private** — 아래 2장을 보고 고른다 |
| Add README | **켬(On)** — 꺼 두면 빈 저장소라서 Claude가 처음 연결할 때 번거롭다 |
| Add .gitignore | 선택 안 함(None) — Claude가 M0 단계에서 만든다 |
| Add license | 선택 안 함(None) |

4. **Create repository**를 누른다.
5. 주소창이 `https://github.com/Kevin-KIM98/elemental-turns` 로 바뀌고 README가 보이면 완료다.

**이름 규칙**: 영문·숫자·`.`·`-`·`_`만 쓸 수 있고 100자 이하다. 한글과 띄어쓰기는 쓸 수 없다. 이미 같은 이름의 저장소가 있으면 빨간 경고가 뜬다.

## 2. 공개(Public)와 비공개(Private) 고르기

| | Public(공개) | Private(비공개) |
| --- | --- | --- |
| 코드를 볼 수 있는 사람 | 누구나 | 영주만 |
| 폰에서 주소로 바로 플레이(GitHub Pages) | **무료 요금제에서 가능** | 무료 요금제에서는 **불가**(GitHub Pro 이상 필요) |
| 맞는 경우 | 폰에서 주소 하나로 바로 테스트하고 싶을 때 | 코드를 감추고 싶을 때 |

- **추천: Public.** 이 게임은 비밀 정보가 없고, 폰에서 주소로 바로 열어 보는 것이 개발 속도에 가장 큰 도움이 된다.
- Private으로 만들고 싶다면: 플레이 확인은 Claude가 미리보기 화면으로 보여주거나, PC에서 로컬 서버로 연다. 나중에 Public으로 바꿀 수 있다(저장소 설정 맨 아래 **Danger Zone → Change repository visibility**).
- GitHub Pro를 쓰더라도 **Pages로 올린 게임 주소 자체는 누구나 열 수 있다.** 비공개 저장소라도 주소를 아는 사람은 게임을 볼 수 있다는 뜻이다.
- 공개 저장소에는 토큰·비밀번호·개인 정보를 절대 올리지 않는다.

## 3. Claude에 저장소 연결하기

1. 저장소를 만든 뒤, Claude 대화에 이렇게 보낸다.
   ```
   Kevin-KIM98/elemental-turns 저장소를 연결해줘. 쓰기 권한으로.
   ```
2. Claude가 저장소 추가를 요청하면 승인한다.
3. 연결되면 Claude가 저장소를 내려받고 M0(저장소 세팅)을 시작할 수 있다.

**연결이 거부될 때**
- Claude가 거부 이유와 해결 방법을 알려준다. 그 안내를 먼저 따른다.
- 보통은 Claude의 GitHub 연결이 새 저장소를 볼 권한이 없는 경우다. https://github.com/settings/installations 에서 Claude 앱의 **Configure**를 누르고, **Repository access**에 `elemental-turns`를 추가한다(또는 "All repositories"로 둔다).
- 그래도 안 되면 Claude 설정의 커넥터에서 GitHub를 다시 연결한다.

## 4. 첫 파일 올리기

### 방법 A — Claude가 올린다 (추천)
3장에서 연결한 뒤 이렇게 보낸다.
```
받은 설계서(GAME_DESIGN.md), 작업지시서(WORK_ORDER.md), CLAUDE.md를 저장소에 넣고 M0을 진행해줘. 계획부터 보여줘.
```
넣을 위치는 아래와 같다.

| 파일 | 저장소 안 위치 |
| --- | --- |
| `CLAUDE.md` | 맨 위(루트) |
| `GAME_DESIGN.md` | `docs/GAME_DESIGN.md` |
| `WORK_ORDER.md` | `docs/WORK_ORDER.md` |
| `GITHUB_GUIDE.md` | `docs/GITHUB_GUIDE.md` |

### 방법 B — 웹에서 직접 올린다
1. https://github.com/Kevin-KIM98/elemental-turns/upload/main 을 연다. (저장소 화면에서 **Add file → Upload files**와 같다.)
2. 파일을 끌어다 놓거나 **choose your files**로 고른다.
3. 아래 **Commit changes** 칸에 `문서 추가` 같은 설명을 적고 **Commit changes**를 누른다.
4. 이 방법은 폴더를 만들기 어렵다. `docs/` 폴더에 넣으려면 **Add file → Create new file**에서 파일 이름 칸에 `docs/GAME_DESIGN.md`처럼 `/`를 포함해 적고 내용을 붙여 넣는다.

## 5. 게임 주소 켜기 (GitHub Pages, Public 저장소 기준)

M0이 끝나 `index.html`이 저장소 맨 위에 올라간 뒤에 한다.

1. https://github.com/Kevin-KIM98/elemental-turns/settings/pages 를 연다. (저장소의 **Settings → Pages**)
2. **Build and deployment**의 **Source**를 **Deploy from a branch**로 둔다.
3. **Branch**에서 `main`과 `/ (root)`를 고르고 **Save**를 누른다.
4. 1~2분 기다린 뒤 같은 화면 위쪽에 주소가 뜬다. 주소는 다음과 같다.
   ```
   https://kevin-kim98.github.io/elemental-turns/
   ```
5. 이후에는 `main`에 새 커밋이 올라갈 때마다 자동으로 다시 배포된다(보통 1~2분). 진행 상황은 https://github.com/Kevin-KIM98/elemental-turns/actions 에서 볼 수 있다.

## 6. 폰에서 확인하는 순서

1. Claude가 "커밋·푸시 완료"라고 알리면 1~2분 기다린다.
2. 폰 브라우저로 https://kevin-kim98.github.io/elemental-turns/ 를 연다.
3. 바뀐 내용이 안 보이면 새로 고침을 한다. 그래도 그대로면 주소 끝에 `?v=2`처럼 숫자를 붙여 연다(브라우저가 예전 파일을 기억하고 있을 때).
4. 홈 화면에 추가해 두면 앱처럼 바로 열 수 있다.

## 7. 문제가 생겼을 때

| 증상 | 원인과 해결 |
| --- | --- |
| 게임 주소에서 404 | Pages를 아직 안 켰거나(5장), 배포가 끝나지 않았거나, `index.html`이 저장소 맨 위에 없다 |
| Pages 설정에 "Upgrade" 안내가 뜸 | 비공개 저장소인데 무료 요금제다. Public으로 바꾸거나(2장) Pages 없이 진행한다 |
| 화면이 검게만 나옴 | 폰 브라우저 콘솔 오류일 가능성이 높다. Claude에게 주소와 증상을 알려주면 원인을 찾는다 |
| 저장소 이름을 잘못 지음 | https://github.com/Kevin-KIM98/elemental-turns/settings 맨 위 **Repository name**에서 바꾼다. 게임 주소도 함께 바뀐다 |
| Claude가 올리지 못함(권한 오류) | 3장의 "연결이 거부될 때"를 본다 |
| 저장소를 지우고 싶음 | 설정 맨 아래 **Danger Zone → Delete this repository**. 되돌릴 수 없다 |

## 8. 올리면 안 되는 것

- 토큰, 비밀번호, API 키, `.env` 파일
- 렌더한 영상 파일(용량이 크다. 영상은 저장소가 아니라 대화로 받는다)
- 다른 사람의 그림·음악
