import { useState } from 'react';
import { useTranslation } from 'react-i18next';

const DISMISS_KEY = 'ant-empire.iosHintDismissed';

/** iPhone / iPad Safari, not installed on the home screen. */
function shouldShow(): boolean {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
    try {
        if (localStorage.getItem(DISMISS_KEY) === '1') return false;
    } catch {
        /* ignore */
    }
    const ua = navigator.userAgent;
    const iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (!iOS) return false;
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
    if (otherBrowser) return false;
    const standalone =
        (navigator as Navigator & { standalone?: boolean }).standalone === true ||
        window.matchMedia?.('(display-mode: standalone)').matches;
    return !standalone;
}

export function IosInstallHint() {
    const { t } = useTranslation();
    const [visible, setVisible] = useState(shouldShow);
    if (!visible) return null;

    const close = () => {
        setVisible(false);
        try {
            localStorage.setItem(DISMISS_KEY, '1');
        } catch {
            /* ignore */
        }
    };

    return (
        <div className="ios-hint" data-testid="ios-hint" role="note">
            <span>{t('ios.hint')}</span>
            <button type="button" className="ios-hint-close" aria-label={t('ios.close')} onClick={close}>
                {t('common.closeIcon')}
            </button>
        </div>
    );
}
