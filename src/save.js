// 저장: 브라우저 localStorage에 진행 상태를 넣고 꺼낸다.
// 저장이 막힌 환경(사생활 보호 모드 등)이나 값이 깨진 경우에도 오류를 내지 않는다.
// 그럴 때는 저장이 없는 것처럼 동작한다(값은 이 페이지가 열려 있는 동안만 기억한다).

const KEY = 'elemental-turns.save.v1';

export function createSave() {
  let memory = null; // 저장이 안 될 때 대신 기억해 두는 값
  let working = true; // localStorage를 쓸 수 있는가

  function storage() {
    try {
      return window.localStorage || null;
    } catch (err) {
      return null;
    }
  }

  // 저장된 값(객체)을 돌려준다. 없거나 읽을 수 없으면 null
  function load() {
    try {
      const box = storage();
      if (!box) {
        working = false;
        return memory;
      }
      const text = box.getItem(KEY);
      if (text == null) return memory;
      return JSON.parse(text);
    } catch (err) {
      working = false;
      return memory;
    }
  }

  function store(value) {
    memory = value;
    try {
      const box = storage();
      if (!box) {
        working = false;
        return false;
      }
      box.setItem(KEY, JSON.stringify(value));
      working = true;
      return true;
    } catch (err) {
      working = false;
      return false;
    }
  }

  function clear() {
    memory = null;
    try {
      const box = storage();
      if (box) box.removeItem(KEY);
    } catch (err) {
      working = false;
    }
  }

  return { load, store, clear, get working() { return working; } };
}
