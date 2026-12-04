/**
 * The 25 queen titles (bible section 6). Static data only; numbers come from balance.ts.
 *
 * i18n keys expected in fr.json / en.json:
 *   titles.<id>            e.g. titles.queen, titles.grand_queen ... titles.ultimate_queen
 *   territories.<id>       clearing | forest | region | country | continent | planet | galaxy | omniverse
 *   seasons.<id>           spring | summer | autumn | winter
 */
import {
    MAX_PLAYABLE_TITLE,
    TITLE_COUNT,
    colonyCapacityFor,
    maxColoniesFor,
    titleThreshold,
    vassalSlotsFor,
} from '../balance';
import type { Num } from '../num';

export type Territory =
    | 'clearing'
    | 'forest'
    | 'region'
    | 'country'
    | 'continent'
    | 'planet'
    | 'galaxy'
    | 'omniverse';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export interface TitleData {
    /** 1..25 */
    rank: number;
    /** Stable id, also the i18n key suffix: t(`titles.${id}`). */
    id: string;
    /** Full i18n key, e.g. "titles.grand_queen". */
    i18nKey: string;
    territory: Territory;
    season: Season;
    /** Ants needed to be promoted to this title (title 1 = 0). */
    threshold: Num;
    maxColonies: number;
    vassalSlots: number;
    /** Capacity of one colony while holding this title. */
    colonyCapacity: Num;
    /** False for titles above MAX_PLAYABLE_TITLE in the prototype (displayed, not reachable). */
    playable: boolean;
}

const RAW: ReadonlyArray<[id: string, territory: Territory, season: Season]> = [
    ['queen', 'clearing', 'spring'],
    ['grand_queen', 'clearing', 'spring'],
    ['superior_queen', 'clearing', 'spring'],
    ['supreme_queen', 'forest', 'spring'],
    ['royal_queen', 'forest', 'spring'],
    ['imperial_queen', 'forest', 'spring'],
    ['legendary_queen', 'region', 'summer'],
    ['mythic_queen', 'region', 'summer'],
    ['ancestral_queen', 'region', 'summer'],
    ['eternal_queen', 'country', 'summer'],
    ['celestial_queen', 'country', 'summer'],
    ['divine_queen', 'country', 'summer'],
    ['cosmic_queen', 'continent', 'autumn'],
    ['transcendent_queen', 'continent', 'autumn'],
    ['absolute_queen', 'continent', 'autumn'],
    ['primordial_queen', 'planet', 'autumn'],
    ['omnipotent_queen', 'planet', 'autumn'],
    ['universal_queen', 'planet', 'autumn'],
    ['queen_of_infinity', 'galaxy', 'winter'],
    ['original_queen', 'galaxy', 'winter'],
    ['queen_of_creation', 'galaxy', 'winter'],
    ['queen_of_eternity', 'omniverse', 'winter'],
    ['omniversal_queen', 'omniverse', 'winter'],
    ['almighty_queen', 'omniverse', 'winter'],
    ['ultimate_queen', 'omniverse', 'winter'],
];

export const TITLES: ReadonlyArray<TitleData> = RAW.map(([id, territory, season], i) => {
    const rank = i + 1;
    return {
        rank,
        id,
        i18nKey: `titles.${id}`,
        territory,
        season,
        threshold: titleThreshold(rank),
        maxColonies: maxColoniesFor(rank),
        vassalSlots: vassalSlotsFor(rank),
        colonyCapacity: colonyCapacityFor(rank),
        playable: rank <= MAX_PLAYABLE_TITLE,
    };
});

if (TITLES.length !== TITLE_COUNT) {
    throw new Error(`TITLES must contain ${TITLE_COUNT} entries`);
}

/** Title data for a rank, clamped to 1..25. */
export function getTitle(rank: number): TitleData {
    const r = Math.min(Math.max(Math.round(rank), 1), TITLE_COUNT);
    return TITLES[r - 1];
}
