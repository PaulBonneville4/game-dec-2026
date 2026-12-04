/**
 * Game store: zustand VANILLA store (React subscribes with useGame(selector), Phaser with
 * gameStore.subscribe / getState). Owns the real-time loop, saving and offline gains.
 * The engine (src/engine) stays pure; all clock / storage / DOM access happens here.
 */
import { createStore, useStore } from 'zustand';
import {
    advance as engineAdvance,
    applyOffline,
    balance,
    buildColony as engineBuildColony,
    buyVassal as engineBuyVassal,
    createInitialState,
    deserialize,
    drainEvents,
    exportCode,
    feedQueen as engineFeedQueen,
    importCode,
    serialize,
    setAllocation as engineSetAllocation,
    setTimeScale as engineSetTimeScale,
    step,
    tap as engineTap,
    upgradeVassal as engineUpgradeVassal,
    type Allocation,
    type GameEvent,
    type GameState,
    type OfflineReport,
    type TimeScale,
} from './engine';
import { localSaveStorage, type SaveStorage } from './platform/storage';

export interface GameStore {
    /** Current engine state (new object on every change; events queue always empty here). */
    game: GameState;
    /** Offline summary to show on return (null if absence < 60 s or dismissed). */
    offlineReport: OfflineReport | null;

    tap(count?: number): void;
    setAllocation(allocation: Partial<Allocation>): void;
    feedQueen(): void;
    buildColony(): void;
    buyVassal(): void;
    upgradeVassal(id: number): void;
    setTimeScale(timeScale: TimeScale): void;
    /** Wipes the save and starts a new game. */
    reset(): void;
    /** Returns a text code (base64) of the current save. */
    exportSave(): string;
    /** Loads a text code. Returns false (and changes nothing) if the code is invalid. */
    importSave(code: string): boolean;
    dismissOfflineReport(): void;
    /** Writes the save now (also done every 10 s and when the page is hidden). */
    save(): void;
}

// --- Events -----------------------------------------------------------------
type GameEventListener = (event: GameEvent) => void;
const listeners = new Set<GameEventListener>();

/** Subscribes to engine events (bubbles, animations). Returns the unsubscribe function. */
export function onGameEvent(cb: GameEventListener): () => void {
    listeners.add(cb);
    return () => {
        listeners.delete(cb);
    };
}

function emit(events: GameEvent[]): void {
    for (const e of events) {
        for (const cb of listeners) {
            try {
                cb(e);
            } catch (err) {
                console.error('[game] event listener failed', err);
            }
        }
    }
}

// --- Store -------------------------------------------------------------------
let storage: SaveStorage = localSaveStorage;

/** Applies an engine transition, drains its events, publishes the state, emits the events. */
function commit(next: GameState): void {
    const { state, events } = drainEvents(next);
    if (state !== gameStore.getState().game) gameStore.setState({ game: state });
    emit(events);
}

function update(fn: (s: GameState) => GameState): void {
    commit(fn(gameStore.getState().game));
}

export const gameStore = createStore<GameStore>()((_set, get) => ({
    game: createInitialState(Date.now()),
    offlineReport: null,

    tap: (count = 1) => update((s) => engineTap(s, count)),
    setAllocation: (a) => update((s) => engineSetAllocation(s, a)),
    feedQueen: () => update(engineFeedQueen),
    buildColony: () => update(engineBuildColony),
    buyVassal: () => update(engineBuyVassal),
    upgradeVassal: (id) => update((s) => engineUpgradeVassal(s, id)),
    setTimeScale: (ts) => update((s) => engineSetTimeScale(s, ts)),

    reset: () => {
        storage.clear();
        gameStore.setState({ game: createInitialState(Date.now()), offlineReport: null });
        get().save();
    },
    exportSave: () => exportCode({ ...get().game, lastSavedAt: Date.now() }),
    importSave: (code) => {
        const loaded = importCode(code);
        if (!loaded) return false;
        gameStore.setState({ game: { ...loaded, lastSavedAt: Date.now() }, offlineReport: null });
        get().save();
        return true;
    },
    dismissOfflineReport: () => gameStore.setState({ offlineReport: null }),
    save: () => {
        const game = { ...get().game, lastSavedAt: Date.now() };
        gameStore.setState({ game });
        storage.write(serialize(game));
    },
}));

/**
 * React hook. The selector must return a primitive or a stable reference (e.g. s.game,
 * s.game.ants, s.tap); use zustand's useShallow for objects built in the selector.
 */
export function useGame<T>(selector: (s: GameStore) => T): T {
    return useStore(gameStore, selector);
}

// --- Offline -----------------------------------------------------------------
function creditOffline(elapsedMs: number): void {
    const { state, report } = applyOffline(gameStore.getState().game, elapsedMs);
    const show = report.elapsedMs >= balance.OFFLINE_REPORT_MIN_MS;
    gameStore.setState({ game: state, offlineReport: show ? report : gameStore.getState().offlineReport });
}

// --- Loop -----------------------------------------------------------------------
const LOOP_MS = 100;
const AUTOSAVE_MS = 10_000;
/** A loop gap longer than this (device sleep, throttled tab) is credited as offline time. */
const GAP_AS_OFFLINE_MS = 60_000;

let loopId: ReturnType<typeof setInterval> | null = null;
let lastTick = 0;
let lastSave = 0;

function loopTick(): void {
    const now = performance.now();
    const dt = now - lastTick;
    lastTick = now;
    if (dt > GAP_AS_OFFLINE_MS) {
        creditOffline(dt);
        // Persist now: a kill before the next autosave must not re-credit the gap.
        lastSave = now;
        gameStore.getState().save();
    } else {
        update((s) => step(s, dt));
    }
    if (now - lastSave >= AUTOSAVE_MS) {
        lastSave = now;
        gameStore.getState().save();
    }
}

export function startLoop(): void {
    if (loopId !== null) return;
    lastTick = performance.now();
    lastSave = lastTick;
    loopId = setInterval(loopTick, LOOP_MS);
}

export function stopLoop(): void {
    if (loopId === null) return;
    clearInterval(loopId);
    loopId = null;
}

// --- Boot ------------------------------------------------------------------------
let initialised = false;
let hiddenAt: number | null = null;

function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') {
        gameStore.getState().save();
        stopLoop();
        hiddenAt = Date.now();
    } else {
        if (hiddenAt !== null) {
            creditOffline(Date.now() - hiddenAt);
            // Persist now: a kill before the next autosave must not re-credit the absence.
            gameStore.getState().save();
        }
        hiddenAt = null;
        startLoop();
    }
}

/**
 * Loads the save (or starts a new game), credits offline time, starts the loop, hooks
 * visibility / pagehide saving and installs the debug handle. Idempotent; call once at boot.
 */
export function initGame(options: { storage?: SaveStorage } = {}): void {
    if (initialised) return;
    initialised = true;
    if (options.storage) storage = options.storage;

    const loaded = deserialize(storage.load());
    if (loaded) {
        gameStore.setState({ game: loaded });
        creditOffline(Date.now() - loaded.lastSavedAt);
    } else {
        gameStore.setState({ game: createInitialState(Date.now()) });
    }
    gameStore.getState().save();

    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibilityChange);
    }
    if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', () => gameStore.getState().save());
        installDebug();
    }
    startLoop();
}

// --- Debug (dev builds, or ?debug=1) ----------------------------------------------
export interface AntDebug {
    getState(): GameState;
    setState(partial: Partial<GameState>): void;
    setSpeed(timeScale: TimeScale): void;
    /** Simulates `ms` of GAME time deterministically (timeScale ignored), emits events. */
    advance(ms: number): void;
    reset(): void;
    store: typeof gameStore;
}

declare global {
    interface Window {
        __ant?: AntDebug;
    }
}

function debugEnabled(): boolean {
    if (import.meta.env.DEV) return true;
    try {
        return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch {
        return false;
    }
}

function installDebug(): void {
    if (!debugEnabled()) return;
    window.__ant = {
        getState: () => gameStore.getState().game,
        setState: (partial) => update((s) => ({ ...s, ...partial })),
        setSpeed: (ts) => gameStore.getState().setTimeScale(ts),
        advance: (ms) => update((s) => engineAdvance(s, ms)),
        reset: () => gameStore.getState().reset(),
        store: gameStore,
    };
}
