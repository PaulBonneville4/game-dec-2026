import type { MouseEvent, PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { selectors } from '../../engine';
import { RATE, useFmt } from '../format';
import { actions, useGameThrottled } from '../useGameThrottled';

export function QueenTab() {
    const { t } = useTranslation();
    const fmt = useFmt();
    const g = useGameThrottled();
    const full = selectors.isFull(g);

    // Pointer down = no click delay and rapid taps; click with detail 0 = keyboard (Enter/Space).
    const onLayDown = (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        actions().tap();
    };
    const onLayClick = (e: MouseEvent<HTMLButtonElement>) => {
        if (e.detail === 0) actions().tap();
    };

    return (
        <div className="tab-body">
            <button
                type="button"
                className="btn btn-lay"
                data-testid="tap-button"
                onPointerDown={onLayDown}
                onClick={onLayClick}
            >
                <span className="btn-lay-label">{t('queen.lay')}</span>
                <span className="btn-sub">{t('queen.layHint')}</span>
            </button>
            {full && (
                <p className="warn" data-testid="full-warning">
                    {t('queen.full')}
                </p>
            )}
            <dl className="stats">
                <div>
                    <dt>{t('queen.autoRate')}</dt>
                    <dd>{t('resources.perSec', { value: fmt(selectors.queenEggRate(g), RATE) })}</dd>
                </div>
                <div>
                    <dt>{t('queen.level')}</dt>
                    <dd data-testid="queen-level">{g.queenLevel}</dd>
                </div>
            </dl>
            <button
                type="button"
                className="btn btn-buy"
                data-testid="feed-button"
                disabled={!selectors.canFeedQueen(g)}
                onClick={() => actions().feedQueen()}
            >
                <span>{t('queen.feed')}</span>
                <span className="btn-cost">{t('queen.feedCost', { cost: fmt(selectors.feedCost(g)) })}</span>
            </button>
        </div>
    );
}
