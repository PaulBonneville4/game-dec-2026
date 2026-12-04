/** Offline gains: exact analytic integration, capped, no random events (offline = peaceful). */
import { OFFLINE_CAP_MS } from './balance';
import type { Num } from './num';
import type { GameState } from './state';
import { integrate } from './tick';

export interface OfflineReport {
    /** Real absence measured (ms, >= 0; negative clock deltas count as 0). */
    elapsedMs: number;
    /** Simulated duration actually credited (<= OFFLINE_CAP_MS). */
    cappedMs: number;
    /** True when elapsedMs exceeded the cap. */
    capped: boolean;
    antsGained: Num;
    foodGained: Num;
    materialsGained: Num;
    powerGained: Num;
    eggsLost: Num;
    /** Title ranks gained during the absence, in order (empty if none). */
    titlesGained: number[];
}

/**
 * Credits `elapsedMs` of absence (wall clock, timeScale NOT applied), capped at OFFLINE_CAP_MS.
 * Promotions may happen; they are listed in report.titlesGained and NOT queued as events.
 */
export function applyOffline(state: GameState, elapsedMs: number): { state: GameState; report: OfflineReport } {
    const elapsed = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
    const cappedMs = Math.min(elapsed, OFFLINE_CAP_MS);
    const after = integrate(state, cappedMs);
    const titlesGained: number[] = [];
    for (let t = state.title + 1; t <= after.title; t++) titlesGained.push(t);
    const report: OfflineReport = {
        elapsedMs: elapsed,
        cappedMs,
        capped: elapsed > OFFLINE_CAP_MS,
        antsGained: after.ants.sub(state.ants),
        foodGained: after.food.sub(state.food),
        materialsGained: after.materials.sub(state.materials),
        powerGained: after.power.sub(state.power),
        eggsLost: after.lostEggs.sub(state.lostEggs),
        titlesGained,
    };
    // Keep the pre-existing queue only: no bubbles / animations for what happened offline.
    return { state: { ...after, events: state.events }, report };
}
