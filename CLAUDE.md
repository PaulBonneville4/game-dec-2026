# CLAUDE.md — Ant Empire Simulator (game-dec-2026)

Idle tycoon PWA mobile. Source de vérité du game design : la « bible » (note jeu-bible de Minimoi).

## Stack (versions FIGÉES, jamais de ^ ni ~)
vite 8.4.0 · react/react-dom 19.3.1 · typescript 6.0.3 · phaser 4.2.1 · break_infinity.js 2.2.0 ·
zustand 5.1.0 · i18next 27.2.10 · react-i18next 18.0.3 · vite-plugin-pwa 2.0.0 · vitest 4.1.12
(vitest 5 exige Node 22, le VPS est en Node 20).
Installer avec `NODE_ENV=development npm install --include=dev` (le VPS a NODE_ENV=production).

## Architecture
- `src/engine/` : moteur de simulation en TS PUR. Aucun import de React, Phaser, zustand ni du DOM,
  pas de Date.now()/Math.random() : le temps est passé en paramètre. API publique : `src/engine/index.ts`
  uniquement. Grands nombres : `num.ts` est le SEUL fichier qui importe break_infinity.js.
  Tests : `src/engine/__tests__/` (Vitest, env node).
- `src/store.ts` : store zustand vanilla (boucle 100 ms, sauvegarde, hors ligne, événements,
  `window.__ant` en dev ou `?debug=1`). React : `useGame(selector)`. Phaser : `gameStore.subscribe`
  + `onGameEvent`.
- `src/platform/` : adaptateurs (storage, plus tard ads, cloud).
- `src/ui/` : React (moitié basse, onglets, overlays).
- `src/game/` : Phaser (ColonyScene, mini-jeux). `EventBus` du template pour Phaser <-> React.

## Règles
- AUCUN texte en dur : tout passe par i18n (fr.json + en.json), y compris dans Phaser (i18next.t).
- Équilibrage UNIQUEMENT dans `src/engine/balance.ts`. Le test `milestones.test.ts` (bot glouton)
  vérifie les jalons : titre 2 en ~2 min, titre 6 en ~2 h. Le relancer après chaque retouche
  (`BOT_LOG=1 npx vitest run milestones` affiche les temps).
- Le moteur reste pur et immuable : chaque action renvoie un nouvel état (ou le même objet si impossible).
- Phaser 4, PAS Phaser 3 : pas de preFX/postFX ni de pipelines, utiliser les Filters. Paquet npm
  `phaser` (MIT) uniquement, jamais « Phaser AE ».
- Mobile d'abord : viewport de référence 390×844 (portrait), safe-area iOS ; vérifier aussi desktop.
- VPS à 11 Go partagés : builds avec `NODE_OPTIONS=--max-old-space-size=1024`, ne pas laisser de
  `vite dev` tourner, une seule instance Chromium headless à la fois.
- `npm test` et `npm run build` verts avant tout commit. Commit + push en fin de session.

## QA headless (`tools/qa.mjs`, sans dépendance)
`NODE_OPTIONS=--max-old-space-size=1024 npm run build && node --experimental-websocket tools/qa.mjs [dossier]`
(Node 20 : le drapeau est requis ; Node 22+ : inutile). Lance `vite preview` (port 4199, base /game-dec-2026/)
et le chromium du système via CDP, joue les scénarios a→l (chargement, tap, colonie pleine, curseurs,
nourrir/bâtir, titres, mode jury, hors ligne, sauvegarde, langue, PWA, WebGL) en mobile 390×844 et
desktop 1280×800, écrit captures + `results.json` (défaut /tmp/ant-qa), code de sortie ≠ 0 si un
scénario échoue. Tue chromium et le serveur en fin de script (vérifier : `pgrep -f "ant-qa-chrome|vite preview"`).
Captures de référence : `docs/captures/`.
