/**
 * Pure data and helpers of the colony scene (no Phaser import, unit-tested):
 * logical resolution, gallery graph, chambers, and the "how many ants to draw" functions.
 */
import type { Allocation } from '../engine';

/** Logical resolution of the scene (pixel art, scaled up by the Scale Manager). */
export const SCENE_W = 195;
export const SCENE_H = 190;

/** Sky / grass bands (y, logical px). */
export const SKY_H = 13;
export const GRASS_TOP_H = 4;
export const GRASS_H = 8;

export interface Point {
    x: number;
    y: number;
}

export interface Chamber extends Point {
    rx: number;
    ry: number;
}

export interface GalleryNode extends Point {
    /** Surface nodes (on the grass): only foragers walk there, nothing is dug. */
    surface?: boolean;
}

export const NODES: readonly GalleryNode[] = [
    { x: 97, y: 16 }, // 0 entrance
    { x: 97, y: 40 }, // 1 shaft
    { x: 97, y: 64 }, // 2 royal chamber, top
    { x: 68, y: 84 }, // 3 royal chamber, left
    { x: 126, y: 84 }, // 4 royal chamber, right
    { x: 97, y: 100 }, // 5 royal chamber, bottom
    { x: 30, y: 66 }, // 6 left side chamber
    { x: 165, y: 66 }, // 7 right side chamber
    { x: 44, y: 120 }, // 8 lower left chamber
    { x: 150, y: 120 }, // 9 lower right chamber
    { x: 10, y: 16, surface: true }, // 10 surface, left
    { x: 185, y: 16, surface: true }, // 11 surface, right
];

export const EDGES: readonly [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [2, 4],
    [3, 5],
    [4, 5],
    [3, 6],
    [4, 7],
    [5, 8],
    [5, 9],
    [0, 10],
    [0, 11],
];

export const ROYAL_CHAMBER: Chamber = { x: 97, y: 83, rx: 33, ry: 20 };

export const CHAMBERS: readonly Chamber[] = [
    ROYAL_CHAMBER,
    { x: 30, y: 66, rx: 19, ry: 9 },
    { x: 165, y: 66, rx: 19, ry: 9 },
    { x: 44, y: 120, rx: 17, ry: 8 },
    { x: 150, y: 120, rx: 17, ry: 8 },
];

/** Gallery half-width (px, sand inside) and outline width. */
export const TUNNEL_RADIUS = 3;

/** Queen sprite centre. */
export const QUEEN_POS: Point = { x: 97, y: 85 };

/** Where the eggs come out (back of the abdomen). */
export const EGG_ORIGIN: Point = { x: 86, y: 93 };

/** Spots of the vassal mini-queens, in filling order. */
export const VASSAL_SPOTS: readonly Point[] = [
    { x: 24, y: 66 },
    { x: 171, y: 66 },
    { x: 38, y: 66 },
    { x: 157, y: 66 },
    { x: 38, y: 120 },
    { x: 156, y: 120 },
    { x: 51, y: 120 },
    { x: 143, y: 120 },
];

/** Max ant sprites in the prototype. */
export const MAX_VISIBLE_ANTS = 120;

/**
 * Number of ant sprites drawn for a real ant count given as log10 (so huge Num values work).
 * Below 10 ants: one sprite per ant. Above: 10 + 20 per decade, capped at MAX_VISIBLE_ANTS
 * (10 -> 10, 100 -> 30, 1e3 -> 50, 1e6 -> 110, >= ~3e6 -> 120).
 */
export function visibleAntCount(log10Ants: number): number {
    if (!Number.isFinite(log10Ants)) return log10Ants > 0 ? MAX_VISIBLE_ANTS : 0;
    if (log10Ants < 1) return Math.max(0, Math.floor(10 ** log10Ants + 1e-9));
    return Math.min(MAX_VISIBLE_ANTS, Math.round(10 + 20 * (log10Ants - 1)));
}

export type Role = 'foragers' | 'builders' | 'soldiers';
export const ROLES: readonly Role[] = ['foragers', 'builders', 'soldiers'];

/** Splits n sprites between roles following the allocation (largest remainder, sum === n). */
export function splitByRole(n: number, allocation: Allocation): Record<Role, number> {
    const total = Math.max(0, Math.floor(n));
    const weights = ROLES.map((r) => Math.max(0, Number.isFinite(allocation[r]) ? allocation[r] : 0));
    const sum = weights.reduce((a, b) => a + b, 0);
    const out: Record<Role, number> = { foragers: 0, builders: 0, soldiers: 0 };
    if (total === 0) return out;
    if (sum <= 0) {
        out.foragers = total;
        return out;
    }
    const exact = weights.map((w) => (w / sum) * total);
    const floors = exact.map(Math.floor);
    let left = total - floors.reduce((a, b) => a + b, 0);
    const order = exact.map((e, i) => ({ i, rest: e - floors[i] })).sort((a, b) => b.rest - a.rest);
    for (const { i } of order) {
        if (left <= 0) break;
        floors[i]++;
        left--;
    }
    ROLES.forEach((r, i) => (out[r] = floors[i]));
    return out;
}

/** Neighbours of a node in the gallery graph. Surface nodes are skipped unless allowed. */
export function neighbours(node: number, allowSurface: boolean): number[] {
    const out: number[] = [];
    for (const [a, b] of EDGES) {
        const other = a === node ? b : b === node ? a : -1;
        if (other < 0) continue;
        if (!allowSurface && NODES[other].surface) continue;
        out.push(other);
    }
    return out;
}

/**
 * Next node of a random walk: a neighbour, avoiding going straight back when possible.
 * `rand` in [0, 1).
 */
export function nextNode(current: number, previous: number, allowSurface: boolean, rand: number): number {
    const all = neighbours(current, allowSurface);
    if (all.length === 0) return current;
    const forward = all.length > 1 ? all.filter((n) => n !== previous) : all;
    return forward[Math.min(forward.length - 1, Math.floor(rand * forward.length))];
}
