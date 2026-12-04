import { useTranslation } from 'react-i18next';
import { balance } from '../engine';
import { useGame } from '../store';
import { actions } from './useGameThrottled';

interface Props {
    onClose(): void;
}

/** Hidden jury mode: time multiplier x1 / x10 / x100 (opened by 7 taps on the title). */
export function JuryPanel({ onClose }: Props) {
    const { t } = useTranslation();
    const timeScale = useGame((s) => s.game.timeScale);

    return (
        <div className="jury" data-testid="jury-panel" role="group" aria-label={t('jury.title')}>
            <span className="jury-title">{t('jury.title')}</span>
            <div className="seg">
                {balance.TIME_SCALES.map((n) => (
                    <button
                        key={n}
                        type="button"
                        className={`btn btn-seg${timeScale === n ? ' is-active' : ''}`}
                        aria-pressed={timeScale === n}
                        data-testid={`jury-x${n}`}
                        onClick={() => actions().setTimeScale(n)}
                    >
                        {t('jury.speed', { n })}
                    </button>
                ))}
                <button type="button" className="btn btn-seg" data-testid="jury-close" onClick={onClose}>
                    {t('jury.close')}
                </button>
            </div>
        </div>
    );
}
