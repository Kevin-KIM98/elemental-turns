// data/*.json을 읽어 규칙 코드(createEngine)에 넘길 묶음으로 만든다.
// 규칙 코드는 파일을 직접 읽지 않는다(테스트에서는 tests/load-data.mjs가 같은 일을 한다).

const FILES = ['rules', 'skills', 'enemies', 'stages', 'rewards'];
const ROOT = new URL('../', import.meta.url); // 저장소 맨 위(index.html이 있는 곳)

export async function loadData() {
  const entries = await Promise.all(FILES.map(async (name) => {
    const res = await fetch(new URL(`data/${name}.json`, ROOT));
    if (!res.ok) throw new Error(`data/${name}.json을 읽지 못했습니다 (${res.status})`);
    return [name, await res.json()];
  }));
  return Object.fromEntries(entries);
}
