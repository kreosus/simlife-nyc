import type { PlaceKind } from '@/lib/game/city';

export const KIND_ICON: Record<PlaceKind, string> = {
  home: '🏠', shelter: '🛏️', bodega: '🥪', pizza: '🍕', diner: '🍳', truck: '🌯', fine: '🍽️', cafe: '☕',
  bar: '🍻', club: '🪩', rooftop: '🍸', park: '🌳', beach: '🏖️', gym: '🏋️', museum: '🖼️', ferry: '⛴️',
  university: '🎓', office: '🏢', hospital: '🏥', theater: '🎭', store: '👟', studio: '🎨', site: '🏗️', school: '🏫', hub: '🚲',
};

export function kindColor(k: PlaceKind): string {
  if (k === 'home' || k === 'shelter') return '#6b7280';
  if (['bodega', 'pizza', 'diner', 'truck', 'fine', 'cafe'].includes(k)) return '#fb923c';
  if (['bar', 'club', 'rooftop'].includes(k)) return '#f472b6';
  if (['park', 'beach', 'gym', 'museum', 'ferry'].includes(k)) return '#34d399';
  return '#60a5fa';
}

export const MODE_ICON = { walk: '🚶', subway: '🚇', bus: '🚌', taxi: '🚕' } as const;
