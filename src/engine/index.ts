/**
 * Public API of the simulation engine (pure TS: no React, Phaser, zustand nor DOM).
 * Import from 'src/engine' only, not from individual files.
 */
export * as balance from './balance';
export { TITLES, getTitle, type TitleData, type Territory, type Season } from './data/titles';
export { num, ZERO, ONE, isNum, numToString, type Num, type NumSource } from './num';
export {
    createInitialState,
    drainEvents,
    type Allocation,
    type GameEvent,
    type GameEventType,
    type GameState,
    type TimeScale,
    type Vassal,
} from './state';
export { step, advance, integrate } from './tick';
export {
    tap,
    setAllocation,
    normalizeAllocation,
    feedQueen,
    buildColony,
    buyVassal,
    upgradeVassal,
    setTimeScale,
} from './actions';
export { applyOffline, type OfflineReport } from './offline';
export { serialize, deserialize, exportCode, importCode, SAVE_VERSION } from './save';
export { formatNumber, type Locale, type FormatOptions } from './format';
export * as selectors from './selectors';
