export const SEATS = [
  { name: '빨강', color: '#d92f3c', dark: '#8f1622', soft: '#ffd9d6', pattern: 'stripe' },
  { name: '파랑', color: '#1f63d6', dark: '#123b85', soft: '#d5e4ff', pattern: 'dot' },
  { name: '초록', color: '#1d9a55', dark: '#0f5b31', soft: '#d2f2df', pattern: 'check' },
  { name: '노랑', color: '#f2b200', dark: '#8a6100', soft: '#fff0c2', pattern: 'wave' },
  { name: '보라', color: '#8a3fd1', dark: '#521f85', soft: '#ead9fb', pattern: 'ring' },
  { name: '검정', color: '#3b4048', dark: '#23272d', soft: '#dfe2e6', pattern: 'cross' },
] as const;

/** 지역 36색. 자리 색보다 채도를 낮춰 섞여 보이지 않게 한다. */
export const REGION_COLORS: readonly string[] = [
  '#7fc8b2', '#c9c56b', '#8a9a54', '#e6a578', '#c9a96f', '#d3785c', '#b5674d', '#ddc887',
  '#7ea59a', '#e3b9a4', '#d8848f', '#9b7fa8', '#74b7d3', '#8fae5d', '#6d8fb8', '#c98f5e',
  '#d9c39a', '#a794b5', '#86a3cd', '#5fa878', '#6fc3c9', '#a98656', '#e09a4e', '#eba9ac',
  '#529c9c', '#6a7fc0', '#c27d88', '#a3c9d8', '#7d9f6b', '#b9c4dd', '#647f9f', '#8f7590',
  '#c65a4a', '#d98b6a', '#5b9fbe', '#b5566b',
];

export const INK = '#0e3b43';
export const SEA = '#12616b';
export const SEA_DEEP = '#0c4a54';
export const SAND = '#ecd6a6';
export const SAND_EDGE = '#c9a86a';
export const CREAM = '#fff6e3';
export const ORANGE = '#f08a24';

/** 특수 칸 바탕색 */
export const KIND_COLORS: Readonly<Record<string, string>> = {
  start: '#f08a24', key: '#ffd873', trap: '#5d4a57', lab: '#8fe0d4', tax: '#c9d0cf', jail: '#a7d8e8',
  fund: '#ffb7a1', fee: '#f1d3c6', space: '#26435f', transport: '#e4edf0',
};
