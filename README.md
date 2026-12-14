# 10 petits jeux

Prototypes jouables (HTML/JS sans dépendance), pour trouver l'idée du jeu du concours de décembre 2026.

En ligne : https://paulbonneville4.github.io/game-dec-2026/

Chaque jeu est un seul fichier `<dossier>/index.html`, sans build.

## Son sur iPhone

`commun/son-ios.js` (chargé par Beat, Dés et Constellation) : déblocage Web Audio au touchend/click (iOS ignore pointerdown), session « playback » pour passer outre le mode silencieux, pastille « Activer le son » si le contexte reste suspendu.
