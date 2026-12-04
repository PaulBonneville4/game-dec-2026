import { forwardRef, useEffect, useLayoutEffect, useRef } from 'react';
import type { Game, Scene } from 'phaser';
import StartGame from './game/main';
import { EventBus } from './game/EventBus';
import { getPalette } from './game/palette';

export interface IRefPhaserGame {
    game: Game | null;
    scene: Scene | null;
}

interface IProps {
    currentActiveScene?: (scene_instance: Scene) => void;
}

/**
 * Colony scene host. Fills its parent (100% x 100%), follows its size (ResizeObserver ->
 * Scale Manager refresh) and destroys the game on unmount (StrictMode-safe: the old canvas
 * is hidden at once, Phaser removes it on its next frame).
 */
export const PhaserGame = forwardRef<IRefPhaserGame, IProps>(function PhaserGame({ currentActiveScene }, ref) {
    const container = useRef<HTMLDivElement>(null);
    const game = useRef<Game | null>(null);

    useLayoutEffect(() => {
        const el = container.current;
        if (!el) return;
        const g = StartGame(el);
        game.current = g;
        g.events.once('ready', () => {
            if (g.canvas) g.canvas.style.imageRendering = 'pixelated';
        });

        if (typeof ref === 'function') ref({ game: g, scene: null });
        else if (ref) ref.current = { game: g, scene: null };

        let observer: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => {
                try {
                    if (game.current === g && g.isBooted) g.scale.refresh();
                } catch {
                    // A resize racing a destroy must never throw.
                }
            });
            observer.observe(el);
        }

        return () => {
            observer?.disconnect();
            if (g.canvas) g.canvas.style.display = 'none';
            g.destroy(true);
            if (game.current === g) game.current = null;
        };
    }, [ref]);

    useEffect(() => {
        const onReady = (scene_instance: Scene) => {
            currentActiveScene?.(scene_instance);
            if (typeof ref === 'function') ref({ game: game.current, scene: scene_instance });
            else if (ref) ref.current = { game: game.current, scene: scene_instance };
        };
        EventBus.on('current-scene-ready', onReady);
        return () => {
            EventBus.off('current-scene-ready', onReady);
        };
    }, [currentActiveScene, ref]);

    return (
        <div
            id="game-container"
            ref={container}
            style={{
                overflow: 'hidden',
                background: getPalette('spring').deep,
                touchAction: 'manipulation',
                userSelect: 'none',
            }}
        />
    );
});
