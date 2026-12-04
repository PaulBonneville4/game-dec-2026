/** Game state types and initial value. The state is treated as immutable by the engine. */
import {
    DEFAULT_ALLOCATION,
    START_ANTS,
    START_COLONIES,
    START_FOOD,
    START_MATERIALS,
} from './balance';
import { num, ZERO, type Num } from './num';

export type TimeScale = 1 | 10 | 100;

/** Role split. Always normalised: foragers + builders + soldiers === 1. */
export interface Allocation {
    foragers: number;
    builders: number;
    soldiers: number;
}

export interface Vassal {
    /** Unique, stable id (never reused). */
    id: number;
    /** 1..(main title - 1). */
    title: number;
}

export type EggSource = 'tap' | 'auto';

/** Engine events, consumed by the store (queen speech bubbles, Phaser animations). */
export type GameEvent =
    | { type: 'egg_laid'; count: number; source: 'tap' }
    | { type: 'eggs_lost'; count: number; source: 'tap' }
    | { type: 'capacity_full' }
    | { type: 'title_up'; title: number }
    | { type: 'queen_fed'; level: number }
    | { type: 'colony_built'; colonies: number }
    | { type: 'vassal_bought'; id: number }
    | { type: 'vassal_upgraded'; id: number; title: number };

export type GameEventType = GameEvent['type'];

export interface GameState {
    /** Current ants (real-valued internally; display with floor). Ants never die for now. */
    ants: Num;
    food: Num;
    materials: Num;
    /** Accumulated soldier power (no use yet: raids come later). */
    power: Num;
    /** Eggs lost because every colony was full (tap + auto), for the UI. */
    lostEggs: Num;
    /** Total eggs that became ants since the start of the game. */
    totalAnts: Num;
    colonies: number;
    /** Main queen level (>= 1), raised by feeding. */
    queenLevel: number;
    /** Main queen title rank 1..25 (capped by MAX_PLAYABLE_TITLE in the prototype). */
    title: number;
    allocation: Allocation;
    vassals: Vassal[];
    nextVassalId: number;
    timeScale: TimeScale;
    /** Leftover scaled ms not yet simulated by step() (< TICK_MS). */
    accumulatorMs: number;
    /** Simulated game time since start (ms, includes timeScale and offline). */
    playTimeMs: number;
    /** Wall-clock epoch ms of the last save (set by the store), used for offline gains. */
    lastSavedAt: number;
    /** Wall-clock epoch ms of the game creation (set by the store). */
    createdAt: number;
    /** True while every colony is full (used to emit capacity_full once). */
    wasFull: boolean;
    /** Pending events, drained by the store with drainEvents(). Capped (oldest dropped). */
    events: GameEvent[];
}

/** Fresh game. `now` = wall-clock epoch ms (the engine never reads the clock itself). */
export function createInitialState(now = 0): GameState {
    return {
        ants: num(START_ANTS),
        food: num(START_FOOD),
        materials: num(START_MATERIALS),
        power: ZERO,
        lostEggs: ZERO,
        totalAnts: num(START_ANTS),
        colonies: START_COLONIES,
        queenLevel: 1,
        title: 1,
        allocation: { ...DEFAULT_ALLOCATION },
        vassals: [],
        nextVassalId: 1,
        timeScale: 1,
        accumulatorMs: 0,
        playTimeMs: 0,
        lastSavedAt: now,
        createdAt: now,
        wasFull: false,
        events: [],
    };
}

/** Max pending events kept in state.events. */
export const MAX_PENDING_EVENTS = 50;

export function pushEvents(state: GameState, ...events: GameEvent[]): GameEvent[] {
    if (events.length === 0) return state.events;
    const all = [...state.events, ...events];
    return all.length > MAX_PENDING_EVENTS ? all.slice(all.length - MAX_PENDING_EVENTS) : all;
}

/** Returns the pending events and a state with an empty queue. */
export function drainEvents(state: GameState): { state: GameState; events: GameEvent[] } {
    if (state.events.length === 0) return { state, events: [] };
    return { state: { ...state, events: [] }, events: state.events };
}
