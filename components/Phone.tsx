'use client';
import { useEffect, useMemo, useState } from 'react';
import type { GameEvent, GameState, Result } from '@/lib/game/types';
import type { Account, PresencePlayer } from '@/lib/services/types';
import {
  clock, money, getCity, careerById, payFor, canApply, applyForJob, quitJob, entryReq, skillReq, shiftsToPromote,
  homeByPlace, placeById, moveHome, payArrears, payLoan, buyShopItem, orderFood, DELIVERY_FEE, priceMult,
  creditPurchase, transfer, transfersToday, TRANSFER_DAILY_CAP, earnedNetWorth, dreamProgress, addMessage, SKILL_KEYS,
  RENT_DAY, WEEK, DAY, HOUR, RENT_HOUR, MOVING_FEE,
} from '@/lib/game/engine';
import { services } from '@/lib/services';
import { Avatar } from './Avatar';
import { KIND_ICON } from './places';
import type { SyncStatus } from './Game';

type Update = (fn: (st: GameState) => Result) => boolean;
interface Props {
  s: GameState; app: string | null; setApp: (a: string | null) => void; update: Update; apply: (r: Result) => boolean;
  account: Account; players: PresencePlayer[]; onClose: () => void; onSelectPlace: (id: string) => void;
  speed: number; setSpeed: (n: number) => void; onReset: () => void; onSignOut: () => void; onUpgrade?: () => void; sync: SyncStatus; toast: (e: GameEvent[]) => void;
}

const APPS = [
  { id: 'jobs', name: 'Jobs', icon: '💼', bg: 'linear-gradient(160deg,#5aa0ff,#2f6fde)' },
  { id: 'messages', name: 'Messages', icon: '💬', bg: 'linear-gradient(160deg,#5be08a,#18a84a)' },
  { id: 'bank', name: 'Bank', icon: '🏦', bg: 'linear-gradient(160deg,#2fd1b8,#0f8f84)' },
  { id: 'property', name: 'Property', icon: '🔑', bg: 'linear-gradient(160deg,#ffc35c,#f08a1c)' },
  { id: 'map', name: 'Map', icon: '🗺️', bg: 'linear-gradient(160deg,#8fd0ff,#3d8bff)' },
  { id: 'shop', name: 'Shop', icon: '🛍️', bg: 'linear-gradient(160deg,#ff8fc0,#ff4f95)' },
  { id: 'food', name: 'Food', icon: '🛵', bg: 'linear-gradient(160deg,#ffa25c,#ff6a2b)' },
  { id: 'leaders', name: 'Big Apple 100', icon: '🏆', bg: 'linear-gradient(160deg,#ffe066,#ffb400)' },
  { id: 'news', name: 'The Stoop', icon: '📰', bg: 'linear-gradient(160deg,#b794ff,#7c4dff)' },
  { id: 'invite', name: 'Invite', icon: '🎟️', bg: 'linear-gradient(160deg,#5fe0f0,#13a9c4)' },
  { id: 'profile', name: 'Me', icon: '🙂', bg: 'linear-gradient(160deg,#ffd9a8,#ff9f6b)' },
  { id: 'settings', name: 'Settings', icon: '⚙️', bg: 'linear-gradient(160deg,#c3cad8,#8a94a8)' },
];

export function Phone(p: Props) {
  const { s, app, setApp, onClose } = p;
  const c = clock(s.time);
  const unread = s.threads.reduce((a, t) => a + t.unread, 0);
  const meta = APPS.find(a => a.id === app);
  useEffect(() => { if (app === 'map') onClose(); }, [app, onClose]);
  return (
    <div className="phone-backdrop" onClick={onClose}>
      <div className="phone" onClick={e => e.stopPropagation()} role="dialog" aria-label="Phone">
        <div className="phone-top"><span>{c.time}</span><span className="notch" aria-hidden /><span className="row" style={{ gap: 6 }}><span>5G ▂▄▆█</span><button className="btn small" onClick={onClose} aria-label="Close phone">✕</button></span></div>
        <div className="phone-body">
          {app && meta ? (
            <>
              <div className="app-head">
                <button className="btn small" onClick={() => setApp(null)}>‹ Home</button>
                <h2 className="grow">{meta.icon} {meta.name}</h2>
              </div>
              {app === 'jobs' && <Jobs {...p} />}
              {app === 'messages' && <Messages {...p} />}
              {app === 'bank' && <Bank {...p} />}
              {app === 'property' && <Property {...p} />}
              {app === 'shop' && <Shop {...p} />}
              {app === 'food' && <Food {...p} />}
              {app === 'leaders' && <Leaders {...p} />}
              {app === 'news' && <News {...p} />}
              {app === 'invite' && <Invite {...p} />}
              {app === 'profile' && <Profile {...p} />}
              {app === 'settings' && <Settings {...p} />}
            </>
          ) : (
            <>
              <div className="card row" style={{ marginTop: 4 }}>
                <Avatar a={s.player.appearance} size={44} />
                <div className="grow">
                  <div className="bold">{s.player.name}</div>
                  <div className="tiny muted">{s.job ? `${careerById(s, s.job.careerId).titles[s.job.level - 1]}, ${careerById(s, s.job.careerId).name}` : 'Unemployed (for now)'}</div>
                  <div className="tiny muted">{c.dowName} · {placeById(s, s.locationId).hood}</div>
                </div>
                <div className="bold good">{money(Math.floor(s.bank.cash))}</div>
              </div>
              <div className="apps">
                {APPS.map(a => (
                  <button key={a.id} className="app-icon" onClick={() => setApp(a.id)}>
                    <span className="ic" style={{ background: a.bg }}>{a.icon}</span>
                    {a.name}
                    {a.id === 'messages' && unread > 0 && <span className="badge">{unread}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const cap = (k: string) => k[0].toUpperCase() + k.slice(1);

function Jobs({ s, update, onSelectPlace }: Props) {
  const city = getCity(s.cityId);
  const job = s.job ? careerById(s, s.job.careerId) : null;
  return (
    <div className="stack">
      {job && s.job ? (
        <div className="card stack">
          <div className="bold">{job.titles[s.job.level - 1]} · {job.name}</div>
          <div className="small muted">{placeById(s, job.placeId).name}, {placeById(s, job.placeId).hood} · {job.hours[0] === 0 && job.hours[1] >= 24 ? 'any hour' : `${job.hours[0] % 24}:00 to ${job.hours[1] % 24}:00`}</div>
          <div className="kv"><span>Base pay per shift</span><b>{money(payFor(job, s.job.level))}</b>
            <span>Shifts toward promotion</span><b>{s.job.level >= 5 ? 'Top level' : `${s.job.shifts} / ${shiftsToPromote(s, s.job.level)}`}</b>
            {s.job.level < 5 && <><span>{cap(job.skill)} needed next</span><b>{s.skills[job.skill].toFixed(1)} / {skillReq(s.job.level + 1)}</b></>}</div>
          <div className="row">
            <button className="btn primary grow" onClick={() => onSelectPlace(job.placeId)}>Go to work</button>
            <button className="btn danger" onClick={() => update(quitJob)}>Quit</button>
          </div>
          <div className="tiny muted">Pay drops when your mood is low. Keep your needs up.</div>
        </div>
      ) : <div className="card small">{s.connected ? 'Your family has connections. Your first job starts at level 2.' : 'No job yet. Pick a career below, then go to its location and work shifts.'}</div>}
      <span className="section-label">CAREERS ({city.careers.length})</span>
      <div className="list">
        {city.careers.map(cr => {
          const chk = canApply(s, cr);
          return (
            <div key={cr.id} className="li stack" style={{ gap: 4 }}>
              <div className="row">
                <div className="grow">
                  <div className="bold small">{cr.name} <span className="muted">· {cr.sector}</span></div>
                  <div className="tiny muted">{KIND_ICON[placeById(s, cr.placeId).kind]} {placeById(s, cr.placeId).hood} · {money(payFor(cr, 1))} to {money(payFor(cr, 5))}/shift{cr.tips ? ' + tips' : ''} · grows {cap(cr.skill)}</div>
                  <div className="tiny muted">{cr.titles[0]} → {cr.titles[4]}{entryReq(cr) ? ` · needs ${cap(cr.skill)} ${entryReq(cr)}` : ''}</div>
                </div>
                <button className="btn small" disabled={!chk.ok} onClick={() => update(st => applyForJob(st, cr.id))}>{s.job?.careerId === cr.id ? 'Current' : 'Apply'}</button>
              </div>
              {!chk.ok && s.job?.careerId !== cr.id && <div className="tiny bad">{chk.why}</div>}
            </div>
          );
        })}
      </div>
      <div className="tiny muted">Side hustles: busk or flip sneakers in Washington Square and SoHo, tutor at Morningside University.</div>
    </div>
  );
}

const NPC_REPLIES: Record<string, string[]> = {
  landlord: ['Rent is due Friday. That is all.', 'I will look at the radiator next week. Maybe.', 'Did you pay yet?'],
  ma: ['Are you eating?', 'I saw on the news it is cold there. Wear a coat.', 'Love you. Call your aunt.'],
  dre: ['Bet', 'Say less, I am outside', 'Lmaooo', 'You coming out this weekend?'],
  default: ['ok', 'lol', 'for real', 'bet'],
};

function Messages({ s, update, toast, account }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState('');
  const th = s.threads.find(t => t.id === open);
  useEffect(() => {
    if (th && th.unread) update(st => { const n = structuredClone(st); n.threads.find(t => t.id === th.id)!.unread = 0; return { state: n, events: [], ok: true }; });
  }, [th?.id, th?.unread]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!th) {
    return (
      <div className="list">
        {s.threads.filter(t => !s.muted.includes(t.id)).map(t => (
          <button key={t.id} className="li btn" onClick={() => setOpen(t.id)}>
            <div className="row"><b className="grow small">{t.name}</b>{t.unread > 0 && <span className="pill accent">{t.unread} new</span>}</div>
            <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.messages.at(-1)?.text}</div>
          </button>
        ))}
        <div className="tiny muted">Message players from Big Apple 100 or a venue. Real DMs arrive with multiplayer.</div>
      </div>
    );
  }
  const send = () => {
    const r = services().moderation.check(text);
    if (!r.ok) { toast([{ tone: 'bad', text: r.reason ?? 'Blocked' }]); return; }
    setText('');
    update(st => { const n = structuredClone(st); addMessage(n, th.id, th.name, 'me', r.clean, th.kind); return { state: n, events: [], ok: true }; });
    setTimeout(() => update(st => {
      const n = structuredClone(st);
      const pool = NPC_REPLIES[th.id] ?? NPC_REPLIES.default;
      addMessage(n, th.id, th.name, th.id, pool[Math.floor(Math.random() * pool.length)], th.kind);
      n.threads.find(t => t.id === th.id)!.unread = 0;
      return { state: n, events: [], ok: true };
    }), 1500);
  };
  return (
    <div className="stack">
      <div className="row"><button className="btn small" onClick={() => setOpen(null)}>‹ All</button><b className="grow">{th.name}</b>
        {th.kind === 'player' && <button className="btn small danger" onClick={() => {
          services().moderation.report({ targetId: th.id, targetName: th.name, reason: 'Reported from DMs', context: th.messages.slice(-5).map(m => m.text).join(' | ') });
          update(st => { const n = structuredClone(st); n.muted.push(th.id); return { state: n, events: [{ tone: 'info', text: `Reported and muted ${th.name}.` }], ok: true }; });
          setOpen(null);
        }}>Report</button>}
      </div>
      <div className="stack" style={{ gap: 6 }}>
        {th.messages.map(m => <div key={m.id} className={`bubble ${m.from === 'me' ? 'me' : ''}`}>{m.text}<div className="tiny muted">{clock(m.t).label}</div></div>)}
      </div>
      <div className="row">
        <input className="text-input" value={text} maxLength={200} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && text.trim()) send(); }} placeholder={`Message ${th.name}`} aria-label={`Message as ${account.displayName}`} />
        <button className="btn primary" disabled={!text.trim()} onClick={send}>Send</button>
      </div>
    </div>
  );
}

function Bank({ s, update, players }: Props) {
  const [to, setTo] = useState('');
  const [amt, setAmt] = useState('');
  const b = s.bank;
  return (
    <div className="stack">
      <div className="card stack">
        <div className="muted small">Checking</div>
        <div style={{ fontSize: 30, fontWeight: 800 }} className="good">{money(b.cash)}</div>
        <div className="kv small">
          <span>Earned net worth (counts for Big Apple 100)</span><b>{money(earnedNetWorth(s))}</b>
          <span>Bought with real money (test mode)</span><b>{money(b.purchasedTotal)}</b>
          <span>Total earned</span><b>{money(b.earnedTotal)}</b>
        </div>
      </div>
      {b.rentOwed > 0 && (
        <div className="card stack" style={{ borderColor: 'var(--bad)' }}>
          <b className="bad">Back rent: {money(b.rentOwed)} · {b.missedRent} missed week{b.missedRent === 1 ? '' : 's'}</b>
          <div className="tiny muted">Three missed weeks means eviction.</div>
          <button className="btn primary" disabled={b.cash < b.rentOwed} onClick={() => update(payArrears)}>Pay landlord</button>
        </div>
      )}
      {b.loan > 0 && (
        <div className="card stack">
          <b>Student loan: {money(b.loan)}</b>
          <div className="tiny muted">{money(b.loanPayment)} auto-pays each Friday. Miss it and 5% is added.</div>
          <div className="row">
            <button className="btn small" disabled={b.cash < 100} onClick={() => update(st => payLoan(st, 100))}>Pay $100</button>
            <button className="btn small" disabled={b.cash < b.loan} onClick={() => update(st => payLoan(st, st.bank.loan))}>Pay it all off</button>
          </div>
        </div>
      )}
      <div className="card stack">
        <b>Send City Bucks to a player</b>
        <div className="tiny muted">Capped at {money(TRANSFER_DAILY_CAP)} a day ({money(transfersToday(s))} sent today). Unlocks after 7 game days. Every transfer is logged. Trading City Bucks for real money is banned.</div>
        <select className="text-input" value={to} onChange={e => setTo(e.target.value)}>
          <option value="">Choose a player</option>
          {players.slice(0, 40).map(x => <option key={x.id} value={x.name}>{x.name}</option>)}
        </select>
        <div className="row">
          <input className="text-input" inputMode="decimal" placeholder="Amount" value={amt} onChange={e => setAmt(e.target.value.replace(/[^\d.]/g, ''))} />
          <button className="btn primary" disabled={!to || !Number(amt)} onClick={() => { if (update(st => transfer(st, to, Number(amt)))) setAmt(''); }}>Send</button>
        </div>
      </div>
      <span className="section-label">RECENT ACTIVITY</span>
      <div className="list">
        {[...b.txs].reverse().slice(0, 40).map((t, i) => (
          <div key={i} className="li row small">
            <div className="grow"><div>{t.label}</div><div className="tiny muted">{clock(t.t).label} · {t.kind}</div></div>
            <b className={t.amount >= 0 ? 'good' : 'bad'}>{t.amount >= 0 ? '+' : ''}{money(t.amount)}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

function Property({ s, update, onSelectPlace }: Props) {
  const city = getCity(s.cityId);
  const home = homeByPlace(s, s.homeId);
  const c = clock(s.time);
  let due = c.week * WEEK + RENT_DAY * DAY + RENT_HOUR * HOUR;
  if (s.time >= due || s.lastRentWeek >= c.week) due += WEEK;
  const hoursLeft = Math.round((due - s.time) / 60);
  return (
    <div className="stack">
      <div className="card stack">
        <div className="muted small">You live at</div>
        <b>{home?.name}</b>
        <div className="kv small">
          <span>Weekly rent</span><b>{money(home?.rent ?? 0)}</b>
          <span>Next rent due</span><b>{home?.rent ? `Fri 9 AM (in ${hoursLeft >= 24 ? `${Math.floor(hoursLeft / 24)}d ${hoursLeft % 24}h` : `${hoursLeft}h`})` : 'No rent'}</b>
          <span>Comfort (sleep and shower boost)</span><b>{home?.comfort}x</b>
          {s.bank.rentOwed > 0 && <><span className="bad">Back rent</span><b className="bad">{money(s.bank.rentOwed)}</b></>}
        </div>
        <button className="btn small" onClick={() => onSelectPlace(s.homeId)}>Go home</button>
      </div>
      <span className="section-label">RENT A NEW PLACE · first week + {money(MOVING_FEE)} moving van</span>
      <div className="list">
        {city.homes.filter(h => h.placeId !== s.homeId).map(h => {
          const pl = placeById(s, h.placeId);
          const cost = h.rent ? h.rent + MOVING_FEE : 0;
          return (
            <div key={h.placeId} className="li stack" style={{ gap: 6 }}>
              <div className="row">
                <div className="grow"><b className="small">{h.name}</b><div className="tiny muted">{pl.blurb}</div></div>
                <b className="small">{h.rent ? `${money(h.rent)}/wk` : 'Free'}</b>
              </div>
              <div className="row">
                <button className="btn small" onClick={() => onSelectPlace(h.placeId)}>View on map</button>
                <button className="btn small primary" disabled={s.bank.cash < cost || (s.bank.rentOwed > 0 && h.rent > 0)} onClick={() => update(st => moveHome(st, h.placeId))}>Move in ({cost ? money(cost) : 'free'})</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="card small"><b>Buy property</b><div className="muted">Coming soon: buy a condo, rent it to other players, build your landlord empire.</div></div>
    </div>
  );
}

function Shop({ s, update, apply, account, toast }: Props) {
  const city = getCity(s.cityId);
  const pay = services().payments;
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <div className="stack">
      <span className="section-label">CLOTHES</span>
      <div className="list">
        {city.shop.filter(i => i.kind === 'outfit').map(i => {
          const owned = s.ownedOutfits.includes(i.style!);
          const wearing = s.player.appearance.outfit === i.style;
          return (
            <div key={i.id} className="li row">
              <Avatar a={{ ...s.player.appearance, outfit: i.style as never }} size={30} />
              <div className="grow small">{i.name}<div className="tiny muted">{owned ? 'Owned' : money(Math.round(i.price * priceMult(s)))}</div></div>
              <button className="btn small" disabled={wearing} onClick={() => update(st => buyShopItem(st, i.id))}>{wearing ? 'Wearing' : owned ? 'Wear' : 'Buy'}</button>
            </div>
          );
        })}
      </div>
      <span className="section-label">CARS</span>
      <div className="list">{city.shop.filter(i => i.kind === 'car').map(i => <div key={i.id} className="li row small"><span className="grow">🚗 {i.name}</span><span className="pill">Soon · {money(i.price)}</span></div>)}</div>
      <span className="section-label">CITY BUCKS · TEST MODE, NO REAL CHARGE</span>
      <div className="list">
        {pay.packs().map(pk => (
          <div key={pk.id} className="li row">
            <div className="grow"><b className="small">{pk.name}</b> {pk.badge && <span className="pill accent">{pk.badge}</span>}<div className="tiny muted">{money(pk.bucks)} City Bucks</div></div>
            <button className="btn small primary" disabled={!!busy} onClick={async () => {
              setBusy(pk.id);
              const r = await pay.purchase(pk.id, account.id);
              setBusy(null);
              if (r.ok) apply(creditPurchase(s, r.bucks, `${pk.name} (receipt ${r.receiptId})`));
              else toast([{ tone: 'bad', text: r.error ?? 'Purchase failed' }]);
            }}>{busy === pk.id ? '...' : `$${pk.priceUsd}`}</button>
          </div>
        ))}
      </div>
      <div className="tiny muted">Purchased City Bucks never count toward Big Apple 100 and can never be cashed out.</div>
    </div>
  );
}

function Food({ s, update }: Props) {
  const city = getCity(s.cityId);
  return (
    <div className="stack">
      <div className="small muted">Delivered to {placeById(s, s.locationId).name}. {money(DELIVERY_FEE)} fee. Rain adds 15 minutes.</div>
      <div className="list">
        {city.delivery.map(o => {
          const cost = Math.round((o.price * priceMult(s) + DELIVERY_FEE) * 100) / 100;
          return (
            <div key={o.id} className="li row">
              <div className="grow small"><b>{o.name}</b><div className="tiny muted">+{o.hunger} Hunger{o.fun ? `, +${o.fun} Fun` : ''}</div></div>
              <button className="btn small primary" disabled={s.bank.cash < cost} onClick={() => update(st => orderFood(st, o.id))}>{money(cost)}</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Leaders({ s, players, update, setApp }: Props) {
  const rows = useMemo(() => {
    const me = { id: 'me', name: `${s.player.name} (you)`, appearance: s.player.appearance, netWorth: earnedNetWorth(s), title: s.job ? careerById(s, s.job.careerId).titles[s.job.level - 1] : 'Unemployed' };
    return [...players.map(p => ({ id: p.id, name: p.name, appearance: p.appearance, netWorth: p.netWorth, title: p.title })), me].sort((a, b) => b.netWorth - a.netWorth);
  }, [players, s]);
  const myRank = rows.findIndex(r => r.id === 'me') + 1;
  return (
    <div className="stack">
      <div className="card small">Ranked by <b>earned</b> net worth: cash minus debts minus anything bought with real money. You are <b>#{myRank}</b> of {rows.length}.</div>
      <div className="list">
        {rows.slice(0, 25).concat(myRank > 25 ? [rows[myRank - 1]] : []).map(r => (
          <div key={r.id} className={`li lb-row ${r.id === 'me' ? 'me' : ''}`}>
            <b>#{rows.indexOf(r) + 1}</b>
            <Avatar a={r.appearance} size={30} />
            <div className="small"><b>{r.name}</b><div className="tiny muted">{r.title}</div></div>
            <div className="row" style={{ gap: 4 }}>
              <b className="small">{money(Math.round(r.netWorth))}</b>
              {r.id !== 'me' && <button className="btn small" aria-label={`Message ${r.name}`} onClick={() => {
                update(st => { const n = structuredClone(st); if (!n.threads.find(t => t.id === r.id)) addMessage(n, r.id, r.name, r.id, 'yo, saw you on the list. whats good', 'player'); return { state: n, events: [], ok: true }; });
                setApp('messages');
              }}>💬</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="tiny muted">Simulated players fill the city until multiplayer launches.</div>
    </div>
  );
}

function News({ s }: Props) {
  return (
    <div className="list">
      {s.news.map((n, i) => (
        <div key={i} className="li small">
          {n.sponsored && <span className="pill accent" style={{ marginBottom: 4 }}>Sponsored</span>}
          <div>{n.text}</div>
          <div className="tiny muted">{clock(n.t).label}</div>
        </div>
      ))}
    </div>
  );
}

function Invite({ account }: Props) {
  const code = account.id.slice(-6).toUpperCase();
  const [copied, setCopied] = useState(false);
  const link = typeof window !== 'undefined' ? `${window.location.origin}/?ref=${code}` : '';
  return (
    <div className="stack">
      <div className="card stack">
        <b>Bring your crew to the city</b>
        <div className="small muted">Share your code. When referral rewards go live, you both get a move-in bonus.</div>
        <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: 4, textAlign: 'center' }}>{code}</div>
        <button className="btn primary" onClick={async () => {
          try {
            if (navigator.share) await navigator.share({ title: 'SimLife NYC', text: `Come live in SimLife NYC with me. Code ${code}`, url: link });
            else { await navigator.clipboard.writeText(link); setCopied(true); }
          } catch { /* cancelled */ }
        }}>{copied ? 'Link copied' : 'Share invite link'}</button>
      </div>
      <div className="tiny muted">Players must be 18 or older.</div>
    </div>
  );
}

function Profile({ s }: Props) {
  const city = getCity(s.cityId);
  const dream = city.dreams.find(d => d.id === s.player.dream)!;
  const dp = dreamProgress(s);
  return (
    <div className="stack">
      <div className="card row">
        <Avatar a={s.player.appearance} size={70} />
        <div className="grow">
          <h2>{s.player.name}</h2>
          <div className="small muted">{s.player.background === 'trustFund' ? '💸 Trust Fund / Connected' : '🧱 Hustle / From the Bottom'}</div>
          <div className="row wrap" style={{ marginTop: 6 }}>{s.player.traits.map(t => <span key={t} className="pill">{city.traits.find(x => x.id === t)?.name}</span>)}</div>
        </div>
      </div>
      <div className="card stack">
        <b>Big Dream: {dream.name}</b>
        <div className="small muted">{dream.goal}</div>
        <div className="progress"><i style={{ width: `${dp.pct}%` }} /></div>
        <div className="tiny muted">{dp.pct}% · {dp.text}</div>
      </div>
      <div className="card stack">
        <b>Skills</b>
        {SKILL_KEYS.map(k => (
          <div key={k} className="stack" style={{ gap: 2 }}>
            <div className="row small"><span className="grow">{cap(k)}{dream.skill === k ? ' ★' : ''}</span><b>{s.skills[k].toFixed(1)} / 10</b></div>
            <div className="progress"><i style={{ width: `${s.skills[k] * 10}%` }} /></div>
          </div>
        ))}
      </div>
      <div className="card kv small">
        <span>Shifts worked</span><b>{s.stats.shifts}</b>
        <span>Nights out</span><b>{s.stats.nightsOut}</b>
        <span>Rides taken</span><b>{s.stats.ridesTaken}</b>
        <span>Days in the city</span><b>{clock(s.time).day + 1}</b>
      </div>
    </div>
  );
}

function Settings({ s, speed, setSpeed, onReset, onSignOut, onUpgrade, sync, account, update }: Props) {
  const guest = account.provider === 'guest';
  const [confirm, setConfirm] = useState(false);
  const reports = services().moderation.reports();
  return (
    <div className="stack">
      <div className="card stack">
        <b>Game speed</b>
        <div className="row">{[0, 1, 2, 4].map(x => <button key={x} className={`btn small ${speed === x ? 'primary' : ''}`} onClick={() => setSpeed(x)}>{x === 0 ? 'Pause' : `${x}x`}</button>)}</div>
        <div className="tiny muted">At 1x, one real minute is one game hour. In the shared city, time will not pause.</div>
      </div>
      <div className="card stack">
        <b>Safety</b>
        <div className="small muted">Muted: {s.muted.length} · Reports sent this session: {reports.length}</div>
        {s.muted.length > 0 && <button className="btn small" onClick={() => update(st => { const n = structuredClone(st); n.muted = []; return { state: n, events: [{ tone: 'info', text: 'Unmuted everyone.' }], ok: true }; })}>Unmute everyone</button>}
        <div className="tiny muted">Chat blocks slurs, phone numbers, emails and offers to trade City Bucks for real money. Tap a player to report or mute.</div>
      </div>
      <div className="card stack">
        <b>Account</b>
        <div className="small muted">{account.displayName} · {guest ? 'guest' : account.email ?? account.provider} · 18+ confirmed</div>
        <div className="tiny muted">{guest ? 'Your life is saved in this browser only.' : sync === 'offline' ? 'Could not reach the server. Your life is saved in this browser and will upload when you are back online.' : 'Your life saves to your account automatically.'}</div>
        {guest && onUpgrade && <button className="btn primary" onClick={onUpgrade}>Create an account and keep this life</button>}
        {!confirm ? <button className="btn danger" onClick={() => setConfirm(true)}>Start a new life</button>
          : <div className="row"><button className="btn danger grow" onClick={onReset}>Yes, erase this save</button><button className="btn" onClick={() => setConfirm(false)}>Cancel</button></div>}
        <button className="btn" onClick={onSignOut}>{guest ? 'Sign out (erases guest save)' : 'Sign out'}</button>
      </div>
      <div className="tiny muted">SimLife NYC v0.2 · single-player preview · {guest ? 'saves in this browser' : 'saves to your account'}</div>
    </div>
  );
}
