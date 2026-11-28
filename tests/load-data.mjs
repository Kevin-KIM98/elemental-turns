// 테스트·시뮬레이션에서 data/*.json을 읽어 규칙 코드에 넘겨 주는 도우미.
// (규칙 코드는 파일을 직접 읽지 않는다. 브라우저에서는 M2에서 fetch로 읽어 넘긴다.)
import { readFileSync } from 'node:fs';

function read(name) {
  return JSON.parse(readFileSync(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
}

export function loadData() {
  return {
    rules: read('rules'),
    skills: read('skills'),
    enemies: read('enemies'),
    stages: read('stages'),
    rewards: read('rewards'),
  };
}
