import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { setLanguage, useLocale, LOCALES } from '../../i18n';
import { actions } from '../useGameThrottled';

type ImportStatus = 'idle' | 'ok' | 'error';

export function SettingsTab() {
    const { t } = useTranslation();
    const locale = useLocale();
    const [exported, setExported] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [importText, setImportText] = useState('');
    const [importStatus, setImportStatus] = useState<ImportStatus>('idle');
    const [confirmReset, setConfirmReset] = useState(false);

    const onExport = () => {
        setExported(actions().exportSave());
        setCopied(false);
    };

    const onCopy = async () => {
        if (!exported) return;
        try {
            await navigator.clipboard.writeText(exported);
            setCopied(true);
        } catch {
            setCopied(false);
        }
    };

    const onImport = () => {
        const ok = actions().importSave(importText.trim());
        setImportStatus(ok ? 'ok' : 'error');
        if (ok) setImportText('');
    };

    return (
        <div className="tab-body">
            <section className="settings-section">
                <h2>{t('settings.language')}</h2>
                <div className="seg">
                    {LOCALES.map((l) => (
                        <button
                            key={l}
                            type="button"
                            className={`btn btn-seg${locale === l ? ' is-active' : ''}`}
                            aria-pressed={locale === l}
                            data-testid={`lang-${l}`}
                            onClick={() => setLanguage(l)}
                        >
                            {t(l === 'fr' ? 'settings.langFr' : 'settings.langEn')}
                        </button>
                    ))}
                </div>
            </section>

            <section className="settings-section">
                <h2>{t('settings.save')}</h2>
                <button type="button" className="btn" data-testid="export-button" onClick={onExport}>
                    {t('settings.export')}
                </button>
                {exported && (
                    <>
                        <p className="note small">{t('settings.exportHint')}</p>
                        <textarea
                            className="code"
                            readOnly
                            value={exported}
                            data-testid="export-code"
                            onFocus={(e) => e.currentTarget.select()}
                        />
                        <button type="button" className="btn btn-small" onClick={onCopy}>
                            {copied ? t('settings.copied') : t('settings.copy')}
                        </button>
                    </>
                )}
                <textarea
                    className="code"
                    value={importText}
                    placeholder={t('settings.importPlaceholder')}
                    data-testid="import-code"
                    onChange={(e) => {
                        setImportText(e.target.value);
                        setImportStatus('idle');
                    }}
                />
                <button
                    type="button"
                    className="btn"
                    data-testid="import-button"
                    disabled={importText.trim() === ''}
                    onClick={onImport}
                >
                    {t('settings.import')}
                </button>
                {importStatus !== 'idle' && (
                    <p className={importStatus === 'ok' ? 'note' : 'warn'} role="status">
                        {t(importStatus === 'ok' ? 'settings.importOk' : 'settings.importError')}
                    </p>
                )}
            </section>

            <section className="settings-section">
                {!confirmReset ? (
                    <button
                        type="button"
                        className="btn btn-danger"
                        data-testid="reset-button"
                        onClick={() => setConfirmReset(true)}
                    >
                        {t('settings.reset')}
                    </button>
                ) : (
                    <div className="confirm">
                        <p className="warn">{t('settings.resetConfirm')}</p>
                        <div className="seg">
                            <button
                                type="button"
                                className="btn btn-danger"
                                data-testid="reset-confirm"
                                onClick={() => {
                                    actions().reset();
                                    setConfirmReset(false);
                                    setExported(null);
                                }}
                            >
                                {t('settings.resetYes')}
                            </button>
                            <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                                {t('settings.resetNo')}
                            </button>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
