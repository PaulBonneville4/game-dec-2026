# 10 petits jeux

Prototypes jouables (HTML/JS sans dépendance), pour trouver l'idée du jeu du concours de décembre 2026.

En ligne : https://paulbonneville4.github.io/game-dec-2026/

Chaque jeu est un seul fichier `<dossier>/index.html`, sans build.

## Son sur iPhone

`commun/son-ios.js` (chargé par Beat, Dés et Constellation) : déblocage Web Audio au touchend/click (iOS ignore pointerdown), session « playback » pour passer outre le mode silencieux, pastille « Activer le son » si le contexte reste suspendu.

## Constellation v2

22 niveaux (difficulté croissante, validés au chargement : graphe connexe, 0 ou 2 sommets impairs, chemin eulérien).
Objectif affiché en une ligne : « N liens d'un seul trait · ★ sans retour · ★ en X s » — ★ révélée, +★ sans retour
(revenir sur le dernier lien ou lever le doigt), +★ sous le temps visé (`par`, calculé depuis le nombre de liens).
`?level=N&embed=1` pour le fil, messages `ready` / `end` (score, étoiles). Un niveau est un objet JSON ;
`encodeLevel` / `decodeLevel` le transforment en code court, jouable via `constellation/?l=<code>` (base du futur éditeur).
