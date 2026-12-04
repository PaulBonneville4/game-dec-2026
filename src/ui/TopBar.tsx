import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { selectors } from '../engine';
import { useFmt } from './format';
import { useGameThrottled } from './useGameThrottled';

const SECRET_TAPS = 7;
const SECRET_WINDOW_MS = 3000;

interface Props {
    /** Called after 7 quick taps on the queen title (hidden jury mode). */
    onSecret(): void;
}

export function TopBar({ onSecret }: Props) {
    const { t } = useTranslation();
    const fmt = useFmt();
    const g = useGameThrottled();
    const taps = useRef<number[]>([]);

    const title = selectors.currentTitle(g);
    const next = selectors.nextTitle(g);
    const promotable = selectors.canBePromoted(g);
    const progress = selectors.titleProgress(g);

    const onTitleTap = () => {
        const now = performance.now();
        taps.current = [...taps.current.filter((x) => now - x < SECRET_WINDOW_MS), now];
        if (taps.current.length >= SECRET_TAPS) {
            taps.current = [];
            onSecret();
        }
    };

    return (
        <header className="topbar">
            <div className="topbar-row">
                <div className="topbar-title" data-testid="queen-title" onClick={onTitleTap}>
                    {t('top.titleAndTerritory', {
                        title: t(title.i18nKey),
                        territory: t(`territories.${title.territory}`),
                    })}
                </div>
                {g.timeScale !== 1 && (
                    <span className="speed-badge" data-testid="speed-badge">
                        {t('top.speedBadge', { n: g.timeScale })}
                    </span>
                )}
            </div>
            <div className="topbar-row">
                <span className="topbar-label">{t('top.antsLabel')}</span>
                <span className="topbar-ants">
                    <span data-testid="ants-count">{fmt(selectors.antsDisplay(g))}</span>
                    <span className="muted">{t('top.capacitySuffix', { capacity: fmt(selectors.capacity(g)) })}</span>
                </span>
            </div>
            <div
                className="progress"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
                data-testid="title-progress"
            >
                <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
            </div>
            <div className="topbar-next">
                {next && promotable
                    ? t('top.next', { title: t(next.i18nKey), ants: fmt(next.threshold) })
                    : t('top.maxTitle')}
            </div>
        </header>
    );
}
