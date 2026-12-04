import { describe, expect, it } from 'vitest';
import { formatNumber, num } from '../index';

const NB = ' ';

describe('formatNumber', () => {
    it('small numbers', () => {
        expect(formatNumber(0, 'fr')).toBe('0');
        expect(formatNumber(999.9, 'fr')).toBe('999');
        expect(formatNumber(0.5, 'fr', { smallDecimals: 1 })).toBe('0,5');
        expect(formatNumber(0.5, 'en', { smallDecimals: 1 })).toBe('0.5');
        expect(formatNumber(-12, 'en')).toBe('-12');
    });

    it('K / M / Md|B', () => {
        expect(formatNumber(1234, 'fr')).toBe(`1,2${NB}K`);
        expect(formatNumber(1234, 'en')).toBe('1.2K');
        expect(formatNumber(3_400_000, 'fr')).toBe(`3,4${NB}M`);
        expect(formatNumber(3_400_000, 'en')).toBe('3.4M');
        expect(formatNumber(5e9, 'fr')).toBe(`5${NB}Md`);
        expect(formatNumber(5.6e9, 'en')).toBe('5.6B');
        expect(formatNumber(123_456, 'en')).toBe('123K');
        expect(formatNumber(999_999, 'en')).toBe('999K');
    });

    it('scientific above', () => {
        expect(formatNumber(1.234e12, 'fr')).toBe('1,23e12');
        expect(formatNumber(num('4.5e300'), 'en')).toBe('4.5e300');
        expect(formatNumber(num('1e5000'), 'en')).toBe('1e5000');
    });
});
