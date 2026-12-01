'use client';
import { useEffect, useState } from 'react';
import type { GameState } from '@/lib/game/types';
import { migrate } from '@/lib/game/engine';
import type { Account } from '@/lib/services/types';
import { services } from '@/lib/services';
import { AgeGate } from './AgeGate';
import { Creation } from './Creation';
import { GameScreen } from './GameScreen';

export const SAVE_KEY = 'simlife-nyc-save-v1';

export function loadSave(): GameState | null {
  try { const raw = localStorage.getItem(SAVE_KEY); return raw ? migrate(JSON.parse(raw) as GameState) : null; } catch { return null; }
}
export function writeSave(s: GameState) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
export function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }

export default function Game() {
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [save, setSave] = useState<GameState | null>(null);

  useEffect(() => {
    setAccount(services().auth.current());
    setSave(loadSave());
    setReady(true);
  }, []);

  if (!ready) return <div className="app" />;
  if (!account) return <AgeGate onDone={setAccount} />;
  if (!save) return <Creation account={account} onDone={s => { writeSave(s); setSave(s); }} />;
  return (
    <GameScreen
      initial={save}
      account={account}
      onReset={() => { clearSave(); setSave(null); }}
      onSignOut={() => { clearSave(); services().auth.signOut(); setSave(null); setAccount(null); }}
    />
  );
}
