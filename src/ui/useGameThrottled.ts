/**
 * Throttled view of the game state for the UI. The store publishes at 10 Hz; the panels
 * re-render at most every THROTTLE_MS. Leading edge: a change after a quiet period (e.g. a
 * single tap on "Lay") is published immediately, so there is no perceptible latency.
 * One shared subscription for every component.
 */
import { useSyncExternalStore } from 'react';
import type { GameState } from '../engine';
import { gameStore } from '../store';

const THROTTLE_MS = 220;

let snapshot: GameState = gameStore.getState().game;
let lastPublish = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let unsubscribeStore: (() => void) | null = null;
const listeners = new Set<() => void>();

function publish(): void {
    timer = null;
    lastPublish = performance.now();
    const next = gameStore.getState().game;
    if (next === snapshot) return;
    snapshot = next;
    for (const l of listeners) l();
}

function onStoreChange(): void {
    if (timer !== null) return;
    const wait = THROTTLE_MS - (performance.now() - lastPublish);
    if (wait <= 0) publish();
    else timer = setTimeout(publish, wait);
}

function subscribe(cb: () => void): () => void {
    listeners.add(cb);
    if (!unsubscribeStore) {
        snapshot = gameStore.getState().game;
        unsubscribeStore = gameStore.subscribe(onStoreChange);
    }
    return () => {
        listeners.delete(cb);
        if (listeners.size === 0 && unsubscribeStore) {
            unsubscribeStore();
            unsubscribeStore = null;
            if (timer !== null) clearTimeout(timer);
            timer = null;
        }
    };
}

function getSnapshot(): GameState {
    return snapshot;
}

/** Game state sampled at ~4-5 Hz. Compute derived values in render from it. */
export function useGameThrottled(): GameState {
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Store actions (stable functions, no subscription). */
export function actions() {
    return gameStore.getState();
}
