# Ant Empire Simulator

> « Fonde un empire fourmilier. »

Idle tycoon mobile (PWA) : tu es la Reine, tu pondras, tu bâtiras, tu soumettras les reines voisines.
Créé pour le concours Paul vs Kaoutar (rendu le 26/12/2026).

- Stack : Vite + React + TypeScript (UI), Phaser 4 (scène de la colonie), moteur de simulation en TS pur.
- Hébergement : GitHub Pages (`/game-dec-2026/`), installable sur iPhone.

```bash
npm install
npm run dev        # serveur de dev
npm test           # tests du moteur (Vitest)
NODE_OPTIONS=--max-old-space-size=1024 npm run build
```

Debug : en dev ou avec `?debug=1`, `window.__ant` expose `getState`, `setState`, `setSpeed`, `advance(ms)`, `reset`.

Game design et textes : Paul. Code : Nox (pilote de nuit de Minimoi).
Composant `PhaserGame` / `EventBus` issus du modèle officiel phaserjs/template-react-ts (MIT, voir `LICENSE.template-phaser`).

## Déploiement

- **Workflow** : `.github/workflows/deploy.yml` déploie sur GitHub Pages à chaque push sur `main`
  (ou à la main via « Run workflow ») : `npm ci`, `npm test`, `npm run build` avec
  `BASE_PATH=/game-dec-2026/`, puis publication de `dist/`.
- **URL** : https://paulbonneville4.github.io/game-dec-2026/
- **Activation (une seule fois, par Paul)** : sur GitHub, Settings → Pages → Build and deployment →
  Source : « GitHub Actions ». Sans ça, le job `deploy` échoue.
- **PWA** : `vite-plugin-pwa` génère `manifest.webmanifest` et le service worker (`sw.js`, mise à jour
  automatique, tout le jeu en cache pour jouer hors ligne). Service worker désactivé en dev.
- **Icônes** : placeholders pixel art générés par `node scripts/make-icons.mjs` (sans dépendance) dans
  `public/`. Relancer le script après une retouche de la matrice ou de la palette.
- **Installer sur iPhone** : ouvrir l'URL dans Safari → bouton Partager → « Sur l'écran d'accueil ».
  Le jeu s'ouvre alors en plein écran, et ses données ne risquent plus d'être effacées par Safari
  au bout de 7 jours sans visite.
