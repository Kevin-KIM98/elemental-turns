# 엘리멘탈 턴즈 (Elemental Turns)

번개·화염·얼음·물·땅 다섯 원소 스킬로 싸우는 세로 화면 3D 턴제 배틀 게임(웹, three.js).

- 설계서: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- 작업지시서: [docs/WORK_ORDER.md](docs/WORK_ORDER.md)
- 진행 기록: [docs/progress.md](docs/progress.md)
- GitHub 사용 가이드: [docs/GITHUB_GUIDE.md](docs/GITHUB_GUIDE.md)

현재 상태: M1(전투 규칙) 완료 — 화면은 아직 빈 3D 무대이고, 전투 규칙은 테스트로만 돌아간다.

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
