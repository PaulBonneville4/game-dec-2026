/**
 * Placeholder pixel art, as character matrices (no image file). Each character maps to a
 * palette key ('.' = transparent). `textures.ts` turns them into Phaser textures at boot;
 * the AI-generated sprites will replace these definitions later (same keys, same sizes).
 * Pure module (no Phaser), so it can be unit-tested.
 */
import {
    CHAMBERS,
    EDGES,
    GRASS_H,
    GRASS_TOP_H,
    NODES,
    SCENE_H,
    SCENE_W,
    SKY_H,
    TUNNEL_RADIUS,
    type Role,
} from './layout';
import type { PaletteKey } from './palette';

export interface SpriteDef {
    width: number;
    height: number;
    /** One matrix per frame (rows of `width` chars). */
    frames: string[][];
    colors: Record<string, PaletteKey>;
}

// --- Tiny rasterizer (procedural sprites) ------------------------------------
type Grid = string[][];

function grid(w: number, h: number): Grid {
    return Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
}

function put(g: Grid, x: number, y: number, ch: string): void {
    if (y >= 0 && y < g.length && x >= 0 && x < g[0].length) g[y][x] = ch;
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string, onlyOn?: string): void {
    for (let y = 0; y < g.length; y++) {
        for (let x = 0; x < g[0].length; x++) {
            const dx = (x + 0.5 - cx) / rx;
            const dy = (y + 0.5 - cy) / ry;
            if (dx * dx + dy * dy <= 1 && (onlyOn === undefined || g[y][x] === onlyOn)) g[y][x] = ch;
        }
    }
}

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
        put(g, Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), ch);
    }
}

/** Draws `ch` on every transparent pixel touching (4-neighbourhood) a filled one. */
function outline(g: Grid, ch: string): void {
    const h = g.length;
    const w = g[0].length;
    const filled = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && g[y][x] !== '.' && g[y][x] !== '#';
    const marks: [number, number][] = [];
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (g[y][x] !== '.') continue;
            if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) marks.push([x, y]);
        }
    }
    for (const [x, y] of marks) g[y][x] = ch;
}

const toRows = (g: Grid): string[] => g.map((r) => r.join(''));

// --- Queen (facing right, 32x24 at scale 1) ----------------------------------
/**
 * Queen matrix. `breath` swells the abdomen (idle animation). `s` scales the whole drawing
 * (the vassal mini-queens use s ~ 0.45).
 * Chars: b body, h highlight, w wing, e eye, a crown, o outline.
 */
export function queenMatrix(s: number, breath: number): string[] {
    const w = Math.round(32 * s);
    const h = Math.round(24 * s);
    const g = grid(w, h);
    // Abdomen + stripes + highlight.
    ellipse(g, 10 * s, 14 * s, (9 + breath) * s, (6.5 + breath) * s, 'b');
    for (const sx of [7, 11, 15]) {
        for (let y = 0; y < h; y++) if (g[y][Math.round(sx * s)] === 'b') g[y][Math.round(sx * s)] = 'o';
    }
    if (s >= 0.8) ellipse(g, 8 * s, 11 * s, 3 * s, 1.5 * s, 'h', 'b');
    // Thorax, head, eye.
    ellipse(g, 21 * s, 14 * s, 3.5 * s, 3 * s, 'b');
    ellipse(g, 26.5 * s, 12.5 * s, 3.5 * s, 3 * s, 'b');
    put(g, Math.round(28 * s), Math.round(11.5 * s), 'e');
    // Wings (folded, over the abdomen).
    ellipse(g, 13 * s, 7.5 * s, 7 * s, 2.5 * s, 'w');
    // Crown.
    const cx = Math.round(24 * s);
    const cw = Math.max(3, Math.round(5 * s));
    const cy = Math.round(9 * s) - 1;
    for (let i = 0; i < cw; i++) put(g, cx + i, cy, 'a');
    for (let i = 0; i < cw; i += 2) put(g, cx + i, cy - 1, 'a');
    outline(g, 'o');
    // Legs, antenna, mandible (after the outline so they stay thin).
    line(g, 20 * s, 17 * s, 16 * s, 23 * s, 'o');
    line(g, 21 * s, 17 * s, 21 * s, 23 * s, 'o');
    line(g, 22 * s, 17 * s, 26 * s, 23 * s, 'o');
    line(g, 28 * s, 9 * s, 31 * s, 6 * s, 'o');
    put(g, Math.round(30.5 * s), Math.round(14.5 * s), 'o');
    return toRows(g);
}

const QUEEN_COLORS: Record<string, PaletteKey> = {
    b: 'soil',
    h: 'sand',
    w: 'cream',
    e: 'cream',
    a: 'accent',
    o: 'deep',
};

export const QUEEN: SpriteDef = {
    width: 32,
    height: 24,
    frames: [queenMatrix(1, 0), queenMatrix(1, 0.5), queenMatrix(1, 1)],
    colors: QUEEN_COLORS,
};

export const MINI_QUEEN: SpriteDef = {
    width: Math.round(32 * 0.45),
    height: Math.round(24 * 0.45),
    frames: [queenMatrix(0.45, 0), queenMatrix(0.45, 0.6)],
    colors: QUEEN_COLORS,
};

// --- Worker ants (8x6, facing right, 2 walk frames) --------------------------
// 1 body, 2 head, 3 carried item (leaf / pebble) or nothing.
const ANT_FRAMES: string[][] = [
    [
        '.33...1.', //
        '.111.21.',
        '1111122.',
        '.111.22.',
        '.1.1.1..',
        '1.1...1.',
    ],
    [
        '.33...1.', //
        '.111.21.',
        '1111122.',
        '.111.22.',
        '..1.1.1.',
        '.1.1.1..',
    ],
];

export const ANTS: Record<Role, SpriteDef> = {
    foragers: { width: 8, height: 6, frames: ANT_FRAMES, colors: { '1': 'deep', '2': 'deep', '3': 'leaf' } },
    builders: { width: 8, height: 6, frames: ANT_FRAMES, colors: { '1': 'deep', '2': 'deep', '3': 'cream' } },
    soldiers: { width: 8, height: 6, frames: ANT_FRAMES, colors: { '1': 'deep', '2': 'danger' } },
};

// --- Eggs and small effects --------------------------------------------------
export const EGG: SpriteDef = {
    width: 4,
    height: 5,
    frames: [['.11.', '1221', '1222', '1222', '.11.']],
    colors: { '1': 'sand', '2': 'cream' },
};

export const EGG_LOST: SpriteDef = {
    width: 4,
    height: 5,
    frames: [['.11.', '1221', '1222', '1222', '.11.']],
    colors: { '1': 'deep', '2': 'danger' },
};

export const STAR: SpriteDef = {
    width: 5,
    height: 5,
    frames: [['..1..', '..1..', '11211', '..1..', '..1..']],
    colors: { '1': 'accent', '2': 'cream' },
};

export const DUST: SpriteDef = {
    width: 5,
    height: 4,
    frames: [['.11..', '1221.', '12211', '.111.']],
    colors: { '1': 'sand', '2': 'cream' },
};

// --- Background: cutaway of the anthill --------------------------------------
function hash(x: number, y: number): number {
    let n = (x * 374761393 + y * 668265263) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return (n ^ (n >>> 16)) >>> 0;
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Background matrix (SCENE_W x SCENE_H): sky, grass, earth with speckles, galleries and
 * chambers (sand floor, deep outline). Chars: c cream, l leaf, m moss, s sand, e soil, d deep.
 */
export function backgroundMatrix(): string[] {
    const tunnels = EDGES.filter(([a, b]) => !NODES[a].surface && !NODES[b].surface);
    const rows: string[] = [];
    const grassEnd = SKY_H + GRASS_TOP_H + GRASS_H;
    for (let y = 0; y < SCENE_H; y++) {
        let row = '';
        for (let x = 0; x < SCENE_W; x++) {
            const px = x + 0.5;
            const py = y + 0.5;
            // Distance (in px) inside / outside the dug area.
            let dig = Infinity;
            for (const [a, b] of tunnels) {
                const d = segDist(px, py, NODES[a].x, NODES[a].y, NODES[b].x, NODES[b].y) - TUNNEL_RADIUS;
                if (d < dig) dig = d;
            }
            for (const c of CHAMBERS) {
                const nx = (px - c.x) / c.rx;
                const ny = (py - c.y) / c.ry;
                const d = (Math.sqrt(nx * nx + ny * ny) - 1) * Math.min(c.rx, c.ry);
                if (d < dig) dig = d;
            }
            const hsh = hash(x, y);
            let ch: string;
            if (y >= SKY_H - 1 && dig <= 0) ch = 's';
            else if (y >= SKY_H - 1 && dig <= 1.2) ch = 'd';
            else if (y < SKY_H) {
                // Sky with a few grass blades on its last rows.
                ch = y >= SKY_H - 3 && hsh % 5 === 0 && (y === SKY_H - 1 || hsh % 3 === 0) ? 'l' : 'c';
            } else if (y < SKY_H + GRASS_TOP_H) ch = hsh % 9 === 0 ? 'm' : 'l';
            else if (y < grassEnd) ch = hsh % 11 === 0 ? 'l' : y === grassEnd - 1 && hsh % 2 === 0 ? 'e' : 'm';
            else {
                // Earth, darker with depth (bottom third stays calm for the DOM bubbles).
                const deepRate = y > SCENE_H * 0.75 ? 9 : 23;
                ch = hsh % deepRate === 0 ? 'd' : hsh % 37 === 0 ? 's' : 'e';
            }
            row += ch;
        }
        rows.push(row);
    }
    return rows;
}

export const BACKGROUND_COLORS: Record<string, PaletteKey> = {
    c: 'cream',
    l: 'leaf',
    m: 'moss',
    s: 'sand',
    e: 'soil',
    d: 'deep',
};
