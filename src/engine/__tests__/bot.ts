/** Simple greedy bot used by the milestone simulation test (and handy for balance tuning). */
import {
    buildColony,
    buyVassal,
    createInitialState,
    feedQueen,
    integrate,
    selectors as S,
    setAllocation,
    tap,
    type GameState,
} from '../index';

export interface BotOptions {
    /** Taps per second during the first `tapMinutes` minutes. */
    tapsPerSec?: number;
    tapMinutes?: number;
    /** Max simulated time (ms). */
    maxMs?: number;
    /** Decision period (ms). */
    periodMs?: number;
}

export interface BotResult {
    /** Game time (ms) at which each title was reached, index = rank. */
    titleAt: Record<number, number>;
    final: GameState;
}

export function runBot(opts: BotOptions = {}): BotResult {
    const tapsPerSec = opts.tapsPerSec ?? 4;
    const tapMs = (opts.tapMinutes ?? 5) * 60_000;
    const maxMs = opts.maxMs ?? 5 * 3600_000;
    const period = opts.periodMs ?? 1000;
    let s = createInitialState(0);
    const titleAt: Record<number, number> = { 1: 0 };
    let t = 0;
    while (t < maxMs) {
        if (t < tapMs) s = tap(s, Math.round((tapsPerSec * period) / 1000));
        // Builders are only useful while colonies can still be built.
        const wantBuilders = s.colonies < S.maxColonies(s);
        const alloc = wantBuilders
            ? { foragers: 0.5, builders: 0.4, soldiers: 0.1 }
            : { foragers: 0.9, builders: 0.0, soldiers: 0.1 };
        if (alloc.builders !== s.allocation.builders) s = setAllocation(s, alloc);
        for (let guard = 0; guard < 100; guard++) {
            const before = s;
            if (S.canBuildColony(s)) s = buildColony(s);
            // Food: cheapest affordable option among feed / vassal / upgrades.
            const options: Array<{ cost: number; run: (x: GameState) => GameState }> = [
                { cost: S.feedCost(s).toNumber(), run: feedQueen },
            ];
            if (s.vassals.length < S.vassalSlots(s)) options.push({ cost: S.vassalCost(s).toNumber(), run: buyVassal });
            for (const v of s.vassals) {
                const c = S.vassalUpgradeCost(s, v.id);
                if (c) options.push({ cost: c.toNumber(), run: (x) => upgradeVassalById(x, v.id) });
            }
            options.sort((a, b) => a.cost - b.cost);
            if (options[0] && s.food.toNumber() >= options[0].cost) s = options[0].run(s);
            if (s === before) break;
        }
        s = integrate(s, period);
        s = { ...s, events: [] };
        t += period;
        if (!(s.title in titleAt)) {
            for (let r = 2; r <= s.title; r++) if (!(r in titleAt)) titleAt[r] = t;
        }
        if (s.title >= 6 && titleAt[6] !== undefined && t > titleAt[6]) break;
    }
    return { titleAt, final: s };
}

import { upgradeVassal } from '../index';
function upgradeVassalById(s: GameState, id: number): GameState {
    return upgradeVassal(s, id);
}
