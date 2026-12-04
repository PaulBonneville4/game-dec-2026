/**
 * Time simulation. Everything is piecewise-linear, so `integrate` is EXACT for any duration
 * (ants grow linearly at the laying rate until capacity; resources integrate ants over time).
 * step() runs fixed 100 ms ticks; huge durations (offline, debug advance) are integrated in
 * one call with at most a few dozen segments, never millions of iterations.
 */
import * as B from './balance';
import { getTitle } from './data/titles';
import { type Num } from './num';
import {
    canBePromoted,
    capacity,
    isFull,
    nextTitle,
    totalEggRate,
} from './selectors';
import { pushEvents, type GameEvent, type GameState } from './state';

/** Applies every automatic promotion the current ant count allows (capped at MAX_PLAYABLE_TITLE). */
export function applyPromotions(s: GameState): GameState {
    let title = s.title;
    const gained: GameEvent[] = [];
    const maxTitle = Math.min(B.MAX_PLAYABLE_TITLE, B.TITLE_COUNT);
    while (title < maxTitle && s.ants.gte(getTitle(title + 1).threshold)) {
        title += 1;
        gained.push({ type: 'title_up', title });
    }
    if (gained.length === 0) return s;
    return { ...s, title, events: pushEvents(s, ...gained) };
}

/** Emits capacity_full once when colonies become full, and resets the flag when not. */
export function updateFullFlag(s: GameState): GameState {
    const full = isFull(s);
    if (full === s.wasFull) return s;
    return {
        ...s,
        wasFull: full,
        events: full ? pushEvents(s, { type: 'capacity_full' }) : s.events,
    };
}

const MAX_SEGMENTS = 64;

/**
 * Advances the economy by `ms` of GAME time (timeScale NOT applied), exactly.
 * Does not touch accumulatorMs. Adds `ms` to playTimeMs.
 */
export function integrate(state: GameState, ms: number): GameState {
    if (!(ms > 0) || !Number.isFinite(ms)) return state;
    let s: GameState = { ...state, playTimeMs: state.playTimeMs + ms };
    let remaining = ms / 1000;
    const { foragers, builders, soldiers } = s.allocation;
    const kFood = foragers * B.FOOD_PER_FORAGER;
    const kMat = builders * B.MATERIALS_PER_BUILDER;
    const kPow = soldiers * B.POWER_PER_SOLDIER;

    const produce = (antSeconds: Num) => {
        s = {
            ...s,
            food: s.food.add(antSeconds.mul(kFood)),
            materials: s.materials.add(antSeconds.mul(kMat)),
            power: s.power.add(antSeconds.mul(kPow)),
        };
    };

    for (let i = 0; i < MAX_SEGMENTS && remaining > 0; i++) {
        const rate = totalEggRate(s);
        const cap = capacity(s);

        if (s.ants.gte(cap) || rate.lte(0)) {
            // Full (or no laying): ants constant, every egg lost.
            produce(s.ants.mul(remaining));
            if (s.ants.gte(cap)) s = { ...s, lostEggs: s.lostEggs.add(rate.mul(remaining)) };
            remaining = 0;
            break;
        }

        // Next breakpoint: capacity reached or next title threshold reached.
        let target = cap;
        let promotes = false;
        const next = nextTitle(s);
        if (next && canBePromoted(s) && next.threshold.gt(s.ants) && next.threshold.lte(cap)) {
            target = next.threshold;
            promotes = true;
        }
        const tReach = target.sub(s.ants).div(rate).toNumber();
        const reached = tReach <= remaining;
        const dt = reached ? tReach : remaining;
        const gain = reached ? target.sub(s.ants) : rate.mul(dt);
        // Integral of ants over the segment: ants*dt + gain*dt/2.
        produce(s.ants.mul(dt).add(gain.mul(dt / 2)));
        s = {
            ...s,
            ants: reached ? target : s.ants.add(gain),
            totalAnts: s.totalAnts.add(gain),
        };
        remaining -= dt;
        if (reached && promotes) s = applyPromotions(s);
    }
    return updateFullFlag(applyPromotions(s));
}

/**
 * Real-time step. `realDtMs` is the measured wall-clock delta; it is multiplied by
 * state.timeScale ("mode jury") then simulated in fixed TICK_MS ticks (accumulator).
 * Negative / non-finite deltas are ignored.
 */
export function step(state: GameState, realDtMs: number): GameState {
    if (!(realDtMs > 0) || !Number.isFinite(realDtMs)) return state;
    const acc = state.accumulatorMs + realDtMs * state.timeScale;
    const ticks = Math.floor(acc / B.TICK_MS);
    const leftover = acc - ticks * B.TICK_MS;
    if (ticks === 0) return { ...state, accumulatorMs: leftover };
    let s = state;
    if (ticks > B.MAX_TICKS_PER_STEP) {
        s = integrate(s, ticks * B.TICK_MS);
    } else {
        for (let i = 0; i < ticks; i++) s = integrate(s, B.TICK_MS);
    }
    return { ...s, accumulatorMs: leftover };
}

/** Debug / tests: simulates `gameMs` of game time deterministically (timeScale ignored). */
export function advance(state: GameState, gameMs: number): GameState {
    return integrate(state, gameMs);
}

