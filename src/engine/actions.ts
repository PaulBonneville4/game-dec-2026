/**
 * Player commands. Pure: each returns a NEW state, or the SAME state object when the action
 * is not possible (use the can* selectors to grey out buttons).
 */
import * as B from './balance';
import { num, numMin } from './num';
import {
    canBuildColony,
    canBuyVassal,
    canFeedQueen,
    colonyCost,
    feedCost,
    findVassal,
    freeCapacity,
    maxVassalTitle,
    vassalCost,
    vassalUpgradeCost,
} from './selectors';
import { pushEvents, type Allocation, type GameEvent, type GameState, type TimeScale } from './state';
import { applyPromotions, updateFullFlag } from './tick';

/** Tap on the queen: lays TAP_EGGS eggs; eggs over capacity are lost (counted in lostEggs). */
export function tap(state: GameState, count = 1): GameState {
    const eggs = num(B.TAP_EGGS * Math.max(0, Math.floor(count)));
    if (eggs.lte(0)) return state;
    const accepted = numMin(eggs, freeCapacity(state));
    const lost = eggs.sub(accepted);
    const events: GameEvent[] = [];
    if (accepted.gt(0)) events.push({ type: 'egg_laid', count: accepted.toNumber(), source: 'tap' });
    if (lost.gt(0)) events.push({ type: 'eggs_lost', count: lost.toNumber(), source: 'tap' });
    const s: GameState = {
        ...state,
        ants: state.ants.add(accepted),
        totalAnts: state.totalAnts.add(accepted),
        lostEggs: state.lostEggs.add(lost),
        events: pushEvents(state, ...events),
    };
    return updateFullFlag(applyPromotions(s));
}

/**
 * Normalises any non-negative split so that the three parts sum to 1.
 * Invalid input (all zero, negative, NaN) falls back to the default split.
 */
export function normalizeAllocation(a: Partial<Allocation>): Allocation {
    const clean = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
    const f = clean(a.foragers);
    const b = clean(a.builders);
    const so = clean(a.soldiers);
    const sum = f + b + so;
    if (sum <= 0) return { ...B.DEFAULT_ALLOCATION };
    return { foragers: f / sum, builders: b / sum, soldiers: so / sum };
}

export function setAllocation(state: GameState, a: Partial<Allocation>): GameState {
    return { ...state, allocation: normalizeAllocation({ ...state.allocation, ...a }) };
}

/** Spends food: queen level +1 (laying rate up). */
export function feedQueen(state: GameState): GameState {
    if (!canFeedQueen(state)) return state;
    const level = state.queenLevel + 1;
    return {
        ...state,
        food: state.food.sub(feedCost(state)),
        queenLevel: level,
        events: pushEvents(state, { type: 'queen_fed', level }),
    };
}

/** Spends materials: +1 colony (+capacity). Limited by the title's maxColonies. */
export function buildColony(state: GameState): GameState {
    if (!canBuildColony(state)) return state;
    const colonies = state.colonies + 1;
    const s: GameState = {
        ...state,
        materials: state.materials.sub(colonyCost(state)),
        colonies,
        events: pushEvents(state, { type: 'colony_built', colonies }),
    };
    return updateFullFlag(s);
}

/** Provisional (raids will replace it): buys a title-1 vassal queen for food. */
export function buyVassal(state: GameState): GameState {
    if (!canBuyVassal(state)) return state;
    const id = state.nextVassalId;
    return {
        ...state,
        food: state.food.sub(vassalCost(state)),
        vassals: [...state.vassals, { id, title: 1 }],
        nextVassalId: id + 1,
        events: pushEvents(state, { type: 'vassal_bought', id }),
    };
}

/** Spends food: vassal title +1 (laying x VASSAL_RATE_GROWTH), capped at main title - 1. */
export function upgradeVassal(state: GameState, id: number): GameState {
    const cost = vassalUpgradeCost(state, id);
    const v = findVassal(state, id);
    if (!cost || !v || state.food.lt(cost) || v.title >= maxVassalTitle(state)) return state;
    const title = v.title + 1;
    return {
        ...state,
        food: state.food.sub(cost),
        vassals: state.vassals.map((x) => (x.id === id ? { ...x, title } : x)),
        events: pushEvents(state, { type: 'vassal_upgraded', id, title }),
    };
}

export function setTimeScale(state: GameState, timeScale: TimeScale): GameState {
    if (!(B.TIME_SCALES as readonly number[]).includes(timeScale)) return state;
    return { ...state, timeScale };
}
