import type { Appearance } from '@/lib/game/types';

export const SKIN = ['#fde3cf', '#f5cba7', '#e8b48a', '#d19a6a', '#b07a4f', '#8d5a3b', '#6b4229', '#4a2d1c'];
export const HAIR_COLORS = ['#1b1b1b', '#4a2c17', '#8b5a2b', '#d4a24c', '#b33a2b', '#7b5cff'];
export const HAIR_STYLES = ['Short', 'Buzz', 'Afro', 'Curly', 'Long', 'Bun', 'Braids', 'Mohawk', 'Bald', 'Ponytail'];
export const BODY_TYPES = ['slim', 'average', 'athletic', 'curvy'] as const;
export const OUTFITS = ['streetwear', 'business', 'casual', 'club'] as const;

const OUTFIT_COLORS: Record<string, { top: string; bottom: string; accent: string }> = {
  streetwear: { top: '#e4572e', bottom: '#3d405b', accent: '#f2f2f2' },
  business: { top: '#1e2a4a', bottom: '#1e2a4a', accent: '#c9a227' },
  casual: { top: '#3a86ff', bottom: '#4361a6', accent: '#ffffff' },
  club: { top: '#141414', bottom: '#141414', accent: '#ff3fa4' },
};

function hair(style: number, color: string) {
  switch (style % 10) {
    case 0: return <path d="M29 30c0-12 9-18 21-18s21 6 21 18c-4-6-10-8-21-8s-17 2-21 8z" fill={color} />;
    case 1: return <path d="M30 28c1-10 9-14 20-14s19 4 20 14c-5-4-12-5-20-5s-15 1-20 5z" fill={color} opacity={0.85} />;
    case 2: return <path d="M31 30c-2-14 7-22 19-22s21 8 19 22c-4-7-10-9-19-9s-15 2-19 9z" fill={color} />;
    case 3: return <g fill={color}>{[30, 38, 46, 54, 62, 70].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 18 : 22} r="8" />)}</g>;
    case 4: return <path d="M29 30c0-12 9-18 21-18s21 6 21 18c-4-6-10-8-21-8s-17 2-21 8z" fill={color} />;
    case 5: return <g fill={color}><circle cx="50" cy="8" r="8" /><path d="M29 30c0-12 9-18 21-18s21 6 21 18c-4-6-10-8-21-8s-17 2-21 8z" /></g>;
    case 6: return <g fill={color}><path d="M29 30c0-12 9-18 21-18s21 6 21 18c-4-6-10-8-21-8s-17 2-21 8z" />{[31, 36, 64, 69].map(x => <rect key={x} x={x - 2} y="28" width="4" height="30" rx="2" />)}</g>;
    case 7: return <rect x="45" y="4" width="10" height="20" rx="4" fill={color} />;
    case 8: return null;
    default: return <g fill={color}><path d="M29 30c0-12 9-18 21-18s21 6 21 18c-4-6-10-8-21-8s-17 2-21 8z" /><path d="M66 22c10 4 10 20 4 30" stroke={color} strokeWidth="7" fill="none" strokeLinecap="round" /></g>;
  }
}

export function Avatar({ a, size = 64, title, x, y }: { a: Appearance; size?: number; title?: string; x?: number; y?: number }) {
  const skin = SKIN[a.skin % SKIN.length];
  const hc = HAIR_COLORS[a.hairColor % HAIR_COLORS.length];
  const o = OUTFIT_COLORS[a.outfit] ?? OUTFIT_COLORS.casual;
  const w = { slim: 30, average: 36, athletic: 42, curvy: 40 }[a.body] ?? 36;
  const hip = a.body === 'curvy' ? 44 : w - 4;
  return (
    <svg x={x} y={y} width={size} height={size * 1.3} viewBox="0 0 100 130" role="img" aria-label={title ?? 'Avatar'}>
      {/* legs */}
      <path d={`M${50 - hip / 2} 92 L${50 - hip / 2 + 2} 128 L48 128 L50 100 L52 128 L${50 + hip / 2 - 2} 128 L${50 + hip / 2} 92 Z`} fill={o.bottom} />
      {/* torso */}
      <path d={`M${50 - w / 2} 58 Q50 52 ${50 + w / 2} 58 L${50 + hip / 2} 94 L${50 - hip / 2} 94 Z`} fill={o.top} />
      {/* arms */}
      <rect x={50 - w / 2 - 8} y="60" width="8" height="30" rx="4" fill={a.outfit === 'club' ? skin : o.top} />
      <rect x={50 + w / 2} y="60" width="8" height="30" rx="4" fill={a.outfit === 'club' ? skin : o.top} />
      <circle cx={50 - w / 2 - 4} cy="92" r="4" fill={skin} />
      <circle cx={50 + w / 2 + 4} cy="92" r="4" fill={skin} />
      {a.outfit === 'business' && <path d="M50 58 L47 64 L50 84 L53 64 Z" fill={o.accent} />}
      {a.outfit === 'streetwear' && <path d={`M${50 - w / 2 + 4} 58 Q50 70 ${50 + w / 2 - 4} 58`} stroke={o.accent} strokeWidth="2" fill="none" />}
      {a.outfit === 'casual' && <text x="50" y="80" textAnchor="middle" fontSize="9" fontWeight="700" fill={o.accent}>NY</text>}
      {a.outfit === 'club' && <g fill={o.accent}><circle cx="44" cy="70" r="1.5" /><circle cx="56" cy="76" r="1.5" /><circle cx="48" cy="84" r="1.5" /></g>}
      {/* neck + head */}
      <rect x="45" y="46" width="10" height="10" fill={skin} />
      {a.hair % 10 === 2 && <circle cx="50" cy="28" r="25" fill={hc} />}
      {a.hair % 10 === 4 && <rect x="27" y="22" width="46" height="36" rx="10" fill={hc} />}
      <ellipse cx="50" cy="32" rx="19" ry="21" fill={skin} />
      <circle cx="43" cy="33" r="2.2" fill="#1a1a1a" />
      <circle cx="57" cy="33" r="2.2" fill="#1a1a1a" />
      <path d="M44 42 Q50 46 56 42" stroke="#1a1a1a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {hair(a.hair, hc)}
    </svg>
  );
}
