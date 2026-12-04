/**
 * i18next setup (FR / EN). Resources are bundled (no backend), init is synchronous.
 * Language: localStorage choice, else browser language, fallback FR.
 */
import i18next from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import type { Locale } from '../engine';
import fr from './fr.json';
import en from './en.json';

export const LANG_STORAGE_KEY = 'ant-empire.lang';
export const LOCALES: readonly Locale[] = ['fr', 'en'];

function isLocale(x: unknown): x is Locale {
    return x === 'fr' || x === 'en';
}

function readStoredLang(): Locale | null {
    try {
        const v = localStorage.getItem(LANG_STORAGE_KEY);
        return isLocale(v) ? v : null;
    } catch {
        return null;
    }
}

export function detectLanguage(): Locale {
    const stored = readStoredLang();
    if (stored) return stored;
    const langs = typeof navigator !== 'undefined' ? (navigator.languages ?? [navigator.language]) : [];
    for (const l of langs) {
        const base = (l ?? '').slice(0, 2).toLowerCase();
        if (isLocale(base)) return base;
    }
    return 'fr';
}

let initialised = false;

export function initI18n(): typeof i18next {
    if (initialised) return i18next;
    initialised = true;
    const lng = detectLanguage();
    void i18next.use(initReactI18next).init({
        resources: { fr: { translation: fr }, en: { translation: en } },
        lng,
        fallbackLng: 'fr',
        supportedLngs: ['fr', 'en'],
        interpolation: { escapeValue: false },
        initAsync: false,
        returnNull: false,
    });
    setHtmlLang(lng);
    return i18next;
}

function setHtmlLang(lng: Locale): void {
    if (typeof document !== 'undefined') document.documentElement.lang = lng;
}

export function setLanguage(lng: Locale): void {
    try {
        localStorage.setItem(LANG_STORAGE_KEY, lng);
    } catch {
        /* private mode: not persisted */
    }
    void i18next.changeLanguage(lng);
    setHtmlLang(lng);
}

/** Current locale for formatNumber (re-renders on language change). */
export function useLocale(): Locale {
    const { i18n } = useTranslation();
    const l = (i18n.resolvedLanguage ?? i18n.language ?? 'fr').slice(0, 2);
    return isLocale(l) ? l : 'fr';
}
