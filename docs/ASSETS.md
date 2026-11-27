# 에셋 목록

정렬 값(이미지 크기, 몸 중심, 바닥선, 키, 손바닥 위치, 달리기 순서)은 `assets/sprites/meta.json`에 있다.

| id | 종류 | 프레임 | 파일 | 상태 |
| --- | --- | --- | --- | --- |
| rai_cast | 주인공 주문 동작(배경 제거됨) | 5 | `assets/sprites/rai_cast_0~4.png` | 완료 |
| rai_run | 주인공 달리기(배경 제거·크기 정렬됨) | 8 | `assets/sprites/rai_run_0~7.png` | 완료(다리가 좌우로 번갈지 않음, 4번은 선 자세라 제외) |
| shade | 그림자 적(졸개·마왕 공용) | 1 | `assets/sprites/shade.png` | 완료 |
| floor_tile | 바닥 텍스처(이어 붙는 8×8칸) | 1 | `assets/sprites/floor_tile.jpg` | 완료 |
| rai_hurt | 주인공 피격·쓰러짐 | 1~2 | — | 필요(그전까지 흔들림·붉은 번쩍임으로 대체) |
| imp_fire | 화염 임프 | 1 | — | 자리표시(원소 색 도형) |
| golem_ice | 얼음 골렘 | 1 | — | 자리표시 |
| spirit_bolt | 번개 정령 | 1 | — | 자리표시 |
| turtle_rock | 바위 거북 | 1 | — | 자리표시 |
| sfx | 효과음(원소별) | — | — | 자리표시(코드 합성 예정) |

## 이미지 규칙
- 항목당 1장만 주문한다. 불합격이어도 다시 만들지는 영주가 정한다.
- 인물·적은 단색 초록 배경(#00FF00), 효과·그림자·글자 없이. 효과는 전부 코드로 그린다.
- 새 이미지는 `assets/incoming/`에 받고, 배경 제거·정렬 뒤 `assets/sprites/`로 옮긴다.
- 캐릭터 고정 문구(주인공 라이): a 17-year-old girl with a short silver-white bob and a single long side lock, large bright blue eyes, dark navy short coat with light-blue trim and a high collar, white shirt, black shorts, long dark navy boots, a small blue crystal pendant
