// 패배 화면과 전체 클리어 화면, 그리고 연습 전투(?stage=N)의 승리 화면.
// 패배: [다시 도전](진입 때 HP로 그 스테이지를 다시) / [타이틀로]. 전체 클리어: [타이틀로].

function el(tag, className, parent, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (parent) parent.appendChild(node);
  return node;
}

export function createOutcome(root, { onRetry, onTitle }) {
  const screen = el('div', 'screen outcome-screen', root);
  screen.hidden = true;
  const title = el('h2', 'outcome-title', screen);
  const sub = el('p', 'outcome-sub', screen);
  const row = el('div', 'title-buttons', screen);
  const retry = el('button', 'btn primary', row, '다시 도전');
  const home = el('button', 'btn', row, '타이틀로');
  retry.type = 'button';
  home.type = 'button';
  retry.addEventListener('click', () => onRetry());
  home.addEventListener('click', () => onTitle());

  // mode: 'defeat'(패배) | 'clear'(전체 클리어) | 'practice'(연습 전투 승리)
  function show({ mode, stage, turns, totalTurns, hp, maxHp }) {
    screen.dataset.mode = mode;
    if (mode === 'clear') {
      title.textContent = '전체 클리어!';
      sub.textContent = `스테이지 ${stage}까지 모두 이겼습니다 · 총 ${totalTurns}턴`;
    } else if (mode === 'practice') {
      title.textContent = '승리!';
      sub.textContent = `스테이지 ${stage} · ${turns}턴 만에 이겼습니다\n연습 전투라 저장되지 않습니다`;
    } else {
      title.textContent = '패배';
      sub.textContent = `스테이지 ${stage} · ${turns}턴에 쓰러졌습니다\n다시 도전하면 HP ${hp} / ${maxHp}에서 시작합니다`;
    }
    retry.textContent = mode === 'practice' ? '다시 하기' : '다시 도전';
    retry.hidden = mode === 'clear';
    home.classList.toggle('primary', mode === 'clear');
    screen.hidden = false;
  }

  function hide() {
    screen.hidden = true;
  }

  return { show, hide, get open() { return !screen.hidden; }, get mode() { return screen.dataset.mode || null; } };
}
