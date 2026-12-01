'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameEvent, GameState, NeedKey, Result } from '@/lib/game/types';
import type { Account, PresencePlayer, RoomMessage } from '@/lib/services/types';
import {
  tick, clock, weather, money, mood, moodLabel, placeById, homeByPlace, careerById, payFor, isOpen, fmtHours,
  availableActions, doAction, travelQuotes, travel, shiftStatus, workShift, hustlesHere, doHustle, NEED_KEYS,
} from '@/lib/game/engine';
import { services } from '@/lib/services';
import { CityMap } from './CityMap';
import { Avatar } from './Avatar';
import { Phone } from './Phone';
import { writeSave } from './Game';
import { KIND_ICON, MODE_ICON } from './places';

const NEED_META: Record<NeedKey, { label: string; color: string }> = {
  hunger: { label: 'Hunger', color: 'var(--hunger)' },
  energy: { label: 'Energy', color: 'var(--energy)' },
  fun: { label: 'Fun', color: 'var(--fun)' },
  social: { label: 'Social', color: 'var(--social)' },
  hygiene: { label: 'Hygiene', color: 'var(--hygiene)' },
  bladder: { label: 'Bladder', color: 'var(--bladder)' },
};

interface Toast extends GameEvent { id: number }

export function GameScreen({ initial, account, onReset, onSignOut }: { initial: GameState; account: Account; onReset: () => void; onSignOut: () => void }) {
  const [s, setS] = useState(initial);
  const sRef = useRef(initial);
  const [speed, setSpeed] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [phoneApp, setPhoneApp] = useState<string | null | false>(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [roomVersion, setRoomVersion] = useState(0);
  const toastId = useRef(0);
  const mp = services().multiplayer;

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

  // Autosave every few seconds.
  const lastSave = useRef(0);
  useEffect(() => {
    const now = Date.now();
    if (now - lastSave.current > 3000) { writeSave(s); lastSave.current = now; }
  }, [s]);
  useEffect(() => {
    const h = () => writeSave(sRef.current);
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
  const target = selected && selected !== s.locationId ? placeById(s, selected) : null;

  return (
    <div className="app game">
      <header className="hud">
        <div className="row">
          <button className="btn ghost" style={{ padding: 0, border: 0 }} onClick={() => setPhoneApp('profile')} aria-label="Profile">
            <Avatar a={s.player.appearance} size={30} />
          </button>
          <div className="grow">
            <div className={`cash ${s.bank.cash < 0 ? 'neg' : ''}`}>{money(Math.floor(s.bank.cash))}</div>
            <div className="tiny muted">{c.label} · {c.month}, week {c.week + 1} · {w.icon} {w.tempF}°F</div>
          </div>
          <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}>
            <div className="speed" role="group" aria-label="Game speed">
              {[0, 1, 2, 4].map(x => <button key={x} className={speed === x ? 'on' : ''} onClick={() => setSpeed(x)}>{x === 0 ? '❚❚' : `${x}x`}</button>)}
            </div>
            <span className="tiny muted">Mood: <b style={{ color: m < 40 ? 'var(--bad)' : m >= 70 ? 'var(--good)' : 'var(--text)' }}>{moodLabel(m)}</b></span>
          </div>
          <button className="fab" onClick={() => setPhoneApp(null)} aria-label="Open phone">
            📱{unread > 0 && <span className="badge">{unread}</span>}
          </button>
        </div>
        <div className="needs">
          {NEED_KEYS.map(k => {
            const v = Math.round(s.needs[k]);
            return (
              <div key={k} className={`need ${v < 25 ? 'low' : ''}`} title={`${NEED_META[k].label}: ${v}`}>
                <div className="lbl"><span>{NEED_META[k].label}</span></div>
                <div className="bar"><i style={{ width: `${v}%`, background: v < 25 ? 'var(--bad)' : NEED_META[k].color }} /></div>
              </div>
            );
          })}
        </div>
      </header>

      <CityMap s={s} selected={selected ?? s.locationId} onSelect={id => setSelected(id)} players={players} />

      <section className="sheet">
        <div className="handle" />
        {target ? (
          <Destination s={s} placeId={target.id} players={players} onBack={() => setSelected(null)}
            onGo={mode => { if (update(st => travel(st, target.id, mode))) setSelected(null); }} />
        ) : (
          <Here s={s} players={players.filter(p => p.placeId === here.id)} update={update} account={account} roomVersion={roomVersion}
            bump={() => setRoomVersion(v => v + 1)} openPhone={setPhoneApp} toast={pushToasts} />
        )}
      </section>

      {phoneApp !== false && (
        <Phone s={s} app={phoneApp} setApp={setPhoneApp} update={update} apply={apply} account={account} players={players}
          onClose={() => setPhoneApp(false)} onSelectPlace={id => { setSelected(id); setPhoneApp(false); }}
          speed={speed} setSpeed={setSpeed} onReset={onReset} onSignOut={onSignOut} toast={pushToasts} />
      )}

      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={`toast ${t.tone}`}>{t.text}</div>)}
      </div>
    </div>
  );
}

function Destination({ s, placeId, players, onBack, onGo }: { s: GameState; placeId: string; players: PresencePlayer[]; onBack: () => void; onGo: (m: 'walk' | 'subway' | 'bus' | 'taxi') => void }) {
  const p = placeById(s, placeId);
  const quotes = travelQuotes(s, placeId);
  const open = isOpen(p, s.time);
  const home = homeByPlace(s, placeId);
  const job = s.job && careerById(s, s.job.careerId).placeId === placeId;
  const n = players.filter(x => x.placeId === placeId && x.status !== 'sleeping').length;
  return (
    <div className="stack">
      <div className="row">
        <span style={{ fontSize: 28 }}>{KIND_ICON[p.kind]}</span>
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

function Here({ s, players, update, account, roomVersion, bump, openPhone, toast }: {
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
      <div className="row">
        <span style={{ fontSize: 28 }}>{KIND_ICON[p.kind]}</span>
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
          <span className="tiny muted">SIDE HUSTLES</span>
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
          <span className="tiny muted">DO SOMETHING</span>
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
          <span className="tiny muted">WHO'S HERE ({visible.length}) · simulated players until multiplayer goes live</span>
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
