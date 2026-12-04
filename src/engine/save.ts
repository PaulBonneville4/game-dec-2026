/**
 * Save format: versioned JSON (`v`), Num values as strings. Corrupted data -> null.
 * Add a migration to MIGRATIONS for every format change and bump SAVE_VERSION.
 */
import { TITLE_COUNT, TIME_SCALES } from './balance';
import { normalizeAllocation } from './actions';
import { numFromString, numToString, type Num } from './num';
import { isFull } from './selectors';
import { createInitialState, type GameState, type TimeScale, type Vassal } from './state';

export const SAVE_VERSION = 1;

type Raw = Record<string, unknown>;

/** MIGRATIONS[n] converts a raw save of version n into version n + 1. */
const MIGRATIONS: Record<number, (raw: Raw) => Raw> = {
    // 1: (raw) => ({ ...raw, v: 2, newField: 0 }),
};

const NUM_FIELDS = ['ants', 'food', 'materials', 'power', 'lostEggs', 'totalAnts'] as const;

export function serialize(state: GameState): string {
    const out: Raw = {
        v: SAVE_VERSION,
        colonies: state.colonies,
        queenLevel: state.queenLevel,
        title: state.title,
        allocation: state.allocation,
        vassals: state.vassals,
        nextVassalId: state.nextVassalId,
        timeScale: state.timeScale,
        playTimeMs: state.playTimeMs,
        lastSavedAt: state.lastSavedAt,
        createdAt: state.createdAt,
    };
    for (const k of NUM_FIELDS) out[k] = numToString(state[k]);
    return JSON.stringify(out);
}

const isInt = (x: unknown, min: number, max = Number.MAX_SAFE_INTEGER): x is number =>
    typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;
const isFiniteNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Parses a save string. Returns null on any corruption (caller then starts a new game). */
export function deserialize(str: string | null | undefined): GameState | null {
    if (typeof str !== 'string' || str.length === 0) return null;
    let raw: Raw;
    try {
        const parsed: unknown = JSON.parse(str);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        raw = parsed as Raw;
    } catch {
        return null;
    }
    if (!isInt(raw.v, 1, SAVE_VERSION)) return null;
    while ((raw.v as number) < SAVE_VERSION) {
        const migrate = MIGRATIONS[raw.v as number];
        if (!migrate) return null;
        raw = migrate(raw);
    }

    const nums = {} as Record<(typeof NUM_FIELDS)[number], Num>;
    for (const k of NUM_FIELDS) {
        const n = numFromString(raw[k]);
        if (!n || n.lt(0)) return null;
        nums[k] = n;
    }
    if (!isInt(raw.colonies, 1) || !isInt(raw.queenLevel, 1) || !isInt(raw.title, 1, TITLE_COUNT)) return null;
    if (!isInt(raw.nextVassalId, 1)) return null;
    if (!Array.isArray(raw.vassals)) return null;
    const vassals: Vassal[] = [];
    for (const v of raw.vassals as unknown[]) {
        if (!v || typeof v !== 'object') return null;
        const { id, title } = v as Raw;
        if (!isInt(id, 1) || !isInt(title, 1, TITLE_COUNT)) return null;
        vassals.push({ id, title });
    }
    const alloc = raw.allocation as Raw | undefined;
    if (!alloc || typeof alloc !== 'object') return null;
    const timeScale = (TIME_SCALES as readonly number[]).includes(raw.timeScale as number)
        ? (raw.timeScale as TimeScale)
        : 1;

    const base = createInitialState(0);
    const state: GameState = {
        ...base,
        ...nums,
        colonies: raw.colonies,
        queenLevel: raw.queenLevel,
        title: raw.title,
        allocation: normalizeAllocation(alloc as Partial<Record<'foragers' | 'builders' | 'soldiers', number>>),
        vassals,
        nextVassalId: raw.nextVassalId,
        timeScale,
        playTimeMs: isFiniteNum(raw.playTimeMs) && raw.playTimeMs >= 0 ? raw.playTimeMs : 0,
        lastSavedAt: isFiniteNum(raw.lastSavedAt) ? raw.lastSavedAt : 0,
        createdAt: isFiniteNum(raw.createdAt) ? raw.createdAt : 0,
    };
    return { ...state, wasFull: isFull(state) };
}

function toBase64(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
}

function fromBase64(code: string): string {
    const bin = atob(code);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
}

/** Text code for manual backup (base64 of the save JSON). */
export function exportCode(state: GameState): string {
    return toBase64(serialize(state));
}

/** Parses an export code (whitespace tolerated). Returns null if invalid. */
export function importCode(code: string): GameState | null {
    try {
        return deserialize(fromBase64(code.replace(/\s+/g, '')));
    } catch {
        return null;
    }
}
