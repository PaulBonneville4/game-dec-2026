import { describe, expect, it } from 'vitest';
import { TITLES } from '../engine';
import fr from './fr.json';
import en from './en.json';

function flatKeys(obj: unknown, prefix = ''): string[] {
    if (obj === null || typeof obj !== 'object') return [prefix];
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
        flatKeys(v, prefix ? `${prefix}.${k}` : k),
    );
}

function get(obj: unknown, path: string): unknown {
    return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);
}

describe('i18n resources', () => {
    it('fr.json and en.json have exactly the same keys', () => {
        expect(flatKeys(en).sort()).toEqual(flatKeys(fr).sort());
    });

    it('every value is a non-empty string', () => {
        for (const res of [fr, en]) {
            for (const k of flatKeys(res)) {
                const v = get(res, k);
                expect(typeof v, k).toBe('string');
                expect((v as string).trim().length, k).toBeGreaterThan(0);
            }
        }
    });

    it('contains the 25 titles, territories and seasons used by the engine data', () => {
        expect(TITLES).toHaveLength(25);
        for (const res of [fr, en]) {
            for (const t of TITLES) {
                expect(typeof get(res, t.i18nKey), t.i18nKey).toBe('string');
                expect(typeof get(res, `territories.${t.territory}`)).toBe('string');
                expect(typeof get(res, `seasons.${t.season}`)).toBe('string');
            }
        }
    });

    it('title bubbles interpolate the title', () => {
        for (const res of [fr, en]) {
            for (const line of res.bubbles.title) expect(line).toContain('{{title}}');
        }
    });
});

describe('i18n runtime', () => {
    it('initialises synchronously and resolves array lines with interpolation', async () => {
        const { initI18n, setLanguage } = await import('./index');
        const i18n = initI18n();
        expect(i18n.isInitialized).toBe(true);
        // Node 22+ expose navigator.language (en-US en CI) : la langue détectée dépend de l'hôte.
        setLanguage('fr');
        expect(i18n.t('titles.imperial_queen')).toBe('Reine Impériale');
        const lines = i18n.t('bubbles.ambient', { returnObjects: true }) as unknown;
        expect(Array.isArray(lines) && lines.length).toBe(fr.bubbles.ambient.length);
        expect(i18n.t('bubbles.title.0', { title: 'Reine Royale' })).toMatch(/^Reine Royale\./);
        setLanguage('en');
        expect(i18n.t('titles.imperial_queen')).toBe('Imperial Queen');
        setLanguage('fr');
    });
});
