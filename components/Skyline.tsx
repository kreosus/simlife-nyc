export function Skyline() {
  const b = [[0, 50], [18, 30], [32, 60], [50, 20], [62, 70], [80, 40], [96, 85], [110, 35], [126, 55], [142, 25], [156, 65], [174, 45], [190, 75], [206, 30], [222, 50], [238, 20], [250, 60], [268, 40]];
  return (
    <svg className="skyline" viewBox="0 0 290 90" width="100%" aria-hidden>
      {b.map(([x, h], i) => <rect key={i} x={x} y={90 - h} width={i % 3 === 0 ? 16 : 14} height={h} fill={i === 6 ? '#f7c948' : '#2a3042'} rx="1" />)}
      <rect x="101" y="0" width="2" height="8" fill="#f7c948" />
      {b.map(([x, h], i) => <rect key={`w${i}`} x={x + 4} y={90 - h + 6} width="3" height="3" fill="#f7c94877" />)}
    </svg>
  );
}
