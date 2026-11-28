// 화면에서 쓰는 색·이름·문구(숫자 능력치는 여기 두지 않는다).

export const ELEMENT_ORDER = ['lightning', 'fire', 'ice', 'water', 'earth'];

// 버튼과 도형에 쓰는 원소 색. 번개·얼음·물이 모두 푸른 계열이라
// 버튼에서 헷갈리지 않게 번개는 노랑, 얼음은 옅은 하늘색, 물은 진한 파랑으로 나눴다.
export const ELEMENTS = {
  lightning: { name: '번개', css: '#FFD84A', hex: 0xffd84a },
  fire: { name: '화염', css: '#FF7A2A', hex: 0xff7a2a },
  ice: { name: '얼음', css: '#BFEFFF', hex: 0xbfefff },
  water: { name: '물', css: '#3F8BFF', hex: 0x3f8bff },
  earth: { name: '땅', css: '#B8814A', hex: 0xb8814a },
  none: { name: '무', css: '#8E86C8', hex: 0x6a5fb0 },
};

export const COLORS = {
  bg: 0x0b1026,
  floor: '#4a5380',
  grid: '#aab4e6',
  floorDim: '#262d52',
  gridDim: '#4a5488',
  hero: 0xdfe8ff,
  heroTrim: 0x2a3a78,
  ring: 0xffb45a,
  flash: 0xffffff,
};

// 적의 다음 행동 예고 문구
export function intentText(intent) {
  if (!intent) return '';
  if (intent.blocked) return '행동 못 함';
  switch (intent.type) {
    case 'attack': {
      const times = intent.hits > 1 ? ` ×${intent.hits}` : '';
      return `${intent.heavy ? '강공격' : '공격'} ${intent.amount}${times}`;
    }
    case 'defend': return `방어 ${intent.shield}`;
    case 'charge': return '힘 모으기';
    case 'burn': return '화상 걸기';
    case 'drain': return `에너지 −${intent.energy}`;
    case 'summon': return '소환';
    default: return intent.type;
  }
}

export function intentKind(intent) {
  if (!intent) return 'none';
  if (intent.blocked) return 'blocked';
  if (intent.type === 'attack') return intent.heavy ? 'heavy' : 'attack';
  return intent.type;
}
