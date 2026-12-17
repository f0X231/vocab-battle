export const colors = {
  bg: '#0f1020',
  panel: '#1b1d36',
  panelBorder: '#2c2f55',
  text: '#f4f5ff',
  textDim: '#9aa0c7',
  p1: '#4cc9f0',
  p2: '#f72585',
  hpHigh: '#3ddc84',
  hpMid: '#ffd166',
  hpLow: '#ef476f',
  hpTrack: '#2a2c4a',
  damage: '#ff5d5d',
  block: '#ffd166',
  combo: '#7cf3ff',
  wrong: '#c9c9d6',
  correct: '#2ec27e',
  incorrect: '#e5484d',
  choice: '#262949',
  choicePressed: '#34386a',
  disabled: '#55587a',
} as const;

export const sideColor = (side: 'p1' | 'p2') => (side === 'p1' ? colors.p1 : colors.p2);
