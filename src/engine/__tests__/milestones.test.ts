import { describe, expect, it } from 'vitest';
import { runBot } from './bot';

describe('balance milestones (bible section 11)', () => {
    it('greedy bot reaches title 2 in ~2 min and title 6 in ~2 h', () => {
        const { titleAt, final } = runBot();
        const min = (ms: number | undefined) => (ms === undefined ? Infinity : ms / 60_000);
        if (process.env.BOT_LOG) {
            process.stderr.write([
                Object.entries(titleAt).map(([r, ms]) => `T${r}=${min(ms).toFixed(1)}min`).join(' '),
                `queen=${final.queenLevel} colonies=${final.colonies} vassals=${JSON.stringify(final.vassals)}`,
                `ants=${final.ants.toNumber().toFixed(0)}\n`,
            ].join(' '));
        }
        expect(min(titleAt[2])).toBeGreaterThanOrEqual(1);
        expect(min(titleAt[2])).toBeLessThanOrEqual(5);
        expect(min(titleAt[6])).toBeGreaterThanOrEqual(60);
        expect(min(titleAt[6])).toBeLessThanOrEqual(240);
    });
});
