import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { serialize, createInitialState, num } from './engine';
import { gameStore, initGame, onGameEvent, stopLoop } from './store';
import type { SaveStorage } from './platform/storage';

describe('store (smoke)', () => {
    let saved: string | null = serialize({
        ...createInitialState(0),
        colonies: 3,
        lastSavedAt: Date.now() - 2 * 3600_000,
    });
    const storage: SaveStorage = {
        load: () => saved,
        write: (d) => {
            saved = d;
            return true;
        },
        clear: () => {
            saved = null;
        },
    };
    // Minimal document so initGame hooks visibilitychange (tests run in the node env).
    const listeners: Record<string, () => void> = {};
    const fakeDocument = {
        visibilityState: 'visible' as DocumentVisibilityState,
        addEventListener: (type: string, fn: () => void) => {
            listeners[type] = fn;
        },
    };
    beforeAll(() => vi.stubGlobal('document', fakeDocument));
    afterAll(() => {
        stopLoop();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('loads the save, credits offline time and exposes commands + events', () => {
        initGame({ storage });
        stopLoop();
        const st = gameStore.getState();
        expect(st.offlineReport).not.toBeNull();
        expect(st.offlineReport!.cappedMs).toBeGreaterThan(3600_000);
        st.dismissOfflineReport();
        expect(gameStore.getState().offlineReport).toBeNull();

        const seen: string[] = [];
        const off = onGameEvent((e) => seen.push(e.type));
        gameStore.setState({ game: { ...gameStore.getState().game, food: num(1e9) } });
        gameStore.getState().feedQueen();
        expect(seen).toContain('queen_fed');
        expect(gameStore.getState().game.events).toEqual([]);
        off();

        const code = gameStore.getState().exportSave();
        expect(gameStore.getState().importSave('garbage')).toBe(false);
        gameStore.getState().reset();
        expect(gameStore.getState().game.queenLevel).toBe(1);
        expect(gameStore.getState().importSave(code)).toBe(true);
        expect(gameStore.getState().game.queenLevel).toBe(2);
    });

    it('saves right after crediting the absence when coming back to the foreground', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
        fakeDocument.visibilityState = 'hidden';
        listeners.visibilitychange();
        gameStore.getState().dismissOfflineReport();

        vi.setSystemTime(new Date('2026-12-01T11:00:00Z'));
        saved = null;
        fakeDocument.visibilityState = 'visible';
        listeners.visibilitychange();
        stopLoop();

        expect(gameStore.getState().offlineReport).not.toBeNull();
        // Persisted at once (not 10 s later): a reload would not credit the hour again.
        expect(saved).not.toBeNull();
        expect(gameStore.getState().game.lastSavedAt).toBe(Date.now());
    });
});
