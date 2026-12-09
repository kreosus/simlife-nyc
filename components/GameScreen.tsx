'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameEvent, GameState, NeedKey, Result } from '@/lib/game/types';
import type { Account, PresencePlayer, RoomMessage } from '@/lib/services/types';
import {
  tick, clock, weather, money, mood, moodLabel, placeById, homeByPlace, careerById, payFor, isOpen, fmtHours,
  availableActions, doAction, travelQuotes, travel, shiftStatus, workShift, hustlesHere, doHustle, NEED_KEYS,
  isWalkable, walkTo, nearestPlace,
} from '@/lib/game/engine';
import { services } from '@/lib/services';
import { getCity } from '@/lib/game/engine';
const getCityPlaces = (s: GameState) => getCity(s.cityId).places;
import { CityMap } from './CityMap';
import { Avatar } from './Avatar';
import { Phone } from './Phone';
import { writeSave, type SyncStatus } from './Game';
import { KIND_ICON, MODE_ICON, kindTint } from './places';

const NEED_META: Record<NeedKey, { label: string; color: string; icon: string }> = {
  hunger: { label: 'Hunger', color: 'var(--hunger)', icon: '🍔' },
  energy: { label: 'Energy', color: 'var(--energy)', icon: '⚡' },
  fun: { label: 'Fun', color: 'var(--fun)', icon: '🎮' },
  social: { label: 'Social', color: 'var(--social)', icon: '💬' },
  hygiene: { label: 'Hygiene', color: 'var(--hygiene)', icon: '🚿' },
  bladder: { label: 'Bladder', color: 'var(--bladder)', icon: '🚽' },
};

const SYNC_ICON: Record<SyncStatus, string> = { local: '📱', saving: '⏳', saved: '☁️', offline: '⚠️' };
const SYNC_LABEL: Record<SyncStatus, string> = { local: 'Saved in this browser', saving: 'Saving to your account', saved: 'Saved to your account', offline: 'Could not reach the server. Saved in this browser; will retry.' };

interface Toast extends GameEvent { id: number }
type Vec = { x: number; y: number };

const WALK_SPEED = 38; // map units per real second

/** True when a straight walk from a to b stays on land or bridges. */
export function straightWalkable(cityId: string, a: Vec, b: Vec) {
  const n = Math.max(8, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!isWalkable(cityId, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

const KEYMAP: Record<string, 'up' | 'down' | 'left' | 'right'> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};

/** On-screen control pad for phones: press and drag anywhere on it to walk in that direction. */
function Pad({ vec }: { vec: React.MutableRefObject<Vec> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<Vec>({ x: 0, y: 0 });
  const down = useRef(false);
  const set = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    if (m < 0.18) { dx = 0; dy = 0; }
    vec.current = { x: dx, y: dy };
    setKnob({ x: dx * 34, y: dy * 34 });
  };
  const end = () => { down.current = false; vec.current = { x: 0, y: 0 }; setKnob({ x: 0, y: 0 }); };
  const dir = (k: 'up' | 'down' | 'left' | 'right') =>
    (k === 'up' && knob.y < -12) || (k === 'down' && knob.y > 12) || (k === 'left' && knob.x < -12) || (k === 'right' && knob.x > 12) ? 'on' : '';
  return (
    <div ref={ref} className="pad" role="application" aria-label="Control pad. Press and drag to walk."
      onPointerDown={e => { down.current = true; ref.current!.setPointerCapture(e.pointerId); set(e); }}
      onPointerMove={e => { if (down.current) set(e); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <span /><span className={dir('up')}>▲</span><span />
      <span className={dir('left')}>◀</span><i className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} /><span className={dir('right')}>▶</span>
      <span /><span className={dir('down')}>▼</span><span />
    </div>
  );
}

export function GameScreen({ initial, account, sync, syncError, onReset, onSignOut, onUpgrade }: {
  initial: GameState; account: Account; sync: SyncStatus; syncError?: string; onReset: () => void; onSignOut: () => void; onUpgrade?: () => void;
}) {
  const [s, setS] = useState(initial);
  const sRef = useRef(initial);
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [phoneApp, setPhoneApp] = useState<string | null | false>(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [roomVersion, setRoomVersion] = useState(0);
  const toastId = useRef(0);
  const mp = services().multiplayer;
  const [live, setLive] = useState<Vec>(initial.pos);
  const liveRef = useRef<Vec>(initial.pos);
  const keys = useRef(new Set<string>());
  const padVec = useRef<Vec>({ x: 0, y: 0 });
  const walkTarget = useRef<Vec | null>(null);
  const [walking, setWalking] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(true);
  const walkingRef = useRef(false);

  const pushToasts = useCallback((events: GameEvent[]) => {
    if (!events.length) return;
    const fresh = events.slice(-2).map(e => ({ ...e, id: ++toastId.current }));
    setToasts(t => [...t, ...fresh].slice(-2));
    for (const f of fresh) setTimeout(() => setToasts(t => t.filter(x => x.id !== f.id)), f.tone === 'bad' ? 5000 : 3000);
  }, []);

  const apply = useCallback((r: Result) => {
    sRef.current = r.state;
    setS(r.state);
    pushToasts(r.events);
    return r.ok;
  }, [pushToasts]);

  const update = useCallback((fn: (st: GameState) => Result) => apply(fn(sRef.current)), [apply]);

  useEffect(() => { if (syncError) pushToasts([{ tone: 'bad', text: `Couldn't load your online save (${syncError}). Playing from this browser's copy.` }]); }, [syncError, pushToasts]);

  // Real-time clock: at 1x, one real second is one game minute.
  useEffect(() => {
    if (!speed) return;
    const id = setInterval(() => {
      const r = tick(sRef.current, speed);
      apply(r);
      if (mp.pulse(r.state.locationId, r.state.time).length) setRoomVersion(v => v + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [speed, apply, mp]);

  // Free walking: keyboard, control pad, or tap-to-walk, at a steady pace.
  useEffect(() => {
    let raf = 0, last = performance.now(), lastCommit = 0, blockedUntil = 0;
    const commit = (now: number) => {
      lastCommit = now;
      const r = walkTo(sRef.current, liveRef.current.x, liveRef.current.y);
      if (!r.ok) {
        blockedUntil = now + 1500;
        walkTarget.current = null;
        liveRef.current = sRef.current.pos;
        setLive(liveRef.current);
      }
      apply(r);
    };
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let vx = 0, vy = 0;
      const k = keys.current;
      if (k.has('left')) vx -= 1;
      if (k.has('right')) vx += 1;
      if (k.has('up')) vy -= 1;
      if (k.has('down')) vy += 1;
      if (!vx && !vy) { vx = padVec.current.x; vy = padVec.current.y; }
      if (vx || vy) walkTarget.current = null;
      else if (walkTarget.current) {
        const dx = walkTarget.current.x - liveRef.current.x, dy = walkTarget.current.y - liveRef.current.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.6) walkTarget.current = null;
        else { const step = Math.min(1, d / (WALK_SPEED * dt)); vx = (dx / d) * step; vy = (dy / d) * step; }
      }
      const mag = Math.hypot(vx, vy);
      const moving = mag > 0.05 && now > blockedUntil;
      if (moving) {
        if (mag > 1) { vx /= mag; vy /= mag; }
        const p = liveRef.current;
        const cid = sRef.current.cityId;
        let nx = p.x + vx * WALK_SPEED * dt, ny = p.y + vy * WALK_SPEED * dt;
        if (!isWalkable(cid, nx, ny)) {
          if (isWalkable(cid, nx, p.y)) ny = p.y;
          else if (isWalkable(cid, p.x, ny)) nx = p.x;
          else {
            nx = p.x; ny = p.y;
            if (walkTarget.current) { walkTarget.current = null; pushToasts([{ tone: 'bad', text: 'Water ahead. Cross on a bridge or take the subway.' }]); }
          }
        }
        liveRef.current = { x: nx, y: ny };
        setLive(liveRef.current);
      }
      if (moving !== walkingRef.current) { walkingRef.current = moving; setWalking(moving); }
      if ((moving && now - lastCommit > 200) || (!moving && lastCommit && now - lastCommit > 200 && (liveRef.current.x !== sRef.current.pos.x || liveRef.current.y !== sRef.current.pos.y))) commit(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [apply, pushToasts]);

  // Keyboard: arrows or WASD.
  useEffect(() => {
    const typing = (e: KeyboardEvent) => { const t = e.target as HTMLElement | null; return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); };
    const kd = (e: KeyboardEvent) => { const d = KEYMAP[e.code]; if (!d || typing(e)) return; e.preventDefault(); keys.current.add(d); };
    const ku = (e: KeyboardEvent) => { const d = KEYMAP[e.code]; if (d) keys.current.delete(d); };
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', clear);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', clear); };
  }, []);

  // Jumps made by the subway, taxi or bus move the avatar too.
  useEffect(() => {
    if (!walkingRef.current) { liveRef.current = s.pos; setLive(s.pos); }
  }, [s.pos.x, s.pos.y]); // eslint-disable-line react-hooks/exhaustive-deps

  // Map-centric: tuck the panel away while walking, bring it back on arrival.
  useEffect(() => { if (walking) setSheetOpen(false); }, [walking]);
  useEffect(() => { if (!s.onStreet) setSheetOpen(true); }, [s.locationId, s.onStreet]);

  const startWalk = useCallback((to: Vec) => {
    if (!isWalkable(sRef.current.cityId, to.x, to.y)) { pushToasts([{ tone: 'bad', text: "That's water. Tap land, or take the subway." }]); return; }
    walkTarget.current = to;
    setSelected(null);
  }, [pushToasts]);

  // Autosave every few seconds.
  const lastSave = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (now - lastSave.current > 3000) { writeSave(s); lastSave.current = now; }
  }, [s]);
  useEffect(() => {
    const h = () => writeSave(sRef.current, { flush: document.visibilityState === 'hidden' });
    window.addEventListener('beforeunload', h);
    document.addEventListener('visibilitychange', h);
    return () => { window.removeEventListener('beforeunload', h); document.removeEventListener('visibilitychange', h); };
  }, []);

  const players = useMemo(() => mp.players(s.time), [mp, Math.floor(s.time / 15)]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = clock(s.time);
  const w = weather(s.time);
  const m = mood(s);
  const unread = s.threads.reduce((a, t) => a + t.unread, 0);
  const here = placeById(s, s.locationId);
  const job = s.job ? careerById(s, s.job.careerId).titles[s.job.level - 1] : null;
  const target = selected && (selected !== s.locationId || s.onStreet) ? placeById(s, selected) : null;

  return (
    <div className="app game">
      <div className="map-area" style={{ ['--hud-h' as string]: '156px' } as React.CSSProperties}>
        <CityMap s={s} livePos={live} walking={walking} selected={selected ?? (s.onStreet ? null : s.locationId)} onSelect={id => { setSelected(id); setSheetOpen(true); }} onWalkTo={(x, y) => startWalk({ x, y })} players={players} />
        <header className="hud">
          <div className="hud-top">
            <button className="hud-card who" onClick={() => setPhoneApp('profile')} aria-label="Profile">
              <span className="face">
                <Avatar a={s.player.appearance} size={40} />
                <i className="mood-dot" style={{ background: m < 40 ? 'var(--bad)' : m >= 70 ? 'var(--good)' : 'var(--accent)' }} />
              </span>
              <span className="grow">
                <div className="nm">{s.player.name}</div>
                <div className="sub">{job ? job : 'Job hunting'} · {moodLabel(m)}</div>
              </span>
            </button>
            <div className="hud-card cash-pill">
              <div className={`cash ${s.bank.cash < 0 ? 'neg' : ''}`}><span className="coin">$</span>{money(Math.floor(s.bank.cash))}</div>
              <div className="clock">{c.label} · {w.icon} {w.tempF}°<span className="sync" title={SYNC_LABEL[sync]} aria-label={SYNC_LABEL[sync]}>{SYNC_ICON[sync]}</span></div>
            </div>
          </div>
          <div className="hud-row2">
            <div className="hud-card needs">
              {NEED_KEYS.map(k => {
                const v = Math.round(s.needs[k]);
                const low = v < 25;
                const C = 2 * Math.PI * 15;
                return (
                  <div key={k} className={`need ${low ? 'low' : ''}`} title={`${NEED_META[k].label}: ${v}`}>
                    <div className="ring">
                      <svg viewBox="0 0 38 38" aria-hidden>
                        <circle cx="19" cy="19" r="15" fill="#fff" stroke="var(--line)" strokeWidth="5" />
                        <circle cx="19" cy="19" r="15" fill="none" stroke={low ? 'var(--bad)' : NEED_META[k].color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(C * v) / 100} ${C}`} style={{ transition: 'stroke-dasharray 0.4s' }} />
                      </svg>
                      <span className="ic">{NEED_META[k].icon}</span>
                    </div>
                    <span className="lbl">{NEED_META[k].label}</span>
                  </div>
                );
              })}
            </div>
            <div className="hud-card speed" role="group" aria-label="Game speed">
              {[0, 1, 2, 4].map(x => <button key={x} className={speed === x ? 'on' : ''} onClick={() => setSpeed(x)}>{x === 0 ? '❚❚' : `${x}x`}</button>)}
            </div>
          </div>
        </header>
        <Pad vec={padVec} />
        <span className="walk-hint tiny muted">Pad, arrow keys / WASD, or tap to walk</span>
      </div>

      <section className={`sheet ${sheetOpen ? '' : 'collapsed'}`}>
        <button className="handle" onClick={() => setSheetOpen(o => !o)} aria-label={sheetOpen ? 'Collapse panel' : 'Expand panel'} />
        {target ? (
          <Destination s={s} placeId={target.id} players={players} onBack={() => setSelected(null)} livePos={live}
            onWalk={() => startWalk({ x: target.x, y: target.y })}
            onGo={mode => { if (update(st => travel(st, target.id, mode))) setSelected(null); }} />
        ) : (
          <Here s={s} onWalkPlace={id => { const pl = placeById(s, id); startWalk({ x: pl.x, y: pl.y }); }} players={players.filter(p => p.placeId === here.id)} update={update} account={account} roomVersion={roomVersion}
            bump={() => setRoomVersion(v => v + 1)} openPhone={setPhoneApp} toast={pushToasts} />
        )}
      </section>

      <nav className="dock" aria-label="Quick menu">
        <button className={sheetOpen ? 'on' : ''} onClick={() => { setSelected(null); setSheetOpen(o => !o); }}><span className="di">📍</span>Here</button>
        <button onClick={() => setPhoneApp('jobs')}><span className="di">💼</span>Jobs</button>
        <button className="phone-btn" onClick={() => setPhoneApp(null)} aria-label="Open phone"><span className="di">📱</span>Phone{unread > 0 && <span className="badge">{unread}</span>}</button>
        <button onClick={() => setPhoneApp('bank')}><span className="di">🏦</span>Bank</button>
        <button onClick={() => setPhoneApp('leaders')}><span className="di">🏆</span>Top 100</button>
      </nav>

      {phoneApp !== false && (
        <Phone s={s} app={phoneApp} setApp={setPhoneApp} update={update} apply={apply} account={account} players={players}
          onClose={() => setPhoneApp(false)} onSelectPlace={id => { setSelected(id); setPhoneApp(false); }}
          speed={speed} setSpeed={setSpeed} onReset={onReset} onSignOut={onSignOut} onUpgrade={onUpgrade} sync={sync} toast={pushToasts} />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
      </div>
    </div>
  );
}

function Destination({ s, placeId, players, onBack, onGo, onWalk, livePos }: { s: GameState; placeId: string; players: PresencePlayer[]; onBack: () => void; onGo: (m: 'walk' | 'subway' | 'bus' | 'taxi') => void; onWalk: () => void; livePos: Vec }) {
  const p = placeById(s, placeId);
  const canWalk = straightWalkable(s.cityId, livePos, p);
  const walkMin = Math.round(Math.hypot(p.x - livePos.x, p.y - livePos.y) / 2.2);
  const quotes = travelQuotes(s, placeId);
  const open = isOpen(p, s.time);
  const home = homeByPlace(s, placeId);
  const job = s.job && careerById(s, s.job.careerId).placeId === placeId;
  const n = players.filter(x => x.placeId === placeId && x.status !== 'sleeping').length;
  return (
    <div className="stack">
      <div className="place-head">
        <span className="badge-ic" style={{ background: kindTint(p.kind) }}>{KIND_ICON[p.kind]}</span>
        <div className="grow">
          <h3>{p.name}</h3>
          <div className="tiny muted">{p.hood} · {p.kind === 'home' ? (home ? `${money(home.rent)}/week` : '') : open ? <span className="good">Open now</span> : <span className="bad">Closed</span>}{p.open && p.kind !== 'home' ? ` · ${fmtHours(p.open)}` : ''}</div>
        </div>
        <button className="btn small" onClick={onBack}>Close</button>
      </div>
      <div className="small muted">{p.blurb}</div>
      <div className="row wrap">
        {p.id === s.homeId && <span className="pill accent">Your home</span>}
        {job && <span className="pill accent">💼 Your job</span>}
        {n > 0 && <span className="pill">🟣 {n} player{n > 1 ? 's' : ''} here</span>}
        {home && p.id !== s.homeId && <span className="pill">For rent · Property app</span>}
      </div>
      <button className="btn primary" disabled={!canWalk || s.needs.energy < 3} onClick={onWalk}>
        🚶 Walk there yourself (about {walkMin} game min)
      </button>
      {!canWalk && <div className="tiny muted">Water in the way on a straight line. Steer with the pad across a bridge, or ride.</div>}
      <span className="section-label">OR SKIP AHEAD</span>
      <div className="quotes">
        {quotes.map(q => (
          <button key={q.mode} className="btn action" disabled={!q.available || q.cost > s.bank.cash} onClick={() => onGo(q.mode)}>
            <span className="bold">{MODE_ICON[q.mode]} {q.mode[0].toUpperCase() + q.mode.slice(1)}</span>
            <span className="meta">{q.minutes} min · {q.cost ? money(q.cost) : 'Free'}</span>
            {q.note && <span className="meta">{q.note}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Here({ s, players, update, account, roomVersion, bump, openPhone, toast, onWalkPlace }: {
  onWalkPlace: (id: string) => void;
  s: GameState; players: PresencePlayer[]; update: (fn: (st: GameState) => Result) => boolean; account: Account;
  roomVersion: number; bump: () => void; openPhone: (a: string) => void; toast: (e: GameEvent[]) => void;
}) {
  if (s.onStreet) return <Street s={s} onWalkPlace={onWalkPlace} />;
  return <AtPlace s={s} players={players} update={update} account={account} roomVersion={roomVersion} bump={bump} openPhone={openPhone} toast={toast} />;
}

function Street({ s, onWalkPlace }: { s: GameState; onWalkPlace: (id: string) => void }) {
  const near = getCityPlaces(s)
    .map(p => ({ p, d: Math.hypot(p.x - s.pos.x, p.y - s.pos.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  const hood = nearestPlace(s).place.hood;
  return (
    <div className="stack">
      <div className="place-head">
        <span className="badge-ic" style={{ background: '#e3efff' }}>🚶</span>
        <div className="grow"><h3>On the street</h3><div className="tiny muted">{hood} · walk into a place to do things there</div></div>
      </div>
      <span className="section-label">NEARBY</span>
      <div className="list">
        {near.map(({ p, d }) => (
          <div key={p.id} className="li row">
            <span>{KIND_ICON[p.kind]}</span>
            <div className="grow small"><b>{p.name}</b><div className="tiny muted">{p.hood} · about {Math.max(1, Math.round(d / 2.2))} min walk{!isOpen(p, s.time) && p.kind !== 'home' ? ' · closed' : ''}</div></div>
            <button className="btn small" onClick={() => onWalkPlace(p.id)}>Walk</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function AtPlace({ s, players, update, account, roomVersion, bump, openPhone, toast }: {
  s: GameState; players: PresencePlayer[]; update: (fn: (st: GameState) => Result) => boolean; account: Account;
  roomVersion: number; bump: () => void; openPhone: (a: string) => void; toast: (e: GameEvent[]) => void;
}) {
  const p = placeById(s, s.locationId);
  const acts = availableActions(s);
  const home = homeByPlace(s, p.id);
  const mine = p.id === s.homeId;
  const career = s.job ? careerById(s, s.job.careerId) : null;
  const jobHere = career?.placeId === p.id;
  const shift = shiftStatus(s);
  const hustles = hustlesHere(s);
  const mp = services().multiplayer;
  const me = { id: account.id, name: s.player.name };
  const log: RoomMessage[] = useMemo(() => mp.roomLog(p.id).slice(-30), [mp, p.id, roomVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const [msg, setMsg] = useState('');
  const [focus, setFocus] = useState<PresencePlayer | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatRef.current?.scrollTo(0, chatRef.current.scrollHeight); }, [log.length]);
  const visible = players.filter(x => x.status !== 'sleeping' && !s.muted.includes(x.id));
  const social = p.kind !== 'home' || mine;

  const send = () => {
    const r = mp.sendChat(p.id, me, msg);
    if (!r.ok) { toast([{ tone: 'bad', text: r.reason ?? 'Blocked' }]); return; }
    setMsg(''); bump();
    if (visible.length && Math.random() < 0.6) {
      setTimeout(() => {
        const who = visible[Math.floor(Math.random() * visible.length)];
        mp.sendChat(p.id, { id: who.id, name: who.name }, ['facts', 'lol real', 'say less', 'you from around here?', 'bet', "that's wild", 'no cap'][Math.floor(Math.random() * 7)]);
        bump();
      }, 1200);
    }
  };

  return (
    <div className="stack">
      <div className="place-head">
        <span className="badge-ic" style={{ background: kindTint(p.kind) }}>{KIND_ICON[p.kind]}</span>
        <div className="grow">
          <h3>{p.name}</h3>
          <div className="tiny muted">{p.hood}{p.open && p.kind !== 'home' ? ` · ${fmtHours(p.open)}` : ''}{mine ? ' · Your home' : ''}</div>
        </div>
      </div>

      {p.kind === 'home' && !mine && (
        <div className="card small">Not your place. {home ? `Rent it for ${money(home.rent)}/week in the ` : ''}<button className="btn small" onClick={() => openPhone('property')}>Property app</button></div>
      )}

      {jobHere && career && s.job && (
        <div className="card stack">
          <div className="row">
            <div className="grow">
              <div className="bold">💼 {career.titles[s.job.level - 1]} · {career.name}</div>
              <div className="tiny muted">{money(payFor(career, s.job.level))} base per 1-hour shift · {fmtHours(career.hours)}</div>
            </div>
          </div>
          <button className="btn primary" disabled={!shift.ok} onClick={() => update(workShift)}>Work a shift (1h)</button>
          {!shift.ok && <div className="tiny bad">{shift.why}</div>}
        </div>
      )}

      {hustles.length > 0 && (
        <div className="stack">
          <span className="section-label">SIDE HUSTLES</span>
          <div className="actions">
            {hustles.map(h => {
              const cd = (s.cooldowns[h.id] ?? 0) > s.time;
              return (
                <button key={h.id} className="btn action" disabled={cd} onClick={() => update(st => doHustle(st, h.id))}>
                  <span className="bold small">{h.label}</span>
                  <span className="meta">{cd ? `Ready ${clock(s.cooldowns[h.id]).label}` : h.blurb}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {acts.length > 0 && (
        <div className="stack">
          <span className="section-label">DO SOMETHING</span>
          <div className="actions">
            {acts.map(({ action, ok, why }) => (
              <button key={action.id} className="btn action" disabled={!ok} onClick={() => update(st => doAction(st, action.id))}>
                <span className="bold small">{action.label}</span>
                <span className="meta">{action.id === 'sleep' ? 'Until rested' : `${action.minutes >= 60 ? `${action.minutes / 60}h` : `${action.minutes} min`}`}{action.effect.needs ? ' · ' + Object.entries(action.effect.needs).filter(([, v]) => v > 0).map(([k]) => NEED_META[k as NeedKey].label).join(', ') : ''}</span>
                {why && <span className="why">{why}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {social && (
        <div className="stack">
          <span className="section-label">WHO'S HERE ({visible.length}) · simulated players until multiplayer goes live</span>
          {visible.length > 0 ? (
            <div className="people">
              {visible.map(x => (
                <button key={x.id} className="person" onClick={() => setFocus(f => (f?.id === x.id ? null : x))}>
                  <Avatar a={x.appearance} size={36} />
                  <div className="n">{x.name}</div>
                  <div className="s">{x.status}</div>
                </button>
              ))}
            </div>
          ) : <div className="small muted">Nobody else around right now.</div>}
          {focus && (
            <div className="card stack">
              <div className="small"><b>{focus.name}</b> · {focus.title}</div>
              <div className="row wrap">
                {['👋 Wave', '🤜 Dap', '🥂 Toast', '😂 Laugh'].map(e => (
                  <button key={e} className="btn small" onClick={() => {
                    mp.sendEmote(p.id, me, e.split(' ')[0], focus.name);
                    update(st => { const n = structuredClone(st); n.needs.social = Math.min(100, n.needs.social + 4); return { state: n, events: [], ok: true }; });
                    setTimeout(() => { mp.sendEmote(p.id, { id: focus.id, name: focus.name }, ['👋', '🤜', '😄', '🙌'][Math.floor(Math.random() * 4)], s.player.name); bump(); }, 900);
                    bump();
                  }}>{e}</button>
                ))}
                <button className="btn small danger" onClick={() => {
                  services().moderation.report({ targetId: focus.id, targetName: focus.name, reason: 'Reported from venue', context: p.id });
                  update(st => { const n = structuredClone(st); n.muted.push(focus.id); return { state: n, events: [{ tone: 'info', text: `Reported and muted ${focus.name}. Moderators will review.` }], ok: true }; });
                  setFocus(null);
                }}>Report + mute</button>
              </div>
            </div>
          )}
          <div className="chat" ref={chatRef}>
            {log.length === 0 && <span className="muted tiny">Venue chat. Be cool.</span>}
            {log.filter(l => !s.muted.includes(l.fromId)).map(l => (
              <div key={l.id}><b className={l.fromId === me.id ? 'me' : ''}>{l.fromName}</b>{l.emote ? ' ' : ': '}{l.text}</div>
            ))}
          </div>
          <div className="row">
            <input className="text-input" value={msg} maxLength={140} placeholder="Say something..." onChange={e => setMsg(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && msg.trim()) send(); }} />
            <button className="btn primary" disabled={!msg.trim()} onClick={send}>Send</button>
          </div>
        </div>
      )}
    </div>
  );
}
