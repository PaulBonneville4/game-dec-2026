import { useTranslation } from 'react-i18next';
import { getTitle, selectors } from '../../engine';
import { RATE, useFmt } from '../format';
import { actions, useGameThrottled } from '../useGameThrottled';

export function VassalsTab() {
    const { t } = useTranslation();
    const fmt = useFmt();
    const g = useGameThrottled();
    const slots = selectors.vassalSlots(g);
    const maxTitle = selectors.maxVassalTitle(g);

    return (
        <div className="tab-body">
            <dl className="stats">
                <div>
                    <dt>{t('vassals.slots')}</dt>
                    <dd data-testid="vassal-slots">
                        {t('common.ratio', { a: g.vassals.length, b: slots })}
                    </dd>
                </div>
                <div>
                    <dt>{t('vassals.totalRate')}</dt>
                    <dd>{t('resources.perSec', { value: fmt(selectors.vassalsEggRate(g), RATE) })}</dd>
                </div>
            </dl>

            {slots === 0 ? (
                <p className="note" data-testid="vassal-no-slot">
                    {t('vassals.noSlot')}
                </p>
            ) : (
                <>
                    {g.vassals.length === 0 && <p className="note">{t('vassals.empty')}</p>}
                    <ul className="vassal-list">
                        {g.vassals.map((v) => {
                            const cost = selectors.vassalUpgradeCost(g, v.id);
                            const capped = v.title >= maxTitle;
                            return (
                                <li key={v.id} className="vassal" data-testid={`vassal-${v.id}`}>
                                    <div className="vassal-info">
                                        <span className="vassal-title">{t(getTitle(v.title).i18nKey)}</span>
                                        <span className="muted">
                                            {t('vassals.rate', { value: fmt(selectors.vassalEggRate(v), RATE) })}
                                        </span>
                                    </div>
                                    {capped ? (
                                        <span className="vassal-capped">{t('vassals.capped')}</span>
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn btn-small"
                                            data-testid={`upgrade-vassal-${v.id}`}
                                            disabled={!selectors.canUpgradeVassal(g, v.id)}
                                            onClick={() => actions().upgradeVassal(v.id)}
                                        >
                                            <span>{t('vassals.upgrade')}</span>
                                            {cost && (
                                                <span className="btn-cost">
                                                    {t('vassals.upgradeCost', { cost: fmt(cost) })}
                                                </span>
                                            )}
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {g.vassals.length >= slots && <p className="note">{t('vassals.slotsFull')}</p>}
                </>
            )}

            <button
                type="button"
                className="btn btn-buy"
                data-testid="buy-vassal-button"
                disabled={!selectors.canBuyVassal(g)}
                onClick={() => actions().buyVassal()}
            >
                <span>{t('vassals.buy')}</span>
                <span className="btn-cost">{t('vassals.buyCost', { cost: fmt(selectors.vassalCost(g)) })}</span>
            </button>
            <p className="note small">{t('vassals.provisional')}</p>
        </div>
    );
}
