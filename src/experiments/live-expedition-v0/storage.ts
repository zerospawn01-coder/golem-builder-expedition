import { STEP, advance, createWorld, type World } from './sim';

/** Own key: neither the canonical save nor the Gravity Depth experiment is ever read or written. */
export const LIVE_STATE_KEY = 'golem_builder_live_expedition_v0_state';
/** Golems keep following their orders while the app is closed, up to this long. */
export const MAX_AWAY_SECONDS = 900;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const browserStore = (): Store | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };

export function loadWorld(now: number, store: Store | undefined = browserStore()): World {
  try {
    const saved = JSON.parse(store?.getItem(LIVE_STATE_KEY) ?? 'null') as { at: number; world: World } | null;
    if (saved?.world?.v !== 1 || !Array.isArray(saved.world.golems)) return createWorld();
    const seconds = Math.min(MAX_AWAY_SECONDS, Math.max(0, (now - saved.at) / 1000));
    return advance(saved.world, Math.floor(seconds / STEP));
  } catch { return createWorld(); }
}

export function saveWorld(world: World, now: number, store: Store | undefined = browserStore()) {
  try { store?.setItem(LIVE_STATE_KEY, JSON.stringify({ at: now, world })); } catch { /* play on without saving */ }
}

export function clearWorld(store: Store | undefined = browserStore()) {
  try { store?.removeItem(LIVE_STATE_KEY); } catch { /* nothing to clear */ }
}
