'use client';
import { useMemo, useState } from 'react';
import type { GameState } from '@/lib/game/types';
import type { PresencePlayer } from '@/lib/services/types';
import { getCity, isOpen } from '@/lib/game/engine';
import { KIND_ICON, kindColor } from './places';

const VIEWS: Record<string, { label: string; box: string }> = {
  all: { label: 'All NYC', box: '0 0 600 800' },
  manhattan: { label: 'Manhattan', box: '196 160 200 430' },
  brooklyn: { label: 'Brooklyn', box: '290 430 320 320' },
  north: { label: 'Bronx + Queens', box: '330 20 270 380' },
};

export function CityMap({ s, selected, onSelect, players }: { s: GameState; selected: string | null; onSelect: (id: string) => void; players: PresencePlayer[] }) {
  const city = getCity(s.cityId);
  const me = city.places.find(p => p.id === s.locationId)!;
  const [view, setView] = useState<keyof typeof VIEWS>(() => ({ manhattan: 'manhattan', brooklyn: 'brooklyn', bronx: 'north', queens: 'north' } as Record<string, keyof typeof VIEWS>)[me.borough] ?? 'all');
  const jobPlace = s.job ? city.careers.find(c => c.id === s.job!.careerId)?.placeId : undefined;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of players) if (p.status !== 'sleeping') m.set(p.placeId, (m.get(p.placeId) ?? 0) + 1);
    return m;
  }, [players]);
  const zoomed = view !== 'all';
  const r = zoomed ? 7 : 9;

  return (
    <div className="map-wrap">
      <div className="row wrap" style={{ position: 'absolute', top: 8, left: 8, right: 8, zIndex: 2 }}>
        {Object.entries(VIEWS).map(([k, v]) => (
          <button key={k} className={`btn small ${view === k ? 'primary' : ''}`} onClick={() => setView(k as keyof typeof VIEWS)}>{v.label}</button>
        ))}
      </div>
      <svg className="map" viewBox={VIEWS[view].box} role="img" aria-label="Map of New York City">
        <rect x="-50" y="-50" width="700" height="900" fill="var(--water)" />
        {city.boroughs.map(b => (
          <g key={b.id}>
            <polygon points={b.points} fill="var(--land)" stroke="#36405a" strokeWidth="1.5" strokeLinejoin="round" />
            <text x={b.labelX} y={b.labelY} fill="#5b6683" fontSize={zoomed ? 9 : 13} fontWeight="800" letterSpacing="1" textAnchor="middle">{b.name.toUpperCase()}</text>
          </g>
        ))}
        {/* Central Park and Prospect Park greens */}
        <polygon points="312,250 340,246 332,322 304,322" fill="#1d3b2c" />
        <circle cx="395" cy="606" r="16" fill="#1d3b2c" />
        {city.subway.map(l => (
          <polyline key={l.id} points={l.points.map(p => p.join(',')).join(' ')} fill="none" stroke={l.color} strokeWidth={zoomed ? 2 : 3} strokeOpacity="0.55" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {city.billboards.map(b => (
          <g key={b.id} aria-label={`Billboard: ${b.brand}`}>
            <rect x={b.x - 30} y={b.y - 9} width="60" height="18" rx="3" fill={b.color} opacity="0.9" />
            <text x={b.x} y={b.y - 1} fontSize="6.5" fontWeight="800" fill="#fff" textAnchor="middle">{b.brand}</text>
            <text x={b.x} y={b.y + 6} fontSize="5" fill="#fff" textAnchor="middle">{b.line}</text>
          </g>
        ))}
        {city.places.map(p => {
          const mine = p.id === s.homeId;
          const fill = mine ? '#f7c948' : kindColor(p.kind);
          const closed = !isOpen(p, s.time) && p.kind !== 'home';
          const sel = selected === p.id;
          const n = counts.get(p.id) ?? 0;
          return (
            <g key={p.id} className="pin" onClick={() => onSelect(p.id)} opacity={closed ? 0.5 : 1}>
              <circle className="dot" cx={p.x} cy={p.y} r={sel ? r + 3 : r} fill={fill} stroke={sel ? '#fff' : '#0b0c10'} strokeWidth={sel ? 2 : 1.2} />
              <text x={p.x} y={p.y + r * 0.38} fontSize={r * 1.05} textAnchor="middle" style={{ pointerEvents: 'none' }}>{KIND_ICON[p.kind]}</text>
              {p.id === jobPlace && <text x={p.x - r - 1} y={p.y - r + 1} fontSize={r * 0.9} textAnchor="middle">💼</text>}
              {n > 0 && (
                <g style={{ pointerEvents: 'none' }}>
                  <circle cx={p.x + r} cy={p.y - r} r={zoomed ? 4.5 : 5.5} fill="#a78bfa" stroke="#0b0c10" strokeWidth="0.8" />
                  <text x={p.x + r} y={p.y - r + (zoomed ? 1.6 : 2)} fontSize={zoomed ? 5.5 : 6.5} fontWeight="800" fill="#0b0c10" textAnchor="middle">{n}</text>
                </g>
              )}
              {(sel || zoomed) && (
                <text x={p.x} y={p.y + r + (zoomed ? 7 : 11)} fontSize={zoomed ? 6 : 10} fill="#e5e7eb" textAnchor="middle" fontWeight="600" style={{ pointerEvents: 'none', paintOrder: 'stroke', stroke: '#0b0c10', strokeWidth: 2.5 }}>{p.name}</text>
              )}
            </g>
          );
        })}
        {/* you */}
        <g style={{ pointerEvents: 'none' }}>
          <circle cx={me.x} cy={me.y} r={r + 7} fill="none" stroke="#f7c948" strokeWidth="2.5">
            <animate attributeName="r" values={`${r + 4};${r + 9};${r + 4}`} dur="1.6s" repeatCount="indefinite" />
            <animate attributeName="opacity" values="1;0.3;1" dur="1.6s" repeatCount="indefinite" />
          </circle>
        </g>
      </svg>
      <div className="legend">
        <span className="pill">🟡 You / home</span>
        <span className="pill">🟣 Players here</span>
        <span className="pill">💼 Your job</span>
      </div>
    </div>
  );
}
