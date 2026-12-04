import { AUTO, CANVAS, Game, Scale, type Types } from 'phaser';
import { ColonyScene } from './scenes/ColonyScene';
import { SCENE_H, SCENE_W } from './layout';
import { getPalette } from './palette';

/** `?renderer=canvas` forces the Canvas renderer (headless captures without GPU). */
function wantsCanvas(): boolean {
    try {
        return new URLSearchParams(window.location.search).get('renderer') === 'canvas';
    } catch {
        return false;
    }
}

function config(parent: HTMLElement, type: number): Types.Core.GameConfig {
    return {
        type,
        parent,
        width: SCENE_W,
        height: SCENE_H,
        backgroundColor: getPalette('spring').deep,
        pixelArt: true,
        roundPixels: true,
        antialias: false,
        banner: false,
        disableContextMenu: true,
        // Sounds are synthesized by sfx.ts after a tap; Phaser loads no audio.
        audio: { noAudio: true },
        scale: {
            mode: Scale.FIT,
            autoCenter: Scale.CENTER_BOTH,
            expandParent: false,
        },
        scene: [ColonyScene],
    };
}

/** Starts the colony game inside `parent`. Falls back to Canvas if WebGL creation throws. */
export default function StartGame(parent: HTMLElement): Game {
    const type = wantsCanvas() ? CANVAS : AUTO;
    // preBoot runs before the renderer is created: it hands us the instance even when
    // the constructor throws later, so the half-built game can be released.
    let partial: Game | null = null;
    const first = config(parent, type);
    first.callbacks = { ...first.callbacks, preBoot: (g) => (partial = g) };
    try {
        return new Game(first);
    } catch (err) {
        if (type === CANVAS) throw err;
        console.warn('[game] WebGL failed, falling back to Canvas', err);
        try {
            (partial as Game | null)?.destroy(true);
        } catch {
            // Half-built game: nothing more we can release.
        }
        parent.querySelectorAll('canvas').forEach((c) => c.remove());
        return new Game(config(parent, CANVAS));
    }
}
