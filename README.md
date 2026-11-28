# 엘리멘탈 턴즈 (Elemental Turns)

번개·화염·얼음·물·땅 다섯 원소 스킬로 싸우는 세로 화면 3D 턴제 배틀 게임(웹, three.js).

- 설계서: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- 작업지시서: [docs/WORK_ORDER.md](docs/WORK_ORDER.md)
- 진행 기록: [docs/progress.md](docs/progress.md)
- GitHub 사용 가이드: [docs/GITHUB_GUIDE.md](docs/GITHUB_GUIDE.md)

현재 상태: M4(진행·보상·저장) — 타이틀부터 스테이지 10 전체 클리어까지 이어서 플레이할 수 있다. 캐릭터는 아직 도형 자리표시다. 플레이: https://kevin-kim98.github.io/elemental-turns/

## 실행
```
python3 -m http.server 8000
```
그다음 브라우저에서 `http://localhost:8000/` 을 연다. (파일을 더블클릭해서는 열리지 않는다.)

## 테스트
```
node --test tests/*.test.mjs   # 전투 규칙 테스트
node tests/simulate.mjs        # 밸런스 시뮬레이션 (M6부터)
```
