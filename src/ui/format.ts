import { useCallback } from 'react';
import type { TFunction } from 'i18next';
import { formatNumber, type FormatOptions, type NumSource } from '../engine';
import { useLocale } from '../i18n';

/** formatNumber bound to the current language. */
export function useFmt(): (value: NumSource, options?: FormatOptions) => string {
    const locale = useLocale();
    return useCallback((value, options) => formatNumber(value, locale, options), [locale]);
}

/** Rates (per second) keep one decimal below 1000: "0,5". */
export const RATE: FormatOptions = { smallDecimals: 1 };

/** "2 h 05 min" style duration, from ms. */
export function formatDuration(ms: number, t: TFunction): string {
    const totalMin = Math.max(1, Math.floor(ms / 60_000));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return t('duration.minutes', { m });
    if (m === 0) return t('duration.hours', { h });
    return t('duration.hoursMinutes', { h, m: String(m).padStart(2, '0') });
}

/** Rounds percentages so that they sum to exactly 100 (largest remainder). */
export function percentages(parts: number[]): number[] {
    const raw = parts.map((p) => Math.max(0, p) * 100);
    const floors = raw.map(Math.floor);
    let left = 100 - floors.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - floors[i], i] as const).sort((a, b) => b[0] - a[0]);
    for (const [, i] of order) {
        if (left <= 0) break;
        floors[i] += 1;
        left -= 1;
    }
    return floors;
}
