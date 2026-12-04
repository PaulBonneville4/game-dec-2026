import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ENGINE_DIR = join(__dirname, '..');

function files(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) return f === '__tests__' ? [] : files(p);
        return p.endsWith('.ts') ? [p] : [];
    });
}

describe('engine purity', () => {
    it('no React / Phaser / zustand import, no clock or randomness', () => {
        const list = files(ENGINE_DIR);
        expect(list.length).toBeGreaterThan(5);
        for (const f of list) {
            const src = readFileSync(f, 'utf8');
            expect(src, f).not.toMatch(/from\s+['"](react|react-dom|phaser|zustand)(\/[^'"]*)?['"]/);
            expect(src, f).not.toMatch(/\b(Date\.now|Math\.random|performance\.now)\s*\(/);
            expect(src, f).not.toMatch(/\b(window|document|localStorage)\./);
            if (!f.endsWith('num.ts')) expect(src, f).not.toMatch(/break_infinity/);
        }
    });
});
