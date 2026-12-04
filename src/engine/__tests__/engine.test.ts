import { describe, expect, it } from 'vitest';
import {
    TITLES,
    advance,
    applyOffline,
    balance as B,
    buildColony,
    buyVassal,
    createInitialState,
    deserialize,
    drainEvents,
    exportCode,
    feedQueen,
    importCode,
    num,
    selectors as S,
    serialize,
    setAllocation,
    setTimeScale,
    step,
    tap,
    upgradeVassal,
    type GameState,
} from '../index';

const fresh = (patch: Partial<GameState> = {}): GameState => ({ ...createInitialState(0), ...patch });
const types = (s: GameState) => s.events.map((e) => e.type);

describe('laying', () => {
    it('a tap lays TAP_EGGS eggs that become ants immediately', () => {
        const s = tap(fresh());
        expect(s.ants.toNumber()).toBe(B.START_ANTS + B.TAP_EGGS);
        expect(types(s)).toContain('egg_laid');
    });

    it('eggs over capacity are lost (tap) and counted', () => {
        const cap = S.capacity(fresh()).toNumber();
        let s = fresh({ ants: num(cap) });
        s = tap(s, 3);
        expect(s.ants.toNumber()).toBe(cap);
        expect(s.lostEggs.toNumber()).toBe(3 * B.TAP_EGGS);
        expect(types(s)).toContain('eggs_lost');
    });

    it('automatic laying is lost when full, and capacity_full is emitted once', () => {
        const cap = S.capacity(fresh()).toNumber();
        let s = fresh({ ants: num(cap - 1) });
        s = advance(s, 10_000);
        expect(s.ants.toNumber()).toBe(cap);
        expect(s.lostEggs.toNumber()).toBeGreaterThan(0);
        expect(types(s).filter((t) => t === 'capacity_full')).toHaveLength(1);
        s = advance({ ...s, events: [] }, 10_000);
        expect(types(s)).not.toContain('capacity_full');
    });

    it('automatic laying follows the queen rate', () => {
        const s = advance(fresh(), 4_000);
        expect(s.ants.toNumber()).toBeCloseTo(B.START_ANTS + 4 * B.queenRate(1).toNumber(), 6);
    });
});

describe('allocation and production', () => {
    it('normalises to a sum of 1', () => {
        const s = setAllocation(fresh(), { foragers: 2, builders: 1, soldiers: 1 });
        const a = s.allocation;
        expect(a.foragers + a.builders + a.soldiers).toBeCloseTo(1, 12);
        expect(a.foragers).toBeCloseTo(0.5, 12);
        const bad = setAllocation(fresh(), { foragers: -1, builders: Number.NaN, soldiers: 0 });
        expect(bad.allocation.foragers + bad.allocation.builders + bad.allocation.soldiers).toBeCloseTo(1, 12);
    });

    it('production = ants x share x rate', () => {
        let s = fresh({ ants: num(10), colonies: 1 });
        s = setAllocation(s, { foragers: 0.5, builders: 0.3, soldiers: 0.2 });
        s = { ...s, queenLevel: 1 };
        // No laying influence: set ants to capacity so the count is constant.
        const cap = S.capacity(s);
        s = { ...s, ants: cap };
        const after = advance(s, 1000);
        const ants = cap.toNumber();
        expect(after.food.toNumber()).toBeCloseTo(ants * 0.5 * B.FOOD_PER_FORAGER, 6);
        expect(after.materials.toNumber()).toBeCloseTo(ants * 0.3 * B.MATERIALS_PER_BUILDER, 6);
        expect(after.power.toNumber()).toBeCloseTo(ants * 0.2 * B.POWER_PER_SOLDIER, 6);
        expect(S.foodPerSec(s).toNumber()).toBeCloseTo(ants * 0.5 * B.FOOD_PER_FORAGER, 6);
    });
});

describe('purchases', () => {
    it('feeding costs food, raises level, cost x1.15', () => {
        const c1 = S.feedCost(fresh()).toNumber();
        let s = fresh({ food: num(1e6) });
        s = feedQueen(s);
        expect(s.queenLevel).toBe(2);
        expect(s.food.toNumber()).toBeCloseTo(1e6 - c1, 6);
        expect(S.feedCost(s).toNumber()).toBeCloseTo(c1 * 1.15, 6);
        expect(S.queenEggRate(s).gt(B.queenRate(1))).toBe(true);
    });

    it('returns the same state when unaffordable', () => {
        const s = fresh();
        expect(feedQueen(s)).toBe(s);
        expect(buildColony(s)).toBe(s);
        expect(buyVassal(s)).toBe(s);
    });

    it('colony costs materials, x1.15, limited by maxColonies', () => {
        let s = fresh({ materials: num(1e12) });
        const c1 = S.colonyCost(s).toNumber();
        s = buildColony(s);
        expect(s.colonies).toBe(2);
        expect(S.colonyCost(s).toNumber()).toBeCloseTo(c1 * 1.15, 6);
        for (let i = 0; i < 50; i++) s = buildColony(s);
        expect(s.colonies).toBe(TITLES[0].maxColonies);
        expect(S.canBuildColony(s)).toBe(false);
    });

    it('vassals: 0 slot at title 1, slots grow with title, cost x1.15', () => {
        expect(S.vassalSlots(fresh())).toBe(0);
        expect(buyVassal(fresh({ food: num(1e12) })).vassals).toHaveLength(0);
        let s = fresh({ food: num(1e12), title: 4 });
        const c1 = S.vassalCost(s).toNumber();
        s = buyVassal(s);
        expect(s.vassals).toEqual([{ id: 1, title: 1 }]);
        expect(S.vassalCost(s).toNumber()).toBeCloseTo(c1 * 1.15, 6);
        for (let i = 0; i < 10; i++) s = buyVassal(s);
        expect(s.vassals).toHaveLength(TITLES[3].vassalSlots);
        expect(S.totalEggRate(s).toNumber()).toBeCloseTo(
            B.queenRate(1).toNumber() + s.vassals.length * B.vassalRate(1).toNumber(),
            6,
        );
    });

    it('vassal upgrade: title +1, about x2 laying, capped at main title - 1', () => {
        let s = buyVassal(fresh({ food: num(1e15), title: 3 }));
        const r1 = S.vassalEggRate(s.vassals[0]).toNumber();
        s = upgradeVassal(s, 1);
        expect(s.vassals[0].title).toBe(2);
        expect(S.vassalEggRate(s.vassals[0]).toNumber()).toBeCloseTo(r1 * 2, 6);
        const capped = upgradeVassal(s, 1);
        expect(capped).toBe(s);
        expect(S.vassalUpgradeCost(s, 1)).toBeNull();
        expect(upgradeVassal(s, 999)).toBe(s);
    });
});

describe('titles', () => {
    it('25 titles with strictly increasing thresholds and coherent limits', () => {
        expect(TITLES).toHaveLength(25);
        for (let i = 1; i < TITLES.length; i++) {
            expect(TITLES[i].threshold.gt(TITLES[i - 1].threshold)).toBe(true);
            expect(TITLES[i].maxColonies).toBeGreaterThanOrEqual(TITLES[i - 1].maxColonies);
            expect(TITLES[i].vassalSlots).toBeGreaterThanOrEqual(TITLES[i - 1].vassalSlots);
        }
        expect(TITLES[0].vassalSlots).toBe(0);
        expect(new Set(TITLES.map((t) => t.id)).size).toBe(25);
    });

    it('each title can hold enough ants (max colonies) to reach the next one', () => {
        for (let i = 0; i < TITLES.length - 1; i++) {
            const t = TITLES[i];
            const maxCap = t.colonyCapacity.mul(t.maxColonies);
            expect(maxCap.gte(TITLES[i + 1].threshold), `title ${t.rank}`).toBe(true);
        }
        // Starting capacity < title 2 threshold: building a colony is required.
        expect(S.capacity(fresh()).lt(TITLES[1].threshold)).toBe(true);
    });

    it('automatic promotion, capped at MAX_PLAYABLE_TITLE', () => {
        let s = fresh({ colonies: TITLES[0].maxColonies, ants: num(TITLES[1].threshold.toNumber() - 1) });
        s = tap(s);
        expect(s.title).toBe(2);
        expect(types(s)).toContain('title_up');
        const big = fresh({ title: 5, colonies: TITLES[4].maxColonies, ants: num(1e30) });
        expect(tap(big).title).toBe(B.MAX_PLAYABLE_TITLE);
        expect(B.MAX_PLAYABLE_TITLE).toBe(6);
        // Through integrate: no promotion past 6.
        const sim = advance(fresh({ title: 6, colonies: TITLES[5].maxColonies, ants: TITLES[5].threshold, queenLevel: 300 }), 3_600_000);
        expect(sim.title).toBe(6);
        expect(S.titleProgress(sim)).toBe(1);
    });

    it('titleProgress goes from 0 to 1', () => {
        expect(S.titleProgress(fresh({ ants: num(0) }))).toBe(0);
        expect(S.titleProgress(fresh({ ants: num(50) }))).toBeCloseTo(0.5, 6);
    });
});

describe('time', () => {
    it('step uses fixed 100 ms ticks with an accumulator', () => {
        let s = step(fresh(), 50);
        expect(s.playTimeMs).toBe(0);
        expect(s.accumulatorMs).toBe(50);
        s = step(s, 60);
        expect(s.playTimeMs).toBe(100);
        expect(s.accumulatorMs).toBeCloseTo(10, 9);
        expect(step(s, -500)).toBe(s);
    });

    it('timeScale multiplies the simulated time', () => {
        const a = step(fresh(), 1000);
        const b = step(setTimeScale(fresh(), 10), 1000);
        const c = step(setTimeScale(fresh(), 100), 1000);
        expect(a.playTimeMs).toBe(1000);
        expect(b.playTimeMs).toBe(10_000);
        expect(c.playTimeMs).toBe(100_000);
        expect(setTimeScale(fresh(), 7 as never).timeScale).toBe(1);
    });

    it('tick-by-tick and one big step give the same result', () => {
        const base = fresh({ colonies: 3, food: num(0) });
        let small = base;
        for (let i = 0; i < 600; i++) small = step(small, 100);
        const big = step(base, 60_000);
        expect(big.ants.toNumber()).toBeCloseTo(small.ants.toNumber(), 6);
        expect(big.food.toNumber()).toBeCloseTo(small.food.toNumber(), 4);
        expect(big.title).toBe(small.title);
    });

    it('huge advance stays fast (analytic)', () => {
        const t0 = performance.now();
        const s = advance(fresh({ colonies: 3 }), 30 * 24 * 3600_000);
        expect(performance.now() - t0).toBeLessThan(200);
        expect(s.ants.toNumber()).toBe(S.capacity(s).toNumber());
    });
});

describe('offline', () => {
    it('is capped at 8 h and reports gains', () => {
        const s = fresh({ colonies: 3 });
        const { state, report } = applyOffline(s, 24 * 3600_000);
        expect(report.cappedMs).toBe(B.OFFLINE_CAP_MS);
        expect(report.capped).toBe(true);
        expect(state.playTimeMs).toBe(B.OFFLINE_CAP_MS);
        expect(report.antsGained.gt(0)).toBe(true);
        expect(report.foodGained.gt(0)).toBe(true);
        expect(report.titlesGained).toEqual([2]);
        expect(state.events).toEqual([]);
    });

    it('ignores negative deltas', () => {
        const s = fresh();
        const { state, report } = applyOffline(s, -5000);
        expect(report.elapsedMs).toBe(0);
        expect(report.cappedMs).toBe(0);
        expect(state.ants.eq(s.ants)).toBe(true);
    });
});

describe('save', () => {
    it('round-trips', () => {
        let s = fresh({ food: num('1.5e40'), title: 4, colonies: 7, lastSavedAt: 1234 });
        s = buyVassal({ ...s, food: num('1.5e40') });
        const back = deserialize(serialize(s))!;
        expect(back).not.toBeNull();
        expect(back.food.eq(s.food)).toBe(true);
        expect(back.vassals).toEqual(s.vassals);
        expect(back.title).toBe(4);
        expect(back.colonies).toBe(7);
        expect(back.lastSavedAt).toBe(1234);
        expect(JSON.parse(serialize(s)).v).toBe(1);
    });

    it('returns null on corrupted data', () => {
        expect(deserialize('')).toBeNull();
        expect(deserialize('{not json')).toBeNull();
        expect(deserialize('[]')).toBeNull();
        expect(deserialize(JSON.stringify({ v: 99 }))).toBeNull();
        const ok = JSON.parse(serialize(fresh()));
        expect(deserialize(JSON.stringify({ ...ok, ants: 'banana' }))).toBeNull();
        expect(deserialize(JSON.stringify({ ...ok, title: 40 }))).toBeNull();
        expect(deserialize(JSON.stringify({ ...ok, vassals: [{ id: 'x' }] }))).toBeNull();
    });

    it('export / import code', () => {
        const s = fresh({ ants: num(42), colonies: 2 });
        const code = exportCode(s);
        expect(code).toMatch(/^[A-Za-z0-9+/=]+$/);
        const back = importCode(code)!;
        expect(back.ants.toNumber()).toBe(42);
        expect(importCode('%%%not base64')).toBeNull();
        expect(importCode(btoa('hello'))).toBeNull();
    });
});

describe('events', () => {
    it('drainEvents empties the queue', () => {
        const s = tap(fresh());
        const { state, events } = drainEvents(s);
        expect(events.length).toBeGreaterThan(0);
        expect(state.events).toEqual([]);
    });
});
