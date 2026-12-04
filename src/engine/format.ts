/**
 * Number formatting, FR and EN rules.
 *   < 1000         -> integer (floored), or `smallDecimals` decimals (rates: 0,5/s)
 *   K, M, Md|B     -> 1 decimal below 100 (floored), none above: "1,2 K" (fr) / "1.2K" (en)
 *   >= 1e12        -> scientific: "1,23e12" (fr) / "1.23e12" (en)
 */
import { num, type NumSource } from './num';

export type Locale = 'fr' | 'en';

export interface FormatOptions {
    /** Decimals kept for |n| < 1000 (default 0 = floored integer). */
    smallDecimals?: number;
}

const SUFFIXES: Record<Locale, string[]> = {
    fr: ['K', 'M', 'Md'],
    en: ['K', 'M', 'B'],
};

function floorTo(x: number, decimals: number): number {
    const f = Math.pow(10, decimals);
    return Math.floor(x * f + 1e-9) / f;
}

function fixed(x: number, decimals: number, locale: Locale): string {
    const s = floorTo(x, decimals).toFixed(decimals);
    const trimmed = decimals > 0 ? s.replace(/\.?0+$/, '') : s;
    return locale === 'fr' ? trimmed.replace('.', ',') : trimmed;
}

export function formatNumber(value: NumSource, locale: Locale, options: FormatOptions = {}): string {
    const d = num(value);
    if (d.lt(0)) return '-' + formatNumber(d.neg(), locale, options);
    const sep = locale === 'fr' ? ' ' : '';

    if (d.lt(1000)) {
        return fixed(d.toNumber(), options.smallDecimals ?? 0, locale);
    }
    const exp = d.exponent; // d = mantissa * 10^exp, 1 <= mantissa < 10
    if (exp < 12) {
        const tier = Math.floor(exp / 3); // 1 = K, 2 = M, 3 = Md/B
        const scaled = d.toNumber() / Math.pow(10, tier * 3);
        const decimals = scaled < 100 ? 1 : 0;
        return fixed(scaled, decimals, locale) + sep + SUFFIXES[locale][tier - 1];
    }
    return fixed(d.mantissa, 2, locale) + 'e' + exp;
}
