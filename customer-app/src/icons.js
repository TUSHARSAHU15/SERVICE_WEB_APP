export const serviceIcon = (cat) => {
  const key = (cat?.slug || cat?.name || '').toLowerCase();
  if (key.includes('salon')) return 'cut';
  if (key.includes('doctor') || key.includes('medical')) return 'medkit';
  if (key.includes('car')) return 'car-sport';
  if (key.includes('hall')) return 'business';
  if (key.includes('bike')) return 'bicycle';
  if (key.includes('electric') || key.includes('bijli')) return 'flash';
  if (key.includes('plumb')) return 'water';
  if (key.includes('wash')) return 'shirt';
  if (key.includes('krishi') || key.includes('kisan')) return 'leaf';
  return 'construct';
};

export const navIcons = {
  home: 'home',
  bookings: 'calendar',
  chats: 'chatbubble-ellipses',
  profile: 'person',
  earnings: 'wallet',
};

export const TONES = [
  { bg: '#FFF7EE', border: '#F2BE8B', icoBg: '#FFEBD4', ico: '#F58220', circleBg: '#FFF0DF' },
  { bg: '#F2FBF0', border: '#B9DAB2', icoBg: '#E4F4E0', ico: '#2E9B4F', circleBg: '#E7F4E3' },
  { bg: '#EAF5FB', border: '#A9D3E8', icoBg: '#D8EEF9', ico: '#2383A8', circleBg: '#DDF0FA' },
  { bg: '#FFF9EC', border: '#F2D59B', icoBg: '#FFF1D2', ico: '#D9930F', circleBg: '#FFF1D2' },
];

export const toneAt = (i) => TONES[Math.abs(i || 0) % TONES.length];
