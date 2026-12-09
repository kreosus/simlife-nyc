'use client';
import { useCallback, useEffect, useState } from 'react';
import type { GameState } from '@/lib/game/types';
import { migrate } from '@/lib/game/engine';
import type { Account } from '@/lib/services/types';
import { services } from '@/lib/services';
import { cloudEnabled } from '@/lib/services/supabase';
import { cloudAccount, cloudSignOut, deleteCloudSave, loadCloudSave, onAuthChange, writeCloudSave } from '@/lib/services/cloud';
import { AgeGate, ConfirmAdult } from './AgeGate';
import { Creation } from './Creation';
import { GameScreen } from './GameScreen';

export const SAVE_KEY = 'simlife-nyc-save-v1';

export type SyncStatus = 'local' | 'saving' | 'saved' | 'offline';

// Signed-in players: local copy every few seconds, server copy at most every 15 s and when the tab hides.
let cloudUser: string | null = null;
let pending: GameState | null = null;
let lastCloud = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let statusCb: (s: SyncStatus) => void = () => {};
const CLOUD_EVERY = 15_000;

async function flushCloud() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!cloudUser || !pending) return;
  const s = pending; pending = null; lastCloud = Date.now();
  statusCb('saving');
  try { await writeCloudSave(cloudUser, s); statusCb('saved'); } catch { pending = pending ?? s; statusCb('offline'); }
}

export function loadSave(): GameState | null {
  try { const raw = localStorage.getItem(SAVE_KEY); return raw ? migrate(JSON.parse(raw) as GameState) : null; } catch { return null; }
}
export function writeSave(s: GameState, opts: { flush?: boolean } = {}) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
  if (!cloudUser) return;
  pending = s;
  const wait = CLOUD_EVERY - (Date.now() - lastCloud);
  if (opts.flush || wait <= 0) void flushCloud();
  else if (!timer) timer = setTimeout(() => void flushCloud(), wait);
}
export function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }

export default function Game() {
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [save, setSave] = useState<GameState | null>(null);
  const [sync, setSync] = useState<SyncStatus>('local');
  const [loadErr, setLoadErr] = useState('');

  // Pick up the signed-in player (or the browser guest), then their save.
  const resolve = useCallback(async () => {
    setLoadErr('');
    const cloud = await cloudAccount().catch(() => null);
    if (cloud) {
      cloudUser = cloud.id;
      statusCb = setSync;
      try {
        const remote = await loadCloudSave(cloud.id);
        const local = loadSave();
        // First sign-in on this device with guest progress and no server save: keep the guest life.
        const pick = remote ?? local;
        if (pick) {
          try { localStorage.setItem(SAVE_KEY, JSON.stringify(pick)); } catch { /* ignore */ }
          if (!remote) { pending = pick; await flushCloud(); } else setSync('saved');
        }
        setSave(pick);
      } catch (e) {
        setLoadErr((e as Error).message);
        setSave(loadSave());
        setSync('offline');
      }
      setAccount(cloud);
    } else {
      cloudUser = null;
      setAccount(services().auth.current());
      setSave(loadSave());
      setSync('local');
    }
    setReady(true);
  }, []);

  useEffect(() => {
    void resolve();
    // Only re-resolve when the signed-in user actually changes (Supabase repeats SIGNED_IN on tab focus).
    return onAuthChange(userId => { if (userId !== cloudUser) void resolve(); });
  }, [resolve]);

  if (!ready) return <div className="app"><div className="hero" style={{ minHeight: 160 }}><h1 className="brand">SimLife <span>NYC</span></h1><p>Loading...</p></div></div>;
  if (!account) return <AgeGate onGuest={a => { setAccount(a); setSave(loadSave()); }} />;
  if (!account.ageConfirmed) return <ConfirmAdult account={account} onDone={() => void resolve()} onCancel={() => void cloudSignOut()} />;
  if (!save) return <Creation account={account} onDone={s => { writeSave(s, { flush: true }); setSave(s); }} />;

  const signedIn = account.provider !== 'guest';
  return (
    <GameScreen
      initial={save}
      account={account}
      sync={sync}
      syncError={loadErr}
      onReset={() => {
        clearSave();
        if (signedIn) void deleteCloudSave(account.id);
        setSave(null);
      }}
      onSignOut={async () => {
        if (signedIn) {
          await flushCloud();
          cloudUser = null;
          clearSave();
          await cloudSignOut();
        } else {
          clearSave();
          services().auth.signOut();
        }
        setSave(null); setAccount(null);
      }}
      onUpgrade={signedIn || !cloudEnabled() ? undefined : () => {
        // Keep the guest save in this browser; it is uploaded on the first sign-in.
        services().auth.signOut();
        setAccount(null);
      }}
    />
  );
}
