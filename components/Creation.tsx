'use client';
import { useEffect, useRef, useState } from 'react';
import type { Appearance, Background, DreamId, GameState, TraitId } from '@/lib/game/types';
import type { Account } from '@/lib/services/types';
import { getCity, newGame, money, homeByPlace } from '@/lib/game/engine';
import { Avatar, SKIN, HAIR_COLORS, HAIR_STYLES, BODY_TYPES, OUTFITS } from './Avatar';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function Creation({ account, onDone }: { account: Account; onDone: (s: GameState) => void }) {
  const city = getCity();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(account.displayName);
  const [a, setA] = useState<Appearance>({ body: 'average', skin: 3, hair: 0, hairColor: 0, outfit: 'streetwear' });
  const [traits, setTraits] = useState<TraitId[]>([]);
  const [dream, setDream] = useState<DreamId | null>(null);
  const [bg, setBg] = useState<Background | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [slot, setSlot] = useState('?');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const toggleTrait = (t: TraitId) => setTraits(xs => xs.includes(t) ? xs.filter(x => x !== t) : xs.length >= 3 ? xs : [...xs, t]);

  const spin = () => {
    setSpinning(true);
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setSlot(n % 2 ? '💸 Trust Fund' : '🧱 From the Bottom');
      if (n > 14) {
        clearInterval(timer.current!);
        const result: Background = Math.random() < 0.35 ? 'trustFund' : 'hustle';
        setBg(result);
        setSlot(result === 'trustFund' ? '💸 Trust Fund / Connected' : '🧱 Hustle / From the Bottom');
        setSpinning(false);
      }
    }, 110);
  };

  const canNext = [name.trim().length > 0, traits.length >= 2, !!dream, !!bg][step];
  const startHome = bg ? homeByPlace({ cityId: 'nyc' } as GameState, bg === 'trustFund' ? city.startingHomes.trustFund : city.startingHomes.hustle) : null;

  return (
    <div className="app">
      <div className="screen">
        <div className="row"><h2 className="grow">New life in the city</h2><span className="muted small">Step {step + 1} of 4</span></div>
        <div className="steps">{[0, 1, 2, 3].map(i => <i key={i} className={i <= step ? 'on' : ''} />)}</div>

        {step === 0 && (
          <div className="stack">
            <div className="card row" style={{ justifyContent: 'center' }}><Avatar a={a} size={110} title="Your character" /></div>
            <label className="stack small"><span className="muted">Character name</span>
              <input className="text-input" value={name} maxLength={20} onChange={e => setName(e.target.value)} /></label>
            <div className="stack"><span className="muted small">Body type</span>
              <div className="choice-grid">{BODY_TYPES.map(b => <button key={b} className={`choice ${a.body === b ? 'on' : ''}`} onClick={() => setA({ ...a, body: b })}><div className="t">{cap(b)}</div></button>)}</div></div>
            <div className="stack"><span className="muted small">Skin tone</span>
              <div className="swatches">{SKIN.map((c, i) => <button key={c} aria-label={`Skin tone ${i + 1}`} className={`swatch ${a.skin === i ? 'on' : ''}`} style={{ background: c }} onClick={() => setA({ ...a, skin: i })} />)}</div></div>
            <div className="stack"><span className="muted small">Hairstyle</span>
              <div className="row wrap">{HAIR_STYLES.map((h, i) => <button key={h} className={`btn small ${a.hair === i ? 'primary' : ''}`} onClick={() => setA({ ...a, hair: i })}>{h}</button>)}</div></div>
            <div className="stack"><span className="muted small">Hair color</span>
              <div className="swatches">{HAIR_COLORS.map((c, i) => <button key={c} aria-label={`Hair color ${i + 1}`} className={`swatch ${a.hairColor === i ? 'on' : ''}`} style={{ background: c }} onClick={() => setA({ ...a, hairColor: i })} />)}</div></div>
            <div className="stack"><span className="muted small">Outfit</span>
              <div className="choice-grid">{OUTFITS.map(o => <button key={o} className={`choice ${a.outfit === o ? 'on' : ''}`} onClick={() => setA({ ...a, outfit: o })}><div className="t">{cap(o)}</div><div className="d">{{ streetwear: 'Hoodie, cargos, fresh kicks', business: 'Tailored suit', casual: 'Denim and a tee', club: 'Going-out fit' }[o]}</div></button>)}</div></div>
          </div>
        )}

        {step === 1 && (
          <div className="stack">
            <p className="muted small">Pick 2 or 3 traits. They change how fast needs drain, how skills grow, and what things cost.</p>
            <div className="choice-grid">{city.traits.map(t => (
              <button key={t.id} className={`choice ${traits.includes(t.id) ? 'on' : ''}`} onClick={() => toggleTrait(t.id)}>
                <div className="t">{t.name}</div><div className="d">{t.blurb}</div>
              </button>))}</div>
            <div className="small muted">{traits.length} of 3 picked</div>
          </div>
        )}

        {step === 2 && (
          <div className="stack">
            <p className="muted small">Your Big Dream sets your long-term goal and gives +20% growth to its skill.</p>
            <div className="choice-grid">{city.dreams.map(d => (
              <button key={d.id} className={`choice ${dream === d.id ? 'on' : ''}`} onClick={() => setDream(d.id)}>
                <div className="t">{d.name}</div><div className="d">{d.blurb}</div><div className="d" style={{ color: 'var(--accent)' }}>Goal: {d.goal}</div>
              </button>))}</div>
          </div>
        )}

        {step === 3 && (
          <div className="stack">
            <div className="card lottery">
              <h3>Background lottery</h3>
              <p className="muted small">Life isn't fair. Spin to see where you start.</p>
              <div className="slot">{slot}</div>
              {!bg && <button className="btn primary" disabled={spinning} onClick={spin}>{spinning ? 'Spinning...' : 'Spin'}</button>}
              {bg && startHome && (
                <div className="stack small" style={{ textAlign: 'left' }}>
                  {bg === 'trustFund' ? (
                    <>
                      <div>💰 Start with <b>{money(12000)}</b></div>
                      <div>🏠 {startHome.name} ({money(startHome.rent)}/week)</div>
                      <div>🤝 Connected: your first job starts at level 2</div>
                    </>
                  ) : (
                    <>
                      <div>💵 Start with <b>{money(600)}</b></div>
                      <div>🏠 {startHome.name} ({money(startHome.rent)}/week)</div>
                      <div>📚 {money(4000)} student loan, {money(40)}/week</div>
                      <div>🔥 +Hustle skill. You know how to make a dollar out of fifteen cents.</div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="row">
          {step > 0 && <button className="btn" onClick={() => setStep(step - 1)}>Back</button>}
          <div className="grow" />
          {step < 3 && <button className="btn primary" disabled={!canNext} onClick={() => setStep(step + 1)}>Next</button>}
          {step === 3 && <button className="btn primary" disabled={!bg} onClick={() => onDone(newGame({ name, appearance: a, traits, dream: dream!, background: bg! }))}>Start your life</button>}
        </div>
      </div>
    </div>
  );
}
