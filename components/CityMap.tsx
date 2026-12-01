'use client';
import { useMemo, useRef, useState } from 'react';
import type { GameState } from '@/lib/game/types';
import type { PresencePlayer } from '@/lib/services/types';
import { getCity, isOpen, isWalkable } from '@/lib/game/engine';
import { KIND_ICON, kindColor } from './places';
import { Avatar, SKIN } from './Avatar';

type ViewKey = 'follow' | 'all' | 'manhattan' | 'brooklyn' | 'north';
const VIEWS: Record<Exclude<ViewKey, 'follow'>, { label: string; box: string }> = {
  all: { label: 'All NYC', box: '0 0 600 800' },
  manhattan: { label: 'Manhattan', box: '196 160 200 430' },
  brooklyn: { label: 'Brooklyn', box: '290 430 320 320' },
  north: { label: 'Bronx + Queens', box: '330 20 270 380' },
};
const FOLLOW_W = 170;
const FOLLOW_H = 220;
const OUTFIT_RING: Record<string, string> = { streetwear: '#e4572e', business: '#1e2a4a', casual: '#3a86ff', club: '#ff3fa4' };

function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

export function CityMap({ s, livePos, selected, onSelect, onWalkTo, players, walking }: {
  s: GameState; livePos: { x: number; y: number }; selected: string | null; onSelect: (id: string) => void;
  onWalkTo: (x: number, y: number) => void; players: PresencePlayer[]; walking: boolean;
}) {
  const city = getCity(s.cityId);
  const [view, setView] = useState<ViewKey>('follow');
  const svgRef = useRef<SVGSVGElement>(null);
  const jobPlace = s.job ? city.careers.find(c => c.id === s.job!.careerId)?.placeId : undefined;
  const awake = useMemo(() => players.filter(p => p.status !== 'sleeping'), [players]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of awake) m.set(p.placeId, (m.get(p.placeId) ?? 0) + 1);
    return m;
  }, [awake]);
  const placeXY = useMemo(() => new Map(city.places.map(p => [p.id, p])), [city]);

  const follow = view === 'follow';
  const box = follow ? `${livePos.x - FOLLOW_W / 2} ${livePos.y - FOLLOW_H / 2} ${FOLLOW_W} ${FOLLOW_H}` : VIEWS[view].box;
  const zoomed = view !== 'all';
  const r = follow ? 5.5 : zoomed ? 7 : 9;
  const avatarSize = follow ? 11 : zoomed ? 13 : 18;

  const groundTap = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    onWalkTo(pt.x, pt.y);
  };

  return (
    <div className="map-wrap">
      <div className="row wrap map-views">
        <button className={`btn small ${follow ? 'primary' : ''}`} onClick={() => setView('follow')}>📍 Follow me</button>
        {Object.entries(VIEWS).map(([k, v]) => (
          <button key={k} className={`btn small ${view === k ? 'primary' : ''}`} onClick={() => setView(k as ViewKey)}>{v.label}</button>
        ))}
      </div>
      <svg ref={svgRef} className={`map ${follow ? 'follow' : ''}`} viewBox={box} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Map of New York City. Tap the ground to walk there." onClick={groundTap}>
        <rect x="-300" y="-300" width="1200" height="1400" fill="var(--water)" />
        {city.boroughs.map(b => (
          <g key={b.id}>
            <polygon points={b.points} fill="var(--land)" stroke="#36405a" strokeWidth="1.5" strokeLinejoin="round" />
            <text x={b.labelX} y={b.labelY} fill="#5b6683" fontSize={follow ? 7 : zoomed ? 9 : 13} fontWeight="800" letterSpacing="1" textAnchor="middle" style={{ pointerEvents: 'none' }}>{b.name.toUpperCase()}</text>
          </g>
        ))}
        <polygon points="312,250 340,246 332,322 304,322" fill="#1d3b2c" />
        <circle cx="395" cy="606" r="16" fill="#1d3b2c" />
        {(city.bridges ?? []).map(b => (
          <g key={b.id} style={{ pointerEvents: 'none' }}>
            <line x1={b.a[0]} y1={b.a[1]} x2={b.b[0]} y2={b.b[1]} stroke="#4b5470" strokeWidth={b.width} strokeLinecap="round" />
            <line x1={b.a[0]} y1={b.a[1]} x2={b.b[0]} y2={b.b[1]} stroke="#2a3042" strokeWidth={b.width - 3} strokeLinecap="round" />
            {zoomed && <text x={(b.a[0] + b.b[0]) / 2} y={(b.a[1] + b.b[1]) / 2 - 6} fontSize={follow ? 4.5 : 6} fill="#8b95ad" textAnchor="middle">{b.name}</text>}
          </g>
        ))}
        {city.subway.map(l => (
          <polyline key={l.id} points={l.points.map(p => p.join(',')).join(' ')} fill="none" stroke={l.color} strokeWidth={follow ? 1.5 : zoomed ? 2 : 3} strokeOpacity="0.45" strokeLinejoin="round" strokeLinecap="round" style={{ pointerEvents: 'none' }} />
        ))}
        {city.billboards.map(b => (
          <g key={b.id} aria-label={`Billboard: ${b.brand}`} style={{ pointerEvents: 'none' }}>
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
            <g key={p.id} className="pin" onClick={e => { e.stopPropagation(); onSelect(p.id); }} opacity={closed ? 0.5 : 1}>
              <circle cx={p.x} cy={p.y} r={r * 2.2} fill="transparent" />
              <circle className="dot" cx={p.x} cy={p.y} r={sel ? r + 2 : r} fill={fill} stroke={sel ? '#fff' : '#0b0c10'} strokeWidth={sel ? 1.6 : 1} />
              <text x={p.x} y={p.y + r * 0.38} fontSize={r * 1.05} textAnchor="middle" style={{ pointerEvents: 'none' }}>{KIND_ICON[p.kind]}</text>
              {p.id === jobPlace && <text x={p.x - r - 1} y={p.y - r + 1} fontSize={r * 0.9} textAnchor="middle">💼</text>}
              {n > 0 && !follow && (
                <g style={{ pointerEvents: 'none' }}>
                  <circle cx={p.x + r} cy={p.y - r} r={zoomed ? 4.5 : 5.5} fill="#a78bfa" stroke="#0b0c10" strokeWidth="0.8" />
                  <text x={p.x + r} y={p.y - r + (zoomed ? 1.6 : 2)} fontSize={zoomed ? 5.5 : 6.5} fontWeight="800" fill="#0b0c10" textAnchor="middle">{n}</text>
                </g>
              )}
              {(sel || zoomed) && (
                <text x={p.x} y={p.y + r + (follow ? 5.5 : zoomed ? 7 : 11)} fontSize={follow ? 4.6 : zoomed ? 6 : 10} fill="#e5e7eb" textAnchor="middle" fontWeight="600" style={{ pointerEvents: 'none', paintOrder: 'stroke', stroke: '#0b0c10', strokeWidth: 2 }}>{p.name}</text>
              )}
            </g>
          );
        })}
        {/* other players: each stands near the place they're at and glides across town when their schedule moves them */}
        <g style={{ pointerEvents: 'none' }}>
          {awake.map(pl => {
            const at = placeXY.get(pl.placeId);
            if (!at) return null;
            const h = hash(pl.id);
            const ang = (h % 360) * (Math.PI / 180);
            const rad = 8 + (h % 7);
            const onLand = isWalkable(s.cityId, at.x + Math.cos(ang) * rad, at.y + Math.sin(ang) * rad);
            const x = at.x + Math.cos(ang) * (onLand ? rad : 4);
            const y = at.y + Math.sin(ang) * (onLand ? rad : 4);
            const dur = 5 + (h % 4);
            return (
              <g key={pl.id} className="bot" style={{ transform: `translate(${x}px, ${y}px)`, transition: `transform ${dur}s ease-in-out` }}>
                <circle r={follow ? 2.6 : 3.4} fill={SKIN[pl.appearance.skin % SKIN.length]} stroke={OUTFIT_RING[pl.appearance.outfit] ?? '#888'} strokeWidth={follow ? 1.1 : 1.4} />
                {follow && <text y={-4.5} fontSize="3.6" fill="#c4b5fd" textAnchor="middle" style={{ paintOrder: 'stroke', stroke: '#0b0c10', strokeWidth: 1 }}>{pl.name}</text>}
              </g>
            );
          })}
        </g>
        {/* you */}
        <g style={{ pointerEvents: 'none' }}>
          <ellipse cx={livePos.x} cy={livePos.y} rx={avatarSize * 0.45} ry={avatarSize * 0.15} fill="#000" opacity="0.35" />
          {!walking && (
            <circle cx={livePos.x} cy={livePos.y} r={avatarSize * 0.6} fill="none" stroke="#f7c948" strokeWidth={follow ? 1 : 1.8}>
              <animate attributeName="r" values={`${avatarSize * 0.4};${avatarSize * 0.8};${avatarSize * 0.4}`} dur="1.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="1;0.2;1" dur="1.6s" repeatCount="indefinite" />
            </circle>
          )}
          <g className={walking ? 'walking' : ''} style={{ transformOrigin: `${livePos.x}px ${livePos.y}px`, transformBox: 'view-box' }}>
            <Avatar a={s.player.appearance} size={avatarSize} x={livePos.x - avatarSize / 2} y={livePos.y - avatarSize * 1.3} title="You" />
          </g>
        </g>
      </svg>
    </div>
  );
}
