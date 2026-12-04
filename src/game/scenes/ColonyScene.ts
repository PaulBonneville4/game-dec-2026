import { Scene, Scenes, type GameObjects } from 'phaser';
import { EventBus } from '../EventBus';
import { gameStore, onGameEvent } from '../../store';
import type { GameEvent, GameState } from '../../engine';
import { getPalette, hexToRgb } from '../palette';
import { TEX, buildTextures } from '../textures';
import {
    EGG_ORIGIN,
    NODES,
    QUEEN_POS,
    ROLES,
    ROYAL_CHAMBER,
    VASSAL_SPOTS,
    nextNode,
    splitByRole,
    visibleAntCount,
    type Role,
} from '../layout';
import { playPlop } from '../sfx';

/** Debug handle for headless tests (dev builds or ?debug=1). */
export interface AntSceneDebug {
    antCount(): number;
    ready: boolean;
}

declare global {
    interface Window {
        __antScene?: AntSceneDebug;
    }
}

function debugEnabled(): boolean {
    if (import.meta.env.DEV) return true;
    try {
        return new URLSearchParams(window.location.search).get('debug') === '1';
    } catch {
        return false;
    }
}

interface Walker {
    sprite: GameObjects.Sprite;
    role: Role;
    from: number;
    to: number;
    /** Progress 0..1 on the current edge. */
    t: number;
    /** Edge length (px). */
    len: number;
    /** px/s. */
    speed: number;
    /** Lateral offset so ants do not walk single file. */
    ox: number;
    oy: number;
    /** Pause (ms) at a node before leaving. */
    wait: number;
}

const DEPTH = { ants: 5, vassals: 6, queen: 10, eggs: 11, fx: 20 } as const;
const MAX_EGGS = 12;
/** Max sprites added / removed per sync, so the crowd changes smoothly. */
const MAX_CHANGES_PER_SYNC = 8;
const SYNC_MS = 333;
const QUEEN_FOOT_Y = QUEEN_POS.y + 12;

/**
 * Colony scene (top half of the screen): the queen, galleries, walking ants, eggs.
 * Holds NO game state: everything is read from gameStore (sampled at ~3 Hz) and onGameEvent.
 * No text in the canvas (i18n lives in React; speech bubbles are DOM, over the bottom third).
 */
export class ColonyScene extends Scene {
    private queen!: GameObjects.Sprite;
    private walkers: Walker[] = [];
    private antPool: Partial<Record<Role, GameObjects.Sprite[]>> = {};
    private eggs: GameObjects.Image[] = [];
    private vassals: GameObjects.Sprite[] = [];
    private unsubs: (() => void)[] = [];
    private dirty = true;
    private alive = false;
    /** Debug handle installed by THIS scene (StrictMode may boot two scenes back to back). */
    private debugHandle: AntSceneDebug | null = null;

    constructor() {
        super('ColonyScene');
    }

    create() {
        const palette = getPalette('spring');
        buildTextures(this, palette);
        const [r, g, b] = hexToRgb(palette.deep);
        this.cameras.main.setBackgroundColor(`rgb(${r},${g},${b})`);
        this.createAnims();

        this.add.image(0, 0, TEX.background, 0).setOrigin(0, 0);

        this.queen = this.add
            .sprite(QUEEN_POS.x, QUEEN_FOOT_Y, TEX.queen, 0)
            .setOrigin(0.5, 1)
            .setDepth(DEPTH.queen);
        this.queen.play('queen-idle');

        // Generous hit zone (52x40 logical px = ~100x80 CSS px on a phone).
        const hit = this.add.zone(QUEEN_POS.x, QUEEN_POS.y, 52, 40).setInteractive({ useHandCursor: true });
        hit.on('pointerdown', () => this.onQueenTap());

        this.alive = true;
        this.unsubs.push(onGameEvent((e) => this.onGameEvent(e)));
        this.unsubs.push(
            gameStore.subscribe((s, prev) => {
                if (s.game !== prev.game) this.dirty = true;
            }),
        );
        this.time.addEvent({ delay: SYNC_MS, loop: true, callback: () => this.syncFromState(false) });
        this.syncFromState(true);

        this.events.once(Scenes.Events.SHUTDOWN, this.cleanup, this);
        this.events.once(Scenes.Events.DESTROY, this.cleanup, this);

        if (debugEnabled()) {
            this.debugHandle = { antCount: () => this.walkers.length, ready: true };
            window.__antScene = this.debugHandle;
        }
        EventBus.emit('current-scene-ready', this);
    }

    update(_time: number, delta: number) {
        const dt = Math.min(delta, 100) / 1000;
        for (const w of this.walkers) this.moveWalker(w, dt);
    }

    // --- Setup ------------------------------------------------------------------
    private createAnims(): void {
        const anims = this.anims;
        if (!anims.exists('queen-idle')) {
            anims.create({
                key: 'queen-idle',
                frames: [0, 1, 2, 1].map((frame) => ({ key: TEX.queen, frame })),
                frameRate: 3,
                repeat: -1,
            });
        }
        if (!anims.exists('mini-queen-idle')) {
            anims.create({
                key: 'mini-queen-idle',
                frames: [0, 1].map((frame) => ({ key: TEX.miniQueen, frame })),
                frameRate: 2,
                repeat: -1,
            });
        }
        for (const role of ROLES) {
            const key = `walk-${role}`;
            if (anims.exists(key)) continue;
            anims.create({
                key,
                frames: [0, 1].map((frame) => ({ key: TEX.ant(role), frame })),
                frameRate: 6,
                repeat: -1,
            });
        }
    }

    private cleanup(): void {
        if (!this.alive) return;
        this.alive = false;
        for (const u of this.unsubs) u();
        this.unsubs = [];
        this.walkers = [];
        this.antPool = {};
        this.eggs = [];
        this.vassals = [];
        if (this.debugHandle) {
            this.debugHandle.ready = false;
            if (window.__antScene === this.debugHandle) delete window.__antScene;
            this.debugHandle = null;
        }
    }

    // --- Store sync ---------------------------------------------------------------
    private syncFromState(force: boolean): void {
        if (!this.alive || (!this.dirty && !force)) return;
        this.dirty = false;
        const s = gameStore.getState().game;
        this.syncAnts(s, force);
        this.syncVassals(s, false);
    }

    private syncAnts(s: GameState, instant: boolean): void {
        let log10 = -Infinity;
        try {
            log10 = s.ants.log10();
        } catch {
            return;
        }
        const target = splitByRole(visibleAntCount(log10), s.allocation);
        let budget = instant ? Infinity : MAX_CHANGES_PER_SYNC;
        // Remove first (frees sprites), then add.
        for (const role of ROLES) {
            let extra = this.walkers.filter((w) => w.role === role).length - target[role];
            for (let i = this.walkers.length - 1; i >= 0 && extra > 0 && budget > 0; i--) {
                if (this.walkers[i].role !== role) continue;
                this.releaseWalker(i);
                extra--;
                budget--;
            }
        }
        for (const role of ROLES) {
            let missing = target[role] - this.walkers.filter((w) => w.role === role).length;
            while (missing > 0 && budget > 0) {
                this.spawnWalker(role, instant);
                missing--;
                budget--;
            }
        }
    }

    private spawnWalker(role: Role, anywhere: boolean): void {
        const pool = (this.antPool[role] ??= []);
        const sprite = pool.pop() ?? this.add.sprite(0, 0, TEX.ant(role), 0).setDepth(DEPTH.ants);
        sprite.setActive(true).setVisible(true);
        sprite.play({ key: `walk-${role}`, startFrame: Math.random() < 0.5 ? 0 : 1 });
        // Newborns appear in the royal chamber; the first fill is spread over the galleries.
        const starts = anywhere ? NODES.map((_, i) => i).filter((i) => !NODES[i].surface) : [2, 3, 4, 5];
        const from = starts[Math.floor(Math.random() * starts.length)];
        const w: Walker = { sprite, role, from, to: from, t: 1, len: 1, speed: 10, ox: 0, oy: 0, wait: 0 };
        this.pickNextEdge(w);
        if (anywhere) w.t = Math.random();
        this.walkers.push(w);
        this.placeWalker(w);
    }

    private releaseWalker(index: number): void {
        const [w] = this.walkers.splice(index, 1);
        w.sprite.stop();
        w.sprite.setActive(false).setVisible(false);
        (this.antPool[w.role] ??= []).push(w.sprite);
    }

    private pickNextEdge(w: Walker): void {
        const allowSurface = w.role === 'foragers';
        const next = nextNode(w.to, w.from, allowSurface, Math.random());
        w.from = w.to;
        w.to = next;
        const a = NODES[w.from];
        const b = NODES[w.to];
        w.len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        w.t = 0;
        w.speed = (w.role === 'soldiers' ? 8 : 11) + Math.random() * 7;
        w.ox = Math.round((Math.random() - 0.5) * 4);
        w.oy = Math.round((Math.random() - 0.5) * 3);
        w.wait = Math.random() < 0.3 ? 200 + Math.random() * 900 : 0;
        w.sprite.setFlipX(b.x < a.x || (b.x === a.x && Math.random() < 0.5));
    }

    private moveWalker(w: Walker, dt: number): void {
        if (w.wait > 0) {
            w.wait -= dt * 1000;
            if (w.wait <= 0) w.sprite.anims.resume();
            else if (w.sprite.anims.isPlaying) w.sprite.anims.pause();
            return;
        }
        w.t += (w.speed * dt) / w.len;
        if (w.t >= 1) this.pickNextEdge(w);
        this.placeWalker(w);
    }

    private placeWalker(w: Walker): void {
        const a = NODES[w.from];
        const b = NODES[w.to];
        const t = Math.min(1, w.t);
        // Offsets fade out near the nodes so ants stay inside the galleries.
        const edge = Math.min(t, 1 - t) * 4;
        const k = Math.min(1, edge);
        w.sprite.setPosition(Math.round(a.x + (b.x - a.x) * t + w.ox * k), Math.round(a.y + (b.y - a.y) * t + w.oy * k) - 1);
    }

    private syncVassals(s: GameState, pop: boolean): void {
        const wanted = Math.min(s.vassals.length, VASSAL_SPOTS.length);
        while (this.vassals.length > wanted) this.vassals.pop()?.destroy();
        while (this.vassals.length < wanted) {
            const spot = VASSAL_SPOTS[this.vassals.length];
            const v = this.add.sprite(spot.x, spot.y + 1, TEX.miniQueen, 0).setDepth(DEPTH.vassals);
            v.setFlipX(spot.x > ROYAL_CHAMBER.x);
            v.play({ key: 'mini-queen-idle', startFrame: this.vassals.length % 2 });
            if (pop) {
                v.setScale(0);
                this.tweens.add({ targets: v, scale: 1, duration: 350, ease: 'Back.easeOut' });
                this.sparkle(spot.x, spot.y, 4, 10);
            }
            this.vassals.push(v);
        }
    }

    // --- Input -------------------------------------------------------------------------
    private onQueenTap(): void {
        if (!this.alive) return;
        gameStore.getState().tap();
        playPlop();
        this.tweens.killTweensOf(this.queen);
        this.queen.setScale(1, 1).setX(QUEEN_POS.x);
        this.tweens.add({
            targets: this.queen,
            scaleX: 1.15,
            scaleY: 0.85,
            duration: 60,
            yoyo: true,
            ease: 'Quad.easeOut',
        });
    }

    // --- Engine events -------------------------------------------------------------------
    private onGameEvent(e: GameEvent): void {
        if (!this.alive || !this.queen?.active) return;
        switch (e.type) {
            case 'egg_laid':
                for (let i = 0; i < Math.min(e.count, 3); i++) this.layEgg(false, i * 40);
                break;
            case 'eggs_lost':
                for (let i = 0; i < Math.min(e.count, 3); i++) this.layEgg(true, i * 40);
                break;
            case 'capacity_full':
                for (let i = 0; i < 3; i++) this.layEgg(true, i * 80);
                this.tweens.add({ targets: this.queen, x: QUEEN_POS.x + 1, duration: 40, yoyo: true, repeat: 3, onComplete: () => this.queen.setX(QUEEN_POS.x) });
                break;
            case 'title_up': {
                const c = hexToRgb(getPalette('spring').cream);
                this.cameras.main.flash(250, c[0], c[1], c[2]);
                this.sparkle(QUEEN_POS.x, QUEEN_POS.y - 4, 10, 26);
                break;
            }
            case 'queen_fed':
                this.sparkle(QUEEN_POS.x + 8, QUEEN_POS.y - 10, 3, 8);
                break;
            case 'colony_built':
                this.cameras.main.shake(150, 0.01);
                for (const n of [8, 9, 6, 7]) this.dust(NODES[n].x, NODES[n].y);
                break;
            case 'vassal_bought':
                this.syncVassals(gameStore.getState().game, true);
                break;
            case 'vassal_upgraded': {
                const idx = gameStore.getState().game.vassals.findIndex((v) => v.id === e.id);
                const spot = VASSAL_SPOTS[idx];
                if (spot) this.sparkle(spot.x, spot.y, 4, 8);
                break;
            }
        }
    }

    /** Egg rolling out of the queen (or falling and fading, tinted "lost"). Pooled. */
    private layEgg(lost: boolean, delay: number): void {
        let egg = this.eggs.find((e) => !e.active);
        if (!egg) {
            if (this.eggs.length >= MAX_EGGS) return;
            egg = this.add.image(0, 0, TEX.egg, 0).setDepth(DEPTH.eggs);
            this.eggs.push(egg);
        }
        const target = egg;
        this.tweens.killTweensOf(target);
        target.setTexture(lost ? TEX.eggLost : TEX.egg, 0);
        target.setActive(true).setVisible(true).setAlpha(1).setAngle(0).setPosition(EGG_ORIGIN.x, EGG_ORIGIN.y);
        const floorY = ROYAL_CHAMBER.y + ROYAL_CHAMBER.ry - 6;
        const done = () => target.setActive(false).setVisible(false);
        if (lost) {
            const dx = -6 - Math.random() * 10;
            this.tweens.add({ targets: target, x: EGG_ORIGIN.x + dx, angle: -180, duration: 450, delay, ease: 'Linear' });
            this.tweens.add({ targets: target, y: floorY + 8, duration: 450, delay, ease: 'Quad.easeIn' });
            this.tweens.add({ targets: target, alpha: 0, duration: 300, delay: delay + 350, onComplete: done });
            return;
        }
        const dir = Math.random() < 0.7 ? -1 : 1;
        const dist = 8 + Math.random() * 14;
        this.tweens.add({ targets: target, x: EGG_ORIGIN.x + dir * dist, angle: dir * 360, duration: 700, delay, ease: 'Quad.easeOut' });
        this.tweens.add({ targets: target, y: floorY, duration: 500, delay, ease: 'Bounce.easeOut' });
        this.tweens.add({ targets: target, alpha: 0, duration: 300, delay: delay + 800, onComplete: done });
    }

    private sparkle(x: number, y: number, count: number, radius: number): void {
        for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
            const star = this.add.image(x, y, TEX.star, 0).setDepth(DEPTH.fx);
            this.tweens.add({
                targets: star,
                x: x + Math.cos(a) * radius,
                y: y + Math.sin(a) * radius * 0.7,
                alpha: 0,
                duration: 600,
                ease: 'Quad.easeOut',
                onComplete: () => star.destroy(),
            });
        }
    }

    private dust(x: number, y: number): void {
        for (let i = 0; i < 3; i++) {
            const d = this.add.image(x + (i - 1) * 5, y + 2, TEX.dust, 0).setDepth(DEPTH.fx);
            this.tweens.add({
                targets: d,
                y: y - 6 - Math.random() * 4,
                alpha: 0,
                duration: 700,
                delay: i * 60,
                onComplete: () => d.destroy(),
            });
        }
    }
}
