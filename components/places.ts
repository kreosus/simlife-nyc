import type { PlaceKind } from '@/lib/game/city';

export const KIND_ICON: Record<PlaceKind, string> = {
  home: '🏠', shelter: '🛏️', bodega: '🥪', pizza: '🍕', diner: '🍳', truck: '🌯', fine: '🍽️', cafe: '☕',
  bar: '🍻', club: '🪩', rooftop: '🍸', park: '🌳', beach: '🏖️', gym: '🏋️', museum: '🖼️', ferry: '⛴️',
  university: '🎓', office: '🏢', hospital: '🏥', theater: '🎭', store: '👟', studio: '🎨', site: '🏗️', school: '🏫', hub: '🚲',
};

export function kindColor(k: PlaceKind): string {
  if (k === 'home' || k === 'shelter') return '#8a94a8';
  if (['bodega', 'pizza', 'diner', 'truck', 'fine', 'cafe'].includes(k)) return '#ff8a3d';
  if (['bar', 'club', 'rooftop'].includes(k)) return '#ff5fa2';
  if (['park', 'beach', 'gym', 'museum', 'ferry'].includes(k)) return '#22b573';
  return '#3d8bff';
}

/** Soft background for a place's icon badge in panels. */
export function kindTint(k: PlaceKind): string {
  if (k === 'home' || k === 'shelter') return '#eceff4';
  if (['bodega', 'pizza', 'diner', 'truck', 'fine', 'cafe'].includes(k)) return '#ffe9d9';
  if (['bar', 'club', 'rooftop'].includes(k)) return '#ffe1ee';
  if (['park', 'beach', 'gym', 'museum', 'ferry'].includes(k)) return '#dcf5e7';
  return '#e3efff';
}

export const MODE_ICON = { walk: '🚶', subway: '🚇', bus: '🚌', taxi: '🚕' } as const;
