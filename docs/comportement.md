# Ce que fait l'app

La spécification du comportement : pages, règles métier et rôles. Un
comportement décrit ici est un comportement à garder ; le changer met ce
fichier à jour dans le même commit.

## Sommaire

- [Partout](#partout) : téléphone, pagination, ordre des listes, filtres de semaine et de dates
- [Boutiques](#boutiques) : adresses, Mes boutiques, réglages, invitations
- [Grand livre](#grand-livre) : la caisse, la fin de semaine, les semaines passées
- [Achat, Vente et registre](#achat-vente-et-registre)
- [Mouvement de caisse](#mouvement-de-caisse)
- [À régler](#à-régler) : mes septims pas encore en caisse, mon stock à déposer
- [Annonces](#annonces)
- [Contacts](#contacts)
- [Carte](#carte) : les lieux notés par les membres, par créature, sur plusieurs cartes
- [Gérer les marchandises](#gérer-les-marchandises) : clients privilégiés, forgeron, catégories
- [Marchandises](#marchandises) : stock et prix, mouvements, dépôt par captures, régularisation, la page de chaque marchandise
- [Recettes](#recettes) : fabriquer, en deux étapes (prendre les ressources, poser les produits)
- [Contrats](#contrats) : ce qu'on nous demande, face au stock
- [Activité d'un membre](#activité-dun-membre)
- [Recherche](#recherche) : un texte écrit dans les ventes, les achats, la caisse et le stock
- [Les bardes de Libreciel](#les-bardes-de-libreciel) : une page à part, ouverte à tous
- [Rôles et comptes](#rôles-et-comptes)

## Partout

- L'app s'appelle Codex enchanté (adresse codexomancien.vercel.app). En haut
  du menu et sur la connexion, le logo et « CODEX », « Enchanté par Caillou »
  en dessous, sur toutes les boutiques. Le logo est celui du
  Codex, sauf dans une boutique qui a téléversé le sien (§ Réglages).
- L'onglet du navigateur porte le nom de la boutique sur toutes ses pages,
  et son logo quand elle en a un (sinon celui du Codex) ; hors d'une
  boutique (connexion, Mes boutiques, invitation), « Codex enchanté » et le
  logo du Codex.
- L'adresse d'une page collée dans Discord (ou un autre site qui montre un
  aperçu des liens : WhatsApp, Facebook, X…) s'affiche avec le nom de la page et de la boutique
  (« Carte · Le comptoir des chasseurs »), une phrase qui dit ce qu'est la
  page, et le logo de la boutique, sinon celui du Codex, sous « Codex
  enchanté ». Le robot de Discord n'est
  pas connecté : l'aperçu ne dit rien d'autre de la boutique, ni le nom d'un
  contrat, d'un contact ou d'un membre (une fiche s'annonce comme sa liste).
  Un lien d'invitation annonce la boutique et le rôle offert, sans le nom de
  l'invité. Hors d'une boutique, ou pour une boutique qui n'existe pas,
  l'aperçu est celui du Codex : « Codex enchanté », sa phrase et son logo.
  La page des [bardes](#les-bardes-de-libreciel) a le sien.
- Un choix dans une liste longue se cherche en tapant. Dans un champ à un
  seul choix, un choix cliqué quitte le champ : un nouveau clic dedans rouvre
  la liste, comme après Échap. Une liste à cocher reste ouverte.
- Dans l'en-tête de chaque page d'une boutique (sauf la [Carte](#carte), qui
  n'en a pas), entre le nom de la boutique
  et celui du membre, quatre boutons pareils, aucun mis en avant :
  **Mouvement de caisse** (gérants seulement), **Mouvement de stock**,
  **Nouvel achat**, **Nouvelle vente**. Quand l'en-tête manque de place, chacun
  garde son icône et un mot (« Caisse », « Stock », « Achat », « Vente ») ;
  plus étroit encore (fenêtre moyenne, téléphone), ils prennent une ligne à
  eux sous le nom de la boutique et du membre, une colonne chacun.
- En haut de chaque page d'une boutique (sauf la [Carte](#carte)), une notification « À régler » dit
  au membre connecté ce qu'il lui reste à faire : le solde de ses septims en une
  phrase (« 274 septims à sortir de la caisse », rien s'il est nul), marchandises à déposer, fabrications en cours. Un clic mène à sa page
  [À régler](#à-régler). Rien à régler : pas de notification. Elle est
  au-dessus du titre de la page, pour laisser l'en-tête aux quatre boutons.
- Un montant de septims (une ligne d'achat ou de vente, un mouvement de
  caisse, le coffre compté, la caisse de départ, un montant modifié au
  registre, le prix d'un contrat, d'une marchandise, d'une marchandise chez
  un contact ou du cuir chez le forgeron) va jusqu'à 100 000 000 ; au-delà, le formulaire le refuse avec
  un message. Une quantité va jusqu'à 1 000 000.

### Téléphone et petites fenêtres

L'app se sert aussi au téléphone, en jeu, et dans une fenêtre de n'importe
quelle taille : rien ne déborde sur le côté ni ne se colle.

Sur un écran étroit :

- le menu tient en une ligne qui défile de côté, sous le nom de l'app et
  du membre ;
- les filtres (opération, employé, dates) passent à un par ligne, champs
  alignés, sauf « Du » et « Au », côte à côte, chacun sous son libellé ;
- les quatre boutons de l'en-tête tiennent sur une ligne, une colonne
  chacun, l'icône au-dessus du mot sur les plus petits téléphones.

Dès que leur cadre est trop étroit pour leurs colonnes, quelle que soit la
fenêtre :

| Liste | Devient |
| --- | --- |
| Registre, activité d'un membre, recherche, historique du stock | une carte par écriture : article, quantité et septims sur une ligne, boutons dessous |
| Marchandises archivées (Gérer les marchandises), comptes (Membres) | une fiche par ligne |

### Pagination

| Liste | Par page |
| --- | --- |
| Registre, historique du stock (aussi celui d'une marchandise), membres, activité d'un membre, recherche | 25 |
| Annonces, contacts, contrats payés | 12 |

Chaque pagination a « Précédent », « Suivant » et un lien par numéro de
page, la page en cours en surbrillance ; au-delà de 7 pages, la première, la
dernière, la page en cours et ses voisines, des points de suspension entre
elles (« 1 … 4 5 6 … 10 »). Au téléphone, les flèches perdent leur mot et
la barre tient sur une ligne dès 320 px.

Une écriture d'achat ou de vente porte au plus 25 marchandises, pour tenir
sur une page du registre.

### Ordre des listes

| Liste | Ordre |
| --- | --- |
| Marchandises (archivées de Gérer les marchandises, choix d'Achat/Vente), contacts | par nom, de A à Z, sans tenir compte des majuscules ni des accents |
| Comptes (Membres) | les gérants, puis les employés (les comptes désactivés, à part, dans le même ordre) ; dans chaque groupe, par titre (du plus haut, les comptes sans titre en dernier), puis par nom comme ci-dessus, sur toutes les pages |
| Titres (Gérer les titres, choix du titre) | du plus haut au plus bas, dans l'ordre choisi par un gérant |
| Lignes de la page Marchandises, avant un tri par en-tête | dans chaque catégorie, le cuir d'abord, puis par nom comme ci-dessus |
| Catégories (Gérer les marchandises, page Marchandises, groupes des choix de marchandise, filtre du stock) | dans l'ordre choisi par un gérant (§ Catégories) |
| Registre, historique du stock, recherche, annonces | du plus récent au plus ancien |
| Contrats | par semaine de création, la plus récente en haut (§ Contrats) ; dans une semaine, ceux en cours par échéance la plus proche d'abord, puis ceux sans échéance, du plus récent au plus ancien, ceux dont l'argent est attendu du premier livré au dernier ; les contrats payés, du plus récemment créé au plus ancien ; leurs marchandises par nom |

### Les filtres de semaine et de dates

Les filtres de dates (registre, historique du stock, recherche, activité d'un membre)
sont à l'heure de Paris. Le filtre Employé (registre, historique du stock, recherche)
se cherche en tapant le nom ; « Tous » le retire.

Le registre, l'historique du stock et la recherche ont, comme Membres, un filtre
« Semaine » : on cherche une semaine de la boutique en tapant, la plus
récente en tête, et la liste la montre aussitôt, en gardant les autres
filtres et en vidant « Du » / « Au ». Des dates choisies, puis « Filtrer » (aussitôt sur la recherche),
l'emportent sur la semaine. Sans semaine ni dates, la liste montre tout.
Les pages de la liste gardent la semaine, « Tout afficher » la retire.

## Boutiques

L'app héberge plusieurs boutiques ; « Le Comptoir Des Chasseurs » est la
première. Ses textes sont génériques : ce qui est propre à une boutique (son
nom, ses marchandises, ses annonces…) vient de sa base, jamais du code. Chacune a ses marchandises, son registre, son tableau, ses
contacts, ses réglages et ses membres, et ne voit rien des autres.

### Adresses

- Chaque boutique a ses pages sous son adresse : `/<slug>` pour son Grand
  livre, `/<slug>/inventaire`, `/<slug>/achat-vente`… (`lib/paths.ts`).
- Le comptoir est `/le-comptoir-des-chasseurs` ; ses anciennes adresses
  (`/inventaire`, `/achat-vente/vente`…) y mènent toujours (`next.config.ts`).
- Une adresse qui ne nomme aucune boutique n'existe pas.
- La racine `/` ouvre la boutique du membre s'il n'en a qu'une, et sinon Mes
  boutiques.
- Le nom de la boutique est en haut de chaque page ; « Changer de boutique »,
  en bas du menu, mène à Mes boutiques.

### Mes boutiques

- `/boutiques` : en haut, le compte connecté et « Se déconnecter » ; puis
  une carte par boutique du compte : son logo (s'il y en a un), son nom, son adresse, son nombre de
  membres actifs, le rôle du compte (badge Gérant ou Employé), un bouton
  « Entrer » et, pour un gérant, un lien vers ses Réglages. Sous elles,
  « Ailleurs » : la carte des [bardes de Libreciel](#les-bardes-de-libreciel),
  pour tous les comptes.
- Seul le super admin y **ouvre une boutique**, en lui donnant un nom : il en
  devient le gérant, et elle prend l'adresse tirée du nom (« Forge de
  Vendeaume » → `/forge-de-vendeaume`). Un nom dont l'adresse est déjà prise,
  ou réservée par l'app (`connexion`, `inventaire`…), est refusé. Les autres
  comptes voient « Pour ouvrir une nouvelle boutique, demande au super
  admin. »
- Le super admin y **ouvre aussi une boutique pour quelqu'un** : il reçoit un
  lien d'invitation (`/invitation/<jeton>`) à lui donner. Les liens pas
  encore utilisés restent listés sous « Invitations en attente », avec
  l'adresse de la boutique, la date de création et un bouton « Copier ».

### Réglages (gérants)

- `/<slug>/reglages` : renommer la boutique, changer son adresse (le
  comptoir garde la sienne, où mènent ses anciens liens).
  Sous les champs, le lien complet de la boutique suit l'adresse pendant
  qu'on la tape.
- **Logo** : le gérant choisit une image ; la page la réduit à 256 pixels de
  côté au plus (proportions gardées, en PNG) et l'affiche en aperçu avant
  « Enregistrer le logo ». Elle devient le logo en haut du menu, sur la carte
  de la boutique dans Mes boutiques et dans l'onglet du navigateur, sur les
  pages de cette boutique seulement. Un fichier que le navigateur ne sait pas
  lire comme une image est refusé avant l'envoi. « Retirer le logo » rend
  celui du Codex. L'image est rangée dans la base (`shop_logos`) et servie à
  `/<slug>/logo`, sans service de stockage à part.
- **Supprimer** la boutique avec tout ce qu'elle contient, après avoir retapé
  son nom. Le comptoir ne se supprime pas, ni la seule boutique d'un gérant.
- Les comptes de ses membres restent ; un compte resté sans aucune boutique
  ne peut plus se connecter, comme un compte désactivé.

### Invitation

- Deux sortes de liens `/invitation/<jeton>` : celui du super admin (« Tu es
  invité à gérer la boutique… ») fait de qui l'ouvre le gérant d'une nouvelle
  boutique ; celui d'un gérant (« Tu es invité à rejoindre la boutique… comme
  employé ») en fait un employé de la sienne.
- Qui ouvre le lien le prend avec son compte (connecté, ou après « J'ai déjà
  un compte »), avec un compte qu'il crée là (identifiant et mot de passe),
  ou avec « Entrer avec Discord » quand Discord est configuré : un Discord
  déjà lié entre avec son compte, comme un nom d'utilisateur Discord qu'un
  compte attend (voir [Rôles et comptes](#rôles-et-comptes)) ; sinon un compte est créé sans mot de
  passe, avec l'identifiant Discord (suivi de `-2`, `-3`… s'il est pris) et
  le nom donné au lien, ou à défaut le nom affiché sur Discord.
- En créant un lien d'employé, le gérant peut lui donner un nom (facultatif) :
  la page du lien l'annonce (« sous le nom de… »), le formulaire de création
  de compte le pré-remplit, et la liste des liens en attente l'affiche. Un
  compte existant qui prend le lien garde son nom.
- Un lien d'employé ne change pas le rôle de quelqu'un qui est déjà membre de
  la boutique : il ne rétrograde pas un gérant et ne réactive pas un compte
  désactivé.
- Le lien ne sert qu'une fois.

## Grand livre

- **Quatre tuiles, depuis le début de la semaine** : en gros, le chiffre
  de la semaine en cours (voir [Semaines](#semaines) ; depuis l'ouverture
  dans la première semaine de la boutique), et son petit titre dit depuis
  combien de jours il compte
  (« Ventes depuis 3 jours », « depuis aujourd'hui », « depuis
  l'ouverture » ; jours du calendrier à l'heure de Paris) ; en petit
  dessous, le total depuis la première ligne du registre, avec son nombre de
  jours (« 15 634 septims depuis 152 jours ») :
  - la trésorerie, à part : en gros, tout ce qu'il y a en caisse (ventes
    encaissées − achats payés ± mouvements de caisse) ; dessous, sous un
    trait comme les autres et seulement si une ligne attend la caisse, les
    septims inscrits mais pas encore déposés (« 250 septims pas encore mis
    en caisse ») et ceux pas encore pris (« 40 septims pas encore sortis de
    la caisse »), chacun seulement s'il y en a ; un clic mène au registre
    filtré sur « Pas encore en caisse » ; et rien d'autre ;
  - les ventes ;
  - les rachats ;
  - le solde ventes − rachats.
- Sous les tuiles, le titre de la semaine en cours (« Semaine 51 · du 14
  au 20 décembre 2026 ») et, si elle a commencé à une fin déclarée, qui
  l'a déclarée et quand ; « Voir les semaines précédentes → » mène à la
  page [Semaines](#semaines).
- **Déclarer la fin de semaine** (gérant, en bas du cadre de la caisse) :
  le bouton ouvre une fenêtre qui demande la date et l'heure de la fin de
  semaine (heure de Paris), préremplies à maintenant ; « Annuler » la ferme
  sans rien déclarer, « Confirmer » la déclare. C'est l'heure où on fait
  les salaires : la semaine de ce dimanche s'arrête là au lieu de lundi à
  minuit, et la suivante commence là. Elle se déclare un dimanche, ou le
  lundi qui suit (des salaires faits après minuit) ; un autre jour est
  refusé, comme une date dans le futur ; le refus s'affiche dans la
  fenêtre. Déclarée après coup (le lundi pour la veille au soir), elle
  range quand même les écritures du bon côté. Déclarée deux fois pour la
  même semaine, la dernière déclaration l'emporte. La caisse, les totaux
  et le registre ne changent pas.
- Sous la caisse, « Stocks et contrats », avec « Tous les contrats → » :
  d'abord la carte « État des stocks », puis les contrats.
  - La carte « État des stocks » dit d'un coup d'œil ce qu'il faut
    racheter ; sous son titre, « Un objectif à viser à peu près, pour
    garder des stocks sains. ». Pour chaque ligne suivie, le stock
    d'aujourd'hui face au stock voulu (« 1 000 / 1 569 peaux »), une barre,
    et « Ne plus en racheter » une fois le stock voulu atteint ou dépassé
    (rien tant qu'il manque). Une ligne peut compter plusieurs
    marchandises ensemble (« Smilodon ou Smilodon des Neiges ») : leur stock
    s'additionne, et chacune dit le sien dessous, comme dans un contrat. Tous
    les membres la voient ; sans ligne suivie, seuls les gérants la voient,
    vide. Son bouton « Gérer », pour les gérants, ouvre la page
    `/<boutique>/etat-des-stocks` (les autres y sont renvoyés au Grand
    livre) : une ligne par marchandise suivie, avec son stock voulu,
    « Accepter aussi » pour lui ajouter une marchandise, la corbeille pour la
    retirer, la poignée pour la déplacer (à la souris, au doigt ou aux
    flèches du clavier), « Ajouter une marchandise » ; la carte montre les
    lignes dans cet ordre. Une marchandise n'est que sur une
    ligne, 50 lignes au plus. « Enregistrer » garde le tout et ramène au
    Grand livre. Une marchandise archivée depuis reste suivie et proposée.
  - Les contrats en cours, en cartes comme sur la page
    [Contrats](#contrats). S'il y en a moins de trois, les derniers livrés
    (payés ou non) de la semaine qui court, écrits ou livrés depuis son
    début, complètent jusqu'à trois cartes, le dernier livré d'abord, avec
    leurs boutons de la page Contrats ; ces livrés-là ne se montrent que sur
    un écran d'ordinateur (plus de 860 px), pas au téléphone.
  - Rien quand il n'y a ni carte d'état des stocks, ni contrat en cours, ni
    contrat livré cette semaine ; au téléphone, rien sans carte ni contrat
    en cours.
- Tout le tableau des annonces, sans pagination (choix du propriétaire).
- Les 25 dernières écritures.

### Semaines

La page `/<boutique>/semaines`, ouverte à tous les membres, relit les
chiffres de chaque semaine, une carte par semaine, les unes sous les
autres, la plus récente en haut.
Une semaine va du lundi au dimanche, à l'heure de Paris, sans que personne
ne la crée : elle finit le lundi à minuit, ou à la fin de semaine déclarée
ce dimanche-là (ou le lundi qui suit, voir [Grand livre](#grand-livre)), et
la suivante commence là. La semaine 1 est celle de l'ouverture de la
boutique (ou de sa première ligne du registre ou de sa première fin de
semaine déclarée, si elle est plus ancienne) ; les autres se numérotent à
la suite, la dernière court encore. Chaque carte porte le titre de sa
semaine, ses jours du lundi au dimanche (« Semaine 4 · du 7 au 13
décembre 2026 »), puis sa fin à la minute et qui l'a déclarée (« Finie le
dimanche 13 décembre 2026 à 22:00 par Lomone », « Finie le lundi 14
décembre 2026 à 00:00 » sans déclaration, « En cours » pour la dernière),
puis :

- les ventes, les rachats et leur solde, comptés comme les tuiles du Grand
  livre : une ligne inscrite à l'instant où une semaine finit compte dans la
  suivante ;
- les mouvements de caisse (entrées − sorties) ;
- la caisse au début et à la fin (« aujourd'hui » pour la dernière), tirées
  du registre tel qu'il est : les lignes annulées et celles pas encore en
  caisse n'y comptent pas, et la caisse à la fin de la dernière est la
  trésorerie du Grand livre.

Un clic sur une carte ouvre le [registre](#le-registre) filtré sur sa
semaine : ses ventes, ses rachats et ses mouvements de caisse, ligne par
ligne.

### Initialiser une nouvelle boutique

Une boutique ouverte depuis Mes boutiques (par le super admin, ou par un
lien d'invitation de gérant) est proposée à l'initialisation : tant qu'elle
n'a rien en stock, son Grand livre montre à ses gérants, au-dessus de la
caisse, « Initialiser la boutique » en deux étapes, faisables dans
n'importe quel ordre :

1. **La caisse** : « Septims dans la caisse » et « Mettre en caisse »
   inscrivent un mouvement de caisse en entrée, au motif « Caisse de
   départ ». L'étape est faite dès que le registre a une écriture.
2. **Le stock** : « Importer le stock » mène à [Régulariser le
   stock](#régulariser-le-stock), où les captures du coffre créent les
   marchandises et leur stock.

La proposition disparaît une fois le stock inscrit par la régularisation, ou
avec « Passer l'initialisation » ; elle ne revient pas. Les employés ne la
voient pas, ni le comptoir. Une boutique ouverte avant elle la reçoit
si elle était encore vide le jour où elle est arrivée (aucune marchandise
en stock, aucun mouvement de stock).

## Achat, Vente et registre

### La page

Trois gros boutons au-dessus du registre : **Nouvel achat**, **Nouvelle
vente**, **Mouvement de caisse** (ce dernier pour les gérants seulement).
Chacun ouvre son formulaire sur sa propre
page ; l'écriture enregistrée ramène au registre.

### Le formulaire d'achat ou de vente

- **Plusieurs marchandises** par écriture, 25 au plus (§ Pagination) : « Ajouter une marchandise », la corbeille pour en
  retirer une. La ligne ajoutée reçoit le curseur dans son choix de
  marchandise, prête à taper ; la liste s'ouvre dès qu'on tape (ou avec ↓),
  pas avant, pour ne pas cacher le bouton. La page défile juste assez pour
  garder le bouton de confirmation à l'écran, sans faire sortir la nouvelle
  ligne par le haut.
- Une ligne par marchandise : article, quantité, montant. Une ligne porte sur
  une marchandise du stock ou sur un article libre hors stock. Choisir
  « Autre article (hors stock)… » après avoir tapé un texte dans le champ
  remplit tout de suite le nom de l'article avec ce texte, qui reste
  modifiable. Quand le texte tapé ne correspond à aucune marchandise,
  « Autre article » est surligné, et Entrée ou Tab le choisit.
- **Acheter une marchandise que la boutique ne connaît pas encore** : un
  achat propose aussi « Nouvelle marchandise (entre en stock)… », avant
  « Autre article ». La ligne demande son nom (repris de ce qui a été tapé),
  sa catégorie et son unité ; à l'enregistrement, la marchandise est créée
  sans prix, comme depuis la page Marchandises, et la quantité achetée entre en
  stock avec l'achat. Tout membre le peut. Sur un achat, c'est elle qu'un
  texte qui ne correspond à rien surligne, et que Entrée ou Tab choisit. Un
  nom déjà pris par une marchandise, même archivée, est refusé. Annuler la
  ligne retire la quantité du stock et laisse la marchandise. Passée en
  vente (« C'est une vente »), la ligne devient un article hors stock du
  même nom.
- La marchandise se choisit dans un champ où l'on tape son nom ; la liste
  garde ses catégories. Partout où l'on
  choisit ainsi une marchandise, Tab après avoir tapé prend le premier
  résultat (ou celui choisi aux flèches) et passe au champ suivant. Si rien
  ne correspond, le texte tapé reste et le formulaire refuse l'envoi tant
  qu'aucune marchandise de la liste n'est choisie.
- **Montant** : calculé avec le tarif ; le crayon permet de le changer. Sous
  le stock de la marchandise choisie, la ligne montre le prix par défaut qui
  sert au calcul (rachat ou vente, gros ou privilégié selon le cas).
- **Total** en septims, mis à jour pendant qu'on remplit.
- **Client et notes** valent pour toutes les lignes. Le nom du client ou du
  vendeur propose les [contacts](#contacts) pendant qu'on tape, ceux qui vont
  dans ce sens d'abord (les clients pour une vente, les fournisseurs pour un
  achat) ; Entrée envoie le formulaire tant qu'aucune proposition n'est
  choisie aux flèches. Un nom qu'aucun contact ne porte (majuscules mises à
  part) devient un contact à l'enregistrement, avec les notes de l'écriture
  pour note, l'étiquette « Créé lors d'une transaction », et chaque
  marchandise du stock de l'écriture au prix payé, dans « Il nous vend »
  pour un achat, « Il nous achète » pour une vente (plusieurs lignes d'une
  même marchandise additionnées, le prix réduit : 6 septims pour 2 peaux
  donnent « 3 septims / peau ») ; un article hors stock n'y va pas.
  Un nom connu s'inscrit tel que le contact l'écrit, et ses marchandises
  ne changent pas. Dès que le champ porte le nom d'un contact (majuscules
  mises à part), il devient sa carte, aux couleurs de Contacts, avec
  sa note sous le champ (ni étiquette ni lieu). Annuler l'écriture ne supprime pas
  le contact.
- **Prix privilégié du vendeur** (achat seulement) : un seul choix par achat,
  « Aucun » ou l'un des clients privilégiés qui ont un prix sur au moins une
  des marchandises. Il calcule à leur prix
  toutes les marchandises de l'achat qui en ont un.
- **« C'est une vente » / « C'est un achat »**, à droite de « Retour au
  registre », ouvre l'autre formulaire avec tout ce qui est rempli
  (marchandises, quantités, client, notes, cases). Un montant calculé est
  recalculé avec le tarif de l'autre côté ; un montant tapé à la main est
  gardé.
- **Stock insuffisant** : vendre plus que le stock (toutes les lignes d'une
  même marchandise comptées ensemble) n'est pas bloqué. Sur la ligne, le
  stock s'affiche en orange avec un panneau d'avertissement (« la vente
  passera quand même, et le stock descendra à 0 »), et l'on peut confirmer.
- **« Rappelle-moi de déposer ça dans le stock »** (achat seulement,
  décochée d'avance) : l'achat rejoint le stock à déposer de son auteur
  (voir [À régler](#à-régler)). Ce n'est qu'un rappel : la marchandise entre
  dans l'inventaire à l'enregistrement, comme sans la case. Une ligne
  d'article hors stock n'a rien à déposer.
- **Enregistrement** : chaque marchandise devient sa propre ligne du
  registre ; toutes sont inscrites ensemble, ou aucune. Dans le registre et
  l'activité d'un membre, une écriture de plusieurs lignes porte son total
  (lignes annulées non comptées) sous le client ou le vendeur, et le même
  sur chaque page quand la pagination la coupe.

### Effet sur le stock

| Opération | Stock |
| --- | --- |
| Achat | + quantité |
| Vente | − quantité, mais jamais sous zéro : sans assez de stock, seul ce qui reste sort |
| Annulation | revient à l'état d'avant : remet ce qui est sorti du stock, pas la quantité vendue |
| Rétablissement | comme une nouvelle vente ou un nouvel achat de la ligne |

Chaque mouvement de stock né d'une écriture (vente, achat, son annulation ou
son rétablissement)
garde le numéro de sa ligne, pour le distinguer de ceux faits à la main. Une
vente faite sans rien en stock a quand même son mouvement, de 0, dans
l'historique du stock.

### Pas encore en caisse

Pour qui n'a pas encore déposé (vente, entrée d'argent) ou pris (achat,
sortie d'argent) les septims :

1. Il coche « Pas encore mis en caisse » (vente, entrée) ou « Pas encore
   sorti de la caisse » (achat, sortie). Toute l'écriture porte le statut
   *Pas encore en caisse* : le stock bouge, mais les septims ne comptent pas
   dans la caisse. Sur un achat ou une vente, la case est cochée
   d'avance : il la décoche s'il prend ou dépose les septims tout de suite.
   Passer d'un achat à une vente (ou l'inverse) garde la case comme elle est.
2. Une tuile du registre donne leur total ; le filtre Opération « Pas encore
   en caisse » les retrouve. Son auteur les retrouve aussi sur sa page
   [À régler](#à-régler), annoncée en haut de chaque page.
3. Plus tard, l'auteur ou un gérant clique sur le bouton de l'écriture, dans
   le registre, sur la page d'activité du membre ou dans la recherche : « Sortir 58 septims de
   la caisse » ou « Mettre 60 septims en caisse » (le total de l'écriture).
   Toutes ses lignes comptent alors dans la caisse. Pour une écriture de
   plusieurs lignes, la confirmation les liste avec leur total.

### Le registre

- **Filtres** : opération, employé (le membre qui a inscrit la ligne),
  semaine, dates (§ Les filtres de semaine et de dates).
Les boutons qui changent une écriture sont les mêmes dans le registre,
sur la page d'activité d'un membre et dans la [Recherche](#recherche), pour
son auteur ou un gérant. Un
mouvement de stock fait à la main a les mêmes, dans l'historique de
la page Marchandises et l'activité de son auteur (voir [Annuler ou modifier un
mouvement de stock](#annuler-ou-modifier-un-mouvement-de-stock)) :

- **Une écriture d'une seule ligne qui compte** : « Modifier » et
  « Annuler » sur la ligne. Sur une carte (téléphone, fenêtre étroite), ils
  sont juste sous son prix, à droite.
- **Une écriture de plusieurs lignes qui comptent** : ses lignes n'ont pas de
  bouton à elles ; sa première ligne porte, là où une ligne seule a les
  siens, « Modifier les transactions » et « Tout annuler », l'un sous
  l'autre et de même largeur pour ne pas élargir la ligne. « Tout annuler » annule toutes les lignes qui comptent encore ;
  la confirmation les liste, et elles changent toutes ensemble, ou aucune
  (un achat dont la marchandise est déjà vendue bloque tout).
- **Annuler** : la ligne reste barrée, ne compte plus dans la caisse, et le
  stock revient à l'état d'avant. Pour n'annuler qu'une ligne d'une écriture
  de plusieurs, « Modifier les transactions » les liste une par une sous
  « Annuler une seule ligne ».
- **Rétablir** : à côté de « Annulée par … », sur la même ligne, la fait
  compter de nouveau, comme si on l'inscrivait à nouveau : une vente ressort
  du stock ce qui y reste (jamais sous zéro, comme une vente), un achat y
  remet sa quantité. L'annuler encore rend ce qu'elle a vraiment pris la
  dernière fois. Quand une écriture a au moins deux lignes annulées, un seul
  « Tout rétablir », sur sa première ligne, les rétablit toutes, à la place des
  boutons de chaque ligne.
- **Modifier une écriture** (« Modifier » ou « Modifier les transactions ») :
  une page avec le libellé (le motif pour un mouvement de caisse) et les
  septims de chaque ligne de l'écriture (lignes annulées exclues), le total
  avant et après, et, pour plusieurs lignes, « Tout mettre à 0 ». Seuls les
  libellés et les septims changent : le stock, les quantités, la marchandise
  et le statut *Pas encore en caisse* restent. La caisse, les tuiles et les totaux
  suivent, puisqu'ils sont recalculés depuis les lignes. Une vente ou un
  achat accepte 0, un mouvement de caisse au moins 1. L'enregistrement
  ramène là d'où l'on vient (le registre, qui confirme le nouveau total, la
  page d'activité ou la recherche) ; chaque ligne changée affiche « Modifiée par … ».
- **Une écriture = un bloc**, même d'une seule ligne, dans le registre comme
  dans l'activité d'un membre : une carte encadrée d'un trait fin, une barre
  dorée à gauche, un trait plus discret entre deux de ses lignes
  (en tableau, sous l'article, la quantité et les septims seulement), un espace entre deux cartes. La date, l'opération, le
  client, l'employé et les notes ne sont écrits que sur sa première ligne.

## Mouvement de caisse

- Fait entrer ou sortir des septims sans marchandise (salaires, apport du
  gérant…).
- Deux façons, au choix en haut du formulaire, l'une ou l'autre :
  - « Saisir un montant » (par défaut) : sens, montant, motif ;
  - « Compter le coffre » : on tape les septims comptés, l'app affiche le
    sens et le montant de l'écart avec la caisse, et met le motif
    « Correction de caisse » s'il est vide ; un compte égal à la caisse dit
    « La caisse est juste : rien à inscrire. » et ne s'inscrit pas. Le
    serveur recalcule l'écart avec la caisse du moment. Si des écritures ne
    sont pas encore en caisse, un encadré le dit, avec un lien vers elles
    dans le registre : à valider ou annuler avant de compter.
- Pour les deux : pour / de la part de, notes, et l'aperçu de la caisse
  après le mouvement.
- En saisissant un montant, une case « Pas encore mis en caisse » ou « Pas encore sorti de la caisse »,
  comme pour un achat ou une vente (voir [Pas encore en
  caisse](#pas-encore-en-caisse)).
- Seuls les gérants en inscrivent : un employé n'a ni le bouton ni la page,
  et le serveur refuse le geste. Les mouvements qu'un employé a inscrits
  avant restent au registre et dans son activité.
- Dans le registre : badge *Caisse* et son propre filtre.

## À régler

La page du membre connecté (`/<boutique>/a-regler`), où mène la
notification « À régler » du haut des pages. Elle ne montre que ce qu'il a
inscrit lui-même :

- **Mes septims** : ses écritures *Pas encore en caisse* et pas annulées,
  comme dans le registre, avec leur bouton « Mettre … en caisse » ou
  « Sortir … de la caisse » ; au-dessus, ce qu'il a en tout à mettre en
  caisse et à en sortir ; dans la carte du côté où tombe le solde, le
  bouton « Tout régler », à sa taille, qui donne ce solde :
  « Tout régler : mettre 7 septims en caisse » (ou « sortir … de la
  caisse », ou « rien à mettre ni à sortir »). Sa confirmation redit les
  deux totaux et le solde ; sur OK, toutes ses écritures *Pas encore en
  caisse* comptent dans la caisse d'un coup. Si une écriture est arrivée
  ou partie entre-temps (le solde a changé), rien n'est réglé et la page
  demande d'être rechargée.
- **Mon stock à déposer** : ses achats inscrits avec « Rappelle-moi de
  déposer ça dans le stock », pas annulés, du plus ancien au plus récent :
  leurs marchandises (« 3 × Peau de loup, 2 × Cuir »), la date et le
  vendeur. « C'est déposé » retire le rappel de tout l'achat ; le stock ne
  bouge pas, il a bougé à l'achat.
- **Mes fabrications en cours** : celles qu'il a lancées et pas encore
  posées (voir [Recettes](#recettes)), avec ce qu'elles doivent donner et un
  lien « Poser dans l'inventaire » vers la page Recettes.

Rien à régler : chaque partie le dit.

## Annonces

- Le tableau de la boutique : des parchemins épinglés sur du bois (titre,
  texte, auteur, date). Un parchemin montre son texte jusqu'à 28 lignes,
  sans cadre qui défile ; au-delà, il est enroulé, et « Dérouler » sous le
  texte montre la suite (« Enrouler » le referme). Ils se rangent en mosaïque
  selon leur hauteur : sous un parchemin court, le suivant de la colonne se
  cale juste dessous, à côté d'un long. Chacun fait au moins 280 px de large
  (deux par ligne sur un écran de 1280 px, quatre sur 1920 px). Quand moins
  de colonnes ne rendent pas le tableau plus haut (deux parchemins courts à
  côté d'un long), il en prend moins, aux parchemins plus larges, et les
  courts s'empilent l'un sous l'autre, dans l'ordre du tableau.
- Chacun en accroche avec « Afficher un parchemin » et choisit ce qui le
  fixe : couteau, hache nordique ou morceau de viande.
- L'auteur d'une annonce ou un gérant peut la décrocher, ou la modifier
  (crayon : titre, texte, attache). Elle garde sa place et sa date, et on
  revient au tableau d'où on est parti.
- En l'accrochant ou en la modifiant, son auteur ou un gérant peut cocher
  « Modifiable par tous les employés » (décoché par défaut) : tout membre de
  la boutique a alors le crayon. Seuls l'auteur et les gérants la décrochent
  et changent cette case ; les autres ne la voient pas en modifiant.
- 12 parchemins par page ici ; le Grand livre montre tout le tableau.

## Contacts

Les fournisseurs et les clients que la boutique veut suivre (pas forcément
tous), à l'adresse `/<boutique>/contacts`.

- Une carte par contact : son lieu, une note (qui il représente, ce qu'il
  fait de nos marchandises…), puis les marchandises de la boutique en deux
  listes, chacune à son prix d'une unité (« 0,17 septim / pièce ») : « Il nous vend »
  et « Il nous achète ».
- L'étiquette de la carte suit ces listes : Fournisseur, Client, Fournisseur
  et client, ou Contact tant qu'il n'a aucune marchandise.
  Couleurs : un fournisseur a la carte dorée de l'app, un client une carte
  bleue ; fournisseur et client, la carte dorée avec un bord bleu à gauche.
  Ce qu'un contact nous achète a son titre et ses prix en bleu.
- Un contact créé par un achat ou une vente (§ [Le formulaire d'achat ou de
  vente](#le-formulaire-dachat-ou-de-vente)) porte, sur sa carte et sa fiche,
  l'étiquette « Créé lors d'une transaction ».
- Une marchandise va dans un seul sens par contact : l'enregistrer dans
  l'autre sens la déplace, avec son nouveau prix.
- Une recherche, qui filtre pendant qu'on tape, trouve un nom, un lieu, une note
  ou une marchandise.
- Tout le monde les consulte. Seuls les gérants en ajoutent, les modifient
  (nom, lieu, note, marchandises, sens et prix) ou les suppriment, par les
  boutons de la page. La marchandise d'un prix se cherche en tapant, comme
  dans Achat / Vente.

## Carte

Les cartes de la boutique, à l'adresse `/<boutique>/carte` (menu « Carte »,
en tête du menu, avant « Grand livre » : Caillou la veut en avant,
2026-12-02) : les lieux que ses membres y notent, quelle que soit la boutique.
Tous les membres
de la boutique, employés compris, font tout ce qui suit, sur tous les points
et toutes les cartes : c'est collaboratif (Caillou, 2026-11-29).

- **La carte prend toute la fenêtre** (Caillou, 2026-12-03) : la page n'a
  ni en-tête (nom de la boutique, quatre boutons, membre), ni notification
  « À régler », ni pied de page.
  En haut, une barre : le titre « Carte », les onglets des cartes, le bouton
  « Déposer du stock » (pour poser sa récolte au retour de chasse : il ouvre
  le [Mouvement de stock](#mouvement-de-stock) avec « Déposer du stock » déjà choisi,
  Caillou, 2026-12-08), la ligne d'aide et « Points montrés » au bout.
  La barre tient sur une ligne : « Modifier la carte » est par-dessus la
  carte, en haut à droite (Caillou, 2026-12-07). La
  carte est dessous, collée au menu, au bord droit et au bas de l'écran ;
  elle s'ouvre en remplissant son cadre (un peu de l'image coupée au bord),
  ou entière quand le cadre est trop loin de sa forme (téléphone en hauteur).
  Au téléphone, elle garde la forme de l'image, sous le menu, jusqu'aux
  trois quarts de l'écran (sans « À régler » : « ça prend trop de place »,
  Caillou, 2026-12-03). Les panneaux (Réglages de la carte, Nouvelle carte, Créatures)
  suivent sous la carte : on y descend avec la barre de défilement ou la
  molette hors de la carte.
- **Plusieurs cartes** : chaque boutique a d'office la carte de **Bordeciel**,
  la carte routière d'UESP (domaine public, `public/cartes/bordeciel.png`), et
  celle de **Bruma**, la région autour de la ville sur la carte de Beyond
  Skyrim d'UESP (`public/cartes/bruma.jpg`) ; une boutique qui s'ouvre les
  reçoit aussi. Des onglets, dans la barre au-dessus de la carte, mènent à chacune (sauf s'il
  n'en reste qu'une) (`/<boutique>/carte/<n>`) ;
  `/<boutique>/carte` montre la première.
- **« Nouvelle carte »**, sous la carte : un nom (« Bruma ») et une image,
  que la page réduit à 4096 pixels de côté au plus, en JPEG d'au plus 3,5 Mo.
  Elle est rangée dans la base (`shop_maps`) et servie aux seuls membres de
  la boutique à `/<boutique>/carte/<n>/image`. La nouvelle carte s'ouvre.
- **« Réglages de la carte »** : la renommer, lui donner une autre image (les
  points gardent leur place, en proportion de l'image), ou la supprimer avec
  ses points après confirmation. On revient alors à la première carte.
- La carte se zoome (boutons, molette, pincement) et se fait glisser.
- **Elle s'ouvre verrouillée** (Caillou, 2026-11-29, « pour éviter les
  erreurs ») : on ne peut que la zoomer et la faire glisser. Par-dessus la
  carte, en haut à droite, le petit bouton doré « Modifier la carte » ; dans la
  barre, une ligne (« 67 points. Un lieu manque ou te semble faux ? Corrige-le. »,
  avec le nombre de points de la carte, Caillou, 2026-12-11) ; déverrouillée, « Clique pour ajouter
  ou modifier un point. » (Caillou, 2026-12-03). Un clic sur un
  point ouvre une petite fiche, comme celle qui le modifie : son nom, qui
  l'a posé (« Posé par Lomone. ») et les deux derniers autres membres qui
  l'ont modifié ou déplacé, le plus récent d'abord (« Modifié par Aela et
  Faendal. », Caillou, 2026-12-09) et un bouton « Modifier », qui
  déverrouille la carte et ouvre la fiche qui modifie ce point (Caillou,
  2026-12-20) ; un clic ailleurs montre un instant, à côté du
  curseur, un lien « Déverrouiller la carte » (Caillou, 2026-12-02) qui,
  comme **« Modifier la carte »**, la déverrouille pour ce qui suit, et « Verrouiller la carte » la referme, avec
  la fiche ouverte. Déverrouillée, elle se verrouille seule (et ferme sa
  fiche) après 5 minutes sans clic, touche ni molette sur la page (Caillou,
  2026-11-29 : qui revient sur la carte ne déplace rien sans le vouloir).
- **Déverrouillée, tout se fait sur la carte**, sans liste ni formulaire dessous, en le
  moins de gestes possible (Caillou, 2026-11-29) :
  - un point est **une créature avec leur nombre, ou un lieu**, jamais les
    deux, et peut avoir un nom (Caillou, 2026-11-29) : le nom n'est demandé
    que sans créature ni lieu, et le nombre (de 1 à 999, facultatif) que pour
    une créature. Il s'appelle
    « Grotte », « 3 × Mammouth » ou « Grotte · 3 × Mammouth » ;
  - un clic sur la carte y pose un nouveau point et ouvre une petite fiche
    par-dessus (sous la carte sur un téléphone). Sa créature est d'avance
    celle du filtre quand une seule créature y est cochée, sinon celle du
    dernier point ajouté ; sans elles, le champ est vide et dit
    « Sélectionner une créature » (« Autre » reste dans
    sa liste ; Caillou, 2026-12-01). Le curseur est dans « Créature ou lieu », ce
    qu'on choisit en premier (Caillou, 2026-12-01) : la créature se choisit
    en tapant une partie de son nom, comme une marchandise, puis le curseur
    passe au nombre (au nom sans créature) et Entrée l'ajoute ; Tab garde la
    créature proposée et passe au nombre. Un
    autre clic, ou le glisser, déplace le point avant de l'ajouter ;
  - **glisser un point le déplace et l'enregistre aussitôt**, sans ouvrir sa
    fiche (« … est déplacé. ») ;
  - un clic sur un point ouvre sa fiche : sa créature, leur nombre, son nom, qui l'a posé
    et ses deux derniers contributeurs,
    « Enregistrer » et « Supprimer » (après confirmation). Un clic ailleurs
    sur la carte ferme la fiche ;
  - au survol, un point montre son nom (celui d'un lieu reste affiché).
- Chaque point porte sur la carte l'emoji de sa créature (📍 pour « Autre »,
  le choix d'un point dont la créature n'est pas dans la liste ; il
  s'appelait « Sans créature », Caillou, 2026-12-07)
  et leur nombre en pastille, ou le symbole de son lieu.
- **Un point peut être un lieu** (Caillou, 2026-11-29) : il se choisit dans
  le même champ « Créature ou lieu » que les créatures, sous « Lieux » après
  elles (grotte, tertre, fort, tour de guet, ville, château, camp, mine,
  sanctuaire, ruine, repère, maison, ferme, écurie, temple, port, bateau ;
  `lib/places.ts`). Il s'affiche avec le symbole de ce lieu, dans le style de
  ceux dessinés sur les cartes (redessinés pour l'app), et son nom à côté,
  sans survol. Un lieu sans nom porte celui de son genre (« Tertre »).
  Dans la liste du champ comme dans « Points montrés », chaque lieu a son
  symbole devant son nom, aligné avec les emojis des créatures (Caillou,
  2026-12-03).
- **Un lieu liste ses créatures** (Caillou, 2026-12-30, #710 : les points
  posés autour d'une grotte s'empilaient) : sa fiche a, sous son nom,
  « Ajouter une créature », qui se cherche en tapant et ajoute une ligne
  (son emoji, son nom, son nombre, facultatif, de 1 à 999, et une croix qui
  la retire) ; le curseur passe à son nombre. Une créature n'y est qu'une
  fois. Sur la carte, le symbole du lieu porte en pastille le total de ses
  créatures comptées ; au survol, elles s'écrivent sous son nom, une ligne
  chacune (« 3 × Smilodon ») ; carte verrouillée, un clic sur le lieu les
  donne dans sa fiche, une ligne chacune avec son emoji (le téléphone n'a
  pas de survol). Le glisser les garde ; un lieu qui devient une créature
  ou « Autre » les perd, et une créature retirée de la liste quitte les
  lieux où elle était.
- **Les créatures** sont une liste par boutique, dans la base
  (`map_creatures`), commune à ses cartes : un emoji, un nom (unique dans la
  boutique) et un groupe (Animaux, Monstres ou Morts-vivants). À la place de
  l'emoji, une créature peut porter un dessin de l'app par son code, écrit
  comme Discord écrit ses emojis : `:troll:` (troll, fourrure brune),
  `:troll-des-glaces:` (fourrure blanche), un troll debout aux bras longs et à trois yeux,
  `:spriggan:`, une tête de bois effilée aux bois de cerf et aux yeux
  jaune-vert, sur un col de branches, dans un essaim de feuilles lumineuses,
  `:dwemer:`, deux engrenages de bronze doré qui s'engrènent, et
  `:ragnard-carbonise:`, le 🐀 de l'appareil passé en noir, bordé de braise,
  deux petites flammes sur le dos, `:loup:`, le 🐺 de l'appareil en gris
  plus foncé, et `:loup-des-glaces:`,
  `:smilodon-des-neiges:`, `:renard-des-neiges:`, le 🐺, le 🐅 et le 🦊 de
  l'appareil à la fourrure blanche
  (`lib/creature-marks.ts` ; Caillou, 2026-12-03, aucun emoji ne ressemblait
  aux trolls ni aux spriggans du jeu ; 2026-12-05, des engrenages aux couleurs
  dwemer pour leurs machines ; 2026-12-06, le 🐀 brûlé ; 2026-12-08, les bêtes
  des neiges en blanc, le loup plus foncé à côté, et 🐆 pour le smilodon des vallées). Le dessin s'affiche partout où l'emoji s'afficherait, à
  sa taille ; un code qui ne nomme aucun dessin est refusé. Les trolls, le spriggan, le loup et les bêtes
  des neiges de la liste de départ le portent, et ceux des boutiques déjà
  ouvertes qui avaient encore 👹, 🌿, 🐺 ou l'emoji de leur cousin l'ont pris,
  comme 🐆 pour le smilodon des vallées qui avait 🐅. Le panneau
  **« Créatures »**, sous la carte, en ajoute, change l'emoji, le nom ou le
  groupe de chacune, ou en retire une après confirmation : ses points restent,
  en « Autre », et ceux qu'elle nommait prennent son nom ; elle quitte les
  lieux qui la listent, ce que sa ligne (« · 2 lieux ») et la confirmation
  disent. Une boutique commence avec la liste de `lib/creatures.ts` :
  animaux (cervidés, chèvre, lièvre, renard, renard des neiges, loup, loup des
  glaces, ours, ours des cavernes, ours des neiges, smilodon, smilodon des
  neiges, smilodon des vallées, horqueur, mammouth, ragnard, ragnard
  carbonisé (ajouté aux boutiques déjà ouvertes le 2026-12-06), vasard, poisson
  carnassier), monstres (araignée géante, chaurus, troll, troll des glaces,
  spriggan, riekling, falmer, spectre de glace, atronach de flammes,
  atronach de givre, atronach de foudre ; ajoutés aux boutiques déjà ouvertes
  le 2026-12-01, sauf celles qui avaient déjà une créature de ce nom ;
  machines dwemer, ajoutées de même le 2026-12-05), morts-vivants (draugr, squelette).
- **« Points montrés »** ne garde sur la carte que les points des créatures
  et des lieux cochés, autant qu'on veut à la fois (Caillou, 2026-11-29 :
  « tous les loups et les loups des glaces » pour un parcours de chasse) ;
  aucun coché, il les montre tous. Une créature cochée montre aussi les
  lieux qui la listent, avec, sous leur symbole à la place du total, son
  emoji et son nombre (Caillou, 2026-12-30). Il ne propose que ceux qui ont des
  points, avec leur nombre (un lieu compte pour chacune de ses créatures). Ce qu'on tape dans le champ réduit sa liste ; un
  clic ou Entrée coche ou décoche, la liste restant ouverte, et « Tout
  montrer » décoche tout. Il revient sur « Tous » quand
  un point s'ajoute ; une créature ou un lieu qui n'a plus de point en sort.

## Gérer les marchandises

### Clients privilégiés

Une boutique peut avoir des clients privilégiés : des groupes de vendeurs à
qui elle rachète à leur propre prix. Le comptoir a les « Citoyens
d'Estemarche » (le cuir : 4 septims pour eux, 3 pour les autres) ; une
nouvelle boutique n'en a aucun. Un gérant les nomme, les renomme et les
supprime dans Gérer les marchandises, cinq au plus ; supprimer un groupe
efface ses prix, après une seconde confirmation.

Chaque marchandise a un prix de rachat par groupe. Vide, le groupe a le prix
habituel. La fiche d'une marchandise, sur la page Marchandises, en donne
une ligne dorée par groupe (« Rachat · Citoyens d'Estemarche »).

### Gérer les marchandises (gérants)

- S'ouvre par le bouton du même nom sur la page Marchandises, qui reste
  allumée dans le menu.
- Ajouter une marchandise et ses prix. Une marchandise se modifie par le
  crayon de sa ligne sur la page Marchandises (§ Stock et prix), plus par
  une liste ici.
- Nommer les clients privilégiés de la boutique (§ Clients privilégiés).
- Régler le prix de rachat du cuir par le forgeron, qui sert au bénéfice des
  peaux.
- Gérer les catégories (§ Catégories).
- En dernier, s'il y en a, les marchandises archivées, par nom, avec leur
  catégorie, « Restaurer », qui la ramène d'un clic, et « Modifier ».
  L'enregistrer ramène à Gérer les marchandises.
- Le formulaire d'une marchandise a, à côté d'« Enregistrer la
  marchandise », « Archiver » (« Restaurer » si elle l'est), qui enregistre
  aussi ce qui a été tapé. Archivée, elle quitte la page Marchandises et les
  choix d'Achat/Vente.
- Le formulaire d'une marchandise montre aussi ses « Noms alternatifs »,
  les noms du jeu retenus par les captures (§ Régulariser le stock), avec
  une ligne qui dit à quoi ils servent : la recherche et la lecture des
  captures. Chacun se retire par sa croix ; « Ajouter » (ou Entrée) en
  ajoute un, écrit comme l'app le retient (minuscules, sans accents ni
  pluriel). Ils s'enregistrent avec la marchandise ; un nom qu'une autre
  marchandise porte déjà est refusé en la nommant (Caillou, 2026-12-17,
  #610).
- Le formulaire d'une marchandise a la case « Hors activité des membres »,
  pour ce où chacun se sert, comme les flèches des chasseurs (360 par
  semaine, et d'autres à 15 septims les 80) : ses ventes, achats et
  mouvements de stock s'inscrivent comme les autres, stock et caisse
  compris, mais ne comptent dans la participation de personne, ni dans
  l'[activité d'un membre](#activité-dun-membre), ni dans les barres de
  Membres (Caillou, 2026-12-28, #704). Une fabrication qui en prend ou en
  pose compte toujours dans son bénéfice.

### Glisser pour ordonner

Les catégories se rangent en glissant : on saisit la poignée d'une ligne
(souris ou doigt) et les autres s'écartent pendant qu'on la déplace ; l'ordre s'enregistre quand on la lâche. Au clavier, les
flèches haut et bas sur la poignée la montent ou la descendent d'un cran.

### Catégories

- Chaque boutique a ses catégories de marchandises ; une nouvelle boutique
  commence avec une seule, « Autres marchandises ». Chaque marchandise est
  dans une catégorie de sa boutique.
- Un gérant les renomme, en ajoute et en supprime dans Gérer les
  marchandises. Deux catégories d'une boutique n'ont pas le même nom. Une
  catégorie ne se supprime que vide (marchandises archivées comprises), et
  la boutique en garde au moins une. Chaque catégorie dit combien de
  marchandises elle contient.
- Un gérant change leur ordre en les glissant par leur poignée (§ Glisser
  pour ordonner). La page Marchandises et les formulaires le suivent ;
  une nouvelle catégorie va à la fin.
- Le comptoir a Peaux, Viandes et venaison, Autres ressources et Composants
  alchimiques. Sa catégorie des peaux le reste même renommée : ses
  marchandises se transforment en cuir par lots (champs « Peaux par lot » et
  « Cuirs obtenus », transformation et bénéfice par lot dans la page
  Marchandises, total « Peaux en réserve »).
  Son Cuir, rangé dans Autres ressources, reste le cuir : total « Cuirs en
  réserve ». Sa catégorie des viandes le reste même renommée : total
  « Viandes en réserve ». Ces
  marques ne se règlent pas dans l'app : une autre boutique n'en a pas.

## Marchandises

La page (`/<slug>/inventaire`, l'entrée « Marchandises » du menu) réunit le
stock et les prix de la boutique, pour tous les membres. L'ancienne adresse
des Tarifs (`/<slug>/tarifs`) y mène.

### En tête

Les peaux en réserve (si la boutique a une catégorie des peaux), les cuirs
en réserve (si elle a du cuir) et les viandes en réserve (si elle a une
catégorie des viandes). Ni les septims en caisse (ils sont au Grand
livre), ni le nombre des autres marchandises.

### Stock et prix

Le bouton « Nouvelle marchandise » (§ Nouvelle marchandise) sur la ligne
du titre. Une recherche par nom (et par les noms du jeu, § Régulariser le
stock), qui filtre pendant qu'on tape, et un filtre par catégorie, puis le
nombre de marchandises qu'ils laissent. Puis une liste par
catégorie de la boutique, à son nom, dans son ordre ; une recherche ne montre
que les catégories où elle trouve ; si elle ne trouve rien, un seul « Aucune
marchandise ne correspond. ». Toutes les marchandises non archivées sont
listées, avec ou sans prix.

- Chaque marchandise est une ligne courte : son nom, son stock, son rachat et sa vente (« — » sans prix ; au
  téléphone, les deux prix sous le nom, chacun nommé). Un prix fixé pour un
  lot se montre pour une unité, à virgule : 15 septims pour 80 se lit
  « 0,19 septim » (deux décimales, ou deux chiffres significatifs sous le
  dixième, pour qu'un prix ne se lise jamais 0). Ainsi dans toute l'app :
  prix par défaut d'un achat ou d'une vente, prix de vente d'un contrat,
  prix des contacts (« 0,17 septim / pièce »). La saisie d'un tarif garde
  son prix pour un lot, en septims entiers comme dans le jeu. Sous la vente,
  son prix de gros (« 2 septims en gros »), pour le voir sans déplier.
- Toucher la ligne ouvre sa fiche dessous, un second toucher la ferme. La
  fiche donne les prix de rachat des clients privilégiés, le prix de gros
  avec son seuil (« Dès 200 : 2 septims »), pour une peau sa transformation
  (« 4 peaux → 2 cuirs »), et le bénéfice brut : pour une unité,
  aux prix de la ligne (« +0,097 septim / unité »), pour une peau par lot transformé et
  vendu au forgeron, dont le prix est rappelé sous la liste des peaux. Puis
  les boutons « Déposer du stock » et « Sortir du stock », qui ouvrent leur petit formulaire (quantité,
  motif) à leur place, et « Voir l'historique », qui ouvre la page de la
  marchandise (§ La page d'une marchandise).
- Une recherche qui ne laisse qu'une marchandise ouvre sa fiche d'elle-même.
- Pour un gérant, chaque ligne a au bout un crayon, qui ouvre la marchandise
  dans Gérer les marchandises ; l'enregistrer ramène ici.
- Chaque liste se trie en cliquant un en-tête (Marchandise, Stock, Rachat,
  Vente) : un clic du plus petit au plus grand (de A à Z pour les noms), le
  suivant dans l'autre sens, toutes les catégories ensemble. Les prix se
  comparent à l'unité (0,5 septim avant 1 septim) ; un
  prix vide reste en bas dans les deux sens. L'en-tête cliqué reste à sa
  place à l'écran. Au téléphone, les en-têtes sont
  des boutons au-dessus de la liste. Le tri ne dure que le temps de la page.

### Mouvement de stock

Le bouton « Mouvement de stock » (ici et sur le Grand livre) ouvre son
formulaire sur sa propre page. Sous le titre, à côté du retour, « Déposer
par captures » mène à cette page (et elle ramène ici, sur « Déposer du
stock »), comme on passe d'un achat à une vente (Caillou, 2026-12-12). Il fait entrer ou sortir des marchandises,
sans septims :

- le sens, « Déposer du stock » ou « Sortir du stock » (Caillou, 2026-12-08 ;
  déjà « Déposer du stock » quand on vient de la carte) ;
- une marchandise par ligne, sans cadre, alignée sur le reste du formulaire
  (Caillou, 2026-12-08), avec sa quantité et son stock après le
  mouvement (« Ajouter une marchandise », qui met le curseur dans la nouvelle ligne
  et garde le bouton à l'écran comme pour un achat, la corbeille, 25 au plus) ;
- un motif commun ;
- la case « Régularisation du stock », pour un mouvement qui remet le stock
  d'accord avec le coffre (voir [Les régularisations](#les-régularisations)),
  avec en petit et en gris dessous « Ce mouvement ne comptera pas dans ta
  participation à la semaine. » (Caillou, 2026-12-20).

Tout est inscrit ensemble ou rien, jamais sous zéro. L'enregistrement ramène
à la page Marchandises, qui le confirme. Dans l'historique et l'activité du membre,
les mouvements inscrits ensemble forment une carte, comme une écriture du
registre.

### Régulariser le stock

Le bouton « Régulariser le stock », pour les gérants seulement, est le
bouton principal de la page Marchandises, à droite de « Mouvement de stock » (qui reste le
principal pour un employé). Il ouvre sa
page (`/<slug>/inventaire/regularisation`). Le gérant y donne les captures d'écran
d'un coffre du jeu (la liste de SkyUI en plein écran, 16:9), prises de haut en
bas de la liste, triée par nom. La page dit comment les prendre : une capture, défiler en
gardant au moins 1 ligne de la précédente, une capture, et ainsi de suite
jusqu'au bas du coffre. Elle prévient que personne ne doit vendre ni acheter
pendant la régularisation : le stock prend les comptes du coffre au moment
d'inscrire, et une vente faite entre-temps serait effacée. Ensuite :

- Les captures sont lues dans le navigateur (OCR) : elles ne quittent pas
  l'ordinateur. Seule la colonne des noms est lue, quel que soit l'onglet du
  coffre (Tous, Nourriture, Ingrédients, Divers…) : l'icône « volé » et ce
  qui la suit ne font pas partie du nom. Elles se recollent dans l'ordre de
  la liste du coffre, que le jeu trie par nom, quels que soient leurs noms
  de fichier ou leurs dates : chacune prend sa place d'après le nom de sa
  deuxième ligne (la première peut être coupée).
- Une capture qui reprend des lignes déjà lues (le bas de la précédente, ou
  plus haut quand la liste a été remontée) n'ajoute que ce qui les suit.
  Les deux captures sont alignées ligne à ligne en tolérant les accrocs de
  l'OCR : une ligne lue autrement, coupée en haut de la capture ou manquée
  sur l'une des deux. La première ligne de la capture, souvent coupée en
  faisant défiler, peut être laissée de côté sans compter comme un accroc.
  Il faut deux fois plus de lignes communes que d'accrocs ; une seule ligne
  commune suffit quand c'est la dernière lue, sans aucun accroc. Si cette
  ligne est coupée au point d'être mal lue, rien n'est compté deux fois :
  la capture n'ajoute que sa lecture abîmée, un objet de plus à ignorer. Une ligne que seule la seconde a
  lue, entre deux lignes communes, prend sa place dans la liste ; quand une
  ligne est lue sur les deux, c'est la lecture de la capture la plus haute
  dans la liste qui reste. Les lignes d'un
  même objet s'additionnent, volées ou non : « (13) » compte 13, une ligne
  sans nombre compte 1. Les lettres que l'OCR confond (« a » et « o »,
  « i », « l » et « t ») ne séparent pas deux lignes.
- Au-dessus de la relecture, « À propos des captures » prévient d'une
  capture qui n'est pas en 16:9, d'une capture sans aucun objet lu, et de
  deux captures qui n'ont aucune ligne en commun alors que la seconde
  continue la liste dans l'ordre alphabétique des objets (une page manque
  peut-être).
- Un comptage relit au plus 300 objets, les premiers lus. Au-delà, « À
  propos des captures » nomme ceux qui ne sont pas comptés et dit de faire
  l'import en plusieurs fois.
- La relecture montre une ligne par objet lu, en colonnes : son nom et ses
  lignes (« 255 + 1 »), la marchandise qu'il est, son stock, son compte
  (modifiable) et l'écart entre les deux (« +70 » en vert, « −16 » en
  rouge, « = » sans écart ; une « * » quand d'autres objets comptent pour la
  même marchandise).
  La marchandise est trouvée par un nom du jeu déjà rattaché, puis par son
  nom, puis par l'animal d'une peau (« Peau de loup » est Loup). Sinon,
  l'objet est sur « Ignorer » et le gérant choisit.
- Toucher le nom d'un objet montre, sous sa ligne, les lignes des captures
  d'où il a été lu, découpées dans les captures. Une petite flèche devant le
  nom le signale : elle pointe à droite, puis vers le bas une fois déplié.
- Garde-fous, en orange :
  - un objet non reconnu d'au moins 6 reçoit la marchandise au nom le plus
    proche (une lettre sur six d'écart au plus, jamais une marchandise
    qu'un autre objet est déjà), « Proposée : confirmer » jusqu'à ce que
    le gérant la confirme ou en change ;
  - un compte dont l'OCR n'est pas sûr est entouré, jusqu'à ce que le
    gérant le change ou regarde ses lignes de capture ;
  - un écart de plus de 100, ou d'au moins 10 et de plus de la moitié du
    stock, porte un ⚠.
  « Mettre le stock à jour » montre d'abord « À vérifier avant
  d'inscrire » s'il en reste : chaque point mène à sa ligne, puis
  « Inscrire quand même » ou « Revenir à la relecture ».
- Les « Reconnus » sont à gauche, les « Non reconnus » à droite (l'un sous
  l'autre sur un écran étroit, les reconnus d'abord). Un objet reste dans sa
  partie quand le gérant change sa marchandise.
- Un objet non reconnu peut devenir une « Nouvelle marchandise » : son nom
  (le nom lu d'office) et sa catégorie se règlent sous sa ligne. Pour une
  boutique qui commence son inventaire, « Créer les N ignorés dans cette
  catégorie » le fait d'un coup pour tous les objets encore sur « Ignorer »,
  et « Ne plus créer les N nouvelles » le défait. Elles sont créées sans
  prix (à régler dans Gérer les marchandises) avec le reste du comptage,
  tout ou rien ; un nom déjà pris, même archivé, est refusé.
- Un nom du jeu rattaché à une marchandise d'un autre nom (« Deer Pelt » à
  Biche) est retenu par la boutique pour les comptages suivants, même lu
  avec une lettre de travers (« Wolf Peli »). C'est aussi un nom alternatif :
  partout où l'on cherche ou choisit une marchandise (page Marchandises,
  Contacts, les listes des formulaires), taper
  « deer » trouve Biche. Ils se voient et se changent dans le formulaire
  de la marchandise (§ Gérer les marchandises).
- Plusieurs objets rattachés à la même marchandise s'additionnent.
- « Mettre le stock à jour » donne à chaque marchandise comptée le stock
  compté, par des mouvements d'entrée ou de sortie avec le motif (« Régularisation
  du stock » d'office), inscrits ensemble comme un Mouvement de stock marqué
  « Régularisation », et ramène à la page Marchandises qui les confirme. Une marchandise déjà juste n'a pas
  de mouvement ; une marchandise absente des captures garde son stock.

### Déposer par captures

Le bouton « Déposer par captures », pour tous les membres, à gauche de
« Mouvement de stock » sur la page Marchandises, ouvre sa page
(`/<slug>/inventaire/depot-captures`). Un membre y met au coffre commun
quelques objets de **son propre inventaire** (Caillou, 2026-12-11, #516) :

- Il donne quelques captures de son inventaire, prises au coffre de la
  boutique, de son côté (la même liste SkyUI que le coffre), triée par nom,
  en gardant au moins 1 ligne de la capture d'avant. Pas besoin d'aller
  jusqu'au bas : seul ce qu'il coche compte.
- Elles sont lues comme pour la régularisation (lecture dans le navigateur,
  recollage, lignes d'un même objet additionnées, marchandise trouvée par un
  nom du jeu retenu, son nom, l'animal d'une peau ou un nom approchant,
  « Nom approchant » en orange ; « À propos des captures » au-dessus).
- « Marchandises de la boutique » liste les objets reconnus : une case à
  cocher, le nom lu et ses lignes (toucher le nom montre les lignes des
  captures), la marchandise (modifiable), son stock et la quantité à
  déposer, celle lue d'office. Tout y est coché d'office, sauf les
  marchandises que ce membre a laissées décochées à son dernier dépôt par
  captures : l'app les retient pour chaque membre, et les oublie dès qu'il
  les dépose (Caillou, 2026-12-16). Taper une quantité ou choisir une
  marchandise coche l'objet.
- « Autres objets », replié, liste le reste sur « Ignorer » : sa case ne se
  coche qu'une fois une marchandise choisie, et ce nom du jeu est retenu
  comme pour la régularisation. Il peut aussi devenir une « Nouvelle
  marchandise » (#517) : son nom (le nom lu d'office) et sa catégorie se
  règlent sous sa ligne ; elle est créée sans prix avec le dépôt, tout ou
  rien, et un nom déjà pris, même archivé, est refusé.
- « Chercher un objet » filtre la liste par le nom lu ou la marchandise.
- « Déposer N objets », avec un motif commun (« Dépôt de mon inventaire »
  d'office), inscrit une entrée en stock par marchandise cochée (les objets
  d'une même marchandise s'additionnent), ensemble comme un Mouvement de
  stock, et ramène à la page Marchandises qui les confirme. Le reste du
  stock ne bouge pas.

### Nouvelle marchandise

- Le bouton « Nouvelle marchandise » fait entrer en stock une marchandise
  qui n'existe pas encore.
- Tout membre la crée : nom, catégorie (parmi celles de la boutique, celle
  du filtre du stock d'office), unité, quantité, motif. Un employé
  la crée sans prix ; un gérant règle ses prix ensuite par le crayon de sa
  ligne.
- Un gérant a en plus la case « Ajouter des prix » : cochée, elle montre les
  mêmes champs de prix que Gérer les marchandises (achat, prix privilégiés,
  vente, gros, et transformation en cuir pour une peau), enregistrés avec la
  marchandise.
- Quand la recherche du stock ne trouve rien, le formulaire reprend le nom
  cherché.
- Un gérant a le bouton « Gérer les marchandises », à côté du titre de la
  page, qui mène à la page du même nom.

### Annuler ou modifier un mouvement de stock

Un mouvement de stock fait à la main (Mouvement de stock, Nouvelle
marchandise, Régulariser le stock) se corrige comme une écriture du
registre, par son auteur ou un gérant, dans l'historique des mouvements,
sur la page d'activité de son auteur et dans la recherche, avec les mêmes boutons (voir [Le
registre](#le-registre)) : « Modifier » et « Annuler » sur un mouvement
d'une seule marchandise, « Modifier les transactions » et « Tout annuler »
sur la première ligne d'un mouvement de plusieurs, « Rétablir » ou « Tout
rétablir » une fois annulé. Les mouvements nés d'un achat ou d'une vente
n'en ont pas : ils se corrigent par leur ligne du registre. Ceux d'une
fabrication non plus : ils changent avec elle (voir [Recettes](#recettes)),
ni ceux des marchandises prises pour un contrat (voir [Contrats](#contrats)).

- **Annuler** : ce qui est entré ressort du stock, ce qui est sorti y
  revient. Le mouvement reste barré, « Annulée par … », et ne compte plus
  dans le total « Inventaire » de l'activité. Refusé si le stock passerait sous
  zéro (« Impossible d'annuler : il ne reste que 3 Peau de lion en
  stock. ») ; pour plusieurs marchandises, toutes ou aucune.
- **Rétablir** : le mouvement compte de nouveau, comme la première fois ;
  refusé de même sous zéro.
- **Modifier** : une page (`/<slug>/inventaire/modifier/<id>`) avec la
  quantité de chaque marchandise du mouvement (annulées exclues), qui garde
  son sens (entrée ou sortie), au moins 1. Le stock suit l'écart, jamais
  sous zéro, tout ou rien. Pour plusieurs marchandises, « Annuler une seule
  ligne » les liste une par une. L'enregistrement ramène là d'où l'on vient
  (l'historique, avec ses filtres, la page d'activité ou la recherche) ; le mouvement
  affiche « Modifiée par … ». La même page a la case « Régularisation du
  stock », qui marque ou démarque tout le mouvement, avec dessous « Ce
  mouvement ne comptera dans la participation de personne à la semaine. » ; « Enregistrer » garde
  les deux.

### Les régularisations

Un mouvement de stock à la main est une régularisation ou non : la base le
retient pour chaque mouvement (Caillou, 2026-12-17, #614), au lieu de le
deviner à son motif. Sont des régularisations les mouvements de Régulariser
le stock, et ceux que leur auteur ou un gérant marque par la case
« Régularisation du stock » (Mouvement de stock, Modifier). Dans
l'historique, sur la page d'une marchandise et dans l'activité, leur motif
suit un badge « Régularisation ». Les mouvements inscrits avant, dont le
motif commence par « Régularisation », ont été marqués d'office.

### Historique des mouvements

- Chaque entrée ou sortie porte son motif.
- Le nom de la marchandise ouvre sa page (§ La page d'une marchandise).
- Recherche par marchandise, qui filtre pendant qu'on tape.
- Filtres : employé, sens (entrées ou sorties), semaine, dates (§ Les
  filtres de semaine et de dates).

### La page d'une marchandise

À `/<boutique>/inventaire/<id>`, pour tout membre, ouverte par « Voir
l'historique » dans sa fiche ou par son nom dans l'historique des mouvements
et dans le registre (Achat / Vente, accueil, À régler).
Une marchandise archivée garde sa page, marquée « Archivée ».

- Caractéristiques : sa catégorie, son stock, son rachat
  et sa vente, son prix de gros et ce que donne sa fiche (clients privilégiés,
  transformation, bénéfice brut), et ce que la boutique en a acheté et vendu
  (unités et septims des lignes du registre non annulées). Un gérant a un
  bouton « Modifier », qui ouvre la marchandise dans Gérer les marchandises ;
  l'enregistrer ramène à sa page.
- Historique : chaque mouvement de son stock, du plus récent au plus ancien
  (achats, ventes, fabrications, mouvements à la main, régularisations), avec
  les septims d'un achat ou d'une vente, et les mêmes boutons que
  l'historique des mouvements.

## Recettes

Ce que la boutique fabrique, à l'adresse `/<boutique>/recettes`, entre
Marchandises et Contrats dans le menu. Pas de septims : une fabrication ne
touche ni la caisse ni le registre, seulement le stock.

- **Une recette** a, pour une fabrication, ses **ressources prises** et ses
  **produits fabriqués** : au moins une marchandise de chaque, avec sa
  quantité (1 d'office), 25 au plus de chaque côté, une marchandise au plus
  une fois par côté. Elle n'a pas de nom à elle : elle porte celui de son
  premier produit. Tout membre en crée (« Nouvelle recette »), en modifie et
  en supprime (« Modifier », sur sa carte). Les lignes restent dans l'ordre
  où elles ont été écrites.
- **Les cartes des recettes**, par nom : ce qu'elle prend, avec le stock de
  chaque ressource (en rouge s'il n'en a pas assez pour une fois), ce
  qu'elle donne, et « De quoi la faire N fois » (la ressource la plus rare
  décide) ou « Ressources manquantes ».
- **Étape 1, « Prendre les ressources »** : sur la carte d'une recette, le
  membre dit combien de fois (1 d'office, 1 000 au plus). Les ressources
  sortent du stock, toutes ou aucune, jamais sous zéro (« Pas assez de Cuir :
  il en faut 12, il en reste 10. »), par des mouvements au motif
  « Fabrication : <recette> × 3 ». La fabrication est alors *en cours*.
- **Fabrications en cours**, au-dessus des recettes, de la plus ancienne à
  la plus récente : qui l'a lancée et quand, ce qu'elle a pris, et un champ
  par produit, prérempli avec ce que la recette donne pour ce nombre de
  fois.
- **Étape 2, « Poser dans l'inventaire »** : tout membre la termine. Les
  produits entrent dans le stock avec les quantités des champs (0 ou plus :
  une fabrication peut donner plus ou moins que prévu), par des mouvements
  au même motif. Elle quitte alors les fabrications en cours.
- **« Annuler la fabrication »**, pour son auteur ou un gérant, tant
  qu'elle est en cours : les ressources reviennent au stock, et ses
  mouvements restent barrés, « Annulée par … ».
- **Une marchandise archivée** reste dans les recettes qui l'ont, mais les
  bloque : leur carte dit « Marchandise archivée », sa ligne « Archivée : à
  remplacer », et « Prendre les ressources » est refusé en la nommant. Dans
  la recette modifiée, sa ligne arrive vide (les marchandises archivées ne
  sont pas proposées) avec sa quantité et son nom (« Cuir est archivée :
  choisis une autre marchandise, ou retire la ligne. »).
- Une fabrication garde le nom et les produits de sa recette au moment où
  elle a été lancée : modifier ou supprimer la recette ne la change pas.
- Les mouvements d'une fabrication sont dans l'historique de la page Marchandises et
  l'activité de qui les a faits, sans bouton « Modifier » ni « Annuler » :
  ils changent avec leur fabrication.
- Le bénéfice d'une fabrication posée compte dans l'activité de qui l'a
  lancée (voir [Activité d'un membre](#activité-dun-membre)).

## Contrats

Ce qu'on demande à la boutique (« cette semaine : 12 000 cuirs, 60 viandes
de worker et 60 peaux de loup »), à l'adresse `/<boutique>/contrats`, entre
Recettes et Contacts dans le menu.

- Un contrat a un nom, un client, une échéance et un prix facultatifs (les
  septims qu'on nous paiera à la livraison, entier, 0 ou plus), et les
  marchandises de la boutique qu'il demande, chacune avec sa quantité. La
  case « Livrable par tous les employés » (décochée par défaut, à la
  création comme sur sa fiche tant qu'il n'est pas livré) laisse tout membre
  le livrer. Sa carte et sa fiche disent le jour de sa création (« Créé le
  8 décembre 2026 », heure de Paris).
- « Nouveau contrat » prend tout d'un coup : nom, client, échéance et ses
  marchandises, une ligne chacune (« Ajouter une marchandise », la corbeille
  pour en retirer une ; 25 au plus, et une marchandise une seule fois dans
  tout le contrat). « Accepter aussi », sur une ligne, y ajoute une autre
  marchandise (« Ou », avec sa corbeille ; 5 par ligne au plus) : la
  quantité se remplit de n'importe quel mélange d'entre elles (« 1000
  Smilodon ou Smilodon des Neiges »). Le
  contrat créé, on revient aux Contrats. Le prix, s'il y en a un, s'affiche
  sur sa carte. Sa fiche (« Modifier ») ajoute,
  change ou retire ensuite une ligne, avec « Accepter aussi » de même :
  redemander la première marchandise d'une ligne remplace cette ligne, et
  une marchandise déjà sur une autre ligne est refusée. Chaque ligne déjà
  demandée y a aussi son « Accepter aussi », qui ouvre un champ « Ou » pour
  lui ajouter une marchandise, et une corbeille par marchandise ajoutée
  ainsi (« Ou Smilodon des Neiges ») ; sa première marchandise ne s'en va
  qu'avec la ligne (« Retirer »). « Modifier », sur la ligne, ouvre sur
  place sa marchandise et sa quantité (« Enregistrer », « Annuler ») : les
  marchandises acceptées aussi restent, une marchandise déjà dans le
  contrat est refusée, et sa marchandise archivée depuis reste proposée pour
  n'en changer que la quantité.
- Chaque partie de la page (en cours, « Livrés, argent attendu »,
  « Contrats payés ») range ses contrats par semaine de création, la plus
  récente en haut, chacune ouverte par un trait titré « Semaine 4 · du
  7 au 13 décembre 2026 », celle qui court comprise. Ce sont les semaines
  de la page [Semaines](#semaines), du lundi au dimanche, coupées à la fin
  de semaine déclarée ; un contrat créé à l'instant où une semaine finit
  est dans la suivante. Les contrats payés se paginent du plus récemment
  créé au plus ancien.
- En écrivant un contrat (« Nouveau contrat » comme « Demander une
  marchandise » sur sa fiche), chaque marchandise choisie montre, comme
  une vente, son stock (« En stock : 40 peaux ») et son prix de vente pour
  la quantité tapée, prix de gros compris, ou « aucun tarif ». Sous le
  prix du contrat, « Valeur à la vente » : ce que ses marchandises
  rapporteraient vendues au tarif (une ligne à plusieurs marchandises au
  tarif de la première), recalculée à chaque ligne, avec le
  nombre de celles sans tarif (« (1 sans tarif) ») ; une marchandise
  archivée depuis compte comme sans tarif. Dans « Nouveau contrat », le
  prix suit cette valeur tant qu'on n'en tape pas un ; un contrat dupliqué
  garde le prix de l'original, s'il en avait un.
- Une carte par contrat en cours : pour chaque marchandise, le stock
  d'aujourd'hui face à la quantité demandée (« 40 / 60 peaux »), une barre,
  et ce qui manque (« Manque 20 peaux ») ou « Prêt » ; un stock au-delà de
  la demande se dit (« 80 en stock »). En tête, la progression d'ensemble :
  la moyenne des marchandises, chacune comptant autant quelle que soit sa
  quantité, et combien sont prêtes (« 2 marchandises prêtes sur 3 ») ;
  un contrat d'une seule marchandise n'a que sa ligne, qui dit son
  pourcentage (« 50 % · Manque 5 peaux »). Une ligne à plusieurs
  marchandises les nomme toutes (« Smilodon ou Smilodon des Neiges »),
  compte leur stock additionné, et dit dessous celui de chacune
  (« Smilodon 600 · Smilodon des Neiges 400 »).
- L'étiquette dit « En cours », ou « Prêt à livrer » quand tout est en
  stock ; « Échéance passée » s'ajoute après le jour dit (heure de Paris).
- Le stock compté est celui de la page Marchandises : deux contrats qui demandent
  la même marchandise voient le même stock.
- « Prendre les marchandises », sur la carte et la fiche d'un contrat en
  cours prêt à livrer (rien tant qu'il manque du stock), les sort du stock
  au nom du membre qui les prend (d'une ligne à plusieurs marchandises, la
  première tant qu'elle en a, puis la suivante pour ce qui manque), le
  temps de les porter au client : la
  carte dit « Pris par Lomone » et n'en garde que les quantités, les autres
  contrats voient le stock sans elles, et ses marchandises ne changent plus.
  À la place viennent « Reposer les marchandises », qui les remet dans le
  stock, et « Livrer les marchandises ». Ces mouvements, au nom du contrat,
  ne se modifient ni ne s'annulent depuis l'historique du stock. Supprimer
  un contrat dont les marchandises sont prises les repose.
- Livrer et être payé sont deux étapes :
  - « Livrer les marchandises » (après confirmation), sur la carte d'un
    contrat dont les marchandises sont prises (page Contrats et Grand
    livre) et sur sa fiche, inscrit au registre une
    vente de ce qui a été pris, une ligne par marchandise, à son client,
    note « Contrat « nom » », à son
    prix partagé entre elles (au prorata de leur prix de vente quand toutes
    en ont un, sinon de leur quantité). La vente reprend leur sortie du
    stock au lieu de les sortir une seconde fois ; le serveur refuse de
    livrer un contrat dont personne n'a pris les marchandises. Avec un prix, la vente est « pas encore en caisse » au nom
    du membre qui livre (elle compte dans « À régler ») et le contrat passe
    sous « Livrés, argent attendu » (étiquette bleue du même nom) ; sans
    prix, elle est à 0 septim et le contrat passe tout de suite sous
    « Contrats payés ». Livré, ses
    marchandises ne changent plus, sa carte n'en garde que les quantités.
  - Le prix d'un contrat livré se change encore sur sa fiche (par un gérant,
    ou par le membre qui l'a livré, comme sa vente au registre) : le nouveau
    prix se partage entre les lignes encore comptées de sa vente au prorata
    de leurs septims (de leur quantité si l'une est à 0), marquées modifiées
    au registre, et la caisse suit ; enregistrer la fiche sans changer le
    prix ne touche pas à sa vente. Passé de 0 à un prix, la vente attend la
    caisse (« Livrés, argent attendu ») ; passé à 0, elle n'attend plus rien
    et le contrat est payé.
  - « Argent reçu » (sur sa fiche) ou « Mettre 900 septims en caisse » (son
    prix, sur sa carte sous « Livrés, argent attendu ») met les septims de
    cette vente en caisse, comme « Mettre en caisse » au registre : le
    contrat passe sous « Contrats payés » (étiquette « Payé », 12 par page).
    Terminé, sa carte est grisée et à demi transparente, ici comme au Grand
    livre ; elle reprend ses couleurs sous le pointeur ou quand un de ses
    boutons a le focus.
  - « Annuler la livraison » (après confirmation), payé ou non, sur sa
    carte (« Livrés, argent attendu » et « Contrats payés ») et sur sa
    fiche, annule sa vente au registre (les marchandises reviennent dans le
    stock) et remet le contrat en cours, sans quitter la page.
  - « Dupliquer », sur la carte d'un contrat payé (pour tout membre) et sur
    sa fiche, ouvre « Nouveau contrat » rempli comme lui : nom, client,
    échéance, prix, « Livrable par tous » et ses marchandises, sauf celles
    archivées depuis. On y change ce qu'on veut avant « Créer le contrat » :
    le nouveau est en cours, ni pris, ni livré, ni payé, et l'ancien reste
    payé.
  - Le contrat suit sa vente : la mettre en caisse au registre le dit payé,
    l'annuler entière au registre le remet en cours ; en annuler une ligne
    seule ne change rien au contrat. La rétablir au registre le livre de
    nouveau, tant qu'elle est la dernière vente du contrat ; une fois sa
    livraison annulée (« Annuler la livraison ») ou le contrat livré par une
    nouvelle vente, ou ses marchandises prises de nouveau, l'ancienne ne se
    rétablit plus (message d'erreur), pour
    ne pas compter le contrat ni sortir ses marchandises deux fois.
- Supprimer un contrat ne touche ni au stock (sauf ses marchandises prises,
  reposées) ni à une vente déjà inscrite par sa livraison.
- Tout le monde les consulte et en crée. Les gérants et le membre qui a
  écrit le contrat le modifient (nom, client, échéance, prix, marchandises :
  « Modifier » sur sa carte ouvre sa fiche), prennent ou reposent ses
  marchandises et le livrent ; les autres n'ont
  ni le lien ni le bouton, leur fiche les renvoie aux Contrats, et le serveur
  le refuse. Un contrat livrable par tous se prend et se livre aussi depuis
  sa carte par tout membre, qui n'a pas sa fiche pour autant. Seuls les gérants, qui
  tiennent la caisse, disent l'argent reçu (« Argent reçu », « Mettre … en
  caisse »), annulent une livraison ou suppriment un contrat : la fiche de
  l'auteur n'a pas ces boutons, la carte d'un employé non plus, et le
  serveur le refuse.

## Activité d'un membre

### Qui la voit

| Membre | Accès |
| --- | --- |
| Employé | la sienne seulement, en cliquant sur son nom en haut à droite |
| Gérant | la sienne de la même façon, et celle de tous par le bouton « Activité » de chaque ligne de Membres |

### Ce qu'elle montre

Ce que le membre a fait sur une période, par défaut la semaine en cours
(voir [Semaines](#semaines) ; l'en-tête dit laquelle).
Ses filtres sont ceux des barres de la page Membres (voir [Rôles et
comptes](#rôles-et-comptes)) : « Semaine » (on
la cherche en tapant) montre aussitôt une semaine, bornée à
l'heure où elle commence et finit, et écrit ses jours dans « Du » / « Au »,
et « Du » / « Au » puis « Filtrer » des
dates choisies, qui l'emportent ; « Semaine en cours » ramène à la
période par défaut. Le bouton « Activité » de Membres l'ouvre sur la semaine ou les
dates que Membres montrait, et « Retour aux membres » y ramène avec celles
de l'activité. Tout tient dans une seule liste paginée : ses
achats, ventes, mouvements de caisse et mouvements de stock faits à la main
(ceux des achats et des ventes sont leur ligne), ainsi que ses mouvements de
fabrication et les marchandises qu'il a prises pour un contrat, sans
boutons : ils changent avec leur fabrication ou leur contrat. Les colonnes « Client /
vendeur » et « Notes / motif » : un mouvement de stock n'a ni client ni
vendeur, son motif est dans la seconde. Le membre lui-même et les gérants
y ont les boutons du registre sur ses achats, ventes, mouvements de caisse
et mouvements de stock (mettre en caisse, modifier, annuler, rétablir : voir
[Le registre](#le-registre) et [Annuler ou modifier un mouvement de
stock](#annuler-ou-modifier-un-mouvement-de-stock)).

En tête, le **bilan en caisse**, en grand : ventes − achats ± mouvements de
caisse, sans les marchandises hors activité, ce que la caisse a gagné ou
perdu par ce membre sur la période ; sa ligne d'explication le dit. À
côté, en plus petit, les trois totaux qui le font, et à part l'inventaire,
puis juste en dessous la fabrication, qui ne sont pas de l'argent de la
caisse :

| Total | Ce qu'il compte |
| --- | --- |
| Bilan en caisse | ventes − achats + entrées − sorties de caisse |
| Ventes | septims encaissés |
| Achats | septims payés |
| Mouvements de caisse | septims entrés − sortis, sans marchandise |
| Inventaire, à part | unités entrées et sorties à la main (hors achats, ventes, fabrications, marchandises prises pour un contrat et régularisations), et leur valeur au prix de rachat d'aujourd'hui : ce que la boutique lui aurait payé |
| Fabrication, à part | bénéfice des fabrications qu'il a lancées et qui ont été posées sur la période, par qui que ce soit : leurs produits au prix de vente d'aujourd'hui, gros compris, moins leurs ressources au prix d'achat d'aujourd'hui ; avec le nombre de fabrications et ces deux montants |

Ne comptent pas :

- les lignes annulées ;
- les ventes, achats et mouvements de stock d'une marchandise « Hors
  activité des membres » (§ Gérer les marchandises), hors fabrications :
  ils restent dans la liste, un badge « Hors activité » après leur article ;
- les lignes *Pas encore en caisse*, qui portent ce statut dans la liste,
  ainsi que le bouton de leur écriture ;
- dans la valeur de l'inventaire, une marchandise sans prix de rachat ; la
  page le dit ;
- les fabrications en cours ou annulées ; dans leur bénéfice, un produit
  sans prix de vente ou une ressource sans prix d'achat ; la page le dit.

## Recherche

À `/<boutique>/recherche`, « Recherche » dans le menu, pour tout membre
(Caillou, 2026-12-30, #720) : retrouver un texte écrit dans un mouvement,
quel qu'en soit l'auteur.

- Un champ, « Chercher un texte », qui filtre pendant qu'on tape, sans tenir
  compte des majuscules. Vide, la page montre tout.
- Des filtres, comme le registre : opération (ventes, achats, mouvements
  de caisse, mouvements de stock, pas encore en caisse), employé, semaine,
  dates (§ Les filtres de semaine et de dates). Un choix s'applique aussitôt,
  sans bouton « Filtrer » (une date tapée au clavier, une fois finie).
  Sur grand écran, le texte, l'opération et l'employé sont sur une
  ligne, la semaine et les deux dates sur la suivante. Ils se gardent quand
  on tape un autre texte ; « Tout afficher » retire tout, texte compris. Rien
  trouvé : « Aucun mouvement ne correspond. »
- Il fouille d'un coup les achats, les ventes et les mouvements de caisse
  (article, client ou vendeur, notes, motif), et les mouvements de stock
  (marchandise, motif) : faits à la main, de fabrication, ou pris pour un
  contrat. Ceux d'un achat ou d'une vente sont leur ligne, comme dans
  l'activité d'un membre.
- Au-dessus des mouvements, les marchandises (nom ou nom du jeu) et les
  contacts (ce que trouve la recherche de Contacts) qu'il trouve, chacun un
  lien : vers la page de la marchandise, vers Contacts cherché sur son nom ;
  24 de chaque au plus, par nom.
- Les mouvements trouvés tiennent dans une seule liste paginée, du plus récent au plus
  ancien, celle de l'[activité d'un membre](#activité-dun-membre) avec
  en plus la colonne « Employé », et son nombre d'opérations.
- L'auteur d'une ligne et les gérants y ont ses boutons (mettre en caisse,
  modifier, annuler, rétablir), qui ramènent à la recherche ; les autres
  la voient sans bouton.

## Les bardes de Libreciel

- `/les-bardes-de-libreciel` : une page à part des boutiques, qui s'ouvre
  sans compte : l'album des bardes de Keizaal, à écouter d'une traite (en
  faisant la vaisselle ou du sport). En haut, un petit bandeau : le titre
  (« Les bardes de Libreciel », et pour rire, environ une fois sur quatre,
  « Les bardes de Bordelibre » ; l'onglet et l'aperçu gardent le vrai nom),
  la connexion et l'envoi, qui s'ouvre dans une fenêtre par-dessus la page
  (rien ne bouge en dessous ; « Fermer », Échap ou un clic à côté la
  ferment) ; puis les musiques, la dernière envoyée en tête, chacune avec son titre et son
  artiste, et combien de fois elle a été écoutée (« 3 écoutes ») ; sans
  musique, « Aucune musique pour l'instant. ». Le bandeau et la recherche
  restent en haut de l'écran : seules les musiques défilent dessous (un
  lien vers une musique l'arrête sous la recherche). Sur un écran bas (un
  téléphone tenu à l'horizontale), ils défilent avec elles, pour laisser
  voir les musiques. Une écoute compte une fois
  dix secondes entendues (la moitié d'une musique plus courte), une fois
  par lecture : une musique passée aussitôt, ou sautée par la barre, ne
  compte pas. Un visiteur sans compte compte aussi.
- **Le lecteur**, en bas de l'écran, sur le modèle des
  [deux minutes du peuple](https://github.com/JeSuisUnCaillou/deuxminutesdupeuple) :
  le temps écoulé, la musique en cours (« Choisis une musique » avant), sa
  durée, une barre pour avancer, le volume et « Couper le son »,
  précédente / lecture / suivante, la répétition et « Lecture aléatoire ».
  La répétition passe, à chaque toucher, de rien à l'album (« Répéter
  l'album », allumé d'abord), puis à la musique (« Répéter la musique »),
  puis de nouveau à rien (« Ne plus répéter ») ; répéter la musique éteint
  l'aléatoire, et l'aléatoire allumé pendant qu'elle se répète répète
  l'album à la place, comme aux deux minutes du peuple. Toucher une musique
  de la liste la joue et la marque. Une musique finie reprend du début
  quand elle se répète (une écoute de plus), sinon laisse la place à la
  suivante ; après la dernière, l'album reprend du début s'il se répète,
  sinon s'arrête. « Suivante » et « Précédente » changent de musique même
  quand elle se répète, et font alors le tour de l'album. En
  aléatoire, la suivante est tirée parmi celles pas encore jouées (toutes de
  nouveau quand l'album se répète, sinon il s'arrête une fois chacune
  jouée), et « Précédente » revient à celle jouée avant. « Précédente »
  après trois secondes revient au début de la musique ; avant d'avoir rien
  choisi, « Lecture » joue la première et « Précédente » la dernière. Une
  musique qui ne se charge pas (réseau coupé, fichier absent) est sautée,
  dans le sens où l'on allait. La lecture continue écran
  éteint ou dans un autre onglet, et se commande depuis l'écran verrouillé
  du téléphone ou les boutons d'un casque : ses raccourcis montrent le titre,
  l'artiste, le luth des bardes et où en est la musique. Une fois une musique écoutée
  (comme pour les écoutes), la suivante se charge déjà : écran éteint, le
  téléphone peut couper le réseau de la page à la fin d'une musique, et la
  suivante joue quand même. Sur Android, un son qu'on n'entend pas tourne en boucle sous
  les musiques, de la première lecture à la pause ou à la fin de l'album :
  sans lui, écran verrouillé, Android coupe le son de la suivante.
- **Lien vers une musique** : la musique jouée met son nom dans
  l'adresse, son artiste puis son titre, sans accents ni majuscules, joints
  par des tirets (`/les-bardes-de-libreciel?musique=lydia-le-serment`), sans ajouter
  de pas à l'historique. Collé sur Discord, ce lien montre en aperçu le
  titre et l'artiste (« Le Serment · Lydia »). Deux musiques au même artiste et au même titre : la
  plus ancienne garde le nom, la suivante prend `-2`, puis `-3`… Le lien
  suit les noms : corriger l'artiste ou le titre le change, et supprimer
  l'aînée de deux jumelles rend son nom à la cadette. Un nom sans
  lettre ni chiffre garde `musique-12`. Les anciens liens, par une ancre
  (`#lydia-le-serment`, `#musique-12`), jouent toujours leur musique, et
  l'adresse prend la nouvelle forme ; leur aperçu reste celui de la page,
  Discord ne voyant pas l'ancre. Ce lien, copié et ouvert ailleurs (ou collé dans le même
  onglet), va à cette musique et la joue ; un navigateur qui refuse de jouer
  avant un premier toucher la montre prête dans le lecteur, et « Lecture »
  la lance.
- **Chercher** : au-dessus des musiques, « Chercher une chanson ou un
  artiste » garde celles dont le titre ou l'artiste contient le texte
  (sans tenir compte des accents ni des majuscules), et « Artiste », un
  choix qui se cherche en tapant, n'en garde qu'un (« Tous les artistes »
  d'abord). Le lecteur n'enchaîne alors que les musiques gardées ; celle en
  cours continue même si le filtre la cache. Rien de gardé : « Aucune
  musique ne correspond. ».
- Elle n'a aucun lien vers les boutiques : elle n'est pas pour leurs
  membres. Seule la carte de Mes boutiques mène d'elles aux bardes. Son
  onglet porte son nom et son dessin (un luth et une note) ; son adresse
  collée dans Discord s'annonce « Les bardes de Libreciel », « Les musiques
  des bardes de Libreciel. », avec ce dessin, sans rien du Codex.
- Son adresse est réservée : aucune boutique ne la prend. Sa première
  adresse, `/les-bardes-de-libre-ciel`, y mène.
- **Se connecter** : en haut, « Pour ajouter une musique » puis « Se
  connecter avec Discord » (quand l'app Discord est configurée). Celui qui
  a le rôle « Barde de libreciel » sur le serveur Discord des bardes
  devient un **barde** qui envoie : ce bouton demande à Discord de laisser
  l'app lire ses rôles sur ses serveurs, et il garde l'envoi ensuite.
  Sans ce rôle, Discord ne fait de personne un barde : la page dit « Il
  faut le rôle « Barde de libreciel » sur Discord pour envoyer des
  musiques. ». Les bardes qui avaient déjà l'envoi (par un lien
  d'invitation, avant leur retrait, ou en ayant envoyé une musique avant
  les invitations) le gardent sans ce rôle. Il n'y a plus de lien
  d'invitation de barde : une ancienne adresse
  `/les-bardes-de-libreciel/invitation/<jeton>` mène à la page des bardes.
  Le compte d'un barde prend son nom Discord, mis à jour à chaque
  connexion ; la page montre « Connecté : » son nom et « Se
  déconnecter ». Une connexion annulée ou refusée par Discord le dit sur
  la page.
- Les bardes sont à part des membres des boutiques, comme une boutique de
  plus : un barde connecté n'entre dans aucune boutique, et un membre
  connecté à sa boutique n'est pas barde sans se connecter ici. Les deux
  connexions ont chacune leur cookie et ne se ferment pas l'une l'autre.
- **Envoyer une musique** (barde qui envoie, connecté) : dans le bandeau, « Envoyer une
  musique » ouvre le formulaire dans une fenêtre : un fichier, un titre (100 caractères au
  plus) et un artiste (60). Formats MP3, OGG, M4A,
  AAC, FLAC, WAV ou WebM, 15 Mo au plus : une bonne chanson de cinq minutes
  passe. Le bouton montre l'avancée de l'envoi ; la musique arrive alors en
  tête de la liste et « « titre » est en ligne. » le dit.
- Sont refusés, avec un message : un fichier trop lourd, un fichier qui
  n'est pas de l'audio (même renommé en .mp3 : l'app lit ses premiers
  octets), une 31ᵉ musique du même barde (« Tu as déjà 30 musiques : c'est
  le plus. »), et toute musique quand l'album atteint 900 Mo (« L'album est
  plein. »), pour rester dans l'offre gratuite.
- **Modifier ses musiques** (barde connecté) : dans la liste, un crayon à
  gauche du titre de chacune de ses musiques, et seulement des siennes,
  ouvre « Modifier la musique » dans une fenêtre : son titre et son artiste
  à changer (« Enregistrer », « Enregistré. ») et « Retirer », qui demande
  confirmation puis l'ôte de l'album pour tout le monde, fichier compris.
  Un titre ou un artiste vide est refusé.

## Rôles et comptes

### Comptes et boutiques

- Un compte (identifiant, mot de passe, nom affiché) peut appartenir à
  plusieurs boutiques, avec un rôle dans chacune (`shop_members`).
- Un compte sans boutique où il est actif ne peut plus se connecter, sauf
  le super admin.
- Seul le super admin ouvre une boutique : pour lui, ou pour quelqu'un
  d'autre par un lien d'invitation (voir [Mes boutiques](#mes-boutiques)).
- Un compte peut être lié à un compte Discord, par son propriétaire (voir
  [Connexion](#connexion)) ou par le super admin (page « Modifier » du
  compte). Un compte Discord n'est lié qu'à un seul
  compte. Discord ne crée un compte que par un lien d'invitation (un compte
  de barde, sur la [page des bardes](#les-bardes-de-libreciel), est à part).

### Qui peut quoi

| Rôle | Peut |
| --- | --- |
| **Super admin** | tout ce que fait un gérant, dans toutes les boutiques ; seul à ouvrir une boutique ; seul à pouvoir modifier son propre compte (nom, rôle, mot de passe) |
| **Gérant** | Gérer les marchandises ; sur la page Membres, ouvrir l'activité de chacun ; régulariser le stock ; inscrire un mouvement de caisse ; nommer les titres de la boutique et les donner (« Gérer les titres », « Modifier ») ; créer les comptes des employés de sa boutique (identifiant + mot de passe provisoire), ou un lien d'invitation d'employé (avec un nom facultatif), sur la page « Inviter un employé » ; voir les liens pas encore utilisés, avec « Copier » ; changer le nom, le rôle et le mot de passe d'un compte (« Modifier ») ; désactiver un compte dans sa boutique |
| **Employé** | les pages de sa boutique, sauf Gérer les marchandises, Régulariser le stock et Mouvement de caisse, et sauf les gestes que les sections ci-dessus réservent aux gérants |

- La page Membres, ouverte à tous les membres, ne montre que les membres de
  la boutique. Un employé y voit la liste, les badges et les barres, sans
  « Inviter un employé » ni « Gérer les titres », ni la colonne des boutons
  « Activité », « Modifier » et « Désactiver » : ces pages-là lui restent
  fermées.
- Le bouton « Inviter un employé », dans l'en-tête de la liste des comptes,
  mène à sa page (`/<boutique>/membres/inviter`, réservée aux gérants) :
  « Créer un compte » d'un côté, « Lien d'invitation » de l'autre, avec les
  liens pas encore utilisés en dessous.
- Au-dessus de la liste, trois badges comptent les gérants (super admin
  compris), les employés et les comptes désactivés de la boutique.
- Le bouton « Gérer les titres », à côté, mène à sa page
  (`/<boutique>/membres/titres`, réservée aux gérants) : les titres que la
  boutique donne à ses membres (« Flèche d'argent », « Flèche de bronze »),
  du plus haut au plus bas. On en ajoute, on les renomme, on les range en
  glissant leur poignée (ou avec les flèches du clavier), on les supprime.
  Chaque titre a une couleur, à choisir dans une liste fixe, ou aucune : elle
  colore son badge, sur la page Membres comme ici.
  Chaque titre dit combien de membres le portent ; supprimé, il laisse ses
  membres sans titre. Deux titres d'une boutique n'ont pas le même nom. Un
  titre ne change aucun droit : seul le rôle en donne.
- Chaque compte tient sur une ligne : nom, identifiant, badges (rôle, puis
  titre s'il en a un), et les
  boutons « Activité », « Modifier » et « Désactiver ». Sur un écran étroit,
  la ligne devient une fiche.
- Le badge « Super admin » n'est que sur la ligne du super admin, et lui
  seul le voit : pour les autres gérants, c'est un gérant.
- Sur chaque ligne, trois barres fines, l'une au-dessus de l'autre, coupées
  chacune en dix sections pour lire la dizaine de pour cent, montrent
  la part du compte dans la période : des septims des ventes de la boutique,
  de ceux de ses achats (lignes annulées exclues, celles pas encore en caisse
  comptées), et des unités mises dans le stock à la main (comme « Ses
  totaux » de son activité : ni achats, ni contrats, ni fabrications, ni
  régularisations). Les marchandises « Hors activité des membres » ne
  comptent dans aucune des trois barres. Par
  défaut, la période est celle de l'activité d'un membre : la semaine en
  cours. Une ligne de filtres la dit et la change : « Semaine » (on la
  cherche en tapant, comme sur la page Semaines, la plus récente en tête)
  montre aussitôt une autre semaine et écrit ses jours dans « Du » / « Au »,
  et « Du » / « Au » puis « Filtrer » des dates choisies, qui l'emportent ;
  les pages de la liste et le bouton
  « Activité » gardent la période.
  Dans la barre des ventes, ses ventes de [contrats](#contrats) (celles
  qu'il a livrées) sont en vert foncé, au bout de sa part à droite, le reste
  de ses ventes en vert avant elles (Caillou, 2026-12-19). Pas de
  pourcentage écrit à côté des barres : ça alourdit (Caillou, 2026-12-19).
  Sous les filtres, la couleur de chaque barre, et « contrats » en vert
  foncé. Le survol d'une barre donne ses pourcentages (« 5 % des ventes,
  16 % des achats, 3 % des mises en stock », et « 40 % des ventes dont 10 %
  en contrats » quand il en a livré).
- Les [régularisations](#les-régularisations) ne comptent pour personne,
  pas même pour qui les a inscrites (Caillou, 2026-12-17, #615) : la
  ligne « Régularisation du stock », au pied de la liste sur chacune de
  ses pages, à part des membres, n'a qu'une barre, à la place de celle des
  mises en stock : en bleu foncé à gauche la part des régularisations dans
  toutes les mises en stock, en bleu à droite celle des membres (Caillou,
  2026-12-17). Son survol dit « 60 % des mises en stock sont dues à la
  régularisation » ; la légende a « régularisation » en bleu foncé. La part de
  chaque membre se compte sur les mises en stock des membres seulement,
  sans elles : une grosse régularisation n'écrase pas leurs barres
  (Caillou, 2026-12-17).
- « Modifier » ouvre la page du compte (`/<boutique>/membres/<id>/modifier`,
  réservée aux gérants) : « Nom, titre et rôle », puis « Mot de passe », un nouveau
  mot de passe à transmettre à la personne. Le titre se cherche en tapant,
  parmi ceux de la boutique, ou « Aucun titre ». Le sélecteur de rôle passe de
  Gérant à Employé et retour ; il n'est ni sur la page d'un compte désactivé
  ni sur celle du gérant connecté, qui n'y change que son nom et son titre, sans « Mot de
  passe ». Seul le super admin ouvre la page de son compte : les autres
  gérants n'ont pas « Modifier » sur sa ligne.
- Pour le super admin seulement, la page « Modifier » a aussi un bloc
  « Discord » (#682) : le compte Discord lié (« Lié à Nom (@nom) ·
  identifiant 1234… »), ou « Aucun Discord lié ». Il y renseigne
  l'identifiant numérique Discord, qui lie le compte tout de suite, ou le nom
  d'utilisateur Discord (avec ou sans @) : la première connexion avec
  Discord de ce nom d'utilisateur entre alors dans ce compte et le lie
  (« Lié à la première connexion de @nom » d'ici là). Le champ vidé délie
  Discord, refusé pour un compte sans mot de passe. Un Discord déjà lié ou
  attendu par un autre membre est refusé. Changer le Discord d'un compte
  ferme ses sessions, comme le lier depuis Mon compte (le
  super admin qui change le sien reste connecté sur cet appareil). Chaque
  connexion avec Discord met à jour le nom et le nom d'utilisateur Discord
  gardés.
- Désactiver se fait par le bouton « Désactiver » de la ligne, et
  « Réactiver » rend le compte employé de la boutique. Ces boutons ne sont ni
  sur la ligne du gérant connecté ni sur celle du super admin, et le serveur
  refuse ces gestes, comme ceux de la page « Modifier », à qui n'en a pas le
  droit.
- Les comptes désactivés ont leur propre table, sous la liste et repliée :
  « 3 désactivés » la déroule d'un clic. Elle a les mêmes colonnes, avec
  « Réactiver » pour le gérant, et n'est pas coupée en pages. Les comptes
  désactivés ne comptent pas dans le nombre de membres de Mes boutiques.
- Chacun change son mot de passe avec la clé, en haut à droite.

### Le super admin

- Au premier lancement, la page de connexion crée le compte du gérant, qui
  est aussi le super admin : il est gérant dans toutes les boutiques.
- Aucun autre gérant ne peut le rétrograder, le désactiver ni changer son mot
  de passe.
- Dans une base qui existait avant ce rôle, la migration le donne au compte
  `jesuisuncaillou` (le propriétaire), s'il existe.

### Connexion

- Un visiteur non connecté qui ouvre une page d'une boutique passe par la page
  de connexion, puis revient sur cette page, avec ses filtres (paramètre
  `suite` de `/connexion`).
- Seul un chemin de l'app elle-même est suivi ; tout autre lien ramène à `/`.
- Un compte qui ouvre une boutique où il n'a pas de rôle revient à `/` ; un
  employé qui ouvre une page de gérant revient au Grand livre de sa
  boutique.
- Sur une preview seulement, un lien de connexion signé (voir le README)
  ouvre la page qu'il nomme déjà connecté, comme le super admin ou comme le
  compte qu'il désigne. Un lien expiré, mal signé, d'un compte qui ne peut
  plus entrer, ou ouvert en production, mène à la page de connexion, qui
  revient ensuite à cette page.

#### Avec Discord

Le bouton « Se connecter avec Discord » apparaît sous le formulaire quand
l'app Discord est configurée (voir le README).

- Un compte Discord lié entre directement, puis revient sur la page demandée,
  comme avec le mot de passe. Un compte sans boutique où il est actif est refusé (« Ce
  compte n'a plus accès à aucune boutique. »).
- Un compte Discord lié à personne ne fait entrer personne, sauf si le
  super admin a donné son nom d'utilisateur à un compte (page « Modifier ») :
  il entre dans ce compte et le lie. Sinon, la page de
  connexion le dit (« Ton compte Discord X n'est encore lié à aucun
  membre… ») et propose d'entrer une fois avec l'identifiant et le mot de
  passe : ce compte-là est alors lié à ce Discord, pendant dix minutes. Sans
  compte, il faut un lien d'invitation (voir [Invitation](#invitation)). « Ce
  n'est pas mon compte Discord » l'oublie sans rien lier.
- Discord refusé ou en erreur, ou un retour qui ne vient pas de la demande
  faite par ce navigateur : « La connexion avec Discord n'a pas abouti.
  Réessaie. »

#### Lier Discord depuis Mon compte

- La page Mon compte (la clé, en haut à droite) a un bloc Discord :
  « Lier mon compte Discord » passe par Discord et revient lié ; une fois
  lié, elle montre le nom Discord et « Délier Discord ».
- Un compte ouvert avec Discord seul n'a pas de mot de passe : Mon compte lui
  propose « Choisir mon mot de passe » (sans mot de passe actuel), et ne lui
  laisse pas délier Discord avant, sinon plus rien n'ouvrirait le compte.
- Un compte Discord déjà lié à un autre membre est refusé (« Ce compte
  Discord est déjà lié à un autre membre. »).
- Lier ou délier Discord ferme les sessions ouvertes sur les autres
  appareils, pour de bon : délier, ou relier le même Discord, ne rouvre pas
  une session qu'une liaison avait fermée. Celle en cours reste ouverte. Le
  mot de passe marche toujours.
