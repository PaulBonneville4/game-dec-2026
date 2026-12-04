#!/usr/bin/env node
// Génère les icônes PWA (placeholder pixel art : reine fourmi couronnée, palette GBC printemps).
// Aucune dépendance : matrice de pixels agrandie au plus proche voisin, PNG encodé à la main
// (zlib de Node + CRC32). Fond opaque partout (iOS gère mal la transparence).
// Usage : node scripts/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Palette (garder CREAM / TENDER_GREEN alignés avec vite.config.ts et index.html).
const PALETTE = {
    '.': null, // transparent dans la matrice : laisse voir le fond
    K: [0x1f, 0x33, 0x20], // corps (vert presque noir)
    h: [0x3a, 0x5a, 0x2a], // reflet du corps
    W: [0xf3, 0xef, 0xcf], // yeux (crème)
    Y: [0xe8, 0xc0, 0x40], // couronne (or)
    R: [0xc8, 0x48, 0x48], // gemme
};
const CREAM = [0xf3, 0xef, 0xcf];
const LIGHT_GREEN = [0xc8, 0xe0, 0x9a];

// Reine vue de dessus, 16 × 17, symétrique.
const SPRITE = [
    '....Y..YY..Y....',
    '....YY.YY.YY....',
    '....YYYRRYYY....',
    '..K..KKKKKK..K..',
    '...K.KWKKWK.K...',
    '....KKKKKKKK....',
    '.......KK.......',
    '..K..KKhhKK..K..',
    '...KKKKKKKKKK...',
    '..K..KKKKKK..K..',
    '.......KK.......',
    '....KKKhhKKK....',
    '...KKKhKKhKKK...',
    '..K.KKKKKKKK.K..',
    '...KKKKKKKKKK...',
    '....KKKKKKKK....',
    '......KKKK......',
];
const GW = SPRITE[0].length;
const GH = SPRITE.length;

// ---- PNG ----
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
function crc32(buf) {
    let c = 0xffffffff;
    for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
}
function encodePng(size, rgb) {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; // profondeur
    ihdr[9] = 2; // RVB, sans alpha
    const raw = Buffer.alloc(size * (size * 3 + 1));
    for (let y = 0; y < size; y++) {
        const row = y * (size * 3 + 1);
        raw[row] = 0; // filtre None
        rgb.copy(raw, row + 1, y * size * 3, (y + 1) * size * 3);
    }
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}

// ---- Rendu ----
// spriteFrac : part du côté occupée par la plus grande dimension du sprite.
// disc : rayon (fraction du côté) d'un disque vert tendre derrière le sprite ; 'full' = fond vert.
function render(size, { spriteFrac, disc }) {
    const rgb = Buffer.alloc(size * size * 3);
    const c = size / 2;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
            const col = disc === 'full' || d <= disc * size ? LIGHT_GREEN : CREAM;
            rgb.set(col, (y * size + x) * 3);
        }
    }
    const scale = Math.max(1, Math.floor((size * spriteFrac) / Math.max(GW, GH)));
    const ox = Math.floor((size - GW * scale) / 2);
    const oy = Math.floor((size - GH * scale) / 2);
    for (let gy = 0; gy < GH; gy++) {
        for (let gx = 0; gx < GW; gx++) {
            const col = PALETTE[SPRITE[gy][gx]];
            if (!col) continue;
            for (let dy = 0; dy < scale; dy++) {
                for (let dx = 0; dx < scale; dx++) {
                    rgb.set(col, ((oy + gy * scale + dy) * size + ox + gx * scale + dx) * 3);
                }
            }
        }
    }
    return encodePng(size, rgb);
}

const ICONS = [
    ['pwa-192.png', 192, { spriteFrac: 0.62, disc: 0.44 }],
    ['pwa-512.png', 512, { spriteFrac: 0.62, disc: 0.44 }],
    // Maskable : le sprite tient dans le cercle sûr central (diamètre 80 %) → côté ≤ 0,8/√2 ≈ 0,56.
    ['pwa-maskable-512.png', 512, { spriteFrac: 0.52, disc: 'full' }],
    ['apple-touch-icon.png', 180, { spriteFrac: 0.66, disc: 'full' }],
    ['favicon.png', 48, { spriteFrac: 0.75, disc: 0.5 }],
];

mkdirSync(OUT, { recursive: true });
for (const [name, size, opts] of ICONS) {
    writeFileSync(join(OUT, name), render(size, opts));
    console.log(`${name} ${size}x${size}`);
}
