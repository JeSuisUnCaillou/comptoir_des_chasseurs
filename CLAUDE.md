# Travailler sur le Comptoir des chasseurs

Une app web de gestion de boutiques d'un serveur de jeu de rôle : tarifs,
inventaire, ventes et rachats, registre. Chaque boutique vit sous
`/<boutique>/…` ; la première est le comptoir des chasseurs de Vendeaume
(`/le-comptoir-des-chasseurs`), avec une dizaine de gérants et d'employés.
Next.js (App Router, Server Actions) sur Vercel, Postgres chez Supabase via
Drizzle ORM. **Tout doit rester gratuit** : offre Hobby de Vercel, offre
gratuite de Supabase. Une dépendance, un service ou une option payante se
propose au propriétaire, ne s'ajoute pas.

## À lire d'abord

- [README.md](README.md) : la stack, lancer en local, la base, les tests, le
  déploiement.
- [docs/comportement.md](docs/comportement.md) : ce que fait l'app, page par
  page, et les rôles. C'est la spécification : un comportement qu'il décrit
  est un comportement à garder.
- `lib/db/schema.ts` : le modèle de données, source des migrations.
- [Issue #1](https://github.com/JeSuisUnCaillou/comptoir_des_chasseurs/issues/1)
  : le plan et l'ordre des chantiers.

## Un fait, une place

Chaque information a un fichier propriétaire ; les autres y renvoient. Quand
quelque chose change, on met à jour son propriétaire, et lui seul.

| Sujet | Propriétaire |
| --- | --- |
| Ce que fait l'app : pages, règles métier, rôles | `docs/comportement.md` |
| Stack, lancer, tester, déployer | `README.md` |
| Modèle de données | `lib/db/schema.ts`, migrations dans `drizzle/` |
| Où vit le code, couches et sens des imports | `docs/architecture.md`, vérifié par `npm run lint` |
| Tâches, bugs, idées, leur ordre | [issues GitHub](https://github.com/JeSuisUnCaillou/comptoir_des_chasseurs/issues) |
| Règles pour travailler ici | ce fichier et `.claude/` ; la mémoire d'équipe y renvoie |

Un changement qui modifie un comportement, le schéma ou une convention met à
jour le document propriétaire dans le même commit ; un document en désaccord
avec le code est un bug. La mémoire d'équipe ne
porte aucune règle que le dépôt ne porte pas ; s'ils divergent, le dépôt
gagne.

## Langue

Le propriétaire, Caillou, écrit en français. Sont en français : l'interface,
le README et les docs, ce fichier et les skills, les messages de commit, les
pull requests, les issues et les réponses. Le code (noms, commentaires) est en
anglais.

Un texte de l'interface est court : une ligne, l'action nommée par son verbe
(« Déverrouiller la carte », pas « La carte est verrouillée · Modifier »),
sans phrase qui explique. L'app tutoie ou reste impersonnelle. Il a raccourci
lui-même deux textes en un jour (« trop claudotique », #345, #362).
Une page dit son titre une fois : pas de phrase sous le titre, pas de
surtitre ni de second titre qui le répète au-dessus de la liste ; une
section garde un seul titre. Seul un formulaire (Mouvement de stock,
Modifier une écriture…) garde une ligne sous son titre, pour une règle
qu'il applique (« trop d'overhead, c'est répété », 2026-12-16).

Une liste de choix longue se cherche en tapant, dans un formulaire comme
dans un filtre, avec `Combobox` (`docs/architecture.md`, « Un choix dans une
liste longue ») : il l'a redemandé cinq fois, la dernière agacé (« Il faut
que tu arrêtes de faire cet oubli », 2026-12-03, filtre « Points montrés »).
Le balayage des largeurs (`e2e/telephone.spec.ts`) refuse un `<select>` ou
une liste de cases de plus de dix choix sur les pages qu'il ouvre ; une liste
qui n'apparaît qu'au clic lui échappe.

## Suivre le travail dans les issues

Avant de commencer un travail, trouve son issue ou ouvres-en une qui dit quoi
et pourquoi. La pull request y renvoie par `Closes #n` dans sa description
pour que le merge la ferme ; une PR qui n'en fait qu'une partie dit `Refs #n`
et laisse l'issue ouverte. Après le merge d'une PR qui dit `Closes #n`,
vérifie que l'issue est bien fermée et, sinon, ferme-la avec un commentaire
qui renvoie à la PR : le propriétaire ne veut pas d'issues réglées qui
traînent (2026-11-11). Ce qu'on découvre en route sans le faire part dans une
nouvelle issue, pas dans un commentaire TODO. Pèse le gain contre le coût :
c'est une petite app pour une dizaine de joueurs.

Un gros chantier se découpe avant le code : une issue par petite
fonctionnalité, une PR chacune, livrées une à une (« Essaie pas de faire
tout d'un coup », 2026-12-10, plan tout-en-un refusé).

Une issue ouverte en route n'est pas rangée pour toujours : le propriétaire
veut qu'elle soit traitée, et souvent par un autre fil que celui qui l'a
ouverte (2026-11-17). Un fil qui ouvre des issues (revue, recherche UX,
revue en boucle) finit en les envoyant au coordinateur du projet
(`message_coordinator`) : pour chacune, sa taille et si elle attend une
décision du propriétaire. Le coordinateur lance un fil pour celles qui sont
claires, une par fil ou regroupées par sujet, et met les décisions dans une
seule question au propriétaire.

## Tests de bout en bout

L'app est couverte par des tests Playwright dans `e2e/`, lancés contre un
build de production sur un Postgres jetable. **Jamais contre la prod** : le
propriétaire l'a refusé. Ils tournent sur chaque pull request
(`.github/workflows/ci.yml`, check « Build et tests e2e »).

En local, il faut un Postgres et les variables de `.env.example`
(`DATABASE_URL`, `AUTH_SECRET`) ; dans une session cloud, le Postgres du
système suffit, une fois démarré et doté d'un mot de passe et d'une base :

```sh
service postgresql start
su postgres -c "psql -c \"alter user postgres password 'postgres'\""
su postgres -c "psql -c 'create database comptoir_test'"
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/comptoir_test
export AUTH_SECRET=$(openssl rand -base64 32)
npm install
npx playwright install chromium
npm run db:migrate
npm run build
npm run test:e2e
```

**Chaque changement de comportement vient avec un test de bout en bout.** Une
fonctionnalité a un test qui la pilote comme un membre du comptoir le ferait ;
un correctif a un test qui échoue sans lui. Le test est dans le même commit
que le changement, dans le spec de la page concernée, ou un nouveau. Lance
toute la suite en local avant de pousser, pas seulement dans la CI (#467),
et ne pousse pas avec la suite rouge. Un test ajouté ou changé passe aussi
seul dix fois (`npm run test:e2e -- e2e/<spec> -g "<titre>"
--repeat-each=10`, plus `--no-deps --workers=1` pour un `*.apres.spec.ts`) :
des tests neufs, verts dans la suite locale, ont rougi sur leur minutage la
CI de leur PR (#673, #685) ou la suite après le push (#693).

Comment les tests sont écrits :

- On se connecte par le vrai formulaire (`loginAs`, `loginAsGerant` de
  `e2e/helpers.ts`). Le setup global vide les membres et remet le stock à
  zéro, puis crée le gérant de test.
- Les tests tournent en parallèle sur la même base : chaque donnée créée porte
  un nom unique (`uniqueName`), et un test ne compte ni sur la page, ni sur
  le rang, ni sur l'id de ce qu'il crée, que les autres repoussent (#401,
  #412) : il cherche sa page (`memberRow`) et ne mesure que ses données. Un
  employé se crée avec `newEmployeePage`.
- On trouve les éléments comme un utilisateur : par rôle, libellé, texte
  (`getByRole`, `getByLabel`), un `data-testid` en dernier recours. On
  vérifie ce qui est à l'écran, pas l'état interne.
- On attend sur des assertions (`await expect(...)`), jamais sur
  `waitForTimeout`.
- Une mise en page se regarde de 320 à 1600 px, avec la police de la CI,
  plus large que celle d'une session : les tests la prennent d'eux-mêmes
  (`e2e/fonts.conf`), une capture faite à la main la prend avec
  `FONTCONFIG_FILE=e2e/fonts.conf`. On y
  cherche ce qui déborde et ce qui se colle ; le propriétaire a dû signaler
  six blocs collés ou débordants en quatre jours (2026-11-10 au 13). Le
  balayage des largeurs de `e2e/telephone.spec.ts` échoue sur une page qui
  déborde ou sur deux blocs cadrés à moins de 4 px (`touchingBlocks`,
  `e2e/blocs.ts`) : une nouvelle page, ou un état qui fait apparaître des
  blocs (une liste remplie, un formulaire en cours), y entre avec ses
  données.
- Le balayage ne juge pas la place d'un bouton, qui est la remarque la plus
  fréquente depuis (7 PR reprises du 17 au 28 novembre) : un bouton a sa
  taille normale, il est dans la carte ou la ligne qu'il change, au plus près
  de ce qu'il touche (« annuler » sous le prix, « tout annuler » sous le
  total), et des boutons qui manquent de largeur s'empilent. La
  présentation d'une PR qui change l'écran joint des captures à 390 et
  1280 px des états nouveaux : le propriétaire relit souvent sur son
  téléphone (« fait moi des screenshots des écrans desktop, mobile et
  intermédiaire », 2026-11-18). Une page que voient gérants et employés,
  mais pas pareil, se montre aussi vue par un employé (« je veux aussi voir
  ce que voit un employé non gérant », redemandé le 2026-12-16).
- Un test qui change un réglage de toute la boutique (une fin de semaine…)
  va dans un `*.apres.spec.ts` : il tourne après tous les autres, en série
  (`test.describe.configure({ mode: "serial" })`), et remet le réglage comme
  il l'a trouvé.

Vérifier les types ne suffit jamais : un changement n'est fini que quand il a
été vu marcher dans l'app, par la suite ou un test piloté de la même façon.

## Base de données

Le schéma change dans `lib/db/schema.ts`, puis `npm run db:generate -- --name
ce-qui-change` écrit la migration dans `drizzle/`, commitée avec lui. La CI
échoue si les migrations ne correspondent pas au schéma.

Sur Vercel, le build applique les migrations (`scripts/vercel-build.sh`) avant
`next build`, en production comme sur les previews. Les previews ont leur
propre base Supabase (variables préfixées `PREVIEW_`, préférées par
`lib/db/url.mjs`) ; la prod n'est connectée qu'à Production. Pendant le build
de prod, l'ancien code tourne encore sur la base migrée : **une migration
reste compatible avec le code en prod** (ajouter des tables ou des colonnes ;
supprimer ou renommer se fait en deux PR). Drizzle applique les migrations
en attente dans une seule transaction : une valeur ajoutée à un enum
(`ALTER TYPE … ADD VALUE`) ne peut pas servir dans le même lot, donc son
usage part dans une PR suivante.

Deux branches prennent souvent le même numéro de migration. Avant le merge,
merge `main` ; s'il a déjà pris ton numéro, supprime ton SQL, reprends `drizzle/meta`
de `main` et relance `npm run db:generate` (nouveau numéro, nouvelle date),
en y remettant le SQL écrit à la main. La base des previews, commune, a déjà
passé ta migration sous l'ancien nom et la rejouera : écris-la rejouable
(`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`…).

Les secrets vivent dans les variables d'environnement de Vercel (`AUTH_SECRET`,
`POSTGRES_URL`…), jamais dans le dépôt. L'adresse et les identifiants de
l'ancienne app du comptoir n'entrent pas dans le dépôt non plus.

## Donner un lien pour essayer

Chaque PR reçoit à son ouverture une preview Vercel, sur la base des previews
(commune à toutes les PR, séparée de la prod). Les pushs suivants ne la
refont pas : quand la branche est prête à essayer et que sa tête a changé,
relance une fois le workflow « Preview » (`actions_run_trigger`,
`preview.yml`, `ref` = la branche) ; l'offre Hobby compte 100 déploiements
par jour. Le lien est dans la description de la PR, entre
`<!-- preview-vercel -->` et `<!-- /preview-vercel -->` (garde ce bloc si tu
réécris la description). Ne donne l'adresse fixe des previews (README) que
pour Discord, juste après avoir relancé la preview de ta branche.

Donne **toujours le lien de la page précise à essayer**
(`…vercel.app/le-comptoir-des-chasseurs/contacts`), jamais la racine
(« donne moi TOUJOURS le lien de la page spécifique à tester », 2026-11-10), **et de quoi l'essayer** : une session ne peut pas
écrire dans la base des previews, donc si la fonctionnalité demande des
données que le seed n'apporte pas, étends `scripts/seed-preview.mjs` dans la
même PR, sans rien écraser, avec une condition qui remet l'exemple une fois
consommé. La base des previews porte souvent une copie de la prod (voir
README), où le seed n'ajoute pas ses exemples : les données de la copie ne
comptent pas comme exemple (« si la copie l'a », #676), donc ajoute aussi le
tien sur la copie, marqué « (preview) », assez fourni pour montrer l'effet
(assez de lignes pour défiler, #667), comme celui des barres de Membres
(« J'ai l'impression que tu penses pas souvent à faire les bonnes seeds »,
2026-12-16, #565 sans exemple). Dis quelles données regarder (« l'achat de Faendal, trois
lignes ») ; « met moi de la data pour tester ta feature », 2026-11-11.

Le lien donné **connecte déjà** : Caillou ne veut plus taper d'identifiant
sur une preview (« Je veux être déjà identifié sur les pages que tu me
montres », 2026-12-02, #359). Fabrique-le depuis l'adresse de la page :
`npm run preview:lien -- <adresse de la page>
--cle=/mnt/project-files/connexion-preview/cle-privee.pem`, et
`--compte=<identifiant>` pour la montrer comme un employé (sinon, le super
admin de la preview). Ce lien ouvre la base des previews, copie de la prod, à
qui l'a pendant quatorze jours : il va dans les réponses du fil, jamais dans
une PR, une issue ou un commit (le dépôt est public). Sans le
fichier de clé, donne le lien simple et dis-le.

Quand la demande ne tranche pas, prends sa lecture la plus large : toutes
les annonces, la vente aussi, les boutiques déjà ouvertes aussi, tous les
membres (sauf ce que `docs/comportement.md` réserve déjà aux gérants). Une restriction (réservé aux gérants, seulement certains cas) se
demande avant le code par une carte de décision ; l'annoncer dans la
présentation ne suffit pas, il ne la voit qu'en jouant. Un quart de ses
remarques élargissait un choix pris seul (#15, #161, #245, #254, #295 ;
audit du 2026-11-28). À l'inverse, un choix technique (un seuil, un format,
une méthode) se tranche seul, sur preuves, sans carte : « c'est toi qui dois
décider là, pas moi » (#350, 2026-12-02).

## Ouvrir une pull request pour chaque branche

Dès qu'une branche est poussée, ouvre sa pull request vers `main`. Titre et
description disent ce qui change et pourquoi. Un travail séparé part sur sa
propre branche et sa propre PR. Le propriétaire autorise d'avance plusieurs
branches par fil : nomme chacune d'après son travail, en kebab-case
(`categories-marchandises`), même si la session propose
`claude/project-thread-…` ; une PR déjà ouverte garde sa branche.

Les PR sont ouvertes sous le compte de Caillou : tout commentaire et toute
assignation lui envoient un e-mail. Ne l'assigne jamais, ne lui demande pas
de relecture sur GitHub (même si la session le propose), ne commente pas les
PR sans raison : il reçoit tout dans le fil du projet.

## Qui merge

Merger sur `main` met en production. Une fois la branche poussée, relis-la
avec `Skill(skill: "revue-en-boucle")` ; un hook Stop la réclame sinon.

Claude ne merge seul que la doc, les tests, le harness et les petits
correctifs. Le reste attend que le propriétaire demande le merge, après avoir
vu la preview (§ Donner un lien pour essayer) : il peut avoir des retours.
Dans le doute, ça attend. Ses mots, le 2026-11-10 : « les seules choses que
tu peux merge tout seul sont la doc, les tests, et le harness, ou les petits
fixs ». Pas d'auto-merge GitHub : il l'a refusé. Un message de lui qui dit
seulement « V » (ou « v ») veut dire « valider » : c'est son feu vert
(2026-12-02).

Pour merger :

- La fin de la CI ne réveille pas toujours la session. Un tour qui finit en
  attendant la CI programme un rappel `send_later` de 3 minutes (le hook
  Stop le rappelle une fois par tête relue dont la CI tourne) ; à chaque
  réveil, lis le check « Build et tests e2e » de la tête (`pull_request_read`,
  `get_check_runs`) ; il n'apparaît qu'une fois finies ses quatre parties
  « Build et tests e2e (n/4) » : absent, ou encore en file ou en cours,
  reprogramme un rappel de 2 minutes. Une PR en conflit avec `main` n'a pas de CI : merge `main`
  dedans, lance la suite, pousse, et relis (nouvelle tête, nouvelle passe).
- Vert : `merge_pull_request` en squash (le titre finit par `(#n)`), avec
  `expectedHeadSha` égal à la tête relue. Rouge : corrige, et relis.
- Un test qui ne passe qu'à la relance (« flaky » dans le journal) rend le
  check rouge (`failOnFlakyTests`) : corrige ce test, dans une PR de tests à
  part s'il n'est pas le tien, au lieu de relancer (#456, #467). Un échec
  qui n'est pas le tien se cherche d'abord (titre du test, page) dans les
  issues et PR ouvertes : s'il y est, complète-la plutôt qu'en ouvrir une
  autre (trois fils sur le même test, #642, #643, #648).
- Après le merge, vérifie que l'issue du `Closes #n` est fermée, et
  supprime le dossier de captures de la PR dans `/mnt/project-files/`
  (2026-12-15).
- Toujours pas vert 20 minutes après le push : dis au propriétaire quel check
  bloque.

## Revue périodique

Après chaque merge, compte les PR mergées depuis la dernière passe du harness
(le plus récent `.claude/audits/*-harness*.md` de `origin/main`, après `git
fetch origin main` : une passe a pu y entrer depuis ton départ, #381). À 20
ou plus, propose au
propriétaire une passe `harness-engineer` et une `revue-architecture`. Il
décide. Proposer, c'est aussi ouvrir l'issue `harness` « Passe du harness
AAAA-MM-JJ » que la passe reprendra : si elle est déjà ouverte, un autre fil
l'a proposée, ne la répète pas. Il ne lit pas les issues : le fil qui l'ouvre
lui pose aussi la question par une carte de décision (#276 a attendu dix
jours sans réponse).
