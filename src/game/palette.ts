/**
 * Seasonal palettes (Game Boy Color style). Every texture drawn by the scene takes its colours
 * from here, so a season swap = another palette. Only `spring` is filled for now (titles 1-6);
 * summer / autumn / winter will arrive with the generated sprite atlases.
 */
import type { Season } from '../engine';

export interface Palette {
    /** Lightest tone: sky, egg shell, highlights. */
    cream: string;
    /** Light green: grass top, forager leaf. */
    leaf: string;
    /** Mid green: grass body. */
    moss: string;
    /** Light earth: galleries / chambers floor. */
    sand: string;
    /** Earth body. */
    soil: string;
    /** Darkest tone: outlines, ants, deep earth speckles. */
    deep: string;
    /** Accent: crown, stars. */
    accent: string;
    /** Secondary accent: soldiers' heads, lost eggs. */
    danger: string;
}

export type PaletteKey = keyof Palette;

export const PALETTES: Partial<Record<Season, Palette>> = {
    spring: {
        cream: '#f4f0c8',
        leaf: '#a8d060',
        moss: '#4c8c3c',
        sand: '#d8b078',
        soil: '#8c5c34',
        deep: '#3c2818',
        accent: '#f0b830',
        danger: '#d05040',
    },
};

/** Palette of a season, falling back to spring while the other seasons are empty. */
export function getPalette(season: Season = 'spring'): Palette {
    return PALETTES[season] ?? (PALETTES.spring as Palette);
}

/** '#rrggbb' -> [r, g, b]. */
export function hexToRgb(hex: string): [number, number, number] {
    const v = parseInt(hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** '#rrggbb' -> 0xrrggbb (Phaser colour ints). */
export function hexToInt(hex: string): number {
    return parseInt(hex.slice(1), 16);
}
