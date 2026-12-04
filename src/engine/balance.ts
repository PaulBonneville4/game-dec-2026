/**
 * ALL balancing constants and formulas live here (playtest of 9/12: tweak this file only).
 * Pure numbers / pure functions, no game state.
 */
import { num, numPow, type Num } from './num';

// --- Time -----------------------------------------------------------------
/** Fixed simulation step (ms). */
export const TICK_MS = 100;
/** Above this many ticks in one step() call, the step is integrated analytically in one go. */
export const MAX_TICKS_PER_STEP = 50;
/** Allowed time multipliers ("mode jury"). */
export const TIME_SCALES = [1, 10, 100] as const;
/** Offline gains are capped to this duration. */
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000;
/** Below this absence, the store does not show an offline report. */
export const OFFLINE_REPORT_MIN_MS = 60 * 1000;

// --- Start ------------------------------------------------------------------
export const START_ANTS = 5;
export const START_FOOD = 0;
export const START_MATERIALS = 0;
export const START_COLONIES = 1;
/** Default role split (foragers / builders / soldiers), normalised to sum 1. */
export const DEFAULT_ALLOCATION = { foragers: 0.5, builders: 0.4, soldiers: 0.1 } as const;

// --- Laying -----------------------------------------------------------------
/** Eggs laid per tap on the queen. */
export const TAP_EGGS = 1;
/** Automatic laying (eggs/s) of the main queen at level 1. */
export const QUEEN_BASE_RATE = 0.5;
/** Laying multiplier per queen level. */
export const QUEEN_RATE_GROWTH = 1.055;

/** Main queen automatic laying rate (eggs/s) for a given queen level (>= 1). */
export function queenRate(level: number): Num {
    return numPow(QUEEN_RATE_GROWTH, level - 1).mul(QUEEN_BASE_RATE);
}

// --- Roles (production per ant per second) ------------------------------------
export const FOOD_PER_FORAGER = 0.2;
export const MATERIALS_PER_BUILDER = 0.1;
export const POWER_PER_SOLDIER = 0.05;

// --- Costs --------------------------------------------------------------------
/** Generic cost growth per purchase (bible: x1.15). */
export const COST_GROWTH = 1.15;

export const FEED_COST_BASE = 10;
/** Food cost to go from `level` to `level + 1`. */
export function feedCost(level: number): Num {
    return numPow(COST_GROWTH, level - 1).mul(FEED_COST_BASE);
}

export const COLONY_COST_BASE = 100;
/** Materials cost of the next colony when the player already owns `colonies`. */
export function colonyCost(colonies: number): Num {
    return numPow(COST_GROWTH, colonies - 1).mul(COLONY_COST_BASE);
}

// --- Vassal queens ------------------------------------------------------------
/** Automatic laying (eggs/s) of a title-1 vassal. */
export const VASSAL_BASE_RATE = 2;
/** Laying multiplier per vassal title. */
export const VASSAL_RATE_GROWTH = 2;
export const VASSAL_COST_BASE = 200;
export const VASSAL_UPGRADE_COST_BASE = 500;
export const VASSAL_UPGRADE_COST_GROWTH = 8;

export function vassalRate(vassalTitle: number): Num {
    return numPow(VASSAL_RATE_GROWTH, vassalTitle - 1).mul(VASSAL_BASE_RATE);
}
/** Food cost of the next vassal when `owned` vassals are already owned. */
export function vassalCost(owned: number): Num {
    return numPow(COST_GROWTH, owned).mul(VASSAL_COST_BASE);
}
/** Food cost to promote a vassal from `vassalTitle` to `vassalTitle + 1`. */
export function vassalUpgradeCost(vassalTitle: number): Num {
    return numPow(VASSAL_UPGRADE_COST_GROWTH, vassalTitle - 1).mul(VASSAL_UPGRADE_COST_BASE);
}

// --- Titles -------------------------------------------------------------------
export const TITLE_COUNT = 25;
/** Prototype: automatic promotion stops at this title. */
export const MAX_PLAYABLE_TITLE = 6;
/** Ants needed for title 2. */
export const TITLE_2_THRESHOLD = 100;
/** Threshold multiplier between consecutive titles. */
export const TITLE_THRESHOLD_GROWTH = 10;
/** Max colonies at title 1, and growth per title. */
export const MAX_COLONIES_BASE = 3;
export const MAX_COLONIES_GROWTH = 1.6;
/**
 * Capacity at max colonies = margin x next title threshold, so a title can always reach
 * the next one. A margin close to 1 keeps "build colonies" useful after each promotion.
 */
export const CAPACITY_MARGIN = 1.25;

/** Ants needed to hold `rank` (1..25). Title 1 = 0. */
export function titleThreshold(rank: number): Num {
    if (rank <= 1) return num(0);
    return numPow(TITLE_THRESHOLD_GROWTH, rank - 2).mul(TITLE_2_THRESHOLD);
}

export function maxColoniesFor(rank: number): number {
    return Math.round(MAX_COLONIES_BASE * Math.pow(MAX_COLONIES_GROWTH, rank - 1));
}

/** Vassal slots for a main queen of title `rank` (vassal title <= rank - 1, so 0 at rank 1). */
export function vassalSlotsFor(rank: number): number {
    return Math.max(0, rank - 1);
}

/** Capacity of ONE colony while the main queen holds `rank` (territory upgrades every colony). */
export function colonyCapacityFor(rank: number): Num {
    // titleThreshold(rank + 1) is also defined for rank 25 (hypothetical title 26).
    return titleThreshold(rank + 1).mul(CAPACITY_MARGIN).div(maxColoniesFor(rank)).ceil();
}
