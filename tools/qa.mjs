// QA headless sans dépendance : sert dist/ avec `vite preview`, pilote le chromium du système
// via CDP (WebSocket natif de Node), joue les scénarios a→l en mobile 390×844 et desktop 1280×800.
// Usage : npm run build && node --experimental-websocket tools/qa.mjs [dossier-captures]
// (Node 22+ : --experimental-websocket inutile). Captures par défaut dans /tmp/ant-qa.
// Une seule instance de chromium ; chromium et le serveur sont tués en fin de script.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] || '/tmp/ant-qa';
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.QA_PORT || 4199);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9339);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const BASE = `${ORIGIN}/game-dec-2026/`;
const URL_DEBUG = `${BASE}?debug=1&renderer=canvas`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const procs = [];
function cleanup() {
    for (const p of procs) {
        try {
            process.kill(-p.pid, 'SIGTERM');
        } catch {
            try { p.kill('SIGTERM'); } catch { /* déjà mort */ }
        }
    }
}
process.on('exit', cleanup);
process.on('SIGINT', () => process.exit(130));

// --- Serveur ---------------------------------------------------------------------
// Toute erreur non rattrapée passe par process.exit -> cleanup (chromium et serveur tués).
process.on('uncaughtException', (e) => { console.error(e); process.exit(2); });
process.on('unhandledRejection', (e) => { console.error(e); process.exit(2); });
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: join(import.meta.dirname, '..'),
    // vite preview applique le base de la commande « serve » ('/') : on force celui de Pages.
    env: { ...process.env, BASE_PATH: '/game-dec-2026/' },
    stdio: 'ignore',
    detached: true,
});
procs.push(server);
for (let i = 0; i < 60; i++) {
    await sleep(250);
    try {
        if ((await fetch(BASE)).ok) break;
    } catch { /* pas prêt */ }
}

// --- Chromium + CDP ----------------------------------------------------------------
const chrome = spawn('chromium', [
    '--headless=new', '--no-sandbox', '--lang=fr-FR', '--accept-lang=fr-FR,fr', '--hide-scrollbars', '--mute-audio',
    '--enable-unsafe-swiftshader', '--use-angle=swiftshader',
    `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=/tmp/ant-qa-chrome-${Date.now()}`, 'about:blank',
], { stdio: 'ignore', detached: true });
procs.push(chrome);
let target;
for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
        target = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === 'page');
    } catch { /* pas prêt */ }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0;
const pending = new Map();
const listeners = [];
ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) listeners.forEach((l) => l(msg));
});
const send = (method, params = {}) =>
    new Promise((res, rej) => {
        const i = ++seq;
        pending.set(i, { res, rej });
        ws.send(JSON.stringify({ id: i, method, params }));
    });
const waitEvent = (method, timeout = 30000) =>
    new Promise((res) => {
        const t = setTimeout(res, timeout);
        listeners.push((m) => m.method === method && (clearTimeout(t), res(m)));
    });

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setLocaleOverride', { locale: 'fr-FR' }).catch(() => {});
let errors = [];
let warnings = [];
listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown')
        errors.push('exception: ' + (m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text || '').split('\n')[0]);
    if (m.method === 'Runtime.consoleAPICalled') {
        const text = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        if (m.params.type === 'error') errors.push('console: ' + text.slice(0, 200));
        if (m.params.type === 'warning') warnings.push(text.slice(0, 200));
    }
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || ''))
        errors.push('log: ' + m.params.entry.text.slice(0, 200));
});

const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
};
const sel = (id) => `document.querySelector('[data-testid="${id}"]')`;
const exists = (id) => ev(`!!${sel(id)}`);
const text = (id) => ev(`${sel(id)}?.textContent ?? null`);
const st = (expr) => ev(`(() => { const s = window.__ant.getState(); return ${expr}; })()`);
const rect = (id) => ev(`(() => { const r = ${sel(id)}?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null })()`);

let vp;
async function tapAt(x, y) {
    if (vp.mobile) {
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    }
}
async function tap(id) {
    await ev(`${sel(id)}?.scrollIntoView({ block: 'center' })`);
    const r = await rect(id);
    if (!r) throw new Error('élément absent : ' + id);
    await tapAt(r.x + r.w / 2, r.y + r.h / 2);
}
async function shot(name) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `${name}-${vp.name}.png`), Buffer.from(data, 'base64'));
}
async function load(url = URL_DEBUG) {
    const loaded = waitEvent('Page.loadEventFired', 60000);
    await send('Page.navigate', { url });
    await loaded;
    for (let i = 0; i < 50; i++) {
        if (await ev('!!(window.__antScene && window.__antScene.ready)').catch(() => false)) break;
        await sleep(200);
    }
    await sleep(500);
}
async function reload() {
    const loaded = waitEvent('Page.loadEventFired', 60000);
    await send('Page.reload', { ignoreCache: false });
    await loaded;
    for (let i = 0; i < 50; i++) {
        if (await ev('!!(window.__antScene && window.__antScene.ready)').catch(() => false)) break;
        await sleep(200);
    }
    await sleep(500);
}
async function freshStart() {
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    await send('Storage.clearDataForOrigin', { origin: ORIGIN, storageTypes: 'local_storage' });
    await load();
}
/** Bloque les sauvegardes du store (pour écrire localStorage à la main avant un rechargement). */
const blockSaves = () => ev(`window.__ant.store.setState({ save: () => {} })`);
/** Crée un Num (Decimal break_infinity) à partir d'un nombre, côté page. */
const N = (n) => `new (window.__ant.getState().ants.constructor)(${n})`;
const setNums = (obj) =>
    ev(`window.__ant.setState({ ${Object.entries(obj).map(([k, v]) => (typeof v === 'number' && ['ants', 'food', 'materials', 'power', 'lostEggs', 'totalAnts'].includes(k) ? `${k}: ${N(v)}` : `${k}: ${JSON.stringify(v)}`)).join(', ')} })`);
const tab = async (id) => {
    await tap(`tab-${id}`);
    await sleep(400);
};

const results = {};
function record(key, ok, note = '') {
    (results[key] ||= {})[vp.name] = { ok, note };
    console.log(`${ok ? 'OK ' : 'KO '} [${vp.name}] ${key}${note ? ' : ' + note : ''}`);
}
async function scenario(key, fn) {
    try {
        const r = await fn();
        record(key, r === true || r?.ok === true, typeof r === 'object' ? r.note : '');
    } catch (e) {
        record(key, false, 'erreur : ' + e.message.slice(0, 200));
    }
}

const VIEWPORTS = [
    { name: 'mobile', width: 390, height: 844, mobile: true, dpr: 3 },
    { name: 'desktop', width: 1280, height: 800, mobile: false, dpr: 1 },
];

for (vp of VIEWPORTS) {
    await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: vp.dpr, mobile: vp.mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: vp.mobile, maxTouchPoints: 5 });
    errors = [];
    warnings = [];
    await freshStart();

    await scenario('a-chargement', async () => {
        const info = await ev(`(() => {
            const c = document.querySelector('canvas'); const r = c?.getBoundingClientRect();
            const panel = document.querySelector('.panel')?.getBoundingClientRect();
            let nonEmpty = false;
            try { const ctx = c.getContext('2d'); const d = ctx.getImageData(0, 0, c.width, c.height).data;
                  const first = d.slice(0, 4).join(); for (let i = 0; i < d.length; i += 4 * 97) if (d.slice(i, i + 4).join() !== first) { nonEmpty = true; break; } } catch (e) { nonEmpty = 'n/a' }
            const tabs = [...document.querySelectorAll('[data-testid^="tab-"]')].map((t) => { const b = t.getBoundingClientRect(); return { ok: b.width > 0 && b.right <= innerWidth + 1 && t.scrollWidth <= t.clientWidth + 1 } });
            return { canvas: r && { top: r.top, bottom: r.bottom, w: r.width, h: r.height }, nonEmpty, panelTop: panel?.top,
                     sw: document.documentElement.scrollWidth, vw: innerWidth, vh: innerHeight, tabs: tabs.length, tabsOk: tabs.every((t) => t.ok), ready: !!window.__antScene?.ready, ants: window.__antScene?.antCount() } })()`);
        const canvasTop = info.canvas && info.canvas.w > 0 && info.canvas.h > 0 && info.canvas.top < info.vh / 2;
        const ok = errors.length === 0 && info.ready && canvasTop && info.nonEmpty !== false && info.panelTop > info.vh / 3 && info.sw <= info.vw && info.tabs === 5 && info.tabsOk;
        return { ok, note: `canvas ${Math.round(info.canvas?.w)}×${Math.round(info.canvas?.h)} top ${Math.round(info.canvas?.top)}, panneau à ${Math.round(info.panelTop)}, scrollW ${info.sw}/${info.vw}, onglets ${info.tabs} ok=${info.tabsOk}, fourmis dessinées ${info.ants}${errors.length ? ', erreurs: ' + errors.join(' | ') : ''}` };
    });
    await shot('01-ecran-principal');

    await scenario('b-tap', async () => {
        const before = await st('({ a: s.ants.toNumber(), t: s.playTimeMs })');
        for (let i = 0; i < 5; i++) await tap('tap-button');
        const after = await st('({ a: s.ants.toNumber(), t: s.playTimeMs })');
        const auto = (0.5 * (after.t - before.t)) / 1000;
        const btn = after.a - before.a - auto;
        await sleep(400);
        // Tap sur la reine : centre logique (97, 85) dans une scène 195×190 en FIT.
        const c = await ev(`(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()`);
        const b2 = await st('({ a: s.ants.toNumber(), t: s.playTimeMs })');
        await tapAt(c.x + (97 / 195) * c.w, c.y + (85 / 190) * c.h);
        await sleep(150);
        const a2 = await st('({ a: s.ants.toNumber(), t: s.playTimeMs })');
        const queen = a2.a - b2.a - (0.5 * (a2.t - b2.t)) / 1000;
        await sleep(300);
        const ui = await text('ants-count');
        const ok = Math.abs(btn - 5) < 0.05 && Math.abs(queen - 1) < 0.05;
        return { ok, note: `bouton +${btn.toFixed(2)} (attendu 5), reine +${queen.toFixed(2)} (attendu 1), affiché ${ui}` };
    });

    await scenario('c-colonie-pleine', async () => {
        await setNums({ ants: 42, colonies: 1 }); // capacité titre 1 : 42 par colonie
        await ev('window.__ant.advance(1000)');
        await sleep(400);
        const warn = await exists('full-warning');
        const lost0 = await st('s.lostEggs.toNumber()');
        for (let i = 0; i < 3; i++) await tap('tap-button');
        const s1 = await st('({ lost: s.lostEggs.toNumber(), ants: s.ants.toNumber() })');
        await ev('window.__ant.advance(60000)');
        const ants = await st('s.ants.toNumber()');
        await tab('colonies');
        const full2 = await exists('colony-full');
        const lostUi = await text('lost-eggs');
        await shot('03-onglet-colonies-plein');
        await tab('queen');
        const ok = warn && full2 && s1.lost >= lost0 + 3 && ants <= 42 + 1e-9;
        return { ok, note: `message plein ${warn}/${full2}, œufs perdus ${lost0}→${s1.lost} (UI ${lostUi}), fourmis ${ants} ≤ 42` };
    });

    await scenario('d-curseurs', async () => {
        await tab('workers');
        const pcts = async () => Promise.all(['foragers', 'builders', 'soldiers'].map(async (r) => parseInt((await text('pct-' + r)).replace(/\D/g, ''), 10)));
        const food0 = await ev(`document.querySelector('.res-food .res-rate').textContent`);
        const p0 = await pcts();
        const r = await rect('slider-foragers');
        await tapAt(r.x + r.w * 0.85, r.y + r.h / 2);
        await sleep(600);
        const p1 = await pcts();
        const food1 = await ev(`document.querySelector('.res-food .res-rate').textContent`);
        await tapAt(r.x + r.w * 0.2, r.y + r.h / 2);
        await sleep(600);
        const p2 = await pcts();
        await shot('04-onglet-ouvrieres');
        const sum = (p) => p.reduce((a, b) => a + b, 0);
        const ok = [p0, p1, p2].every((p) => sum(p) === 100) && p1[0] !== p0[0] && food1 !== food0;
        return { ok, note: `% ${p0.join('/')} → ${p1.join('/')} → ${p2.join('/')}, nourriture ${food0} → ${food1}` };
    });

    await scenario('e-nourrir-batir', async () => {
        await tab('queen');
        await setNums({ food: 1000, materials: 0 });
        await sleep(400);
        const lvl0 = await st('s.queenLevel');
        const f0 = await st('s.food.toNumber()');
        await tap('feed-button');
        await sleep(400);
        const lvl1 = await st('s.queenLevel');
        const f1 = await st('s.food.toNumber()');
        await setNums({ food: 0 });
        await sleep(500);
        const feedDisabled = await ev(`${sel('feed-button')}.disabled`);
        await shot('02-onglet-reine');
        await tab('colonies');
        await setNums({ materials: 1e6, ants: 10 });
        await sleep(400);
        const c0 = await st('s.colonies');
        await tap('build-button');
        await sleep(400);
        const c1 = await st('s.colonies');
        const capTxt = await ev(`document.querySelector('.topbar-ants .muted').textContent`);
        await tap('build-button');
        await sleep(400);
        await tap('build-button');
        await sleep(500);
        const c3 = await st('s.colonies');
        const buildDisabled = await ev(`${sel('build-button')}.disabled`);
        const ok = lvl1 === lvl0 + 1 && f1 < f0 && feedDisabled && c1 === c0 + 1 && c3 === 3 && buildDisabled;
        return { ok, note: `niveau ${lvl0}→${lvl1}, nourriture ${f0}→${f1.toFixed(1)}, nourrir désactivé à 0: ${feedDisabled}, colonies ${c0}→${c1} (${capTxt.trim()}) → ${c3}, bâtir bloqué au max: ${buildDisabled}` };
    });

    await scenario('f-titres', async () => {
        await tab('vassals');
        const noSlot = (await exists('vassal-no-slot')) && (await st('s.title')) === 1;
        const t0 = await text('queen-title');
        await setNums({ ants: 120, colonies: 3, food: 0 });
        await ev('window.__ant.advance(200)');
        await sleep(500);
        const t1 = await text('queen-title');
        const title = await st('s.title');
        const bubble = await exists('queen-bubble');
        const bubbleTxt = bubble ? await text('queen-bubble') : '';
        await shot('07-bulle-nouveau-titre');
        await setNums({ food: 1e5 });
        await sleep(400);
        await tap('buy-vassal-button');
        await sleep(400);
        const vassals = await st('s.vassals.length');
        await shot('05-onglet-infeodees');
        // Au titre 2, une inféodée de titre 1 est au plafond : libellé « plafond », pas de bouton.
        const upBtn = await ev(`!!document.querySelector('[data-testid^="upgrade-vassal-"]')`);
        const upDisabled = !upBtn && (await ev(`!!document.querySelector('.vassal-capped')`));
        // Titre 6, puis au-delà : bloqué à 6.
        await setNums({ ants: 2e6, colonies: 12 });
        await ev('window.__ant.setSpeed(100)');
        await ev('window.__ant.advance(1000)');
        await setNums({ ants: 1e12, food: 1e12 });
        await ev('window.__ant.advance(5000)');
        await sleep(1500);
        const tMax = await st('s.title');
        await ev('window.__ant.setSpeed(1)');
        const ok = noSlot && t1 !== t0 && title === 2 && bubble && vassals === 1 && upDisabled === true && tMax === 6;
        return { ok, note: `titre 1 sans emplacement: ${noSlot}; « ${t0} » → « ${t1} » (titre ${title}); bulle: ${bubble} « ${bubbleTxt.slice(0, 60)} »; inféodées achetées ${vassals}; amélioration bloquée (titre 1 = principal−1): ${upDisabled}; titre max ${tMax}` };
    });

    // État avancé pour la capture : titre 6, inféodées, beaucoup de fourmis.
    await setNums({ food: 1e9 });
    for (let i = 0; i < 4; i++) await ev(`window.__ant.store.getState().buyVassal()`);
    await ev(`(() => { const s = window.__ant.store.getState(); for (const v of s.game.vassals) for (let k = 0; k < 4; k++) window.__ant.store.getState().upgradeVassal(v.id) })()`);
    await setNums({ ants: 3e6, colonies: 12 });
    await ev('window.__ant.advance(2000)');
    await tab('vassals');
    await sleep(1500);
    await shot('10-etat-avance-titre6');

    await scenario('g-jury', async () => {
        await ev('window.__ant.setSpeed(1)');
        await sleep(300);
        const before = await exists('jury-panel');
        for (let i = 0; i < 7; i++) {
            await tap('queen-title');
            await sleep(60);
        }
        await sleep(300);
        const panel = await exists('jury-panel');
        await tap('jury-x100');
        await sleep(400);
        const badge = await exists('speed-badge');
        const t0 = await st('s.playTimeMs');
        await sleep(1000);
        const t1 = await st('s.playTimeMs');
        await shot('08-panneau-jury');
        await tap('jury-x1');
        await sleep(200);
        await tap('jury-close');
        await sleep(200);
        const gone = !(await exists('jury-panel'));
        const ok = !before && panel && badge && t1 - t0 > 30000 && gone;
        return { ok, note: `invisible avant: ${!before}, visible après 7 taps: ${panel}, badge: ${badge}, temps simulé en 1 s réelle: ${Math.round((t1 - t0) / 1000)} s, fermeture: ${gone}` };
    });

    await scenario('h-hors-ligne', async () => {
        await freshStart();
        const notes = [];
        let ok = true;
        for (const hours of [2, 20]) {
            await ev('window.__ant.store.getState().save()');
            const ants0 = await st('s.food.toNumber()');
            await blockSaves();
            await ev(`(() => { const k = 'ant-empire-save'; const o = JSON.parse(localStorage.getItem(k)); o.lastSavedAt = Date.now() - ${hours} * 3600e3; localStorage.setItem(k, JSON.stringify(o)); })()`);
            await reload();
            const modal = await exists('offline-modal');
            const mtext = modal ? await text('offline-modal') : '';
            const capped = /8\s*h/.test(mtext);
            const ants1 = await st('s.food.toNumber()');
            if (hours === 20) await shot('09-modale-hors-ligne');
            if (modal) await tap('offline-close');
            await sleep(300);
            const closed = !(await exists('offline-modal'));
            await reload();
            const again = await exists('offline-modal');
            const ants2 = await st('s.food.toNumber()');
            const good = modal && ants1 > ants0 && closed && !again && ants2 < ants1 * 1.01 + 5 && (hours === 20 ? capped : !capped);
            ok &&= good;
            notes.push(`${hours} h: modale ${modal}, nourriture ${ants0.toFixed(0)}→${ants1.toFixed(0)}, plafond 8 h mentionné ${capped}, fermée ${closed}, 2e crédit ${again || ants2 >= ants1 * 1.01 + 5}`);
        }
        return { ok, note: notes.join(' ; ') };
    });

    await scenario('i-sauvegarde', async () => {
        await freshStart();
        await setNums({ food: 1234, colonies: 2, queenLevel: 7 });
        await ev('window.__ant.store.getState().save()');
        await reload();
        const s1 = await st('({ c: s.colonies, q: s.queenLevel, f: s.food.toNumber() })');
        const survived = s1.c === 2 && s1.q === 7 && s1.f >= 1234;
        await tab('settings');
        await tap('export-button');
        await sleep(300);
        const code = await ev(`${sel('export-code')}.value`);
        await tap('reset-button');
        await sleep(200);
        await tap('reset-confirm');
        await sleep(400);
        const sReset = await st('({ c: s.colonies, q: s.queenLevel })');
        const setTA = (v) => ev(`(() => { const ta = ${sel('import-code')}; const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(ta, ${JSON.stringify(v)}); ta.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await setTA(code);
        await sleep(200);
        await tap('import-button');
        await sleep(400);
        const sImp = await st('({ c: s.colonies, q: s.queenLevel })');
        await setTA('pas-un-code-valide!!');
        await sleep(200);
        await tap('import-button');
        await sleep(400);
        const status = await ev(`document.querySelector('[role=status]')?.textContent ?? ''`);
        const sBad = await st('({ c: s.colonies, q: s.queenLevel })');
        await shot('06-onglet-reglages');
        const ok = survived && sReset.c === 1 && sReset.q === 1 && sImp.c === 2 && sImp.q === 7 && sBad.c === 2 && sBad.q === 7 && errors.length === 0;
        return { ok, note: `rechargement ${JSON.stringify(s1)}; reset ${JSON.stringify(sReset)}; import ${JSON.stringify(sImp)}; code invalide « ${status} » → état ${JSON.stringify(sBad)}` };
    });

    await scenario('j-langue', async () => {
        await tab('settings');
        await tap('lang-en');
        await sleep(400);
        const en = await text('queen-title');
        const tabQ = await text('tab-queen');
        await reload();
        const enAfter = await text('queen-title');
        const tabAfter = await text('tab-vassals');
        await shot('11-anglais');
        await tab('settings');
        await tap('lang-fr');
        await sleep(400);
        const fr = await text('queen-title');
        const ok = /queen/i.test(en) && /queen/i.test(tabQ) && /queen/i.test(enAfter) && !/inféod/i.test(tabAfter) && /reine/i.test(fr);
        return { ok, note: `EN « ${en} » / onglet « ${tabQ} », après rechargement « ${enAfter} » / « ${tabAfter} », retour FR « ${fr} »` };
    });

    await scenario('k-pwa', async () => {
        const r = await ev(`(async () => {
            const link = document.querySelector('link[rel=manifest]')?.href;
            const m = await (await fetch(link)).json();
            const icons = await Promise.all(m.icons.map(async (i) => [i.sizes, (await fetch(new URL(i.src, link))).status]));
            const apple = await fetch(document.querySelector('link[rel=apple-touch-icon]').href).then((x) => x.status);
            const reg = await Promise.race([navigator.serviceWorker.ready.then((x) => !!x.active), new Promise((r) => setTimeout(() => r(false), 8000))]);
            const viewport = document.querySelector('meta[name=viewport]').content;
            return { display: m.display, icons, apple, reg, viewport };
        })()`);
        const sizes = r.icons.filter(([, s]) => s === 200).map(([z]) => z);
        const ok = r.display === 'standalone' && sizes.includes('192x192') && sizes.includes('512x512') && r.apple === 200 && r.reg && /viewport-fit=cover/.test(r.viewport);
        return { ok, note: `display ${r.display}, icônes ${JSON.stringify(r.icons)}, apple-touch-icon ${r.apple}, SW actif ${r.reg}` };
    });

    await scenario('l-webgl', async () => {
        errors = [];
        warnings = [];
        await load(`${BASE}?debug=1`);
        const info = await ev(`(() => ({ ready: !!window.__antScene?.ready, ctx: (() => { const c = document.querySelector('canvas'); return c ? (c.getContext('webgl2') || c.getContext('webgl') ? 'webgl' : 'canvas') : 'aucun' })() }))()`);
        const fallback = warnings.some((w) => /falling back to Canvas/.test(w));
        await shot('12-webgl');
        const ok = info.ready && errors.length === 0;
        return { ok, note: `scène prête ${info.ready}, rendu ${info.ctx}${fallback ? ' (repli Canvas)' : ''}${errors.length ? ', erreurs: ' + errors.join(' | ') : ''}` };
    });

    if (errors.length) console.log(`[${vp.name}] erreurs console restantes :`, errors);
}

writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
const failed = Object.values(results).some((r) => Object.values(r).some((x) => !x.ok));
ws.close();
cleanup();
process.exit(failed ? 1 : 0);
