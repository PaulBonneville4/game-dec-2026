import { useTranslation } from 'react-i18next';
import { selectors } from '../../engine';
import { useFmt } from '../format';
import { actions, useGameThrottled } from '../useGameThrottled';

export function ColoniesTab() {
    const { t } = useTranslation();
    const fmt = useFmt();
    const g = useGameThrottled();
    const max = selectors.maxColonies(g);
    const atMax = g.colonies >= max;

    return (
        <div className="tab-body">
            <dl className="stats">
                <div>
                    <dt>{t('colonies.count')}</dt>
                    <dd data-testid="colonies-count">
                        {t('common.ratio', { a: g.colonies, b: max })}
                    </dd>
                </div>
                <div>
                    <dt>{t('colonies.capacity')}</dt>
                    <dd>{fmt(selectors.capacity(g))}</dd>
                </div>
                <div>
                    <dt>{t('colonies.perColony')}</dt>
                    <dd>{fmt(selectors.currentTitle(g).colonyCapacity)}</dd>
                </div>
                <div>
                    <dt>{t('colonies.lost')}</dt>
                    <dd data-testid="lost-eggs">{fmt(g.lostEggs)}</dd>
                </div>
            </dl>
            {selectors.isFull(g) && (
                <p className="warn" data-testid="colony-full">
                    {t('colonies.full')}
                </p>
            )}
            <button
                type="button"
                className="btn btn-buy"
                data-testid="build-button"
                disabled={!selectors.canBuildColony(g)}
                onClick={() => actions().buildColony()}
            >
                <span>{t('colonies.build')}</span>
                {!atMax && (
                    <span className="btn-cost">
                        {t('colonies.buildCost', { cost: fmt(selectors.colonyCost(g)) })}
                    </span>
                )}
            </button>
            {atMax && <p className="note">{t('colonies.max')}</p>}
        </div>
    );
}
