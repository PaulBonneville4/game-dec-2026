/**
 * Save storage adapter. localStorage for now (cloud save later, same interface).
 * Every call is guarded: storage can throw (Safari private mode, quota, disabled).
 */
export const SAVE_KEY = 'ant-empire-save';

export interface SaveStorage {
    load(): string | null;
    write(data: string): boolean;
    clear(): void;
}

function getLocalStorage(): Storage | null {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}

export const localSaveStorage: SaveStorage = {
    load() {
        try {
            return getLocalStorage()?.getItem(SAVE_KEY) ?? null;
        } catch {
            return null;
        }
    },
    write(data) {
        try {
            const ls = getLocalStorage();
            if (!ls) return false;
            ls.setItem(SAVE_KEY, data);
            return true;
        } catch {
            return false;
        }
    },
    clear() {
        try {
            getLocalStorage()?.removeItem(SAVE_KEY);
        } catch {
            /* ignore */
        }
    },
};
