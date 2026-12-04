/**
 * Queen speech bubble (DOM overlay at the bottom of the scene). Reacts to engine events,
 * the offline return and idle time. Anti-spam: one bubble per MIN_GAP_MS, except titles.
 */
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getTitle } from '../engine';
import { gameStore, onGameEvent } from '../store';

export type BubbleCategory = 'launch' | 'colony' | 'vassal' | 'title' | 'full' | 'frenzy' | 'offline' | 'ambient';

const MIN_GAP_MS = 6000;
const LAUNCH_DELAY_MS = 1200;
const FRENZY_TAPS = 12;
const FRENZY_WINDOW_MS = 2500;
const FRENZY_COOLDOWN_MS = 25_000;
const AMBIENT_MIN_MS = 40_000;
const AMBIENT_MAX_MS = 80_000;

function displayMs(text: string): number {
    return Math.min(7000, 2800 + text.length * 45);
}

interface Bubble {
    key: string;
    params: Record<string, string>;
    id: number;
}

export function QueenBubble() {
    const { t, i18n } = useTranslation();
    const [bubble, setBubble] = useState<Bubble | null>(null);
    const lastShown = useRef(0);
    const lastIndex = useRef<Partial<Record<BubbleCategory, number>>>({});
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const nextAmbientAt = useRef(0);
    const seq = useRef(0);

    useEffect(() => {
        const scheduleAmbient = (now: number) => {
            nextAmbientAt.current = now + AMBIENT_MIN_MS + Math.random() * (AMBIENT_MAX_MS - AMBIENT_MIN_MS);
        };

        const show = (cat: BubbleCategory, force = false, params: Record<string, string> = {}) => {
            const now = performance.now();
            if (!force && now - lastShown.current < MIN_GAP_MS) return;
            const lines = i18n.t(`bubbles.${cat}`, { returnObjects: true }) as unknown;
            const count = Array.isArray(lines) ? lines.length : 0;
            if (count === 0) return;
            // Avoid repeating the previous line of the same category.
            let idx = Math.floor(Math.random() * count);
            if (count > 1 && idx === lastIndex.current[cat]) idx = (idx + 1) % count;
            lastIndex.current[cat] = idx;
            const key = `bubbles.${cat}.${idx}`;
            lastShown.current = now;
            scheduleAmbient(now);
            seq.current += 1;
            setBubble({ key, params, id: seq.current });
            if (hideTimer.current) clearTimeout(hideTimer.current);
            hideTimer.current = setTimeout(() => setBubble(null), displayMs(i18n.t(key, params)));
        };

        let taps: number[] = [];
        let lastFrenzy = -Infinity;

        const offEvents = onGameEvent((e) => {
            switch (e.type) {
                case 'title_up':
                    show('title', true, { title: i18n.t(getTitle(e.title).i18nKey) });
                    break;
                case 'colony_built':
                    show('colony');
                    break;
                case 'vassal_bought':
                    show('vassal');
                    break;
                case 'capacity_full':
                    show('full');
                    break;
                case 'egg_laid':
                case 'eggs_lost': {
                    const now = performance.now();
                    taps = [...taps.filter((x) => now - x < FRENZY_WINDOW_MS), now];
                    if (taps.length >= FRENZY_TAPS && now - lastFrenzy > FRENZY_COOLDOWN_MS) {
                        lastFrenzy = now;
                        taps = [];
                        show('frenzy');
                    }
                    break;
                }
                default:
                    break;
            }
        });

        // Offline return: speak once the report is dismissed (the modal hides the scene).
        let prevReport = gameStore.getState().offlineReport;
        const offStore = gameStore.subscribe((s) => {
            if (prevReport && !s.offlineReport) show('offline', true);
            prevReport = s.offlineReport;
        });

        const launchTimer = setTimeout(() => {
            if (!gameStore.getState().offlineReport) show('launch', true);
        }, LAUNCH_DELAY_MS);

        scheduleAmbient(performance.now());
        const ambientTimer = setInterval(() => {
            if (document.visibilityState !== 'visible') return;
            if (performance.now() >= nextAmbientAt.current) show('ambient');
        }, 5000);

        return () => {
            offEvents();
            offStore();
            clearTimeout(launchTimer);
            clearInterval(ambientTimer);
            if (hideTimer.current) clearTimeout(hideTimer.current);
        };
    }, [i18n]);

    if (!bubble) return null;
    return (
        <div className="bubble-wrap" aria-live="polite">
            <button
                key={bubble.id}
                type="button"
                className="bubble"
                data-testid="queen-bubble"
                onClick={() => setBubble(null)}
            >
                {t(bubble.key, bubble.params)}
            </button>
        </div>
    );
}
