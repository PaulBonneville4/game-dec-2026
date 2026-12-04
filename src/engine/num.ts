/**
 * Big-number wrapper. ONLY file allowed to import break_infinity.js, so the lib can be
 * swapped (e.g. break_eternity.js, same method API) without touching the rest of the engine.
 *
 * `Num` values are immutable: every operation (add, mul, ...) returns a new instance.
 */
import Decimal from 'break_infinity.js';

export type Num = Decimal;
export type NumSource = Num | number | string;

/** Builds a Num from a number, a string ("1.5e30") or another Num. */
export function num(value: NumSource): Num {
    return new Decimal(value);
}

export const ZERO: Num = new Decimal(0);
export const ONE: Num = new Decimal(1);

export function isNum(value: unknown): value is Num {
    return value instanceof Decimal;
}

/** base^exponent, exponent being a plain number. */
export function numPow(base: NumSource, exponent: number): Num {
    return Decimal.pow(base, exponent);
}

export function numMin(a: Num, b: Num): Num {
    return a.lt(b) ? a : b;
}

export function numMax(a: Num, b: Num): Num {
    return a.gt(b) ? a : b;
}

/** Lossless string form used by saves ("1.234e56"). */
export function numToString(value: Num): string {
    return value.toString();
}

/** Parses a save string; returns null when the value is not a finite number. */
export function numFromString(value: unknown): Num | null {
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    let d: Decimal;
    try {
        d = new Decimal(value);
    } catch {
        return null;
    }
    if (!Number.isFinite(d.mantissa) || !Number.isFinite(d.exponent)) return null;
    return d;
}
