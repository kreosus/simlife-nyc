/** Original stylized NYC skyline for the title screen: brownstones, towers, a water tower and a yellow cab. */
export function Skyline() {
  const b: [number, number, string][] = [
    [0, 46, '#c8644a'], [18, 30, '#a95440'], [32, 62, '#5b7bb5'], [50, 24, '#c8644a'], [62, 74, '#7fa0d6'], [80, 42, '#a95440'],
    [96, 86, '#4a66a0'], [112, 36, '#c8644a'], [126, 58, '#7fa0d6'], [142, 28, '#a95440'], [156, 66, '#5b7bb5'], [174, 44, '#c8644a'],
    [190, 78, '#4a66a0'], [206, 32, '#a95440'], [222, 52, '#7fa0d6'], [238, 22, '#c8644a'], [250, 60, '#5b7bb5'], [268, 40, '#a95440'],
  ];
  return (
    <svg className="skyline" viewBox="0 0 290 100" width="100%" aria-hidden>
      {b.map(([x, h, c], i) => <rect key={i} x={x} y={90 - h} width={i % 3 === 0 ? 16 : 14} height={h} fill={c} rx="2" />)}
      {b.map(([x, h], i) => <g key={`w${i}`}><rect x={x + 3} y={90 - h + 6} width="3" height="4" rx="1" fill="#fff3c2" /><rect x={x + 8} y={90 - h + 6} width="3" height="4" rx="1" fill="#fff3c2" opacity={i % 2 ? 1 : 0.4} /></g>)}
      <rect x="102" y="0" width="2" height="6" fill="#4a66a0" />
      <g transform="translate(20 6)"><rect x="0" y="0" width="12" height="9" rx="2" fill="#8b5a3c" /><path d="M-1 0 L6 -5 L13 0 Z" fill="#6e4530" /><rect x="2" y="9" width="1.5" height="4" fill="#6e4530" /><rect x="8.5" y="9" width="1.5" height="4" fill="#6e4530" /></g>
      <rect x="0" y="90" width="290" height="10" fill="#3a3f4d" />
      <rect x="10" y="94.5" width="20" height="1.5" fill="#ffd75e" /><rect x="60" y="94.5" width="20" height="1.5" fill="#ffd75e" /><rect x="210" y="94.5" width="20" height="1.5" fill="#ffd75e" />
      <g transform="translate(130 83)"><rect x="0" y="2" width="26" height="8" rx="3" fill="#ffc83d" /><rect x="6" y="-2" width="13" height="6" rx="2" fill="#ffc83d" /><rect x="8" y="-1" width="9" height="3" rx="1" fill="#bfe3ff" /><circle cx="6" cy="10" r="2.6" fill="#1d2433" /><circle cx="20" cy="10" r="2.6" fill="#1d2433" /><rect x="10" y="-4" width="5" height="2" rx="1" fill="#1d2433" /></g>
    </svg>
  );
}
