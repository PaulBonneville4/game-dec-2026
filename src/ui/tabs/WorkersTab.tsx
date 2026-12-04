import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { selectors, type Num } from '../../engine';
import { useGame } from '../../store';
import { redistribute, ROLES, type Role } from '../allocation';
import { percentages, RATE, useFmt } from '../format';
import { actions, useGameThrottled } from '../useGameThrottled';

export function WorkersTab() {
    const { t } = useTranslation();
    const fmt = useFmt();
    // Allocation straight from the store (stable reference): sliders follow the finger.
    const allocation = useGame((s) => s.game.allocation);
    const g = useGameThrottled();
    const byRole = selectors.antsByRole(g);
    const pct = percentages(ROLES.map((r) => allocation[r]));

    const rates: Record<Role, { value: Num; key: string }> = {
        foragers: { value: selectors.foodPerSec(g), key: 'workers.foodRate' },
        builders: { value: selectors.materialsPerSec(g), key: 'workers.materialsRate' },
        soldiers: { value: selectors.powerPerSec(g), key: 'workers.powerRate' },
    };

    const onChange = (role: Role) => (e: ChangeEvent<HTMLInputElement>) => {
        const current = actions().game.allocation;
        actions().setAllocation(redistribute(current, role, Number(e.target.value) / 100));
    };

    return (
        <div className="tab-body">
            <p className="note">{t('workers.intro')}</p>
            {ROLES.map((role, i) => (
                <div key={role} className={`worker worker-${role}`}>
                    <div className="worker-head">
                        <label htmlFor={`slider-${role}`}>{t(`workers.${role}`)}</label>
                        <span className="worker-pct" data-testid={`pct-${role}`}>
                            {t('workers.percent', { value: pct[i] })}
                        </span>
                    </div>
                    <input
                        id={`slider-${role}`}
                        className="slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={pct[i]}
                        data-testid={`slider-${role}`}
                        onChange={onChange(role)}
                    />
                    <div className="worker-foot">
                        <span className="muted">{t('workers.ants', { n: fmt(byRole[role]) })}</span>
                        <span>{t(rates[role].key, { value: fmt(rates[role].value, RATE) })}</span>
                    </div>
                </div>
            ))}
        </div>
    );
}
