import { useTranslation } from 'react-i18next';
import { selectors } from '../engine';
import { RATE, useFmt } from './format';
import { useGameThrottled } from './useGameThrottled';

export function ResourceBar() {
    const { t } = useTranslation();
    const fmt = useFmt();
    const g = useGameThrottled();

    const items = [
        { key: 'food', value: g.food, rate: selectors.foodPerSec(g) },
        { key: 'materials', value: g.materials, rate: selectors.materialsPerSec(g) },
        { key: 'power', value: g.power, rate: selectors.powerPerSec(g) },
    ] as const;

    return (
        <div className="resbar" data-testid="resource-bar">
            {items.map((it) => (
                <div key={it.key} className={`res res-${it.key}`} title={t(`resources.${it.key}`)}>
                    <span className="res-label" aria-label={t(`resources.${it.key}`)}>
                        {t(`resources.${it.key}Short`)}
                    </span>
                    <span className="res-value" data-testid={`res-${it.key}`}>
                        {fmt(it.value)}
                    </span>
                    <span className="res-rate">{t('resources.perSecSigned', { value: fmt(it.rate, RATE) })}</span>
                </div>
            ))}
        </div>
    );
}
