// 승리·패배 창과 스테이지 고르기.
// 스테이지 고르기는 임시 기능이다. M4에서 타이틀·보상·이어하기로 바뀐다.

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export function createResult(root, { stageCount, onStart }) {
  const overlay = el('div', 'result', root);
  overlay.hidden = true;
  const panel = el('div', 'panel', overlay);
  const title = el('h2', 'title', panel);
  const sub = el('p', 'sub', panel);
  const main = el('div', 'main-buttons', panel);
  const retry = el('button', 'btn primary', main, '다시 하기');
  const next = el('button', 'btn', main, '다음 스테이지');
  const close = el('button', 'btn', main, '닫기');
  el('p', 'pick-label', panel, '스테이지 고르기 (임시)');
  const grid = el('div', 'stage-grid', panel);
  const stageButtons = [];
  for (let id = 1; id <= stageCount; id += 1) {
    const b = el('button', 'btn stage', grid, String(id));
    b.addEventListener('click', () => { hide(); onStart(id); });
    stageButtons.push(b);
  }
  for (const b of [retry, next, close, ...stageButtons]) b.type = 'button';

  let current = 1;
  retry.addEventListener('click', () => { hide(); onStart(current); });
  next.addEventListener('click', () => { hide(); onStart(current + 1); });
  close.addEventListener('click', () => hide());

  function hide() {
    overlay.hidden = true;
  }

  // mode: 'victory' | 'defeat' | 'menu'(전투 중에 스테이지 버튼으로 열었을 때)
  function show({ mode, stageId, turns }) {
    current = stageId;
    overlay.dataset.mode = mode;
    if (mode === 'victory') {
      title.textContent = '승리!';
      sub.textContent = `스테이지 ${stageId} · ${turns}턴 만에 이겼습니다`;
    } else if (mode === 'defeat') {
      title.textContent = '패배';
      sub.textContent = `스테이지 ${stageId} · ${turns}턴에 쓰러졌습니다`;
    } else {
      title.textContent = `스테이지 ${stageId}`;
      sub.textContent = '다른 스테이지로 바꾸거나 처음부터 다시 할 수 있습니다';
    }
    retry.textContent = mode === 'defeat' ? '다시 도전' : '다시 하기';
    next.hidden = !(mode === 'victory' && stageId < stageCount);
    close.hidden = mode !== 'menu';
    stageButtons.forEach((b, i) => b.classList.toggle('current', i + 1 === stageId));
    overlay.hidden = false;
  }

  return { show, hide, get open() { return !overlay.hidden; } };
}
