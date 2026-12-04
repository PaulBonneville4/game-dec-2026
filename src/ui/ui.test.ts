import { describe, expect, it } from 'vitest';
import { redistribute } from './allocation';
import { percentages } from './format';

const sum = (a: { foragers: number; builders: number; soldiers: number }) => a.foragers + a.builders + a.soldiers;

describe('redistribute', () => {
    it('keeps the ratio of the other roles and sums to 1', () => {
        const a = redistribute({ foragers: 0.5, builders: 0.4, soldiers: 0.1 }, 'foragers', 0.8);
        expect(a.foragers).toBeCloseTo(0.8);
        expect(a.builders).toBeCloseTo(0.16);
        expect(a.soldiers).toBeCloseTo(0.04);
        expect(sum(a)).toBeCloseTo(1);
    });
    it('splits equally when the other roles are at 0', () => {
        const a = redistribute({ foragers: 1, builders: 0, soldiers: 0 }, 'foragers', 0.6);
        expect(a.builders).toBeCloseTo(0.2);
        expect(a.soldiers).toBeCloseTo(0.2);
    });
    it('clamps out-of-range values', () => {
        const a = redistribute({ foragers: 0.5, builders: 0.4, soldiers: 0.1 }, 'soldiers', 2);
        expect(a).toEqual({ foragers: 0, builders: 0, soldiers: 1 });
    });
});

describe('percentages', () => {
    it('always sums to 100', () => {
        expect(percentages([1 / 3, 1 / 3, 1 / 3]).reduce((x, y) => x + y)).toBe(100);
        expect(percentages([0.5, 0.4, 0.1])).toEqual([50, 40, 10]);
    });
});
