import { describe, expect, it } from 'vitest';
import {
    EDGES,
    MAX_VISIBLE_ANTS,
    NODES,
    SCENE_H,
    SCENE_W,
    VASSAL_SPOTS,
    nextNode,
    splitByRole,
    visibleAntCount,
} from '../layout';
import { ANTS, MINI_QUEEN, QUEEN, backgroundMatrix, type SpriteDef } from '../sprites';

describe('visibleAntCount', () => {
    it('one sprite per ant below 10', () => {
        expect(visibleAntCount(-Infinity)).toBe(0);
        expect(visibleAntCount(Math.log10(1))).toBe(1);
        expect(visibleAntCount(Math.log10(5))).toBe(5);
    });
    it('grows with the log and is capped', () => {
        expect(visibleAntCount(1)).toBe(10);
        expect(visibleAntCount(2)).toBe(30);
        expect(visibleAntCount(3)).toBe(50);
        expect(visibleAntCount(30)).toBe(MAX_VISIBLE_ANTS);
        expect(visibleAntCount(Infinity)).toBe(MAX_VISIBLE_ANTS);
        expect(visibleAntCount(NaN)).toBe(0);
    });
    it('is monotonic', () => {
        let prev = 0;
        for (let l = 0; l < 10; l += 0.05) {
            const n = visibleAntCount(l);
            expect(n).toBeGreaterThanOrEqual(prev);
            prev = n;
        }
    });
});

describe('splitByRole', () => {
    it('sums to n and follows the allocation', () => {
        const r = splitByRole(30, { foragers: 0.5, builders: 0.4, soldiers: 0.1 });
        expect(r).toEqual({ foragers: 15, builders: 12, soldiers: 3 });
        const odd = splitByRole(7, { foragers: 1 / 3, builders: 1 / 3, soldiers: 1 / 3 });
        expect(odd.foragers + odd.builders + odd.soldiers).toBe(7);
    });
    it('handles degenerate allocations', () => {
        expect(splitByRole(0, { foragers: 1, builders: 0, soldiers: 0 })).toEqual({ foragers: 0, builders: 0, soldiers: 0 });
        expect(splitByRole(4, { foragers: 0, builders: 0, soldiers: 0 }).foragers).toBe(4);
    });
});

describe('gallery graph', () => {
    it('stays underground unless surface is allowed', () => {
        for (let i = 0; i < NODES.length; i++) {
            if (NODES[i].surface) continue;
            for (let k = 0; k < 20; k++) {
                const n = nextNode(i, -1, false, k / 20);
                expect(NODES[n].surface).toBeFalsy();
            }
        }
        expect(nextNode(0, 1, true, 0.99)).toBe(11);
    });
    it('edges and spots are inside the scene', () => {
        for (const [a, b] of EDGES) expect(NODES[a] && NODES[b]).toBeTruthy();
        for (const p of [...NODES, ...VASSAL_SPOTS]) {
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThan(SCENE_W);
            expect(p.y).toBeLessThan(SCENE_H * 0.7);
        }
    });
});

describe('sprite matrices', () => {
    const check = (def: SpriteDef) => {
        for (const frame of def.frames) {
            expect(frame).toHaveLength(def.height);
            for (const row of frame) {
                expect(row).toHaveLength(def.width);
                for (const ch of row) if (ch !== '.') expect(def.colors[ch] ?? (ch === '3' ? 'opt' : undefined)).toBeDefined();
            }
        }
    };
    it('have consistent sizes and colours', () => {
        check(QUEEN);
        check(MINI_QUEEN);
        check(ANTS.foragers);
        const bg = backgroundMatrix();
        expect(bg).toHaveLength(SCENE_H);
        expect(bg.every((r) => r.length === SCENE_W)).toBe(true);
    });
});
