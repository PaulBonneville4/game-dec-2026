/** Derived values (pure functions of the state) for the engine, the store and the UI. */
import * as B from './balance';
import { getTitle, type TitleData } from './data/titles';
import { ZERO, type Num } from './num';
import type { GameState, Vassal } from './state';

export function currentTitle(s: GameState): TitleData {
    return getTitle(s.title);
}

/** Next title data, or null at title 25. Not limited by MAX_PLAYABLE_TITLE (see canBePromoted). */
export function nextTitle(s: GameState): TitleData | null {
    return s.title >= B.TITLE_COUNT ? null : getTitle(s.title + 1);
}

/** True while the next title is reachable in this build (prototype: <= MAX_PLAYABLE_TITLE). */
export function canBePromoted(s: GameState): boolean {
    return s.title < Math.min(B.MAX_PLAYABLE_TITLE, B.TITLE_COUNT);
}

export function maxColonies(s: GameState): number {
    return currentTitle(s).maxColonies;
}

export function vassalSlots(s: GameState): number {
    return currentTitle(s).vassalSlots;
}

/** Highest title a vassal may hold (main title - 1). */
export function maxVassalTitle(s: GameState): number {
    return Math.max(0, s.title - 1);
}

/** Total ant capacity = colonies x capacity of one colony (depends on the title's territory). */
export function capacity(s: GameState): Num {
    return currentTitle(s).colonyCapacity.mul(s.colonies);
}

export function freeCapacity(s: GameState): Num {
    const free = capacity(s).sub(s.ants);
    return free.lt(0) ? ZERO : free;
}

export function isFull(s: GameState): boolean {
    return s.ants.gte(capacity(s));
}

/** Main queen automatic laying (eggs/s). */
export function queenEggRate(s: GameState): Num {
    return B.queenRate(s.queenLevel);
}

export function vassalEggRate(v: Vassal): Num {
    return B.vassalRate(v.title);
}

export function vassalsEggRate(s: GameState): Num {
    return s.vassals.reduce((acc, v) => acc.add(B.vassalRate(v.title)), ZERO);
}

/** Total automatic laying (eggs/s): queen + vassals. Eggs over capacity are lost. */
export function totalEggRate(s: GameState): Num {
    return queenEggRate(s).add(vassalsEggRate(s));
}

/** Eggs/s that really become ants right now (0 when full). */
export function effectiveEggRate(s: GameState): Num {
    return isFull(s) ? ZERO : totalEggRate(s);
}

export function foodPerSec(s: GameState): Num {
    return s.ants.mul(s.allocation.foragers * B.FOOD_PER_FORAGER);
}

export function materialsPerSec(s: GameState): Num {
    return s.ants.mul(s.allocation.builders * B.MATERIALS_PER_BUILDER);
}

export function powerPerSec(s: GameState): Num {
    return s.ants.mul(s.allocation.soldiers * B.POWER_PER_SOLDIER);
}

/** Ants per role (real-valued; floor for display). */
export function antsByRole(s: GameState): { foragers: Num; builders: Num; soldiers: Num } {
    return {
        foragers: s.ants.mul(s.allocation.foragers),
        builders: s.ants.mul(s.allocation.builders),
        soldiers: s.ants.mul(s.allocation.soldiers),
    };
}

export function feedCost(s: GameState): Num {
    return B.feedCost(s.queenLevel);
}

export function canFeedQueen(s: GameState): boolean {
    return s.food.gte(feedCost(s));
}

export function colonyCost(s: GameState): Num {
    return B.colonyCost(s.colonies);
}

export function canBuildColony(s: GameState): boolean {
    return s.colonies < maxColonies(s) && s.materials.gte(colonyCost(s));
}

export function vassalCost(s: GameState): Num {
    return B.vassalCost(s.vassals.length);
}

export function canBuyVassal(s: GameState): boolean {
    return s.vassals.length < vassalSlots(s) && s.food.gte(vassalCost(s));
}

export function findVassal(s: GameState, id: number): Vassal | undefined {
    return s.vassals.find((v) => v.id === id);
}

/** Food cost to upgrade a vassal, or null if unknown id / already at max title. */
export function vassalUpgradeCost(s: GameState, id: number): Num | null {
    const v = findVassal(s, id);
    if (!v || v.title >= maxVassalTitle(s)) return null;
    return B.vassalUpgradeCost(v.title);
}

export function canUpgradeVassal(s: GameState, id: number): boolean {
    const cost = vassalUpgradeCost(s, id);
    return cost !== null && s.food.gte(cost);
}

/**
 * Progress 0..1 from the current title threshold to the next one (log scale would hide
 * early progress, so linear on ants). 1 when no promotion is possible.
 */
export function titleProgress(s: GameState): number {
    const next = nextTitle(s);
    if (!next || !canBePromoted(s)) return 1;
    const from = currentTitle(s).threshold;
    const span = next.threshold.sub(from);
    if (span.lte(0)) return 1;
    const p = s.ants.sub(from).div(span).toNumber();
    return Math.min(1, Math.max(0, p));
}

/** Ants still needed for the next title (0 when none possible). */
export function antsToNextTitle(s: GameState): Num {
    const next = nextTitle(s);
    if (!next || !canBePromoted(s)) return ZERO;
    const left = next.threshold.sub(s.ants);
    return left.lt(0) ? ZERO : left;
}

/** Floored ant count, handy for display. */
export function antsDisplay(s: GameState): Num {
    return s.ants.floor();
}

