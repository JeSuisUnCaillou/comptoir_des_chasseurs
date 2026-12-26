# Architecture

Ce document dit où vit le code et dans quel sens vont les imports. C'est une
version adaptée de *layered-rails* (présentation, application, domaine,
infrastructure) pour Next.js et Drizzle, simplifiée pour une petite app. Lis-le
avant de placer du code. `npm run lint` (`scripts/check-layers.mjs`) vérifie
les règles marquées ✔.

## Les couches

| Couche | Fichiers | Ce qu'elle fait | Ce qu'elle ne fait pas |
| --- | --- | --- | --- |
| Présentation | `app/**/page.tsx`, `layout.tsx`, `components/` | Lit avec les requêtes de `lib/`, dessine, appelle les actions. | ✔ Pas de `drizzle-orm` ni de `@/lib/db`. Pas de règle métier : un calcul ou une décision de droits passe par `lib/`. |
| Actions | `app/**/actions.ts` (Server Actions), `app/**/route.ts` (retours OAuth de Discord, lien de connexion des previews, image du logo et de la carte d'une boutique) | Lit le formulaire (`lib/forms.ts`), vérifie la session et le rôle (`requireMember`), appelle **un** service de `lib/`, puis revalide et redirige. | ✔ Pas de SQL. Pas de règle métier au-delà de la forme des champs. |
| Services et requêtes | `lib/<domaine>.ts` marqué `import "server-only"` : `transactions.ts` (écrire le registre), `register.ts` (le lire, la caisse), `week-ends.ts` (les fins de semaine déclarées), `products.ts` (le catalogue, et les noms alternatifs d'une marchandise saisis dans Modifier), `stock.ts` (les mouvements de stock), `stock-count.ts` (le comptage d'un coffre du jeu et le dépôt par captures, qui écrivent les noms du jeu qu'ils retiennent), `settings.ts` (les réglages d'une boutique, comme le prix du forgeron), `categories.ts` (catégories de marchandises), `suppliers.ts`, `contracts.ts` (les contrats et ce qu'ils demandent), `stock-targets.ts` (l'état des stocks du Grand livre : le stock voulu de marchandises suivies), `recipes.ts` (les recettes et leurs fabrications), `announcements.ts`, `members.ts`, `member-titles.ts` (les titres que les gérants donnent aux membres), `activity.ts`, `auth/session.ts`, `auth/discord.ts`, `auth/preview-login.ts` (le compte qu'ouvre un lien de connexion des previews), `shops.ts`, `shop-setup.ts` (initialiser une nouvelle boutique), `invitations.ts`, `privileged-groups.ts` (clients privilégiés et leurs prix), `shop-logos.ts` (le logo téléversé d'une boutique), `shop-maps.ts` (les cartes d'une boutique et leurs points), `link-preview.ts` (l'aperçu d'un lien collé dans Discord, lu sans session), `bards.ts` (les comptes des bardes de Libreciel, à part des membres), `auth/bard-session.ts` (leur session, un cookie à part), `songs.ts` (leurs musiques), `song-storage.ts` (les fichiers des musiques, dans Supabase Storage) | Un cas d'usage par fonction (« inscrire une vente », « annuler une ligne »), avec sa transaction. Reçoit la boutique (`shopId`, ou le membre qui la porte) et ne lit ou n'écrit que ses lignes. Refuse avec `UserError` (`lib/errors.ts`), que l'action rend au formulaire avec `attempt`. | ✔ Ne connaît ni `app/` ni `components/`. Pas de `FormData` : il reçoit des valeurs déjà lues. |
| Domaine pur | `pricing.ts`, `policies.ts`, `transaction-kinds.ts`, `announcement-rules.ts`, `entry-groups.ts`, `contact-kind.ts`, `contract-progress.ts` (la progression d'un contrat face au stock), `recipe-rules.ts` (combien de fois une recette se fait, ses lignes lues d'un formulaire), `transaction-draft.ts`, `pagination.ts`, `dates.ts` (les jours et les dates-heures à l'heure de Paris : filtres, champ date et heure, affichage), `weeks.ts` (les semaines d'une boutique, du lundi au dimanche coupées aux fins de semaine déclarées, et ce qui y tombe), `forms.ts`, `errors.ts`, `auth/password.ts`, `auth/return-path.ts`, `auth/key.ts`, `auth/preview-login-token.ts` (où ces liens marchent, et leur clé publique), `paths.ts`, `category-order.ts`, `title-colors.ts` (les couleurs d'un titre de membre, la classe de son badge), `game-count.ts` (lire les captures d'un coffre du jeu, et les règles de leur relecture), `product-search.ts` (trouver une marchandise par son nom ou ses noms du jeu), `logo.ts` (taille et adresse du logo d'une boutique, logos du Codex et des bardes), `shop-map.ts` (les cartes livrées avec l'app, taille et adresse de l'image d'une carte), `creatures.ts` (la liste de créatures d'une nouvelle boutique, le nom d'un point de la carte), `places.ts` (les genres de lieux d'un point de la carte et leurs symboles), `creature-marks.ts` (les dessins de l'app pour une créature, comme le troll, le spriggan, les engrenages des machines dwemer, le ragnard carbonisé ou les bêtes des neiges à fourrure blanche), `page-previews.ts` (ce que dit d'une page l'aperçu d'un lien, celui du Codex et celui des bardes), `song-rules.mjs` (ce qu'une musique des bardes peut être : taille, formats, limites ; ce qui compte une écoute), `song-queue.mjs` (l'ordre où le lecteur des bardes joue l'album, et ce qu'il en garde : chercher, filtrer par artiste), `song-anchors.mjs` (le nom d'une musique des bardes dans l'adresse de la page) | Calculs et règles sans base ni React : les prix, qui peut agir sur quoi (`isGerant`, `canActOn`), la lecture des formulaires, les mots de passe, les adresses. Sans état ni requête. | Pas d'accès à la base : un fichier qui lit la base est un service, il porte ✔ `server-only`. |
| Infrastructure | `lib/db/` (`index.ts`, `schema.ts`, `url.mjs`), `lib/storage-env.mjs` (le stockage des musiques), `drizzle/` | Client Postgres, schéma, migrations, petits outils SQL (`byName`, `containing`, `isUniqueViolation`). | Pas de règle métier. |

Les imports descendent : présentation et actions → services → domaine pur et
infrastructure. Le schéma (`@/lib/db/schema`) peut servir partout pour ses
types et ses énumérations (`memberRole.enumValues`…), jamais pour une requête.
Un composant client qui n'est que de l'interface (`components/keep-values.ts`)
reste dans `components/`.

## La boutique visitée

Chaque page d'une boutique vit sous `app/[boutique]/`, à l'adresse
`/<slug>/…`. `proxy.ts` passe le chemin visité aux pages comme aux Server
Actions, et `currentShop()` (`lib/shops.ts`) en tire la boutique ; le membre
de `requireMember()` la porte (`member.shopId`, `member.shop.slug`). Une
adresse se construit avec `shopPath(slug, "/inventaire")` (`lib/paths.ts`),
dans un composant client avec `useShopPath()` ; jamais à la main. Après une
écriture, l'action appelle `revalidateShop()` (`app/[boutique]/revalidate.ts`).

Un lien s'écrit avec `Link` de `@/components/link`, jamais de `next/link`
(`npm run lint` le refuse) : il ne précharge jamais sa page, ni à l'écran,
ni au survol, ni au toucher ; un clic la charge. Les pages sont dynamiques,
et précharger le menu coûtait l'essentiel du temps CPU du serveur sur
Vercel, que l'offre Hobby limite (#684).

Les pages hors boutique (`/`, `/boutiques`, `/invitation/<jeton>`,
`/connexion`) sont directement sous `app/` ; leur premier segment est dans
`RESERVED_SLUGS` (`lib/paths.ts`), qu'une nouvelle page hors boutique doit
rejoindre pour qu'aucune boutique ne prenne son adresse. Elles demandent le
compte avec `requireAccount()` plutôt que `requireMember()`, sauf la page des
bardes (`/les-bardes-de-libreciel`, `BARDES_PATH`), ouverte à tous.

## Où mettre quoi

- **Une nouvelle écriture en base** : une fonction dans le service de son
  domaine, appelée par une action. La transaction et la vérification que
  l'objet appartient à la boutique sont dans le service.
- **Une nouvelle lecture** pour une page : une requête dans le module de son
  domaine. La page l'appelle avec `member.shopId`.
- **Une règle de droits** (« gérant ou auteur ») : `lib/policies.ts`. La page
  s'en sert pour montrer un bouton, et le service s'en sert pour refuser. Les
  deux doivent la lire au même endroit.
- **Un calcul** (prix, total, caisse) : le domaine pur s'il ne lit rien en
  base, sinon le service qui lit les données.
- **Un champ de formulaire** : `lib/forms.ts` (`text`, `optionalText`,
  `optionalInt`, `optionalId`, `checked`).
- **Un choix dans une liste longue** (marchandise, créature, lieu, membre…),
  dans un formulaire comme dans un filtre : le champ où l'on tape,
  `Combobox` (`components/combobox.tsx`), avec `multiple` pour en cocher
  plusieurs (« Points montrés »), et `ProductField`
  (`components/product-field.tsx`) pour une marchandise ; jamais un
  `<select>` ni une liste de cases, gardés pour les listes courtes et fixes
  (rôle, opération, sens, groupe, catégorie). Un besoin qu'il ne couvre pas
  se paramètre dans `Combobox`, pas dans une liste à part. Le propriétaire
  l'a redemandé cinq fois (2026-11-10, 13, 15, 29 et 2026-12-03).

Une règle écrite deux fois, ou du SQL ajouté dans `app/`, est une trouvaille
pour le relecteur `relecteur-architecte`.
