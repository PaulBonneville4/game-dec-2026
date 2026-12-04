/**
 * Tiny synthesized 8-bit sound effects (WebAudio oscillator, no file). The AudioContext is
 * created lazily on the first call or the first pointerup/touchend (see unlock), always from a
 * user gesture (iOS rule): call playPlop() from a tap handler only. No music here.
 */
type AudioCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let failed = false;

/** Global mute flag (the UI may toggle it). */
export let muted = false;

export function setMuted(value: boolean): void {
    muted = value;
}

function context(): AudioContext | null {
    if (ctx || failed) return ctx;
    try {
        const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
        const Ctor = w.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) {
            failed = true;
            return null;
        }
        ctx = new Ctor();
    } catch {
        failed = true;
    }
    return ctx;
}

/**
 * iOS WebKit only unlocks audio on touchend/click, while the plop fires on pointerdown: the
 * first plop would stay silent. On the first pointerup/touchend we create (or resume) the
 * context so later plops sound. Nothing is created before a user gesture.
 */
const UNLOCK_EVENTS = ['pointerup', 'touchend'] as const;

function unlock(): void {
    const ac = context();
    if (!ac) {
        removeUnlock();
        return;
    }
    if (ac.state === 'running') {
        removeUnlock();
        return;
    }
    ac.resume().then(
        () => {
            if (ac.state === 'running') removeUnlock();
        },
        () => {
            // Not unlocked by this gesture: keep listening for the next one.
        },
    );
}

function removeUnlock(): void {
    for (const type of UNLOCK_EVENTS) window.removeEventListener(type, unlock, true);
}

if (typeof window !== 'undefined') {
    for (const type of UNLOCK_EVENTS) window.addEventListener(type, unlock, { capture: true, passive: true });
}

/** Short square-wave "plop" (falling pitch), low volume. */
export function playPlop(): void {
    if (muted) return;
    const ac = context();
    if (!ac) return;
    try {
        if (ac.state === 'suspended') void ac.resume();
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(660 + Math.random() * 80, t);
        osc.frequency.exponentialRampToValueAtTime(180, t + 0.09);
        gain.gain.setValueAtTime(0.04, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
        osc.connect(gain).connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.11);
    } catch {
        // Audio is a nice-to-have: never break the tap.
    }
}
