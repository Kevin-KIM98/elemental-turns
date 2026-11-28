# 엘리멘탈 턴즈 (Elemental Turns)

번개·화염·얼음·물·땅 다섯 원소 스킬로 싸우는 세로 화면 3D 턴제 배틀 게임(웹, three.js).

- 설계서: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- 작업지시서: [docs/WORK_ORDER.md](docs/WORK_ORDER.md)
- 진행 기록: [docs/progress.md](docs/progress.md)
- GitHub 사용 가이드: [docs/GITHUB_GUIDE.md](docs/GITHUB_GUIDE.md)

현재 상태: M0(저장소 세팅) — 바닥과 조명만 있는 빈 3D 무대가 열린다.

## 실행
```
python3 -m http.server 8000
```
그다음 브라우저에서 `http://localhost:8000/` 을 연다. (파일을 더블클릭해서는 열리지 않는다.)

## 테스트
```
node --test tests/          # 전투 규칙 테스트 (M1부터)
node tests/simulate.mjs     # 밸런스 시뮬레이션 (M6부터)
```
