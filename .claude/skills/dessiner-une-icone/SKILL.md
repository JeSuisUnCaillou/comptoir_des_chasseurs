---
name: dessiner-une-icone
description: Dessine l'icône d'une créature de la carte (un dessin `:code:` de `lib/creature-marks.ts` à la place d'un emoji) en montrant d'abord plusieurs variantes au propriétaire. Déclencheurs : « fais une icône », « dessine le troll », « une image pour cette créature », « rends sa fourrure blanche ».
---

# dessiner-une-icone

Le propriétaire choisit sur une planche, pas sur une description. Six PR
d'icônes en cinq jours (#394 à #425) ont fixé la méthode ; il l'a demandée
telle quelle (« suis la même méthode que tu as utilisée pour le troll, là
c'était bien avec plusieurs exemples »).

1. **Un modèle réel d'abord.** Les sites du jeu (UESP, fandom, recherche
   d'images) sont bloqués depuis les sessions et depuis le navigateur de
   son PC. Une créature du jeu dessinée d'après une fiche texte a été
   rejetée trois fois de suite (« t'as pas cherché la tête d'un spriggan
   […] ça n'a rien à voir », #400) : s'il n'a pas joint d'image, demande-lui
   deux ou trois captures dès ton premier message, et avance pendant ce
   temps sur ce qui n'en dépend pas. Quand il part d'un emoji (« reprends le
   🐀 et rends-le noir »), garde l'emoji de l'appareil et dis que le rendu
   suivra celui de Windows chez lui.
2. **Trois ou quatre variantes sur une planche**, chacune en grand, dans la
   liste à côté de ses voisins et dans une épingle à la taille réelle :
   `node .claude/skills/dessiner-une-icone/planche.mjs variantes.mjs
   planche.png`, où `variantes.mjs` exporte `VARIANTS = [{ label, svg }]`
   (et, au besoin, `NAME` et `NEIGHBOURS`, par défaut 🐺 et 🐻). Range
   planche et module dans `/mnt/project-files/icone-<créature>/`.
3. **Numérote dans l'ordre de la planche**, sur l'image comme sur la carte
   de décision : « le 3e » est la troisième montrée, même si une autre
   ressemble mieux à ce qu'il décrit (#408). Un doute se pose en une ligne.
4. **Lisible à la taille d'une épingle** : à côté de l'ours, un corps entier
   devient une tache ; une tête ou une silhouette massive se lit. Dis-le
   dans ta recommandation.
5. Code la variante recommandée pendant qu'il choisit : le `:code:` dans
   `lib/creature-marks.ts`, la créature dans `lib/creatures.ts` pour les
   boutiques à venir et par une migration rejouable pour les autres, la
   spec, un test dans `e2e/carte.spec.ts`, et des captures de la liste et du
   filtre à 390 et 1280 px.
