import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getTitle } from '../engine';
import { useGame } from '../store';
import { formatDuration, useFmt } from './format';
import { actions } from './useGameThrottled';

export function OfflineModal() {
    const { t, i18n } = useTranslation();
    const fmt = useFmt();
    const report = useGame((s) => s.offlineReport);

    // One quip per report (index, so that it follows a language change).
    const quipIndex = useMemo(() => {
        if (!report) return 0;
        const quips = i18n.t('offline.quips', { returnObjects: true }) as unknown;
        const n = Array.isArray(quips) ? quips.length : 1;
        return Math.floor(Math.random() * n);
    }, [report, i18n]);

    if (!report) return null;

    const rows = [
        { key: 'ants', value: report.antsGained, plus: true },
        { key: 'food', value: report.foodGained, plus: true },
        { key: 'materials', value: report.materialsGained, plus: true },
        { key: 'lost', value: report.eggsLost, plus: false },
    ] as const;

    return (
        <div className="modal-backdrop">
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="offline-title"
                data-testid="offline-modal"
            >
                <h2 id="offline-title">{t('offline.title')}</h2>
                <p>{t('offline.duration', { duration: formatDuration(report.elapsedMs, t) })}</p>
                {report.capped && <p className="warn">{t('offline.capped')}</p>}
                <dl className="stats">
                    {rows.map((r) => (
                        <div key={r.key}>
                            <dt>{t(`offline.${r.key}`)}</dt>
                            <dd>{r.plus ? t('common.plus', { value: fmt(r.value) }) : fmt(r.value)}</dd>
                        </div>
                    ))}
                </dl>
                {report.titlesGained.length > 0 && (
                    <div className="modal-titles">
                        <h3>{t('offline.titles')}</h3>
                        <ul>
                            {report.titlesGained.map((rank) => (
                                <li key={rank}>{t(getTitle(rank).i18nKey)}</li>
                            ))}
                        </ul>
                    </div>
                )}
                <blockquote className="quip">{t(`offline.quips.${quipIndex}`)}</blockquote>
                <button
                    type="button"
                    className="btn btn-buy"
                    data-testid="offline-close"
                    onClick={() => actions().dismissOfflineReport()}
                >
                    {t('offline.close')}
                </button>
            </div>
        </div>
    );
}
