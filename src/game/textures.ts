/**
 * Turns the matrices of sprites.ts into Phaser textures (one canvas per sprite, frames side
 * by side, frame names 0..n-1). Works with both the WebGL and the Canvas renderer.
 */
import type { Scene } from 'phaser';
import { hexToRgb, type Palette } from './palette';
import {
    ANTS,
    BACKGROUND_COLORS,
    DUST,
    EGG,
    EGG_LOST,
    MINI_QUEEN,
    QUEEN,
    STAR,
    backgroundMatrix,
    type SpriteDef,
} from './sprites';
import { ROLES, SCENE_H, SCENE_W, type Role } from './layout';

export const TEX = {
    background: 'colony-bg',
    queen: 'queen',
    miniQueen: 'mini-queen',
    egg: 'egg',
    eggLost: 'egg-lost',
    star: 'star',
    dust: 'dust',
    ant: (role: Role) => `ant-${role}`,
} as const;

function paint(def: SpriteDef, palette: Palette): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = def.width * def.frames.length;
    canvas.height = def.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const img = ctx.createImageData(canvas.width, canvas.height);
    const rgb: Record<string, [number, number, number]> = {};
    for (const [ch, key] of Object.entries(def.colors)) rgb[ch] = hexToRgb(palette[key]);
    def.frames.forEach((rows, f) => {
        for (let y = 0; y < def.height; y++) {
            const row = rows[y] ?? '';
            for (let x = 0; x < def.width; x++) {
                const c = rgb[row[x]];
                if (!c) continue;
                const i = (y * canvas.width + f * def.width + x) * 4;
                img.data[i] = c[0];
                img.data[i + 1] = c[1];
                img.data[i + 2] = c[2];
                img.data[i + 3] = 255;
            }
        }
    });
    ctx.putImageData(img, 0, 0);
    return canvas;
}

function add(scene: Scene, key: string, def: SpriteDef, palette: Palette): void {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.addCanvas(key, paint(def, palette));
    if (!tex) return;
    for (let f = 0; f < def.frames.length; f++) tex.add(f, 0, f * def.width, 0, def.width, def.height);
}

/** (Re)creates every texture of the colony scene with the given palette. */
export function buildTextures(scene: Scene, palette: Palette): void {
    add(
        scene,
        TEX.background,
        { width: SCENE_W, height: SCENE_H, frames: [backgroundMatrix()], colors: BACKGROUND_COLORS },
        palette,
    );
    add(scene, TEX.queen, QUEEN, palette);
    add(scene, TEX.miniQueen, MINI_QUEEN, palette);
    add(scene, TEX.egg, EGG, palette);
    add(scene, TEX.eggLost, EGG_LOST, palette);
    add(scene, TEX.star, STAR, palette);
    add(scene, TEX.dust, DUST, palette);
    for (const role of ROLES) add(scene, TEX.ant(role), ANTS[role], palette);
}
